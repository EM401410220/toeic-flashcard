import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Gamepad2,
  Headphones,
  HelpCircle,
  Keyboard,
  ListChecks,
  Pause,
  RotateCcw,
  Shuffle,
  Sparkles,
  TextCursorInput,
  Volume2,
  X,
} from 'lucide-react';
import {
  GAME_MODE_META,
  buildReviewGameQuestions,
  evaluateGameTextAnswer,
  type GameChoiceOption,
  type ReviewGameMode,
  type ReviewGameQuestion,
  type ReviewGameScope,
} from '../lib/study/reviewGames';
import type { TypingEvaluation } from '../lib/study/activeStages';
import type { VocabItem } from '../types/vocab';

export interface ReviewGamesModalProps {
  isOpen: boolean;
  learnedCards: readonly VocabItem[];
  dueCards: readonly VocabItem[];
  allVocab: readonly VocabItem[];
  onClose: () => void;
  onSpeakText: (text: string) => void;
  onRecordResult?: (card: VocabItem, passed: boolean) => void;
}

export const AUTO_ADVANCE_MS = 1250;

const MODE_ORDER: readonly ReviewGameMode[] = [
  'mixed',
  'multiple_choice',
  'cloze_fill',
  'missing_letters',
  'typing_recall',
  'listening_choice',
];

const MODE_SHORT_LABEL: Record<ReviewGameMode, string> = {
  mixed: 'Tự động',
  multiple_choice: 'Trắc nghiệm',
  cloze_fill: 'Điền câu',
  missing_letters: 'Điền chữ',
  typing_recall: 'Gõ từ',
  listening_choice: 'Nghe',
};

function getModeIcon(mode: ReviewGameMode) {
  switch (mode) {
    case 'mixed':
      return Shuffle;
    case 'multiple_choice':
      return ListChecks;
    case 'cloze_fill':
      return TextCursorInput;
    case 'missing_letters':
      return Sparkles;
    case 'typing_recall':
      return Keyboard;
    case 'listening_choice':
      return Headphones;
  }
}

function pickSmartDefaultScope(
  dueCount: number,
  learnedCount: number,
): ReviewGameScope {
  if (dueCount > 0) {
    return 'due';
  }
  if (learnedCount > 0) {
    return 'learned';
  }
  return 'sample';
}

interface QuestionResult {
  card: VocabItem;
  passed: boolean;
}

export function ReviewGamesModal({
  isOpen,
  learnedCards,
  dueCards,
  allVocab,
  onClose,
  onSpeakText,
  onRecordResult,
}: ReviewGamesModalProps) {
  const prefersReducedMotion = useReducedMotion();

  const [selectedMode, setSelectedMode] = useState<ReviewGameMode>('mixed');
  const [selectedScope, setSelectedScope] = useState<ReviewGameScope>(() =>
    pickSmartDefaultScope(dueCards.length, learnedCards.length),
  );
  const [questions, setQuestions] = useState<ReviewGameQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [phase, setPhase] = useState<'playing' | 'summary'>('playing');

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [typingEval, setTypingEval] = useState<TypingEvaluation | null>(null);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [answered, setAnswered] = useState<boolean>(false);
  const [lastPassed, setLastPassed] = useState<boolean>(false);
  const [autoAdvanceActive, setAutoAdvanceActive] = useState<boolean>(false);
  const [speakPulse, setSpeakPulse] = useState<boolean>(false);
  const [results, setResults] = useState<QuestionResult[]>([]);

  const textInputRef = useRef<HTMLInputElement | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const speakPulseTimerRef = useRef<number | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const nextQuestionRef = useRef<() => void>(() => {});

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    setAutoAdvanceActive(false);
  }, []);

  const triggerSpeakWithPulse = useCallback(
    (word: string) => {
      onSpeakText(word);
      setSpeakPulse(false);
      if (speakPulseTimerRef.current !== null) {
        window.clearTimeout(speakPulseTimerRef.current);
      }
      window.requestAnimationFrame(() => {
        setSpeakPulse(true);
        speakPulseTimerRef.current = window.setTimeout(() => {
          setSpeakPulse(false);
        }, 400);
      });
    },
    [onSpeakText],
  );

  const resolvePoolForScope = useCallback(
    (scope: ReviewGameScope): readonly VocabItem[] => {
      if (scope === 'due' && dueCards.length > 0) {
        return dueCards;
      }
      if (scope === 'learned' && learnedCards.length > 0) {
        return learnedCards;
      }
      return allVocab.slice(0, 40);
    },
    [dueCards, learnedCards, allVocab],
  );

  const resetQuestionState = useCallback(() => {
    clearAutoAdvance();
    setSelectedOptionId(null);
    setTextInput('');
    setTypingEval(null);
    setShowHint(false);
    setAnswered(false);
    setLastPassed(false);
  }, [clearAutoAdvance]);

  const startRound = useCallback(
    (
      poolOverride?: readonly VocabItem[],
      modeOverride?: ReviewGameMode,
      scopeOverride?: ReviewGameScope,
    ) => {
      const scopeToUse = scopeOverride ?? selectedScope;
      const targetPool =
        poolOverride && poolOverride.length > 0
          ? poolOverride
          : resolvePoolForScope(scopeToUse);
      const modeToUse = modeOverride ?? selectedMode;
      const built = buildReviewGameQuestions({
        pool: targetPool,
        allVocab,
        mode: modeToUse,
        count: Math.min(10, targetPool.length),
      });
      if (built.length === 0) {
        return;
      }
      setQuestions(built);
      setCurrentIdx(0);
      setResults([]);
      resetQuestionState();
      setPhase('playing');
    },
    [
      selectedScope,
      resolvePoolForScope,
      selectedMode,
      allVocab,
      resetQuestionState,
    ],
  );

  // Zero-config instant start when modal opens (no setup wall)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      const smartScope = pickSmartDefaultScope(
        dueCards.length,
        learnedCards.length,
      );
      setSelectedScope(smartScope);
      setSelectedMode('mixed');
      startRound(resolvePoolForScope(smartScope), 'mixed', smartScope);
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      clearAutoAdvance();
    }
  }, [
    isOpen,
    dueCards.length,
    learnedCards.length,
    resolvePoolForScope,
    startRound,
    clearAutoAdvance,
  ]);

  useEffect(() => {
    return () => {
      clearAutoAdvance();
      if (speakPulseTimerRef.current !== null) {
        window.clearTimeout(speakPulseTimerRef.current);
      }
    };
  }, [clearAutoAdvance]);

  const currentQuestion = questions[currentIdx];

  const handleNextQuestion = useCallback(() => {
    clearAutoAdvance();
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((prev) => prev + 1);
      resetQuestionState();
    } else {
      setPhase('summary');
    }
  }, [clearAutoAdvance, currentIdx, questions.length, resetQuestionState]);

  nextQuestionRef.current = handleNextQuestion;

  // Auto-speak on listening_choice questions and auto-focus inputs on text questions
  useEffect(() => {
    if (!isOpen || phase !== 'playing' || !currentQuestion) {
      return;
    }
    if (currentQuestion.type === 'listening_choice') {
      triggerSpeakWithPulse(currentQuestion.card.word);
    } else if (
      currentQuestion.type === 'cloze_fill' ||
      currentQuestion.type === 'missing_letters' ||
      currentQuestion.type === 'typing_recall'
    ) {
      window.requestAnimationFrame(() => {
        textInputRef.current?.focus();
      });
    }
  }, [isOpen, phase, currentQuestion, triggerSpeakWithPulse]);

  const recordOutcome = useCallback(
    (card: VocabItem, passed: boolean, questionType: ReviewGameMode) => {
      setAnswered(true);
      setLastPassed(passed);
      setResults((prev) => [...prev, { card, passed }]);
      if (onRecordResult) {
        onRecordResult(card, passed);
      }
      // Subtle audio reinforcement on non-listening modes
      if (questionType !== 'listening_choice') {
        onSpeakText(card.word);
      }
      // Auto-advance smoothly on correct answers; stay paused on misses so learner absorbs it
      if (passed) {
        clearAutoAdvance();
        setAutoAdvanceActive(true);
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          setAutoAdvanceActive(false);
          nextQuestionRef.current();
        }, AUTO_ADVANCE_MS);
      }
    },
    [onRecordResult, onSpeakText, clearAutoAdvance],
  );

  const handleChooseOption = useCallback(
    (opt: GameChoiceOption) => {
      if (answered || !currentQuestion) {
        return;
      }
      setSelectedOptionId(opt.id);
      recordOutcome(currentQuestion.card, opt.isCorrect, currentQuestion.type);
    },
    [answered, currentQuestion, recordOutcome],
  );

  const handleSubmitText = useCallback(
    (e?: React.FormEvent) => {
      if (e) {
        e.preventDefault();
      }
      if (answered || !currentQuestion) {
        return;
      }
      const trimmed = textInput.trim();
      if (!trimmed) {
        return;
      }
      const evalRes = evaluateGameTextAnswer(
        trimmed,
        currentQuestion.card.word,
      );
      setTypingEval(evalRes);
      recordOutcome(
        currentQuestion.card,
        evalRes.accepted,
        currentQuestion.type,
      );
    },
    [answered, currentQuestion, textInput, recordOutcome],
  );

  const handleRevealAnswer = useCallback(() => {
    if (answered || !currentQuestion) {
      return;
    }
    recordOutcome(currentQuestion.card, false, currentQuestion.type);
  }, [answered, currentQuestion, recordOutcome]);

  const handleSwitchMode = useCallback(
    (nextMode: ReviewGameMode) => {
      setSelectedMode(nextMode);
      startRound(resolvePoolForScope(selectedScope), nextMode, selectedScope);
    },
    [resolvePoolForScope, selectedScope, startRound],
  );

  const availableScopes = useMemo(() => {
    const scopes: ReviewGameScope[] = [];
    if (dueCards.length > 0) {
      scopes.push('due');
    }
    if (learnedCards.length > 0) {
      scopes.push('learned');
    }
    scopes.push('sample');
    return scopes;
  }, [dueCards.length, learnedCards.length]);

  const handleCycleScope = useCallback(() => {
    if (availableScopes.length <= 1) {
      return;
    }
    const idx = availableScopes.indexOf(selectedScope);
    const nextScope = availableScopes[(idx + 1) % availableScopes.length]!;
    setSelectedScope(nextScope);
    startRound(resolvePoolForScope(nextScope), selectedMode, nextScope);
  }, [
    availableScopes,
    selectedScope,
    resolvePoolForScope,
    selectedMode,
    startRound,
  ]);

  // Keyboard shortcuts: Escape closes, 1-4 picks option, Enter advances immediately after answer
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (phase !== 'playing' || !currentQuestion) {
        return;
      }

      if (answered && e.key === 'Enter') {
        e.preventDefault();
        handleNextQuestion();
        return;
      }

      if (
        !answered &&
        (currentQuestion.type === 'multiple_choice' ||
          currentQuestion.type === 'listening_choice') &&
        currentQuestion.options
      ) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < currentQuestion.options.length) {
          e.preventDefault();
          handleChooseOption(currentQuestion.options[idx]!);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isOpen,
    onClose,
    phase,
    currentQuestion,
    answered,
    handleNextQuestion,
    handleChooseOption,
  ]);

  if (!isOpen) {
    return null;
  }

  const correctCount = results.filter((r) => r.passed).length;
  const missedCards = results.filter((r) => !r.passed).map((r) => r.card);
  const progressRatio =
    questions.length > 0
      ? Math.min(1, (currentIdx + (answered ? 1 : 0)) / questions.length)
      : 0;

  const scopeBadgeText =
    selectedScope === 'due'
      ? `Thời điểm vàng (${dueCards.length})`
      : selectedScope === 'learned'
        ? `Từ đã thuộc (${learnedCards.length})`
        : 'Kho TOEIC (10 từ)';

  const pillSpring = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 460, damping: 34 };

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-scrim p-0 sm:items-center sm:p-4 sm:backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-games-title"
        data-testid="review-games-modal"
        className="animate-modal-panel max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-line bg-bg p-5 text-ink shadow-xl sm:rounded-2xl sm:p-6"
      >
        {/* Compact Header: Title + 1-Tap Scope Chip + Close */}
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-accent">
                <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ÔN TẬP CHỦ ĐỘNG</span>
              </span>
              <button
                type="button"
                data-testid="review-game-scope-chip"
                onClick={handleCycleScope}
                disabled={availableScopes.length <= 1}
                title={
                  availableScopes.length > 1
                    ? 'Chạm để đổi nguồn từ ôn tập'
                    : 'Nguồn từ tự động chọn'
                }
                className="inline-flex h-6 cursor-pointer items-center rounded-full border border-line bg-surface px-2.5 font-mono text-[11px] font-medium text-muted transition-colors hover:border-accent hover:text-ink disabled:cursor-default disabled:hover:border-line disabled:hover:text-muted"
              >
                {scopeBadgeText}
              </button>
            </div>
            <h2
              id="review-games-title"
              className="mt-1 text-base font-bold tracking-tight text-ink sm:text-lg"
            >
              Ôn từ đã thuộc
            </h2>
          </div>

          <button
            type="button"
            aria-label="Đóng trò chơi ôn tập"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 1-Tap Mode Switcher Strip (wraps cleanly, zero horizontal clipping) */}
        <div
          role="group"
          aria-label="Chọn nhanh dạng bài tập"
          className="mt-3 flex flex-wrap items-center gap-1.5"
        >
          {MODE_ORDER.map((mode) => {
            const Icon = getModeIcon(mode);
            const active = selectedMode === mode;
            return (
              <button
                key={mode}
                type="button"
                data-testid={`game-mode-${mode}`}
                aria-pressed={active}
                onClick={() => handleSwitchMode(mode)}
                className={`relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? 'border-accent text-accent-ink'
                    : 'border-line bg-surface text-muted hover:border-accent/60 hover:text-ink'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="review-game-mode-pill"
                    transition={pillSpring}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[11px] bg-accent shadow-sm"
                  />
                ) : null}
                <Icon
                  className="relative z-10 h-3.5 w-3.5"
                  aria-hidden="true"
                />
                <span className="relative z-10">{MODE_SHORT_LABEL[mode]}</span>
              </button>
            );
          })}
        </div>

        {/* PHASE 1: INSTANT PLAYING */}
        {phase === 'playing' && currentQuestion ? (
          <div className="mt-3.5 space-y-4">
            {/* Progress & Meta Strip (GPU scaleX, zero width reflow) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 font-mono font-semibold text-accent">
                  <span className="shrink-0">
                    {GAME_MODE_META[currentQuestion.type].label}
                  </span>
                  <span className="shrink-0 text-muted">·</span>
                  <span className="min-w-0 truncate text-muted">
                    {currentQuestion.card.topic}
                  </span>
                </span>
                <span className="shrink-0 font-mono font-semibold tabular-nums text-ink">
                  {currentIdx + 1} / {questions.length} · Đúng {correctCount}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/60">
                <motion.div
                  className="h-full w-full origin-left bg-accent"
                  initial={false}
                  animate={{ scaleX: progressRatio }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 320, damping: 32 }
                  }
                />
              </div>
            </div>

            {/* QUESTION SURFACE with directional exit-faster-than-enter transition */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={currentQuestion.id}
                data-testid="review-game-question"
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 18 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0, transition: { duration: 0.01 } }
                    : {
                        opacity: 0,
                        x: -16,
                        transition: { duration: 0.11, ease: 'easeIn' },
                      }
                }
                transition={{
                  duration: 0.18,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="surface-card space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"
              >
                {/* MODE A: MULTIPLE CHOICE */}
                {currentQuestion.type === 'multiple_choice' &&
                currentQuestion.options ? (
                  <>
                    <div className="space-y-1.5 text-center">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
                        {currentQuestion.choiceDirection === 'en_to_vi'
                          ? 'Chọn nghĩa tiếng Việt đúng'
                          : 'Chọn từ tiếng Anh tương ứng'}
                      </p>
                      {currentQuestion.choiceDirection === 'en_to_vi' ? (
                        <>
                          <p className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                            {currentQuestion.card.word}
                          </p>
                          <p className="font-ipa text-sm text-muted">
                            <span className="italic">
                              ({currentQuestion.card.pos})
                            </span>{' '}
                            {currentQuestion.card.ipa}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-xl font-bold leading-snug text-ink sm:text-2xl">
                            {currentQuestion.card.meaning_vi}
                          </p>
                          {currentQuestion.card.meaning_en ? (
                            <p className="mx-auto max-w-md text-xs text-muted">
                              {currentQuestion.card.meaning_en}
                            </p>
                          ) : null}
                        </>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                      {currentQuestion.options.map((opt, idx) => {
                        const isPicked = selectedOptionId === opt.id;
                        let stateClass =
                          'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt';
                        if (answered) {
                          if (opt.isCorrect) {
                            stateClass =
                              'animate-choice-pop border-success bg-success-bg text-success font-semibold';
                          } else if (isPicked) {
                            stateClass =
                              'animate-gentle-shake border-danger bg-danger-bg text-danger';
                          } else {
                            stateClass =
                              'border-line bg-bg/60 text-muted opacity-55';
                          }
                        }
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={answered}
                            data-testid={`game-option-${idx}`}
                            onClick={() => handleChooseOption(opt)}
                            className={`flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors disabled:cursor-default ${stateClass}`}
                          >
                            <kbd className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line bg-surface font-mono text-[11px] text-muted">
                              {idx + 1}
                            </kbd>
                            <span className="min-w-0 flex-1">
                              <span className="block leading-snug">
                                {opt.label}
                              </span>
                              {opt.sublabel ? (
                                <span className="font-ipa block text-[11px] text-muted">
                                  {opt.sublabel}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : null}

                {/* MODE B: LISTENING CHOICE */}
                {currentQuestion.type === 'listening_choice' &&
                currentQuestion.options ? (
                  <>
                    <div className="flex flex-col items-center gap-3 text-center">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
                        Nghe phát âm và chọn đúng từ vựng
                      </p>
                      <button
                        type="button"
                        data-testid="game-listen-btn"
                        onClick={() =>
                          triggerSpeakWithPulse(currentQuestion.card.word)
                        }
                        className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-2xl border border-accent bg-accent px-6 text-sm font-semibold text-accent-ink shadow-sm hover:bg-accent-mid"
                      >
                        <Volume2
                          className={`h-5 w-5 ${speakPulse ? 'animate-speak-wave' : ''}`}
                          aria-hidden="true"
                        />
                        <span>Nghe lại phát âm</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                      {currentQuestion.options.map((opt, idx) => {
                        const isPicked = selectedOptionId === opt.id;
                        let stateClass =
                          'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt';
                        if (answered) {
                          if (opt.isCorrect) {
                            stateClass =
                              'animate-choice-pop border-success bg-success-bg text-success font-semibold';
                          } else if (isPicked) {
                            stateClass =
                              'animate-gentle-shake border-danger bg-danger-bg text-danger';
                          } else {
                            stateClass =
                              'border-line bg-bg/60 text-muted opacity-55';
                          }
                        }
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={answered}
                            data-testid={`game-option-${idx}`}
                            onClick={() => handleChooseOption(opt)}
                            className={`flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors disabled:cursor-default ${stateClass}`}
                          >
                            <kbd className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line bg-surface font-mono text-[11px] text-muted">
                              {idx + 1}
                            </kbd>
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">
                                {opt.label}
                              </span>
                              {answered && opt.sublabel ? (
                                <span className="block text-[11px] opacity-85">
                                  {opt.sublabel}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : null}

                {/* MODE C: CLOZE FILL IN CONTEXT */}
                {currentQuestion.type === 'cloze_fill' ? (
                  <div className="space-y-4 text-center">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
                      Điền từ còn thiếu vào câu ngữ cảnh TOEIC
                    </p>
                    <p className="mx-auto max-w-lg text-base font-medium leading-relaxed text-ink sm:text-lg">
                      {currentQuestion.clozeSentence}
                    </p>
                    <p className="text-sm font-semibold text-accent">
                      Nghĩa: {currentQuestion.card.meaning_vi} (
                      {currentQuestion.card.pos})
                    </p>
                    {showHint && currentQuestion.firstLetterHint ? (
                      <p className="animate-soft-reveal font-mono text-xs text-muted">
                        Gợi ý: {currentQuestion.firstLetterHint}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* MODE D: MISSING LETTERS */}
                {currentQuestion.type === 'missing_letters' &&
                currentQuestion.letterSlots ? (
                  <div className="space-y-4 text-center">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
                      Điền các chữ cái còn thiếu để hoàn thiện từ
                    </p>

                    {/* Live-filled visual letter tiles with tactile pop */}
                    <div
                      data-testid="missing-letters-display"
                      className="flex flex-wrap items-center justify-center gap-1.5 py-1"
                    >
                      {currentQuestion.letterSlots.map((slot, idx) => {
                        if (!slot.isLetter) {
                          return (
                            <span
                              key={idx}
                              className="inline-flex h-10 min-w-[14px] items-center justify-center font-mono text-lg font-bold text-muted"
                            >
                              {slot.char}
                            </span>
                          );
                        }
                        const typedChar = textInput[idx];
                        const displayChar = answered
                          ? slot.char
                          : slot.masked
                            ? typedChar || '_'
                            : slot.char;

                        return (
                          <span
                            key={`${idx}-${displayChar}`}
                            className={`inline-flex h-10 w-8 items-center justify-center rounded-lg border font-mono text-lg font-bold transition-colors duration-150 ${
                              slot.masked
                                ? answered
                                  ? lastPassed
                                    ? 'animate-tile-pop border-success bg-success-bg text-success'
                                    : 'border-danger bg-danger-bg text-danger'
                                  : typedChar
                                    ? 'animate-tile-pop border-accent bg-surface-alt text-ink'
                                    : 'border-dashed border-border-ui bg-bg text-muted'
                                : 'border-line bg-bg/70 text-ink'
                            }`}
                          >
                            {displayChar}
                          </span>
                        );
                      })}
                    </div>

                    <p className="text-sm font-semibold text-ink">
                      {currentQuestion.card.meaning_vi}
                    </p>
                    <p className="font-ipa text-xs text-muted">
                      <span className="italic">
                        ({currentQuestion.card.pos})
                      </span>{' '}
                      {currentQuestion.card.ipa}
                    </p>
                  </div>
                ) : null}

                {/* MODE E: ACTIVE TYPING RECALL */}
                {currentQuestion.type === 'typing_recall' ? (
                  <div className="space-y-3 text-center">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
                      Gõ từ tiếng Anh từ trí nhớ
                    </p>
                    <p className="text-2xl font-bold leading-snug text-ink sm:text-3xl">
                      {currentQuestion.card.meaning_vi}
                    </p>
                    {currentQuestion.card.meaning_en ? (
                      <p className="mx-auto max-w-lg text-xs leading-relaxed text-muted sm:text-sm">
                        Cambridge: {currentQuestion.card.meaning_en}
                      </p>
                    ) : null}
                    <p className="font-ipa text-xs text-muted">
                      Loại từ:{' '}
                      <span className="italic">
                        ({currentQuestion.card.pos})
                      </span>
                      {showHint ? ` · ${currentQuestion.card.ipa}` : ''}
                    </p>
                    {showHint && currentQuestion.firstLetterHint ? (
                      <p className="animate-soft-reveal font-mono text-xs text-accent">
                        Gợi ý: {currentQuestion.firstLetterHint}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* TEXT INPUT FORM (for Cloze / Missing Letters / Active Typing) */}
                {currentQuestion.type === 'cloze_fill' ||
                currentQuestion.type === 'missing_letters' ||
                currentQuestion.type === 'typing_recall' ? (
                  <form
                    onSubmit={handleSubmitText}
                    className="mx-auto flex max-w-md flex-col gap-2.5 pt-1"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        ref={textInputRef}
                        type="text"
                        disabled={answered}
                        aria-label="Nhập đáp án tiếng Anh"
                        data-testid="game-text-input"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="Gõ từ tiếng Anh đầy đủ..."
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        className="h-11 min-w-0 flex-1 rounded-xl border border-border-ui bg-bg px-3.5 text-center font-mono text-base text-ink placeholder:text-muted focus:border-accent disabled:opacity-60"
                      />
                      {!answered ? (
                        <button
                          type="submit"
                          data-testid="game-submit-text-btn"
                          className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-accent bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-mid"
                        >
                          Kiểm tra
                        </button>
                      ) : null}
                    </div>

                    {!answered ? (
                      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setShowHint(true)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-muted hover:bg-surface-alt hover:text-ink"
                        >
                          <HelpCircle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Gợi ý</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerSpeakWithPulse(currentQuestion.card.word)
                          }
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-muted hover:bg-surface-alt hover:text-ink"
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Nghe phát âm</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleRevealAnswer}
                          className="inline-flex h-8 cursor-pointer items-center rounded-lg px-2.5 text-muted hover:bg-danger-bg hover:text-danger"
                        >
                          Xem đáp án
                        </button>
                      </div>
                    ) : null}
                  </form>
                ) : null}

                {/* ANSWER FEEDBACK BANNER (with GPU auto-advance bar on correct answers) */}
                {answered ? (
                  <div
                    data-testid="game-answer-feedback"
                    className={`relative overflow-hidden rounded-xl border p-4 text-left text-xs ${
                      lastPassed
                        ? 'animate-soft-reveal border-success/40 bg-success-bg text-ink'
                        : 'animate-gentle-shake border-danger/40 bg-danger-bg text-ink'
                    }`}
                  >
                    {autoAdvanceActive ? (
                      <div
                        aria-hidden="true"
                        data-testid="auto-advance-bar"
                        className="animate-countdown-shrink absolute inset-x-0 top-0 h-1 bg-success/75"
                      />
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`font-semibold ${
                          lastPassed ? 'text-success' : 'text-danger'
                        }`}
                      >
                        {lastPassed
                          ? typingEval?.hasTypoWarning
                            ? 'Gần đúng (chấp nhận sai 1 ký tự)'
                            : autoAdvanceActive
                              ? 'Chính xác! Tự động qua câu...'
                              : 'Chính xác!'
                          : 'Chưa đúng — ghi nhớ lại nhé'}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          triggerSpeakWithPulse(currentQuestion.card.word)
                        }
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-line bg-bg/80 px-2.5 text-[11px] font-medium text-ink hover:border-accent"
                      >
                        <Volume2 className="h-3 w-3" aria-hidden="true" />
                        <span>Nghe</span>
                      </button>
                    </div>

                    <p className="mt-1.5 text-sm font-bold text-ink">
                      {currentQuestion.card.word}{' '}
                      <span className="font-ipa font-normal text-muted">
                        ({currentQuestion.card.pos}) {currentQuestion.card.ipa}
                      </span>{' '}
                      — {currentQuestion.card.meaning_vi}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {currentQuestion.card.example_en}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                      {autoAdvanceActive ? (
                        <button
                          type="button"
                          data-testid="pause-auto-advance-btn"
                          onClick={clearAutoAdvance}
                          className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-line bg-bg/85 px-3 text-xs font-medium text-muted hover:border-accent hover:text-ink"
                        >
                          <Pause className="h-3 w-3" aria-hidden="true" />
                          <span>Giữ lại xem</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        data-testid="game-next-btn"
                        onClick={handleNextQuestion}
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-accent bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-mid"
                      >
                        <span>
                          {currentIdx + 1 < questions.length
                            ? autoAdvanceActive
                              ? 'Tiếp ngay (Enter)'
                              : 'Câu tiếp theo (Enter)'
                            : 'Xem tổng kết (Enter)'}
                        </span>
                        <ArrowRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>
                ) : null}
              </motion.div>
            </AnimatePresence>
          </div>
        ) : null}

        {/* PHASE 2: SUMMARY */}
        {phase === 'summary' ? (
          <motion.div
            data-testid="review-game-summary"
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: 10, scale: 0.985 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 space-y-4"
          >
            <div className="surface-card rounded-2xl border border-line bg-surface p-6 text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-ink shadow-sm">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-6 w-6"
                  aria-hidden="true"
                >
                  <motion.path
                    d="M5 13l4 4L19 7"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={
                      prefersReducedMotion
                        ? { pathLength: 1 }
                        : { pathLength: 0 }
                    }
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>
              </div>
              <h3 className="mt-3 text-xl font-bold text-ink">
                Hoàn thành {correctCount} / {results.length} câu
              </h3>
              <p className="mt-1 text-xs text-muted">
                Độ chính xác:{' '}
                <span className="font-mono font-semibold text-ink">
                  {results.length > 0
                    ? Math.round((correctCount / results.length) * 100)
                    : 0}
                  %
                </span>
                {missedCards.length > 0
                  ? ` · ${missedCards.length} từ sai đã tự động xếp lịch ôn lại FSRS.`
                  : ' · Bạn đã nắm rất vững các từ vừa ôn!'}
              </p>
            </div>

            {missedCards.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-line bg-surface p-4">
                <p className="font-mono text-xs font-semibold uppercase tracking-wider text-danger">
                  Từ cần củng cố lại ({missedCards.length})
                </p>
                <ul className="divide-y divide-line/60 text-xs">
                  {missedCards.map((card) => (
                    <li
                      key={card.id}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <span className="min-w-0">
                        <strong className="text-ink">{card.word}</strong>{' '}
                        <span className="text-muted">— {card.meaning_vi}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerSpeakWithPulse(card.word)}
                        className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-line bg-bg px-2 text-[11px] text-ink hover:border-accent"
                      >
                        <Volume2 className="h-3 w-3" aria-hidden="true" />
                        <span>Nghe</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {missedCards.length > 0 ? (
                <button
                  type="button"
                  data-testid="retry-missed-btn"
                  onClick={() => startRound(missedCards, 'mixed')}
                  className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-danger/50 bg-danger-bg px-4 text-xs font-semibold text-danger hover:border-danger"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ôn ngay {missedCards.length} từ sai</span>
                </button>
              ) : null}

              <button
                type="button"
                data-testid="play-next-round-btn"
                onClick={() => startRound()}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent bg-accent px-5 text-xs font-semibold text-accent-ink hover:bg-accent-mid"
              >
                <span>Chơi lượt tiếp theo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        ) : null}
      </div>
    </div>
  );
}
