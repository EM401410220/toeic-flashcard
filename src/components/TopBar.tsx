import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BarChart3,
  ChevronDown,
  Download,
  Ear,
  Headphones,
  Layers,
  Mail,
  Moon,
  PenLine,
  Shuffle,
  Sparkles,
  Sun,
  Upload,
  Volume2,
} from 'lucide-react';
import type { KokoroEngineState } from '../lib/audio/kokoroClient';
import {
  TOEIC_LEVELS,
  TOEIC_TOPICS,
  type AppTab,
  type PlaybackRate,
  type StudyMode,
  type ThemeMode,
  type ToeicLevel,
  type VoiceAccent,
} from '../types/vocab';

interface TopBarProps {
  activeTab: AppTab;
  goldenDueCount: number;
  selectedTopic: string;
  selectedLevel: 'all' | ToeicLevel;
  studyMode: StudyMode;
  currentPosition: number;
  totalCount: number;
  theme: ThemeMode;
  gmailConnected?: boolean;
  isSyncing?: boolean;
  accent?: VoiceAccent;
  autoSpeak?: boolean;
  audioFirst?: boolean;
  playbackRate?: PlaybackRate;
  commuteActive?: boolean;
  canSpeak?: boolean;
  kokoroState?: KokoroEngineState;
  onToggleKokoroAi?: () => void;
  onTabChange: (tab: AppTab) => void;
  onTopicChange: (topic: string) => void;
  onLevelChange: (level: 'all' | ToeicLevel) => void;
  onStudyModeChange: (mode: StudyMode) => void;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onImportFile: (file: File) => void;
  onOpenGmailSync?: () => void;
  onSpeakCurrent?: () => void;
  onToggleAccent?: () => void;
  onToggleAutoSpeak?: () => void;
  onToggleAudioFirst?: () => void;
  onCyclePlaybackRate?: () => void;
  onToggleCommute?: () => void;
}

export function TopBar({
  activeTab,
  goldenDueCount,
  selectedTopic,
  selectedLevel,
  studyMode,
  currentPosition,
  totalCount,
  theme,
  gmailConnected = false,
  isSyncing = false,
  accent = 'en-US',
  autoSpeak = false,
  audioFirst = false,
  playbackRate = 1,
  commuteActive = false,
  canSpeak = false,
  kokoroState,
  onToggleKokoroAi,
  onTabChange,
  onTopicChange,
  onLevelChange,
  onStudyModeChange,
  onToggleTheme,
  onExportBackup,
  onImportFile,
  onOpenGmailSync,
  onSpeakCurrent,
  onToggleAccent,
  onToggleAutoSpeak,
  onToggleAudioFirst,
  onCyclePlaybackRate,
  onToggleCommute,
}: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const speakPulseTimerRef = useRef<number | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(false);
  const [speakPulse, setSpeakPulse] = useState<boolean>(false);
  const prefersReducedMotion = useReducedMotion();

  const pillSpring = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 420, damping: 34 };

  const triggerSpeak = () => {
    if (!onSpeakCurrent) {
      return;
    }
    onSpeakCurrent();
    setSpeakPulse(false);
    if (speakPulseTimerRef.current !== null) {
      window.clearTimeout(speakPulseTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      setSpeakPulse(true);
      speakPulseTimerRef.current = window.setTimeout(() => {
        setSpeakPulse(false);
      }, 420);
    });
  };

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealBar = useCallback(() => {
    clearHideTimer();
    setIsVisible(true);
  }, [clearHideTimer]);

  const hideBarNow = useCallback(() => {
    clearHideTimer();
    const activeEl = document.activeElement;
    if (
      headerRef.current &&
      activeEl instanceof HTMLElement &&
      headerRef.current.contains(activeEl)
    ) {
      activeEl.blur();
    }
    setIsVisible(false);
  }, [clearHideTimer]);

  const scheduleHideBar = (delayMs = 700) => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      const activeEl = document.activeElement;
      if (
        headerRef.current &&
        activeEl instanceof HTMLElement &&
        headerRef.current.contains(activeEl) &&
        (activeEl.tagName === 'SELECT' || activeEl.tagName === 'INPUT')
      ) {
        return;
      }
      setIsVisible(false);
    }, delayMs);
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (e.clientY <= 24 && !document.querySelector('[aria-modal="true"]')) {
        revealBar();
      }
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      clearHideTimer();
      if (speakPulseTimerRef.current !== null) {
        window.clearTimeout(speakPulseTimerRef.current);
      }
    };
  }, [revealBar, clearHideTimer]);

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    const onOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) {
        return;
      }
      if (
        headerRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      hideBarNow();
    };
    document.addEventListener('pointerdown', onOutsidePointerDown);
    return () => {
      document.removeEventListener('pointerdown', onOutsidePointerDown);
    };
  }, [isVisible, hideBarNow]);

  const progressPercent =
    totalCount > 0
      ? Math.min(100, Math.max(0, (currentPosition / totalCount) * 100))
      : 0;

  return (
    <>
      {/* Top Edge Hover & Tap Trigger Zone (auto-reveals taskbar) */}
      <div
        ref={triggerRef}
        onMouseEnter={revealBar}
        className="fixed inset-x-0 top-0 z-40 flex h-6 justify-center"
      >
        <button
          type="button"
          aria-label="Hiện thanh công cụ"
          onClick={revealBar}
          className={`inline-flex h-6 w-20 cursor-pointer items-center justify-center transition-all duration-200 ${
            isVisible ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          <span
            aria-hidden="true"
            className="h-2 w-16 rounded-full bg-accent-mid/65 transition-all duration-200 hover:w-20 hover:bg-accent-mid/90"
          />
        </button>
      </div>

      <header
        ref={headerRef}
        data-testid="auto-hide-topbar"
        data-visible={isVisible ? 'true' : 'false'}
        onMouseEnter={revealBar}
        onMouseLeave={() => scheduleHideBar(650)}
        onFocus={revealBar}
        onBlur={() => scheduleHideBar(300)}
        className={`fixed inset-x-0 top-0 z-40 w-full border-b border-line bg-bg/98 will-change-transform transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] sm:bg-bg/95 sm:backdrop-blur-md ${
          isVisible
            ? 'translate-y-0 opacity-100 shadow-sm'
            : '-translate-y-full pointer-events-none opacity-0'
        }`}
      >
        <div className="mx-auto max-w-2xl px-3 py-3 sm:px-6">
          {/* Row 1: View Switcher (Left) + Utility Icon Controls (Right) */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <div
              role="tablist"
              aria-label="Chuyển màn hình"
              className="inline-flex h-9 min-w-0 shrink-0 items-center gap-0.5 rounded-xl border border-line bg-surface p-1 text-xs sm:h-10 sm:gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'study'}
                onClick={() => {
                  onTabChange('study');
                  hideBarNow();
                }}
                className={`relative inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors duration-150 sm:h-8 sm:gap-1.5 sm:px-3 sm:text-xs ${
                  activeTab === 'study'
                    ? 'text-accent-ink'
                    : 'text-muted hover:bg-surface-alt/60 hover:text-ink'
                }`}
              >
                {activeTab === 'study' ? (
                  <motion.span
                    layoutId="topbar-active-tab"
                    transition={pillSpring}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-accent shadow-sm"
                  />
                ) : null}
                <Layers
                  className="relative z-10 hidden h-3.5 w-3.5 sm:inline-block"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="relative z-10 whitespace-nowrap">Học thẻ</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'dashboard'}
                onClick={() => {
                  onTabChange('dashboard');
                  hideBarNow();
                }}
                className={`relative inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors duration-150 sm:h-8 sm:gap-1.5 sm:px-3 sm:text-xs ${
                  activeTab === 'dashboard'
                    ? 'text-accent-ink'
                    : 'text-muted hover:bg-surface-alt/60 hover:text-ink'
                }`}
              >
                {activeTab === 'dashboard' ? (
                  <motion.span
                    layoutId="topbar-active-tab"
                    transition={pillSpring}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-accent shadow-sm"
                  />
                ) : null}
                <BarChart3
                  className="relative z-10 hidden h-3.5 w-3.5 sm:inline-block"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="relative z-10 whitespace-nowrap">Sổ tay</span>
                {goldenDueCount > 0 ? (
                  <span
                    data-testid="nav-due-badge"
                    className="relative z-10 rounded-full border border-warn/35 bg-warn-bg px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-warn tabular-nums"
                  >
                    {goldenDueCount > 999 ? '999+' : goldenDueCount}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                role="tab"
                data-testid="nav-writing-tab"
                aria-selected={activeTab === 'writing'}
                onClick={() => {
                  onTabChange('writing');
                  hideBarNow();
                }}
                className={`relative inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors duration-150 sm:h-8 sm:gap-1.5 sm:px-3 sm:text-xs ${
                  activeTab === 'writing'
                    ? 'text-accent-ink'
                    : 'text-muted hover:bg-surface-alt/60 hover:text-ink'
                }`}
              >
                {activeTab === 'writing' ? (
                  <motion.span
                    layoutId="topbar-active-tab"
                    transition={pillSpring}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-accent shadow-sm"
                  />
                ) : null}
                <PenLine
                  className="relative z-10 hidden h-3.5 w-3.5 sm:inline-block"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="relative z-10 whitespace-nowrap">Writing</span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              {onOpenGmailSync ? (
                <button
                  type="button"
                  data-testid="open-gmail-sync-btn"
                  aria-label="Đồng bộ Gmail & Nhắc học"
                  title="Lưu tiến trình & Nhắc học mỗi ngày qua Gmail"
                  onClick={() => {
                    hideBarNow();
                    onOpenGmailSync();
                  }}
                  className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt sm:h-10 sm:w-10"
                >
                  <Mail
                    className={`h-4 w-4 ${isSyncing ? 'animate-pulse' : ''}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  {gmailConnected ? (
                    <span
                      data-testid="gmail-connected-dot"
                      aria-hidden="true"
                      className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent-mid ring-2 ring-surface dark:bg-accent sm:right-1.5 sm:top-1.5"
                    />
                  ) : null}
                </button>
              ) : null}

              <button
                type="button"
                aria-label="Chuyển chế độ Sáng/Tối"
                title={
                  theme === 'dark' ? 'Chuyển sang Sáng' : 'Chuyển sang Tối'
                }
                onClick={onToggleTheme}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt sm:h-10 sm:w-10"
              >
                {theme === 'dark' ? (
                  <Sun
                    key="sun"
                    className="animate-icon-spin-in h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <Moon
                    key="moon"
                    className="animate-icon-spin-in h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                aria-label="Xuất JSON sao lưu"
                title="Export JSON (Sao lưu tiến độ & câu tự viết)"
                onClick={onExportBackup}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt sm:h-10 sm:w-10"
              >
                <Download
                  className="h-4 w-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                aria-label="Nhập JSON sao lưu"
                title="Import JSON (Khôi phục tiến độ hoặc nạp từ mới)"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt sm:h-10 sm:w-10"
              >
                <Upload
                  className="h-4 w-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>

              <input
                ref={fileInputRef}
                data-testid="import-file-input"
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportFile(file);
                  }
                  e.currentTarget.value = '';
                }}
              />
            </div>
          </div>

          {/* Row 2 (Study Tab Only): Responsive Filter Bar + Study Mode + Session Counter */}
          {activeTab === 'study' ? (
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <select
                    aria-label="Lọc chủ đề"
                    value={selectedTopic}
                    onChange={(e) => onTopicChange(e.target.value)}
                    className="h-10 w-full cursor-pointer appearance-none truncate rounded-xl border border-border-ui bg-surface pl-3.5 pr-9 text-xs font-medium text-ink transition-colors hover:border-accent sm:text-sm"
                  >
                    <option value="all">Tất cả chủ đề</option>
                    {TOEIC_TOPICS.map((topic) => (
                      <option key={topic} value={topic}>
                        {topic}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>

                <div className="relative w-[102px] shrink-0">
                  <select
                    aria-label="Lọc mốc điểm"
                    value={
                      selectedLevel === 'all' ? 'all' : String(selectedLevel)
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      onLevelChange(
                        val === 'all' ? 'all' : (Number(val) as ToeicLevel),
                      );
                    }}
                    className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-border-ui bg-surface pl-3 pr-8 font-mono text-xs font-medium text-ink transition-colors hover:border-accent"
                  >
                    <option value="all">Mọi mốc</option>
                    {TOEIC_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}+
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                <div
                  role="group"
                  aria-label="Chế độ học"
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-line bg-surface p-1 text-xs"
                >
                  <button
                    type="button"
                    aria-pressed={studyMode === 'due'}
                    onClick={() => onStudyModeChange('due')}
                    className={`relative h-8 cursor-pointer rounded-lg px-3 font-medium transition-colors duration-150 ${
                      studyMode === 'due'
                        ? 'text-accent-ink'
                        : 'text-muted hover:bg-surface-alt/60 hover:text-ink'
                    }`}
                  >
                    {studyMode === 'due' ? (
                      <motion.span
                        layoutId="topbar-study-mode"
                        transition={pillSpring}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-accent shadow-sm"
                      />
                    ) : null}
                    <span className="relative z-10">Đến hạn</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={studyMode === 'shuffle'}
                    onClick={() => onStudyModeChange('shuffle')}
                    className={`relative inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-3 font-medium transition-colors duration-150 ${
                      studyMode === 'shuffle'
                        ? 'text-accent-ink'
                        : 'text-muted hover:bg-surface-alt/60 hover:text-ink'
                    }`}
                  >
                    {studyMode === 'shuffle' ? (
                      <motion.span
                        layoutId="topbar-study-mode"
                        transition={pillSpring}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-accent shadow-sm"
                      />
                    ) : null}
                    <Shuffle
                      className="relative z-10 h-3 w-3"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="relative z-10">Lộn xộn</span>
                  </button>
                </div>

                <span
                  data-testid="card-counter"
                  className="inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-xl border border-line bg-surface px-3 font-mono text-xs font-medium text-muted tabular-nums"
                >
                  {currentPosition} / {totalCount}
                </span>
              </div>
            </div>
          ) : null}

          {/* Row 3 (Study Tab Only): Audio Controls Moved to Taskbar */}
          {activeTab === 'study' && onSpeakCurrent ? (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <button
                type="button"
                disabled={!canSpeak}
                aria-label="Phát âm từ vựng"
                title="Đọc phát âm (R)"
                onClick={triggerSpeak}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-surface px-3.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Volume2
                  className={`h-3.5 w-3.5 ${speakPulse ? 'animate-speak-wave text-accent' : ''}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Nghe</span>
              </button>

              {onToggleAccent ? (
                <button
                  type="button"
                  aria-label="Chuyển giọng đọc US/UK"
                  title="Đổi giọng Anh-Mỹ (en-US) / Anh-Anh (en-GB)"
                  onClick={onToggleAccent}
                  className="inline-flex h-9 min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface px-3 font-mono text-xs font-semibold text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                >
                  {accent === 'en-US' ? 'US' : 'UK'}
                </button>
              ) : null}

              {onToggleAutoSpeak ? (
                <button
                  type="button"
                  aria-label="Tự động đọc khi mở thẻ"
                  aria-pressed={autoSpeak}
                  onClick={onToggleAutoSpeak}
                  className={`inline-flex h-9 cursor-pointer items-center rounded-xl border px-3 text-xs font-medium transition-colors duration-150 ${
                    autoSpeak
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                  }`}
                >
                  Tự đọc
                </button>
              ) : null}

              {onCyclePlaybackRate ? (
                <button
                  type="button"
                  data-testid="playback-rate-btn"
                  aria-label="Tốc độ đọc"
                  title="Đổi tốc độ đọc (0.75x / 1.0x / 1.25x)"
                  onClick={onCyclePlaybackRate}
                  className="inline-flex h-9 min-w-[50px] cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface px-2.5 font-mono text-xs font-medium text-ink tabular-nums transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                >
                  {playbackRate === 1 ? '1.0x' : `${playbackRate}x`}
                </button>
              ) : null}

              {onToggleAudioFirst ? (
                <button
                  type="button"
                  data-testid="audio-first-toggle-btn"
                  aria-label="Chế độ Audio-First (ẩn chữ)"
                  aria-pressed={audioFirst}
                  onClick={onToggleAudioFirst}
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors duration-150 ${
                    audioFirst
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                  }`}
                >
                  <Ear className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Audio-First</span>
                </button>
              ) : null}

              {onToggleKokoroAi && kokoroState ? (
                <button
                  type="button"
                  data-testid="kokoro-ai-toggle-btn"
                  aria-label="Giọng AI nhân vật lồng tiếng"
                  aria-pressed={kokoroState.enabled}
                  title={
                    kokoroState.status === 'ready'
                      ? 'Đang bật 12 nhân vật AI Kokoro lồng tiếng ngẫu nhiên (bấm để tắt)'
                      : kokoroState.status === 'loading'
                        ? `Đang tải mô hình giọng AI (${kokoroState.progress}%) — vẫn phát ngay bằng giọng Neural trên máy`
                        : 'Bật 12 nhân vật AI Kokoro lồng tiếng điện ảnh (tải 1 lần ~90MB, lưu cache offline)'
                  }
                  onClick={onToggleKokoroAi}
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors duration-150 ${
                    kokoroState.enabled
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                  }`}
                >
                  <Sparkles
                    className={`h-3.5 w-3.5 ${kokoroState.status === 'loading' ? 'animate-pulse' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {kokoroState.status === 'loading'
                      ? `AI ${kokoroState.progress}%`
                      : kokoroState.enabled
                        ? 'AI Phim'
                        : 'Giọng AI'}
                  </span>
                </button>
              ) : null}

              {onToggleCommute ? (
                <button
                  type="button"
                  data-testid="commute-toggle-btn"
                  aria-label="Chế độ Rảnh tay (Commute Mode)"
                  aria-pressed={commuteActive}
                  onClick={() => {
                    onToggleCommute();
                    hideBarNow();
                  }}
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors duration-150 ${
                    commuteActive
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                  }`}
                >
                  <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{commuteActive ? 'Dừng rảnh tay' : 'Rảnh tay'}</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Subtle 2px Botanical Session Progress Hairline */}
        {activeTab === 'study' && totalCount > 0 ? (
          <div
            aria-hidden="true"
            className="h-[2px] w-full overflow-hidden bg-line/60"
          >
            <div
              className="h-full bg-accent-mid transition-[width] duration-300 ease-out dark:bg-accent"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        ) : null}

        {/* Touch-friendly 1-tap collapse bar */}
        <div className="flex justify-center py-1 sm:hidden">
          <button
            type="button"
            aria-label="Thu gọn thanh công cụ"
            onClick={hideBarNow}
            className="inline-flex h-4 w-16 cursor-pointer items-center justify-center rounded-full"
          >
            <span
              aria-hidden="true"
              className="h-1 w-10 rounded-full bg-accent-mid/50"
            />
          </button>
        </div>
      </header>
    </>
  );
}
