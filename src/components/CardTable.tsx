import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  Tag,
} from 'lucide-react';
import {
  buildCardLatencyMap,
  FLUENCY_SLOW_THRESHOLD_MS,
  isCardLeech,
} from '../lib/study/fluencyAndLeech';
import type { FsrsCardRecord, ReviewLogEntry, VocabItem } from '../types/vocab';

export type CardStatusFilter =
  'all' | 'new' | 'learning' | 'review' | 'leech' | 'slow' | 'suspended';

export type StabilityFilter = 'all' | '<2d' | '2-7d' | '7-21d' | '>=21d';

const PAGE_SIZE = 50;

export interface CardTableProps {
  cards: readonly VocabItem[];
  fsrsMap: Record<string, FsrsCardRecord>;
  logs: readonly ReviewLogEntry[];
  onBulkAddTag: (cardIds: string[], tag: string) => void;
  onBulkSuspend: (cardIds: string[], suspended: boolean) => void;
  onBulkResetFsrs: (cardIds: string[]) => void;
}

function getStatusLabel(
  rec: FsrsCardRecord | undefined,
  avgLatencyMs: number | undefined,
): string {
  if (rec?.suspended) {
    return 'Tạm ẩn';
  }
  if (isCardLeech(rec)) {
    return 'Leech';
  }
  if (!rec || rec.state === 0) {
    return 'Mới';
  }
  if (
    typeof avgLatencyMs === 'number' &&
    avgLatencyMs > FLUENCY_SLOW_THRESHOLD_MS
  ) {
    return 'Chậm';
  }
  if (rec.state === 1 || rec.state === 3) {
    return 'Đang học';
  }
  return 'Ôn tập';
}

export function CardTable({
  cards,
  fsrsMap,
  logs,
  onBulkAddTag,
  onBulkSuspend,
  onBulkResetFsrs,
}: CardTableProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<CardStatusFilter>('all');
  const [stabilityFilter, setStabilityFilter] =
    useState<StabilityFilter>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkTagInput, setBulkTagInput] = useState<string>('');

  const latencyMap = useMemo(() => buildCardLatencyMap(logs), [logs]);

  const availableTags = useMemo(() => {
    const tags = new Set<string>();
    for (const rec of Object.values(fsrsMap)) {
      for (const tag of rec.tags ?? []) {
        const clean = tag.trim();
        if (clean) {
          tags.add(clean);
        }
      }
    }
    return Array.from(tags).sort((a, b) => a.localeCompare(b));
  }, [fsrsMap]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cards.filter((card) => {
      const rec = fsrsMap[card.id];
      const avgLatency = latencyMap.get(card.id);

      if (q) {
        const matchesQuery =
          card.word.toLowerCase().includes(q) ||
          card.meaning_vi.toLowerCase().includes(q) ||
          (card.meaning_en?.toLowerCase().includes(q) ?? false) ||
          card.ipa.toLowerCase().includes(q);
        if (!matchesQuery) {
          return false;
        }
      }

      if (statusFilter !== 'all') {
        if (statusFilter === 'suspended' && !rec?.suspended) {
          return false;
        }
        if (
          statusFilter === 'new' &&
          (rec?.suspended || (rec !== undefined && rec.state !== 0))
        ) {
          return false;
        }
        if (
          statusFilter === 'learning' &&
          (rec?.suspended || (rec?.state !== 1 && rec?.state !== 3))
        ) {
          return false;
        }
        if (statusFilter === 'review' && (rec?.suspended || rec?.state !== 2)) {
          return false;
        }
        if (statusFilter === 'leech' && !isCardLeech(rec)) {
          return false;
        }
        if (
          statusFilter === 'slow' &&
          (rec?.suspended ||
            typeof avgLatency !== 'number' ||
            avgLatency <= FLUENCY_SLOW_THRESHOLD_MS)
        ) {
          return false;
        }
      }

      if (stabilityFilter !== 'all') {
        const s = rec?.stability ?? 0;
        if (stabilityFilter === '<2d' && s >= 2) {
          return false;
        }
        if (stabilityFilter === '2-7d' && (s < 2 || s >= 7)) {
          return false;
        }
        if (stabilityFilter === '7-21d' && (s < 7 || s >= 21)) {
          return false;
        }
        if (stabilityFilter === '>=21d' && s < 21) {
          return false;
        }
      }

      if (tagFilter !== 'all') {
        const cardTags = rec?.tags ?? [];
        if (!cardTags.includes(tagFilter)) {
          return false;
        }
      }

      return true;
    });
  }, [
    cards,
    fsrsMap,
    latencyMap,
    searchQuery,
    statusFilter,
    stabilityFilter,
    tagFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageCards = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCards.slice(start, start + PAGE_SIZE);
  }, [filteredCards, safePage]);

  const allPageSelected =
    pageCards.length > 0 && pageCards.every((c) => selectedIds.has(c.id));

  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const c of pageCards) {
          next.delete(c.id);
        }
      } else {
        for (const c of pageCards) {
          next.add(c.id);
        }
      }
      return next;
    });
  };

  const toggleSelectCard = (cardId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        next.add(cardId);
      }
      return next;
    });
  };

  const selectedArray = useMemo(() => Array.from(selectedIds), [selectedIds]);

  return (
    <div
      data-testid="card-table-workspace"
      className="surface-card space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Bảng quản trị thẻ từ vựng
          </h2>
          <p className="text-xs text-muted">
            Hiển thị{' '}
            <span className="font-mono font-semibold text-ink">
              {filteredCards.length}
            </span>{' '}
            / {cards.length} thẻ
          </p>
        </div>

        <span
          data-testid="card-table-page-info"
          className="font-mono text-xs text-muted tabular-nums"
        >
          Trang {safePage} / {totalPages}
        </span>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative min-w-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Tìm kiếm thẻ"
            placeholder="Tìm từ, nghĩa, IPA..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="h-9 w-full rounded-xl border border-border-ui bg-bg pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-accent"
          />
        </div>

        <select
          aria-label="Lọc trạng thái thẻ"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as CardStatusFilter);
            setPage(1);
          }}
          className="h-9 w-full rounded-xl border border-border-ui bg-bg px-3 text-xs text-ink focus:border-accent"
        >
          <option value="all">Mọi trạng thái</option>
          <option value="new">Mới</option>
          <option value="learning">Đang học</option>
          <option value="review">Ôn tập</option>
          <option value="leech">Leech</option>
          <option value="slow">Phản xạ chậm (&gt;3.5s)</option>
          <option value="suspended">Đang tạm ẩn</option>
        </select>

        <select
          aria-label="Lọc độ bền S"
          value={stabilityFilter}
          onChange={(e) => {
            setStabilityFilter(e.target.value as StabilityFilter);
            setPage(1);
          }}
          className="h-9 w-full rounded-xl border border-border-ui bg-bg px-3 text-xs text-ink focus:border-accent"
        >
          <option value="all">Mọi độ bền S</option>
          <option value="<2d">S &lt; 2 ngày</option>
          <option value="2-7d">S 2–7 ngày</option>
          <option value="7-21d">S 7–21 ngày</option>
          <option value=">=21d">S ≥ 21 ngày</option>
        </select>

        <select
          aria-label="Lọc theo nhãn"
          value={tagFilter}
          onChange={(e) => {
            setTagFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 w-full rounded-xl border border-border-ui bg-bg px-3 text-xs text-ink focus:border-accent"
        >
          <option value="all">Mọi nhãn (Tag)</option>
          {availableTags.map((tag) => (
            <option key={tag} value={tag}>
              #{tag}
            </option>
          ))}
        </select>
      </div>

      {/* Bulk Actions Toolbar */}
      {selectedArray.length > 0 ? (
        <div
          data-testid="card-table-bulk-bar"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-surface-alt/50 p-2.5 text-xs"
        >
          <span className="font-mono font-semibold tabular-nums text-ink">
            Đã chọn {selectedArray.length} thẻ
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              aria-label="Nhãn hàng loạt"
              placeholder="Tên nhãn..."
              value={bulkTagInput}
              onChange={(e) => setBulkTagInput(e.target.value)}
              className="h-8 w-28 rounded-lg border border-border-ui bg-bg px-2 text-xs text-ink placeholder:text-muted focus:border-accent"
            />
            <button
              type="button"
              onClick={() => {
                const clean = bulkTagInput.trim();
                if (!clean) {
                  return;
                }
                onBulkAddTag(selectedArray, clean);
                setBulkTagInput('');
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-ui bg-bg px-2.5 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
            >
              <Tag className="h-3 w-3" aria-hidden="true" />
              <span>Gán nhãn</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onBulkSuspend(selectedArray, true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-ui bg-bg px-2.5 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <EyeOff className="h-3 w-3" aria-hidden="true" />
            <span>Tạm ẩn</span>
          </button>

          <button
            type="button"
            onClick={() => onBulkSuspend(selectedArray, false)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-ui bg-bg px-2.5 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            <span>Bỏ ẩn</span>
          </button>

          <button
            type="button"
            onClick={() => onBulkResetFsrs(selectedArray)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-ui bg-bg px-2.5 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Đặt lại FSRS</span>
          </button>
        </div>
      ) : null}

      {/* Horizontally Scrollable Table Wrapper (prevents 375px document overflow) */}
      <div className="w-full overflow-x-auto rounded-xl border border-line bg-bg">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line bg-surface text-[11px] uppercase tracking-wider text-muted">
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả trang hiện tại"
                  checked={allPageSelected}
                  onChange={toggleSelectAllPage}
                  className="h-4 w-4 accent-accent"
                />
              </th>
              <th className="px-3 py-2.5 font-semibold">Từ vựng</th>
              <th className="px-3 py-2.5 font-semibold">Nghĩa</th>
              <th className="px-3 py-2.5 font-semibold">Trạng thái</th>
              <th className="px-3 py-2.5 font-semibold">S (ngày)</th>
              <th className="px-3 py-2.5 font-semibold">Nhãn</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pageCards.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted">
                  Không có thẻ nào phù hợp bộ lọc hiện tại.
                </td>
              </tr>
            ) : (
              pageCards.map((card) => {
                const rec = fsrsMap[card.id];
                const avgLatency = latencyMap.get(card.id);
                const statusLabel = getStatusLabel(rec, avgLatency);
                const stability = rec ? rec.stability.toFixed(1) : '0.0';
                const tags = rec?.tags ?? [];

                return (
                  <tr
                    key={card.id}
                    className={`transition-colors duration-150 hover:bg-surface-alt/40 ${
                      rec?.suspended ? 'bg-surface/40 text-muted' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${card.word}`}
                        checked={selectedIds.has(card.id)}
                        onChange={() => toggleSelectCard(card.id)}
                        className="h-4 w-4 accent-accent"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-ink">{card.word}</div>
                      <div className="font-mono text-[11px] text-muted">
                        {card.ipa} · {card.level}+
                      </div>
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-2.5 text-ink">
                      {card.meaning_vi}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink">
                        {statusLabel}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-ink">
                      {stability}
                    </td>
                    <td className="px-3 py-2.5">
                      {tags.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {tags.map((t) => (
                            <span
                              key={t}
                              className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl border border-border-ui bg-bg px-3 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Trang trước</span>
          </button>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl border border-border-ui bg-bg px-3 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>Trang sau</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
