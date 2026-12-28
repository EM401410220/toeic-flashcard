import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Gamepad2,
  Headphones,
  HelpCircle,
  Keyboard,
  ListChecks,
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

const MODE_ORDER: readonly ReviewGameMode[] = [
  'mixed',
  'multiple_choice',
  'cloze_fill',
  'missing_letters',
  'typing_recall',
  'listening_choice',
];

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
  const defaultScope: ReviewGameScope =
    learnedCards.length > 0 ? 'learned' : 'sample';
  const [selectedMode, setSelectedMode] = useState<ReviewGameMode>('mixed');
  const [selectedScope, setSelectedScope] =
    useState<ReviewGameScope>(defaultScope);
  const [questions, setQuestions] = useState<ReviewGameQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [typingEval, setTypingEval] = useState<TypingEvaluation | null>(null);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [answered, setAnswered] = useState<boolean>(false);
  const [lastPassed, setLastPassed] = useState<boolean>(false);
  const [results, setResults] = useState<QuestionResult[]>([]);

  const textInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedScope(learnedCards.length > 0 ? 'learned' : 'sample');
      setPhase('setup');
      setQuestions([]);
      setCurrentIdx(0);
      setResults([]);
    }
  }, [isOpen, learnedCards.length]);

  const activePool = useMemo(() => {
    if (selectedScope === 'due' && dueCards.length > 0) {
      return dueCards;
    }
    if (selectedScope === 'learned' && learnedCards.length > 0) {
      return learnedCards;
    }
    return allVocab.slice(0, 40);
  }, [selectedScope, dueCards, learnedCards, allVocab]);

  const currentQuestion = questions[currentIdx];

  const resetQuestionState = useCallback(() => {
    setSelectedOptionId(null);
    setTextInput('');
    setTypingEval(null);
    setShowHint(false);
    setAnswered(false);
    setLastPassed(false);
  }, []);

  const startRound = useCallback(
    (poolOverride?: readonly VocabItem[], modeOverride?: ReviewGameMode) => {
      const targetPool =
        poolOverride && poolOverride.length > 0 ? poolOverride : activePool;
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
    [activePool, allVocab, selectedMode, resetQuestionState],
  );

  // Auto-speak on listening_choice questions and focus text inputs on text questions
  useEffect(() => {
    if (!isOpen || phase !== 'playing' || !currentQuestion) {
      return;
    }
    if (currentQuestion.type === 'listening_choice') {
      onSpeakText(currentQuestion.card.word);
    } else if (
      currentQuestion.type === 'cloze_fill' ||
      currentQuestion.type === 'missing_letters' ||
      currentQuestion.type === 'typing_recall'
    ) {
      window.requestAnimationFrame(() => {
        textInputRef.current?.focus();
      });
    }
  }, [isOpen, phase, currentQuestion, onSpeakText]);

  const recordOutcome = useCallback(
    (card: VocabItem, passed: boolean) => {
      setAnswered(true);
      setLastPassed(passed);
      setResults((prev) => [...prev, { card, passed }]);
      if (onRecordResult) {
        onRecordResult(card, passed);
      }
    },
    [onRecordResult],
  );

  const handleChooseOption = useCallback(
    (opt: GameChoiceOption) => {
      if (answered || !currentQuestion) {
        return;
      }
      setSelectedOptionId(opt.id);
      recordOutcome(currentQuestion.card, opt.isCorrect);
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
      recordOutcome(currentQuestion.card, evalRes.accepted);
    },
    [answered, currentQuestion, textInput, recordOutcome],
  );

  const handleRevealAnswer = useCallback(() => {
    if (answered || !currentQuestion) {
      return;
    }
    recordOutcome(currentQuestion.card, false);
  }, [answered, currentQuestion, recordOutcome]);

  const handleNextQuestion = useCallback(() => {
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((prev) => prev + 1);
      resetQuestionState();
    } else {
      setPhase('summary');
    }
  }, [currentIdx, questions.length, resetQuestionState]);

  // Keyboard shortcuts: Escape closes, 1-4 picks option, Enter advances after answer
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
  const progressPct =
    questions.length > 0
      ? Math.round(((currentIdx + (answered ? 1 : 0)) / questions.length) * 100)
      : 0;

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
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-accent">
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>LUYỆN TẬP CHỦ ĐỘNG · ACTIVE RECALL GAMES</span>
            </div>
            <h2
              id="review-games-title"
              className="mt-1 text-base font-bold tracking-tight text-ink sm:text-lg"
            >
              Ôn từ đã thuộc qua bài tập tương tác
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

        {/* PHASE 1: SETUP */}
        {phase === 'setup' ? (
          <div className="mt-5 space-y-5">
            {/* Word Pool Selector */}
            <div className="space-y-2">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
                Nguồn từ ôn tập
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  data-testid="scope-learned-btn"
                  disabled={learnedCards.length === 0}
                  onClick={() => setSelectedScope('learned')}
                  className={`flex min-h-[44px] cursor-pointer flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    selectedScope === 'learned'
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                  }`}
                >
                  <span className="font-semibold">Từ đã thuộc</span>
                  <span className="font-mono text-[11px] opacity-85">
                    {learnedCards.length} từ trong sổ tay
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="scope-due-btn"
                  disabled={dueCards.length === 0}
                  onClick={() => setSelectedScope('due')}
                  className={`flex min-h-[44px] cursor-pointer flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    selectedScope === 'due'
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                  }`}
                >
                  <span className="font-semibold">Thời điểm vàng</span>
                  <span className="font-mono text-[11px] opacity-85">
                    {dueCards.length} từ đang đến hạn
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="scope-sample-btn"
                  onClick={() => setSelectedScope('sample')}
                  className={`flex min-h-[44px] cursor-pointer flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left text-xs transition-colors ${
                    selectedScope === 'sample'
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-surface text-ink hover:border-accent hover:bg-surface-alt'
                  }`}
                >
                  <span className="font-semibold">Luyện thử kho TOEIC</span>
                  <span className="font-mono text-[11px] opacity-85">
                    10 từ ngẫu nhiên
                  </span>
                </button>
              </div>
              {learnedCards.length === 0 ? (
                <p className="text-[11px] text-muted">
                  Bạn chưa đánh dấu thuộc từ nào nên hệ thống tự chọn sẵn chế độ
                  Luyện thử kho TOEIC.
                </p>
              ) : null}
            </div>

            {/* Game Mode Picker */}
            <div className="space-y-2">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
                Chọn dạng bài tập
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MODE_ORDER.map((mode) => {
                  const meta = GAME_MODE_META[mode];
                  const Icon = getModeIcon(mode);
                  const active = selectedMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`game-mode-${mode}`}
                      aria-pressed={active}
                      onClick={() => setSelectedMode(mode)}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-accent bg-surface-alt/90 text-ink shadow-sm'
                          : 'border-line bg-surface text-ink hover:border-accent/60 hover:bg-surface-alt/50'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          active
                            ? 'bg-accent text-accent-ink'
                            : 'bg-bg text-accent'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-ink">
                          {meta.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                          {meta.shortDesc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Start CTA */}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-border-ui bg-surface px-4 text-xs font-medium text-ink hover:border-accent"
              >
                Đóng
              </button>
              <button
                type="button"
                data-testid="start-review-game-btn"
                onClick={() => startRound()}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-accent bg-accent px-5 text-sm font-semibold text-accent-ink hover:bg-accent-mid"
              >
                <span>Bắt đầu ({Math.min(10, activePool.length)} câu hỏi)</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* PHASE 2: PLAYING */}
        {phase === 'playing' && currentQuestion ? (
          <div className="mt-4 space-y-5">
            {/* Progress & Meta Strip */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-accent">
                  <span>{GAME_MODE_META[currentQuestion.type].label}</span>
                  <span className="text-muted">·</span>
                  <span className="text-muted">
                    {currentQuestion.card.topic}
                  </span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {currentIdx + 1} / {questions.length} · Đúng {correctCount}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/60">
                <div
                  className="h-full bg-accent transition-[width] duration-200 ease-out"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* QUESTION SURFACE */}
            <div
              key={currentQuestion.id}
              data-testid="review-game-question"
              className="animate-soft-reveal surface-card space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"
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

                  <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2">
                    {currentQuestion.options.map((opt, idx) => {
                      const isPicked = selectedOptionId === opt.id;
                      let stateClass =
                        'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt';
                      if (answered) {
                        if (opt.isCorrect) {
                          stateClass =
                            'border-success bg-success-bg text-success font-semibold';
                        } else if (isPicked) {
                          stateClass = 'border-danger bg-danger-bg text-danger';
                        } else {
                          stateClass =
                            'border-line bg-bg/60 text-muted opacity-60';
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
                      onClick={() => onSpeakText(currentQuestion.card.word)}
                      className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-2xl border border-accent bg-accent px-6 text-sm font-semibold text-accent-ink shadow-sm hover:bg-accent-mid"
                    >
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                      <span>Nghe lại phát âm</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2">
                    {currentQuestion.options.map((opt, idx) => {
                      const isPicked = selectedOptionId === opt.id;
                      let stateClass =
                        'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt';
                      if (answered) {
                        if (opt.isCorrect) {
                          stateClass =
                            'border-success bg-success-bg text-success font-semibold';
                        } else if (isPicked) {
                          stateClass = 'border-danger bg-danger-bg text-danger';
                        } else {
                          stateClass =
                            'border-line bg-bg/60 text-muted opacity-60';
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

                  {/* Live-filled visual letter tiles */}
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
                          key={idx}
                          className={`inline-flex h-10 w-8 items-center justify-center rounded-lg border font-mono text-lg font-bold ${
                            slot.masked
                              ? answered
                                ? lastPassed
                                  ? 'border-success bg-success-bg text-success'
                                  : 'border-danger bg-danger-bg text-danger'
                                : typedChar
                                  ? 'border-accent bg-surface-alt text-ink'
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
                    <span className="italic">({currentQuestion.card.pos})</span>{' '}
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
                    <span className="italic">({currentQuestion.card.pos})</span>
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
                  className="mx-auto flex max-w-md flex-col gap-2.5 pt-2"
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
                        onClick={() => onSpeakText(currentQuestion.card.word)}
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

              {/* ANSWER FEEDBACK BANNER */}
              {answered ? (
                <div
                  data-testid="game-answer-feedback"
                  className={`rounded-xl border p-4 text-left text-xs ${
                    lastPassed
                      ? 'animate-soft-reveal border-success/40 bg-success-bg text-ink'
                      : 'animate-gentle-shake border-danger/40 bg-danger-bg text-ink'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold ${
                          lastPassed ? 'text-success' : 'text-danger'
                        }`}
                      >
                        {lastPassed
                          ? typingEval?.hasTypoWarning
                            ? 'Gần đúng (chấp nhận sai 1 ký tự)'
                            : 'Chính xác!'
                          : 'Chưa đúng — ghi nhớ lại nhé'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSpeakText(currentQuestion.card.word)}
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

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      data-testid="game-next-btn"
                      onClick={handleNextQuestion}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-accent bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-mid"
                    >
                      <span>
                        {currentIdx + 1 < questions.length
                          ? 'Câu tiếp theo (Enter)'
                          : 'Xem tổng kết (Enter)'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* PHASE 3: SUMMARY */}
        {phase === 'summary' ? (
          <div
            data-testid="review-game-summary"
            className="animate-soft-reveal mt-5 space-y-5"
          >
            <div className="surface-card rounded-2xl border border-line bg-surface p-6 text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-ink">
                <Check className="h-6 w-6" aria-hidden="true" />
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
                  ? ` · ${missedCards.length} từ sai đã được đẩy về hàng đợi ôn tập FSRS.`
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
                        onClick={() => onSpeakText(card.word)}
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
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-surface px-4 text-xs font-medium text-ink hover:border-accent"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đổi dạng bài</span>
              </button>

              {missedCards.length > 0 ? (
                <button
                  type="button"
                  data-testid="retry-missed-btn"
                  onClick={() => startRound(missedCards, 'mixed')}
                  className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-danger/50 bg-danger-bg px-4 text-xs font-semibold text-danger hover:border-danger"
                >
                  <span>Ôn lại {missedCards.length} từ sai</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => startRound()}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent bg-accent px-5 text-xs font-semibold text-accent-ink hover:bg-accent-mid"
              >
                <span>Chơi lượt mới</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
