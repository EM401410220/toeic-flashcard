import { useEffect } from 'react';
import { AlertTriangle, Calendar, SlidersHorizontal, X } from 'lucide-react';
import { computeExamSchedulingProfile } from '../lib/srs/examScheduler';
import {
  clampDesiredRetention,
  simulateTimeBudget,
} from '../lib/srs/loadBalancer';
import type { FsrsSettings, RatingMode } from '../types/vocab';

const WEEKDAYS: ReadonlyArray<{ day: number; label: string }> = [
  { day: 1, label: 'T2' },
  { day: 2, label: 'T3' },
  { day: 3, label: 'T4' },
  { day: 4, label: 'T5' },
  { day: 5, label: 'T6' },
  { day: 6, label: 'T7' },
  { day: 0, label: 'CN' },
];

export interface FsrsSettingsModalProps {
  isOpen: boolean;
  settings: FsrsSettings;
  onClose: () => void;
  onUpdateSettings: (next: FsrsSettings) => void;
}

export function FsrsSettingsModal({
  isOpen,
  settings,
  onClose,
  onUpdateSettings,
}: FsrsSettingsModalProps) {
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

  const retentionPct = Math.round(settings.desiredRetention * 100);
  const sim = simulateTimeBudget({
    dailyNewCards: settings.dailyNewCardLimit,
    desiredRetention: settings.desiredRetention,
  });
  const examProfile = computeExamSchedulingProfile(
    settings.targetExamDate,
    settings.desiredRetention,
  );

  const toggleEasyDay = (weekday: number) => {
    const exists = settings.easyDays.includes(weekday);
    const nextEasyDays = exists
      ? settings.easyDays.filter((d) => d !== weekday)
      : [...settings.easyDays, weekday];
    onUpdateSettings({
      ...settings,
      easyDays: nextEasyDays,
    });
  };

  const setRatingMode = (mode: RatingMode) => {
    onUpdateSettings({
      ...settings,
      ratingMode: mode,
    });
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
        aria-labelledby="fsrs-settings-title"
        data-testid="fsrs-settings-modal"
        className="animate-modal-panel max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-bg p-5 text-ink shadow-xl sm:rounded-2xl sm:p-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-muted">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>FSRS-6 · QUẢN TRỊ TẢI ÔN</span>
            </div>
            <h2
              id="fsrs-settings-title"
              className="mt-1 text-base font-bold tracking-tight text-ink sm:text-lg"
            >
              Cài đặt Lập lịch & Thời gian học
            </h2>
          </div>

          <button
            type="button"
            aria-label="Đóng cài đặt FSRS"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* 1. Rating Mode: 2-button vs 4-button */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-ink">
              Chế độ chấm điểm thẻ
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="rating-mode-2btn"
                aria-pressed={settings.ratingMode === '2-button'}
                onClick={() => setRatingMode('2-button')}
                className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition-colors duration-150 ${
                  settings.ratingMode === '2-button'
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                }`}
              >
                <div className="font-semibold">2 nút (Mặc định)</div>
                <div
                  className={`mt-0.5 text-[11px] ${
                    settings.ratingMode === '2-button'
                      ? 'text-accent-ink/85'
                      : 'text-muted'
                  }`}
                >
                  Chưa thuộc / Đã thuộc
                </div>
              </button>

              <button
                type="button"
                data-testid="rating-mode-4btn"
                aria-pressed={settings.ratingMode === '4-button'}
                onClick={() => setRatingMode('4-button')}
                className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition-colors duration-150 ${
                  settings.ratingMode === '4-button'
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                }`}
              >
                <div className="font-semibold">4 nút (FSRS nâng cao)</div>
                <div
                  className={`mt-0.5 text-[11px] ${
                    settings.ratingMode === '4-button'
                      ? 'text-accent-ink/85'
                      : 'text-muted'
                  }`}
                >
                  Quên · Khó · Tốt · Dễ
                </div>
              </button>
            </div>
          </div>

          {/* 2. Desired Retention Slider (70% - 95%, warning > 92%) */}
          <div className="space-y-2 rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="desired-retention-slider"
                className="text-xs font-semibold text-ink"
              >
                Tỷ lệ nhớ mục tiêu (Desired Retention)
              </label>
              <span
                data-testid="desired-retention-value"
                className="font-mono text-sm font-bold text-ink tabular-nums"
              >
                {retentionPct}%
              </span>
            </div>

            <input
              id="desired-retention-slider"
              data-testid="desired-retention-slider"
              type="range"
              min={70}
              max={95}
              step={1}
              value={retentionPct}
              onChange={(e) => {
                const nextRetention = clampDesiredRetention(
                  Number(e.target.value) / 100,
                );
                onUpdateSettings({
                  ...settings,
                  desiredRetention: nextRetention,
                });
              }}
              className="h-2 w-full cursor-pointer accent-accent"
            />

            <div className="flex justify-between font-mono text-[10px] text-muted">
              <span>70% (Nhẹ)</span>
              <span>90% (Chuẩn)</span>
              <span>95% (Dày)</span>
            </div>

            {sim.retentionWarning ? (
              <div
                data-testid="retention-overload-warning"
                role="alert"
                className="mt-2 flex items-start gap-2 rounded-lg border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
              >
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Mục tiêu trên 92% làm khối lượng thẻ ôn tăng vọt theo cấp số
                  nhân mỗi ngày. Khuyên dùng mức 88%–90%.
                </span>
              </div>
            ) : null}
          </div>

          {/* 3. Daily New Limit & Time-Budget Simulator */}
          <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="daily-new-limit-input"
                className="text-xs font-semibold text-ink"
              >
                Số thẻ mới mỗi ngày
              </label>
              <input
                id="daily-new-limit-input"
                data-testid="daily-new-limit-input"
                type="number"
                min={0}
                max={100}
                value={settings.dailyNewCardLimit}
                onChange={(e) => {
                  const val = Math.max(
                    0,
                    Math.min(100, Math.round(Number(e.target.value) || 0)),
                  );
                  onUpdateSettings({
                    ...settings,
                    dailyNewCardLimit: val,
                  });
                }}
                className="h-9 w-20 rounded-lg border border-border-ui bg-bg px-2.5 text-center font-mono text-xs font-semibold tabular-nums text-ink focus:border-accent"
              />
            </div>

            <div
              data-testid="time-budget-simulator"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs"
            >
              <span className="text-muted">Dự báo tải sau 90 ngày:</span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                ~{sim.reviewsPerDayAt90Days} lượt/ngày · ~
                {sim.minutesPerDayAt90Days} phút/ngày
              </span>
            </div>
          </div>

          {/* 4. Easy Days (50% Load Reduction) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                Ngày nghỉ nhẹ (Easy Days · giảm 50% tải)
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map(({ day, label }) => {
                const active = settings.easyDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    data-testid={`easy-day-${day}`}
                    aria-pressed={active}
                    onClick={() => toggleEasyDay(day)}
                    className={`min-h-[40px] cursor-pointer rounded-xl border font-mono text-xs font-semibold transition-colors duration-150 ${
                      active
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-border-ui bg-surface text-muted hover:border-accent hover:bg-surface-alt hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Target Exam Date */}
          <div className="space-y-2 rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="target-exam-date-input"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ngày thi TOEIC mục tiêu</span>
              </label>

              <div className="flex items-center gap-2">
                <input
                  id="target-exam-date-input"
                  data-testid="target-exam-date-input"
                  type="date"
                  value={settings.targetExamDate ?? ''}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      targetExamDate: e.target.value ? e.target.value : null,
                    })
                  }
                  className="h-9 rounded-lg border border-border-ui bg-bg px-2.5 font-mono text-xs text-ink focus:border-accent"
                />
                {settings.targetExamDate ? (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        targetExamDate: null,
                      })
                    }
                    className="h-9 cursor-pointer rounded-lg border border-border-ui bg-bg px-2.5 text-xs text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-alt hover:text-ink"
                  >
                    Xóa
                  </button>
                ) : null}
              </div>
            </div>

            {examProfile.daysToExam !== null ? (
              <p
                data-testid="exam-schedule-status"
                className="text-xs text-muted"
              >
                {examProfile.mode === 'cram'
                  ? `Còn ${examProfile.daysToExam} ngày tới kỳ thi: đang siết khoảng ôn (tối đa ${examProfile.maxIntervalDays} ngày) để đạt đỉnh ghi nhớ.`
                  : examProfile.mode === 'maintenance'
                    ? 'Đã qua ngày thi: tự động chuyển sang chế độ duy trì nhẹ nhàng (Retention tối đa 85%).'
                    : `Còn ${examProfile.daysToExam} ngày tới kỳ thi: giữ nhịp FSRS chuẩn.`}
              </p>
            ) : (
              <p className="text-xs text-muted">
                Chưa đặt ngày thi — hệ thống tự động siết nhịp trước kỳ thi 30
                ngày nếu bạn chọn ngày.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
