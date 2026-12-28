import { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Upload,
  X,
} from 'lucide-react';

export interface DataSovereigntyModalProps {
  isOpen: boolean;
  totalCards: number;
  learnedCount: number;
  pendingOutboxCount?: number;
  onClose: () => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onExportMarkdown: () => void;
  onImportFile: (file: File) => Promise<string>;
}

export function DataSovereigntyModal({
  isOpen,
  totalCards,
  learnedCount,
  pendingOutboxCount = 0,
  onClose,
  onExportJson,
  onExportCsv,
  onExportMarkdown,
  onImportFile,
}: DataSovereigntyModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setFeedback(null);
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

  const handleFileChange = async (file: File) => {
    setIsImporting(true);
    setFeedback(null);
    try {
      const msg = await onImportFile(file);
      setFeedback({ tone: 'ok', text: msg });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text:
          err instanceof Error ? err.message : 'Không thể nhập tệp dữ liệu.',
      });
    } finally {
      setIsImporting(false);
    }
  };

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
        aria-label="Chủ quyền dữ liệu — Xuất và Nhập"
        data-testid="data-sovereignty-modal"
        className="animate-modal-panel surface-card max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 text-ink sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-ink">
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>Xuất / Nhập dữ liệu (Local-First)</span>
            </div>
            <p className="text-xs text-muted">
              Toàn bộ dữ liệu lưu trên IndexedDB trình duyệt ({totalCards} thẻ ·{' '}
              {learnedCount} thẻ đã học
              {pendingOutboxCount > 0
                ? ` · ${pendingOutboxCount} đồng bộ chờ mạng`
                : ''}
              ).
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng cửa sổ dữ liệu"
            onClick={onClose}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-bg text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-alt hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Export Section */}
          <div className="space-y-2.5">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
              Xuất dữ liệu sở hữu
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                data-testid="export-json-btn"
                onClick={() => {
                  onExportJson();
                  setFeedback({
                    tone: 'ok',
                    text: 'Đã xuất bản sao lưu JSON đầy đủ (FSRS + Lịch sử + Ghi chú).',
                  });
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-border-ui bg-bg px-3 py-2 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>JSON đầy đủ</span>
              </button>

              <button
                type="button"
                data-testid="export-csv-btn"
                onClick={() => {
                  onExportCsv();
                  setFeedback({
                    tone: 'ok',
                    text: 'Đã xuất bảng RFC-4180 CSV kèm chỉ số FSRS.',
                  });
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-border-ui bg-bg px-3 py-2 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV (Excel)</span>
              </button>

              <button
                type="button"
                data-testid="export-md-btn"
                onClick={() => {
                  onExportMarkdown();
                  setFeedback({
                    tone: 'ok',
                    text: 'Đã xuất tài liệu Markdown phân nhóm theo chủ đề.',
                  });
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-border-ui bg-bg px-3 py-2 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Markdown</span>
              </button>
            </div>
          </div>

          {/* Import Section */}
          <div className="space-y-2.5 border-t border-line pt-4">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
              Nhập dữ liệu (.json / .csv / Anki .apkg)
            </h2>
            <p className="text-xs leading-relaxed text-muted">
              Hỗ trợ khôi phục JSON, nạp bảng CSV (có cột{' '}
              <code className="font-mono">word</code>,{' '}
              <code className="font-mono">meaning_vi</code>) hoặc bộ thẻ Anki{' '}
              <code className="font-mono">.apkg</code> (tự tách cloze & giữ lịch
              sử ôn tập nếu là bản .anki2/.anki21).
            </p>

            <button
              type="button"
              data-testid="sovereignty-import-btn"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-accent bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>
                {isImporting
                  ? 'Đang xử lý tệp...'
                  : 'Chọn tệp .json, .csv hoặc .apkg'}
              </span>
            </button>

            <input
              ref={fileInputRef}
              data-testid="sovereignty-file-input"
              type="file"
              accept=".json,.csv,.apkg,application/json,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleFileChange(file);
                }
                e.currentTarget.value = '';
              }}
            />
          </div>

          {feedback ? (
            <div
              role="status"
              data-testid="sovereignty-feedback"
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.tone === 'err'
                  ? 'border-danger/40 bg-danger-bg text-danger'
                  : 'border-success/40 bg-success-bg text-success'
              }`}
            >
              {feedback.text}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
