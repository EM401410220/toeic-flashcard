import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  BookOpen,
  Clock,
  CloudUpload,
  Database,
  FastForward,
  Gamepad2,
  GitCompare,
  Layers,
  Mail,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Timer,
} from 'lucide-react';
import { detectBacklog } from '../lib/srs/backlogTriage';
import type {
  DeckGoal,
  FsrsCardRecord,
  FsrsSettings,
  GmailSyncConfig,
  ReviewLogEntry,
  SrsCardState,
  VocabItem,
} from '../types/vocab';
import {
  formatLastSyncedAt,
  isValidGmailAddress,
  isValidSyncEndpointUrl,
} from '../utils/gmailSync';
import {
  MEMORY_LEVELS,
  MEMORY_LEVEL_META,
  formatCountdown,
  getGoldenTimeSummary,
  getLevelCounts,
} from '../utils/srs';
import { BacklogTriageBanner } from './BacklogTriageBanner';
import { CardTable } from './CardTable';
import { ConsistencySummary } from './ConsistencySummary';

interface GoldenTimeDashboardProps {
  srsMap: Record<string, SrsCardState>;
  now: number;
  gmailConfig?: GmailSyncConfig;
  isSyncing?: boolean;
  fsrsMap?: Record<string, FsrsCardRecord>;
  fsrsSettings?: FsrsSettings;
  allVocab?: readonly VocabItem[];
  reviewLogs?: readonly ReviewLogEntry[];
  tier2Open?: boolean;
  dailyMicroFloorTarget?: number;
  bedtimeReminderEnabled?: boolean;
  bedtimeReminderTime?: string;
  deckGoal?: DeckGoal;
  fluencyEligibleCount?: number;
  contrastPairCount?: number;
  leechCount?: number;
  onStartGoldenReview: () => void;
  onStartDailySession?: () => void;
  onStartFreePractice: () => void;
  onTriggerDemoFastForward: () => void;
  onOpenGmailModal?: () => void;
  onQuickSyncNow?: () => void;
  onOpenDataSovereignty?: () => void;
  onOpenLiteReader?: () => void;
  onOpenAiPractice?: () => void;
  onOpenReviewGames?: () => void;
  onOpenFsrsSettings?: () => void;
  onToggleBacklogRescue?: () => void;
  onStartBacklogRescue?: () => void;
  onChangeDeckGoal?: (goal: DeckGoal) => void;
  onStartFluencySprint?: () => void;
  onStartContrastDrill?: () => void;
  onOpenLeechClinic?: () => void;
  onToggleTier2?: () => void;
  onChangeMicroFloorTarget?: (target: number) => void;
  onToggleBedtimeReminder?: (enabled: boolean) => void;
  onChangeBedtimeReminderTime?: (time: string) => void;
  onQuickAddWord?: (input: {
    word: string;
    meaningVi: string;
    exampleEn?: string;
  }) => boolean;
  onBulkAddTag?: (cardIds: string[], tag: string) => void;
  onBulkSuspend?: (cardIds: string[], suspended: boolean) => void;
  onBulkResetFsrs?: (cardIds: string[]) => void;
}

export function GoldenTimeDashboard({
  srsMap,
  now,
  gmailConfig,
  isSyncing = false,
  fsrsMap,
  fsrsSettings,
  allVocab = [],
  reviewLogs = [],
  tier2Open,
  dailyMicroFloorTarget = 5,
  bedtimeReminderEnabled = false,
  bedtimeReminderTime = '22:00',
  deckGoal = 'receptive',
  fluencyEligibleCount = 0,
  contrastPairCount = 0,
  leechCount = 0,
  onStartGoldenReview,
  onStartDailySession,
  onStartFreePractice,
  onTriggerDemoFastForward,
  onOpenGmailModal,
  onQuickSyncNow,
  onOpenDataSovereignty,
  onOpenLiteReader,
  onOpenAiPractice,
  onOpenReviewGames,
  onOpenFsrsSettings,
  onToggleBacklogRescue,
  onStartBacklogRescue,
  onChangeDeckGoal,
  onStartFluencySprint,
  onStartContrastDrill,
  onOpenLeechClinic,
  onToggleTier2,
  onChangeMicroFloorTarget,
  onToggleBedtimeReminder,
  onChangeBedtimeReminderTime,
  onQuickAddWord,
  onBulkAddTag,
  onBulkSuspend,
  onBulkResetFsrs,
}: GoldenTimeDashboardProps) {
  const [localTier2Open, setLocalTier2Open] = useState<boolean>(false);
  const [quickWord, setQuickWord] = useState<string>('');
  const [quickMeaning, setQuickMeaning] = useState<string>('');
  const [quickExample, setQuickExample] = useState<string>('');
  const prefersReducedMotion = useReducedMotion();

  const isTier2Open = tier2Open ?? localTier2Open;
  const handleToggleTier2 = () => {
    if (onToggleTier2) {
      onToggleTier2();
    } else {
      setLocalTier2Open((prev) => !prev);
    }
  };

  const activeSrsMap = useMemo(() => {
    if (!fsrsMap) {
      return srsMap;
    }
    const filtered: Record<string, SrsCardState> = {};
    for (const [id, entry] of Object.entries(srsMap)) {
      if (!fsrsMap[id]?.suspended) {
        filtered[id] = entry;
      }
    }
    return filtered;
  }, [srsMap, fsrsMap]);

  const levelCounts = getLevelCounts(activeSrsMap);
  const summary = getGoldenTimeSummary(activeSrsMap, now);
  const maxCount = Math.max(1, ...MEMORY_LEVELS.map((lvl) => levelCounts[lvl]));
  const dueCount = summary.dueCardIds.length;
  const estimatedMinutes = Math.max(1, Math.ceil(dueCount * 0.25));
  const remainingMs =
    summary.nextGoldenTimeAt !== null
      ? Math.max(0, summary.nextGoldenTimeAt - now)
      : 0;
  const backlog = fsrsMap ? detectBacklog(fsrsMap, now) : null;

  const hasTier2Controls = Boolean(
    onOpenFsrsSettings ||
    onChangeDeckGoal ||
    onStartFluencySprint ||
    onStartContrastDrill ||
    onOpenLeechClinic ||
    allVocab.length > 0,
  );

  return (
    <section aria-label="Sổ tay và Thời điểm vàng" className="w-full space-y-5">
      {/* Minimal Header — Learning First, Zero Admin Clutter */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-lg font-bold tracking-tight text-ink sm:text-xl">
          Sổ tay & 5 Cấp độ trí nhớ
        </h1>
        <p className="text-xs text-muted">
          Đã lưu vào sổ tay:{' '}
          <span className="font-mono font-semibold tabular-nums text-ink">
            {summary.learnedCount}
          </span>{' '}
          từ
        </p>
      </div>

      {/* Tier 1 Hero: Zero-Config Smart Study Launcher */}
      <div
        data-testid="tier1-daily-launch"
        className="surface-card flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink">Phiên học hôm nay</p>
            <p className="text-xs text-muted">
              {dueCount > 0 ? (
                <>
                  <span className="font-mono font-semibold tabular-nums text-ink">
                    {dueCount} thẻ đến hạn
                  </span>{' '}
                  · Tự động sắp lịch ~{estimatedMinutes} phút
                </>
              ) : (
                'Hệ thống tự chọn sẵn thẻ mới & từ cần củng cố — chỉ cần bấm học'
              )}
            </p>
          </div>

          <button
            type="button"
            data-testid="tier1-start-today-btn"
            onClick={onStartDailySession ?? onStartGoldenReview}
            className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-accent bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink shadow-sm transition-opacity duration-150 hover:opacity-90"
          >
            <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Bắt đầu phiên hôm nay</span>
          </button>
        </div>

        {onOpenReviewGames || onOpenLiteReader || onOpenAiPractice ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3.5">
            {onOpenReviewGames ? (
              <button
                type="button"
                data-testid="open-review-games-btn"
                onClick={onOpenReviewGames}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent/60 bg-surface-alt/75 px-3.5 text-xs font-semibold text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <Gamepad2
                  className="h-3.5 w-3.5 text-accent"
                  aria-hidden="true"
                />
                <span>Game ôn từ đã thuộc</span>
              </button>
            ) : null}

            {onOpenLiteReader ? (
              <button
                type="button"
                data-testid="open-lite-reader-btn"
                onClick={onOpenLiteReader}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đọc &amp; Đào câu (1T)</span>
              </button>
            ) : null}

            {onOpenAiPractice ? (
              <button
                type="button"
                data-testid="open-ai-practice-btn"
                onClick={onOpenAiPractice}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AI Thực hành</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Backlog Triage Alert Banner when overdue > 50 or active */}
      {backlog && fsrsSettings && onToggleBacklogRescue ? (
        <BacklogTriageBanner
          overdueCount={backlog.overdueCount}
          backlogRescueActive={fsrsSettings.backlogRescueActive}
          backlogDailyLimit={fsrsSettings.backlogDailyLimit}
          onToggleBacklogRescue={onToggleBacklogRescue}
          onStartBacklogRescue={onStartBacklogRescue}
        />
      ) : null}

      {/* 5-Column Memory Level Bar Chart (GPU scaleY, zero layout reflow) */}
      <div className="surface-card rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="grid grid-cols-5 items-end gap-3 sm:gap-5">
          {MEMORY_LEVELS.map((lvl) => {
            const count = levelCounts[lvl];
            const meta = MEMORY_LEVEL_META[lvl];
            const barHeightPx =
              count === 0
                ? 10
                : Math.max(24, Math.round((count / maxCount) * 140));

            return (
              <div
                key={lvl}
                data-testid={`level-bar-${lvl}`}
                className="flex flex-col items-center"
              >
                <span
                  className={`mb-2 font-mono text-sm font-bold tabular-nums ${meta.badgeClass}`}
                >
                  {count}
                </span>

                <div className="flex h-[152px] w-full max-w-[68px] items-end justify-center rounded-xl border border-line/70 bg-bg p-1.5">
                  <motion.div
                    initial={prefersReducedMotion ? false : { scaleY: 0.12 }}
                    animate={{ scaleY: 1 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : {
                            type: 'spring',
                            stiffness: 280,
                            damping: 24,
                            delay: (lvl - 1) * 0.04,
                          }
                    }
                    style={{ height: barHeightPx }}
                    className={`w-full origin-bottom rounded-lg ${meta.barClass}`}
                  />
                </div>

                <span className="mt-2.5 font-mono text-xs font-semibold text-ink">
                  Cấp {lvl}
                </span>
                <span className="mt-0.5 text-center text-[11px] text-muted">
                  {meta.intervalLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Golden Time Countdown / Review CTA Card */}
      <div className="surface-card rounded-2xl border border-line bg-surface p-6 text-center sm:p-7">
        {dueCount > 0 ? (
          <div className="space-y-3.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-warn/40 bg-warn-bg px-3.5 py-1 font-mono text-xs font-semibold text-warn">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>THỜI ĐIỂM VÀNG ĐÃ ĐẾN</span>
            </div>

            <p className="text-sm text-muted">
              Bạn có{' '}
              <span
                data-testid="golden-due-count"
                className="font-mono text-2xl font-bold tabular-nums text-ink"
              >
                {dueCount}
              </span>{' '}
              từ cần ôn tập ngay để củng cố trí nhớ sâu.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                data-testid="golden-review-cta"
                onClick={onStartGoldenReview}
                className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-accent bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90"
              >
                <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Ôn tập ngay ({dueCount} từ)</span>
              </button>

              <button
                type="button"
                onClick={onStartFreePractice}
                className="inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-bg px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                Luyện tập tự do
              </button>

              {onOpenReviewGames ? (
                <button
                  type="button"
                  onClick={onOpenReviewGames}
                  className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border-ui bg-bg px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                >
                  <Gamepad2
                    className="h-4 w-4 text-accent"
                    aria-hidden="true"
                  />
                  <span>Ôn bằng Mini-Game</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : summary.learnedCount > 0 && summary.nextGoldenTimeAt !== null ? (
          <div className="space-y-3.5">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-muted">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Đếm ngược đến Thời điểm vàng tiếp theo</span>
            </div>

            <div
              data-testid="golden-countdown"
              className="font-mono text-4xl font-bold tracking-tight text-ink tabular-nums"
            >
              {formatCountdown(remainingMs)}
            </div>

            <p className="text-xs text-muted">
              Chưa có từ nào đến hạn ôn. Bạn vẫn có thể ôn luyện tự do bất cứ
              lúc nào.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {onOpenReviewGames ? (
                <button
                  type="button"
                  onClick={onOpenReviewGames}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-accent bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90"
                >
                  <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                  <span>Game ôn {summary.learnedCount} từ đã thuộc</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onStartFreePractice}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-bg px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                Luyện tập tự do
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            <p className="text-sm font-semibold text-ink">
              Sổ tay của bạn chưa có từ nào.
            </p>
            <p className="text-xs text-muted">
              Hãy vuốt thẻ ở tab Học thẻ để lưu từ vào 5 cấp độ trí nhớ và kích
              hoạt Thời điểm vàng.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {onOpenReviewGames ? (
                <button
                  type="button"
                  onClick={onOpenReviewGames}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-accent bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90"
                >
                  <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                  <span>Game ôn {summary.learnedCount} từ đã thuộc</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onStartFreePractice}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-bg px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                Luyện tập tự do
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Consistency & Capability Summary */}
      {allVocab.length > 0 || reviewLogs.length > 0 ? (
        <ConsistencySummary
          cards={allVocab}
          fsrsMap={fsrsMap ?? {}}
          logs={reviewLogs}
          now={now}
          dailyMicroFloorTarget={dailyMicroFloorTarget}
          bedtimeReminderEnabled={bedtimeReminderEnabled}
          bedtimeReminderTime={bedtimeReminderTime}
          onChangeMicroFloorTarget={onChangeMicroFloorTarget}
          onToggleBedtimeReminder={onToggleBedtimeReminder}
          onChangeBedtimeReminderTime={onChangeBedtimeReminderTime}
          onStartQuickThreeMinSession={
            onStartDailySession ?? onStartGoldenReview
          }
        />
      ) : null}

      {/* Tier 2 Power Workspace (Progressive Disclosure, persisted via tier2Open) */}
      {isTier2Open ? (
        <div
          data-testid="tier2-workspace"
          className="animate-soft-reveal space-y-4"
        >
          {onOpenFsrsSettings ||
          onChangeDeckGoal ||
          onStartFluencySprint ||
          onStartContrastDrill ||
          (leechCount > 0 && onOpenLeechClinic) ? (
            <div
              data-testid="study-modes-bar"
              className="surface-card flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-xs"
            >
              {onChangeDeckGoal ? (
                <div
                  role="group"
                  aria-label="Mục tiêu học thẻ"
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-line bg-bg p-1"
                >
                  <button
                    type="button"
                    data-testid="goal-receptive-btn"
                    aria-pressed={deckGoal === 'receptive'}
                    onClick={() => onChangeDeckGoal('receptive')}
                    className={`h-7 cursor-pointer rounded-lg px-2.5 font-medium transition-colors duration-150 ${
                      deckGoal === 'receptive'
                        ? 'bg-accent text-accent-ink shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Nhận diện
                  </button>
                  <button
                    type="button"
                    data-testid="goal-productive-btn"
                    aria-pressed={deckGoal === 'productive'}
                    onClick={() => onChangeDeckGoal('productive')}
                    className={`h-7 cursor-pointer rounded-lg px-2.5 font-medium transition-colors duration-150 ${
                      deckGoal === 'productive'
                        ? 'bg-accent text-accent-ink shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Sản sinh 4 bậc
                  </button>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {onOpenFsrsSettings ? (
                  <button
                    type="button"
                    data-testid="open-fsrs-settings-btn"
                    onClick={onOpenFsrsSettings}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3 font-mono text-xs text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                  >
                    <SlidersHorizontal
                      className="h-3.5 w-3.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Cài đặt FSRS</span>
                  </button>
                ) : null}

                {onStartFluencySprint ? (
                  <button
                    type="button"
                    data-testid="start-fluency-sprint-btn"
                    disabled={fluencyEligibleCount === 0}
                    onClick={onStartFluencySprint}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Fluency Sprint 90s ({fluencyEligibleCount})</span>
                  </button>
                ) : null}

                {contrastPairCount > 0 && onStartContrastDrill ? (
                  <button
                    type="button"
                    data-testid="start-contrast-drill-btn"
                    onClick={onStartContrastDrill}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                  >
                    <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Luyện phân biệt ({contrastPairCount} cặp)</span>
                  </button>
                ) : null}

                {leechCount > 0 && onOpenLeechClinic ? (
                  <button
                    type="button"
                    data-testid="open-leech-clinic-btn"
                    onClick={onOpenLeechClinic}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-danger/45 bg-danger-bg px-3 font-medium text-danger transition-colors duration-150 hover:border-danger"
                  >
                    <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Phòng khám Leech ({leechCount})</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {allVocab.length > 0 &&
          onBulkAddTag &&
          onBulkSuspend &&
          onBulkResetFsrs ? (
            <CardTable
              cards={allVocab}
              fsrsMap={fsrsMap ?? {}}
              logs={reviewLogs}
              onBulkAddTag={onBulkAddTag}
              onBulkSuspend={onBulkSuspend}
              onBulkResetFsrs={onBulkResetFsrs}
            />
          ) : null}
        </div>
      ) : null}

      {/* Quiet Utilities & Optional Config (subordinated below learning flow) */}
      <div className="space-y-3 border-t border-line/70 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Tiện ích &amp; Tùy chọn nâng cao
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenDataSovereignty ? (
              <button
                type="button"
                data-testid="open-data-sovereignty-btn"
                onClick={onOpenDataSovereignty}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface/80 px-3 font-mono text-xs text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-alt hover:text-ink"
              >
                <Database
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Xuất / Nhập dữ liệu</span>
              </button>
            ) : null}

            {hasTier2Controls ? (
              <button
                type="button"
                data-testid="toggle-tier2-btn"
                aria-expanded={isTier2Open}
                onClick={handleToggleTier2}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 font-mono text-xs transition-colors duration-150 ${
                  isTier2Open
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line bg-surface/80 text-muted hover:border-accent hover:bg-surface-alt hover:text-ink'
                }`}
              >
                <Layers
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Không gian chuyên sâu</span>
              </button>
            ) : null}

            <button
              type="button"
              data-testid="demo-fast-forward-btn"
              onClick={onTriggerDemoFastForward}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface/80 px-3 font-mono text-xs text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-alt hover:text-ink"
            >
              <FastForward
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Chế độ Demo (Giả lập hết giờ)</span>
            </button>
          </div>
        </div>

        {onQuickAddWord ? (
          <form
            data-testid="quick-capture-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickWord.trim() || !quickMeaning.trim()) {
                return;
              }
              const added = onQuickAddWord({
                word: quickWord.trim(),
                meaningVi: quickMeaning.trim(),
                exampleEn: quickExample.trim() || undefined,
              });
              if (added) {
                setQuickWord('');
                setQuickMeaning('');
                setQuickExample('');
              }
            }}
            className="grid grid-cols-1 gap-2 rounded-2xl border border-line/80 bg-surface/70 p-3.5 sm:grid-cols-[1fr_1fr_1fr_auto]"
          >
            <input
              type="text"
              aria-label="Thu nạp nhanh từ tiếng Anh"
              placeholder="Thêm nhanh từ tiếng Anh..."
              value={quickWord}
              onChange={(e) => setQuickWord(e.target.value)}
              className="h-9 min-w-0 rounded-xl border border-line bg-bg px-3 text-xs text-ink placeholder:text-muted focus:border-accent"
            />
            <input
              type="text"
              aria-label="Nghĩa tiếng Việt"
              placeholder="Nghĩa tiếng Việt..."
              value={quickMeaning}
              onChange={(e) => setQuickMeaning(e.target.value)}
              className="h-9 min-w-0 rounded-xl border border-line bg-bg px-3 text-xs text-ink placeholder:text-muted focus:border-accent"
            />
            <input
              type="text"
              aria-label="Ví dụ tiếng Anh (tùy chọn)"
              placeholder="Câu ví dụ (tùy chọn)..."
              value={quickExample}
              onChange={(e) => setQuickExample(e.target.value)}
              className="h-9 min-w-0 rounded-xl border border-line bg-bg px-3 text-xs text-ink placeholder:text-muted focus:border-accent"
            />
            <button
              type="submit"
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3.5 text-xs font-semibold text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lưu thẻ</span>
            </button>
          </form>
        ) : null}

        {/* Gmail Cloud Sync & Daily Study Reminder Card */}
        {onOpenGmailModal ? (
          <div
            data-testid="dashboard-gmail-card"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-line/80 bg-surface/70 px-4 py-3.5 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ink">
                <Mail className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>Lưu tiến trình & Nhắc học qua Gmail</span>
              </div>

              {gmailConfig && isValidGmailAddress(gmailConfig.email) ? (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                  <span className="truncate font-mono font-medium text-ink">
                    {gmailConfig.email}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Bell className="h-3 w-3" aria-hidden="true" />
                    {gmailConfig.reminderEnabled
                      ? `Nhắc lúc ${gmailConfig.reminderTime}`
                      : 'Tắt nhắc'}
                  </span>
                  <span>·</span>
                  <span>{formatLastSyncedAt(gmailConfig.lastSyncedAt)}</span>
                </p>
              ) : (
                <p className="text-xs text-muted">
                  Tùy chọn: kết nối Gmail để tự sao lưu lên Drive &amp; nhận
                  email nhắc học.
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {gmailConfig &&
              isValidGmailAddress(gmailConfig.email) &&
              isValidSyncEndpointUrl(gmailConfig.webappUrl) &&
              onQuickSyncNow ? (
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={onQuickSyncNow}
                  className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isSyncing ? 'Đang lưu...' : 'Đồng bộ ngay'}</span>
                </button>
              ) : null}

              <button
                type="button"
                data-testid="dashboard-open-gmail-btn"
                onClick={onOpenGmailModal}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3.5 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <span>
                  {gmailConfig && isValidGmailAddress(gmailConfig.email)
                    ? 'Cài đặt Gmail & Lịch nhắc'
                    : 'Kết nối Gmail & Nhắc học'}
                </span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
