import { LifeBuoy, Play } from 'lucide-react';

export interface BacklogTriageBannerProps {
  overdueCount: number;
  backlogRescueActive: boolean;
  backlogDailyLimit: number;
  onToggleBacklogRescue: () => void;
  onStartBacklogRescue?: () => void;
}

export function BacklogTriageBanner({
  overdueCount,
  backlogRescueActive,
  backlogDailyLimit,
  onToggleBacklogRescue,
  onStartBacklogRescue,
}: BacklogTriageBannerProps) {
  if (overdueCount <= 50 && !backlogRescueActive) {
    return null;
  }

  return (
    <div
      data-testid="backlog-triage-banner"
      role="region"
      aria-label="Giải cứu Backlog"
      className="surface-card flex flex-col justify-between gap-3.5 rounded-2xl border border-warn/40 bg-surface p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div className="min-w-0 space-y-1">
        <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ink">
          <LifeBuoy
            className="h-4 w-4 shrink-0 text-warn"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="tabular-nums">
            {backlogRescueActive
              ? 'Chế độ Giải cứu Backlog đang bật'
              : `Phát hiện ${overdueCount} thẻ quá hạn`}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          Khóa từ mới về{' '}
          <span className="font-mono font-semibold tabular-nums text-ink">
            0
          </span>
          , giới hạn{' '}
          <span className="font-mono font-semibold tabular-nums text-ink">
            {backlogDailyLimit}
          </span>{' '}
          thẻ/ngày và sắp xếp theo độ dễ nhớ giảm dần để dọn nợ nhanh không nản.
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {backlogRescueActive && onStartBacklogRescue ? (
          <button
            type="button"
            data-testid="start-backlog-rescue-btn"
            onClick={onStartBacklogRescue}
            className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-accent bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90"
          >
            <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>Ôn phiên giải cứu</span>
          </button>
        ) : null}

        <button
          type="button"
          data-testid="toggle-backlog-rescue-btn"
          aria-pressed={backlogRescueActive}
          onClick={onToggleBacklogRescue}
          className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
            backlogRescueActive
              ? 'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt'
              : 'border-accent bg-accent text-accent-ink hover:opacity-90'
          }`}
        >
          <span>
            {backlogRescueActive
              ? 'Tắt Giải cứu Backlog'
              : 'Bật Chế độ Giải cứu Backlog'}
          </span>
        </button>
      </div>
    </div>
  );
}
