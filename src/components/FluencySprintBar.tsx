import { Timer, X, Zap } from 'lucide-react';

export interface FluencySprintBarProps {
  secondsRemaining: number;
  fastRecallCount: number;
  reviewedCount: number;
  totalCards: number;
  onStop: () => void;
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FluencySprintBar({
  secondsRemaining,
  fastRecallCount,
  reviewedCount,
  totalCards,
  onStop,
}: FluencySprintBarProps) {
  return (
    <div
      data-testid="fluency-sprint-bar"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-ink"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-ink">
          <Timer className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span>Fluency Sprint · {formatTimer(secondsRemaining)}</span>
        </span>

        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-muted">
          <Zap className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span data-testid="fluency-fast-count">
            &lt; 2s: {fastRecallCount}
          </span>
        </span>

        <span className="font-mono tabular-nums text-muted">
          {reviewedCount}/{totalCards} thẻ
        </span>
      </div>

      <button
        type="button"
        onClick={onStop}
        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-ui bg-bg px-2.5 font-medium text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-alt hover:text-ink"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Kết thúc</span>
      </button>
    </div>
  );
}
