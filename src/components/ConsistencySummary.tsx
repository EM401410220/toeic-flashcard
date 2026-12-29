import { Activity, Award, CheckCircle2, Clock, Moon, Zap } from 'lucide-react';
import {
  computeConsistencyScore,
  computeFluencyAndMastery,
  getTodayReviewCount,
  isMicroFloorMetToday,
  needsGentleTwoDayNudge,
} from '../lib/analytics/consistency';
import type { FsrsCardRecord, ReviewLogEntry, VocabItem } from '../types/vocab';

export interface ConsistencySummaryProps {
  cards: readonly VocabItem[];
  fsrsMap: Record<string, FsrsCardRecord>;
  logs: readonly ReviewLogEntry[];
  now: number;
  dailyMicroFloorTarget?: number;
  bedtimeReminderEnabled?: boolean;
  bedtimeReminderTime?: string;
  onChangeMicroFloorTarget?: (target: number) => void;
  onToggleBedtimeReminder?: (enabled: boolean) => void;
  onChangeBedtimeReminderTime?: (time: string) => void;
  onStartQuickThreeMinSession?: () => void;
}

const MICRO_FLOOR_OPTIONS = [5, 6, 7, 8, 9, 10] as const;

export function ConsistencySummary({
  cards,
  fsrsMap,
  logs,
  now,
  dailyMicroFloorTarget = 5,
  bedtimeReminderEnabled = false,
  bedtimeReminderTime = '22:00',
  onChangeMicroFloorTarget,
  onToggleBedtimeReminder,
  onChangeBedtimeReminderTime,
  onStartQuickThreeMinSession,
}: ConsistencySummaryProps) {
  const consistency = computeConsistencyScore(logs, now, 2);
  const todayCount = getTodayReviewCount(logs, now);
  const floorMet = isMicroFloorMetToday(logs, now, dailyMicroFloorTarget);
  const showTwoDayNudge = needsGentleTwoDayNudge(logs, now);
  const metrics = computeFluencyAndMastery(cards, fsrsMap, logs);

  return (
    <div
      data-testid="consistency-summary"
      className="surface-card space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      {/* Gentle 2-day nudge (never guilt-tripping) */}
      {showTwoDayNudge ? (
        <div
          data-testid="gentle-2day-nudge"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-xs"
        >
          <div className="flex min-w-0 items-center gap-2 text-ink">
            <Clock
              className="h-3.5 w-3.5 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span>Quay lại với phiên 3 phút nhé</span>
          </div>
          {onStartQuickThreeMinSession ? (
            <button
              type="button"
              onClick={onStartQuickThreeMinSession}
              className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border border-accent bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink transition-opacity duration-150 hover:opacity-90"
            >
              Bắt đầu 3 phút
            </button>
          ) : null}
        </div>
      ) : null}

      {/* 3 Capability & Consistency Metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-line bg-bg p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Activity
                className="h-3.5 w-3.5 text-accent"
                aria-hidden="true"
              />
              <span>Nhất quán 30 ngày</span>
            </span>
          </div>
          <p
            data-testid="consistency-score"
            className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink"
          >
            {consistency.score}%
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-muted">
            {consistency.activeDaysIn30}/{consistency.expectedActiveDays} ngày
            (cho phép nghỉ {consistency.allowedRestDays} ngày/tháng)
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-line bg-bg p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Phản xạ &lt; 2s</span>
            </span>
          </div>
          <p
            data-testid="fluency-words-count"
            className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink"
          >
            {metrics.fastFluencyWordsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            Từ nhớ tức thì dưới 2 giây
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-line bg-bg p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Làm chủ TOEIC</span>
            </span>
          </div>
          <p
            data-testid="toeic-mastery-percent"
            className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink"
          >
            {metrics.masteryPercent}%
          </p>
          <div
            aria-hidden="true"
            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full w-full origin-left bg-accent-mid transition-transform duration-300 ease-out dark:bg-accent"
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, metrics.masteryPercent / 100))})`,
              }}
            />
          </div>
          <p className="mt-1 text-[11px] tabular-nums text-muted">
            {metrics.masteredCount}/{metrics.totalCards} từ (S ≥ 7 ngày)
          </p>
        </div>
      </div>

      {/* No-Zero-Days Micro-Floor & Optional Bedtime 5-Min Reminder */}
      <div className="flex flex-col gap-3 border-t border-line pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div
          data-testid="micro-floor-status"
          className="flex flex-wrap items-center gap-2"
        >
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${
              floorMet ? 'text-accent' : 'text-muted'
            }`}
            aria-hidden="true"
          />
          <span className="text-ink">
            Mục tiêu No-Zero-Days hôm nay:{' '}
            <span className="font-mono font-semibold tabular-nums">
              {todayCount}/{dailyMicroFloorTarget}
            </span>{' '}
            thẻ ({floorMet ? 'Đã đạt' : '~3 phút'})
          </span>

          {onChangeMicroFloorTarget ? (
            <select
              aria-label="Mục tiêu tối thiểu mỗi ngày"
              value={dailyMicroFloorTarget}
              onChange={(e) => onChangeMicroFloorTarget(Number(e.target.value))}
              className="h-8 rounded-lg border border-border-ui bg-bg px-2 font-mono text-xs tabular-nums text-ink transition-colors duration-150 focus:border-accent"
            >
              {MICRO_FLOOR_OPTIONS.map((num) => (
                <option key={num} value={num}>
                  {num} thẻ/ngày
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {onToggleBedtimeReminder ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-muted transition-colors duration-150 hover:text-ink">
              <input
                type="checkbox"
                aria-label="Nhắc ôn 5 phút trước khi ngủ"
                checked={bedtimeReminderEnabled}
                onChange={(e) => onToggleBedtimeReminder(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nhắc 5 phút trước ngủ</span>
            </label>

            {bedtimeReminderEnabled && onChangeBedtimeReminderTime ? (
              <input
                type="time"
                aria-label="Giờ nhắc trước khi ngủ"
                value={bedtimeReminderTime}
                onChange={(e) => onChangeBedtimeReminderTime(e.target.value)}
                className="h-8 rounded-lg border border-border-ui bg-bg px-2 font-mono text-xs tabular-nums text-ink transition-colors duration-150 focus:border-accent"
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
