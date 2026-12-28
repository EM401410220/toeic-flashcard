import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Eye,
  PencilLine,
  Split,
  Stethoscope,
  X,
} from 'lucide-react';
import { findSimilarAndConfusingWords } from '../lib/study/fluencyAndLeech';
import type {
  ActiveStage,
  FsrsCardRecord,
  StudyPreferences,
  VocabItem,
} from '../types/vocab';

export interface LeechClinicModalProps {
  isOpen: boolean;
  leechCards: readonly VocabItem[];
  allVocab: readonly VocabItem[];
  fsrsMap: Record<string, FsrsCardRecord>;
  studyPrefs: StudyPreferences;
  onClose: () => void;
  onSplitCard: (card: VocabItem) => void;
  onSetStageOverride: (cardId: string, stage: ActiveStage) => void;
  onSaveMnemonicNote: (cardId: string, note: string) => void;
}

export function LeechClinicModal({
  isOpen,
  leechCards,
  allVocab,
  fsrsMap,
  studyPrefs,
  onClose,
  onSplitCard,
  onSetStageOverride,
  onSaveMnemonicNote,
}: LeechClinicModalProps) {
  const [expandedSimilarId, setExpandedSimilarId] = useState<string | null>(
    null,
  );
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-scrim p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="leech-clinic-title"
        data-testid="leech-clinic-modal"
        className="animate-modal-panel max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-line bg-bg p-5 text-ink shadow-xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-muted">
              <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PHÒNG KHÁM LEECH · LAPSES &gt;= 5</span>
            </div>
            <h2
              id="leech-clinic-title"
              className="mt-1 text-base font-bold tracking-tight text-ink sm:text-lg"
            >
              Xử lý thẻ hay quên ({leechCards.length} từ)
            </h2>
          </div>

          <button
            type="button"
            aria-label="Đóng Phòng khám Leech"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {leechCards.length === 0 ? (
            <div className="rounded-xl border border-line bg-surface p-6 text-center text-xs text-muted">
              Hiện chưa có thẻ nào chạm ngưỡng Leech (bấm Quên từ 5 lần trở
              lên).
            </div>
          ) : (
            leechCards.map((card) => {
              const rec = fsrsMap[card.id];
              const isSimilarOpen = expandedSimilarId === card.id;
              const similarList = isSimilarOpen
                ? findSimilarAndConfusingWords(card, allVocab)
                : [];
              const isClozeForced = studyPrefs.stageOverrides[card.id] === 2;
              const existingNote =
                noteDrafts[card.id] ??
                rec?.note ??
                studyPrefs.customNotes[card.id] ??
                '';

              return (
                <article
                  key={card.id}
                  data-testid={`leech-card-${card.id}`}
                  className="space-y-3 rounded-xl border border-line bg-surface p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-base font-bold text-ink">
                        {card.word}
                      </span>
                      <span className="font-mono text-xs text-muted">
                        ({card.pos}) {card.ipa}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-danger">
                      <AlertOctagon
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>Quên {rec?.lapses ?? 0} lần</span>
                    </span>
                  </div>

                  <p className="text-xs text-muted">{card.meaning_vi}</p>

                  {/* 4 one-tap clinic actions */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSimilarId(isSimilarOpen ? null : card.id)
                      }
                      className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                        isSimilarOpen
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Xem từ dễ nhầm</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSplitCard(card)}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-border-ui bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                    >
                      <Split className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tách thẻ nhỏ</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={isClozeForced}
                      onClick={() => onSetStageOverride(card.id, 2)}
                      className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                        isClozeForced
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt'
                      }`}
                    >
                      <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isClozeForced
                          ? 'Đang bật Cloze (Bậc 2)'
                          : 'Chuyển sang Cloze'}
                      </span>
                    </button>
                  </div>

                  {isSimilarOpen ? (
                    <div
                      data-testid={`leech-similar-${card.id}`}
                      className="space-y-1.5 border-t border-line pt-2.5 text-xs"
                    >
                      <p className="font-mono text-[11px] font-semibold text-muted">
                        Từ mặt chữ/nghĩa dễ nhầm trong kho:
                      </p>
                      {similarList.length === 0 ? (
                        <p className="text-muted">
                          Không tìm thấy từ dễ nhầm trực tiếp trong kho.
                        </p>
                      ) : (
                        <ul className="space-y-1">
                          {similarList.map((sim) => (
                            <li
                              key={sim.id}
                              className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                            >
                              <span className="font-semibold text-ink">
                                {sim.word}{' '}
                                <span className="font-mono font-normal text-muted">
                                  ({sim.pos})
                                </span>
                              </span>
                              <span className="text-muted">
                                {sim.meaning_vi}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : null}

                  {/* Tool 4: Personal mnemonic note */}
                  <div className="flex flex-col gap-2 border-t border-line pt-2.5 sm:flex-row">
                    <input
                      type="text"
                      aria-label={`Mẹo nhớ cho từ ${card.word}`}
                      placeholder="Ghi chú mẹo nhớ cá nhân..."
                      value={existingNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({
                          ...prev,
                          [card.id]: e.target.value,
                        }))
                      }
                      className="h-10 min-w-0 flex-1 rounded-lg border border-border-ui bg-bg px-3 text-xs text-ink placeholder:text-muted focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onSaveMnemonicNote(card.id, existingNote.trim())
                      }
                      className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-accent bg-accent px-3.5 text-xs font-medium text-accent-ink transition-opacity duration-150 hover:opacity-90"
                    >
                      Lưu mẹo nhớ
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
