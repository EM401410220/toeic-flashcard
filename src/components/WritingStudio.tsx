import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  KeyRound,
  PenLine,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  WRITING_DIFFICULTY_META,
  countEnglishWords,
  evaluateWriting,
  generateWritingPrompt,
  loadWritingGeminiKey,
  loadWritingHistory,
  pickDefaultWritingDifficulty,
  saveWritingGeminiKey,
  saveWritingHistoryEntry,
  type EvaluateWritingOptions,
} from '../lib/writing/writingEngine';
import type {
  VocabItem,
  WritingDifficulty,
  WritingEvaluation,
  WritingHistoryEntry,
  WritingIssueCategory,
  WritingPrompt,
} from '../types/vocab';
import { containsTargetWord } from '../utils/textMatch';

export interface WritingStudioProps {
  learnedCards: readonly VocabItem[];
  allVocab: readonly VocabItem[];
  onSpeakText: (text: string) => void;
  onReinforceWords?: (cards: readonly VocabItem[]) => void;
  evaluateOptions?: EvaluateWritingOptions;
}

const DIFFICULTY_ORDER: readonly WritingDifficulty[] = [
  'basic',
  'intermediate',
  'advanced',
];

const CATEGORY_LABEL: Record<WritingIssueCategory, string> = {
  grammar: 'Ngữ pháp',
  vocabulary: 'Từ vựng',
  spelling: 'Chính tả',
  structure: 'Bố cục',
  style: 'Văn phong',
};

const BAND_STYLE: Record<'A' | 'B' | 'C' | 'D', string> = {
  A: 'border-success/45 bg-success-bg text-success',
  B: 'border-accent/45 bg-surface-alt text-accent',
  C: 'border-warn/45 bg-warn-bg text-warn',
  D: 'border-danger/45 bg-danger-bg text-danger',
};

export function WritingStudio({
  learnedCards,
  allVocab,
  onSpeakText,
  onReinforceWords,
  evaluateOptions,
}: WritingStudioProps) {
  const prefersReducedMotion = useReducedMotion();

  const [difficulty, setDifficulty] = useState<WritingDifficulty>(() =>
    pickDefaultWritingDifficulty(learnedCards),
  );
  const [prompt, setPrompt] = useState<WritingPrompt>(() =>
    generateWritingPrompt({
      difficulty: pickDefaultWritingDifficulty(learnedCards),
      learnedCards,
      allVocab,
    }),
  );
  const [draft, setDraft] = useState<string>('');
  const [activeHintCardId, setActiveHintCardId] = useState<string | null>(null);
  const [isGrading, setIsGrading] = useState<boolean>(false);
  const [evaluation, setEvaluation] = useState<WritingEvaluation | null>(null);
  const [reinforcedNotice, setReinforcedNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<WritingHistoryEntry[]>(() =>
    loadWritingHistory(),
  );
  const [showAdvancedAi, setShowAdvancedAi] = useState<boolean>(false);
  const [geminiKey, setGeminiKey] = useState<string>(() =>
    loadWritingGeminiKey(),
  );
  const [keySavedFlash, setKeySavedFlash] = useState<boolean>(false);

  const pillSpring = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 440, damping: 34 };

  const startFreshPrompt = useCallback(
    (nextDifficulty: WritingDifficulty, excludePrevIds?: readonly string[]) => {
      const next = generateWritingPrompt({
        difficulty: nextDifficulty,
        learnedCards,
        allVocab,
        excludeWordIds: excludePrevIds,
      });
      setDifficulty(nextDifficulty);
      setPrompt(next);
      setDraft('');
      setEvaluation(null);
      setReinforcedNotice(null);
      setActiveHintCardId(null);
    },
    [learnedCards, allVocab],
  );

  // Live target-word coverage & word count while typing
  const liveWordCount = useMemo(() => countEnglishWords(draft), [draft]);
  const liveUsageMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const card of prompt.targetCards) {
      map.set(card.id, containsTargetWord(draft, card.word));
    }
    return map;
  }, [draft, prompt.targetCards]);

  const liveUsedCount = useMemo(() => {
    let count = 0;
    for (const used of liveUsageMap.values()) {
      if (used) {
        count += 1;
      }
    }
    return count;
  }, [liveUsageMap]);

  const activeHintCard = useMemo(
    () => prompt.targetCards.find((c) => c.id === activeHintCardId) ?? null,
    [prompt.targetCards, activeHintCardId],
  );

  const lengthProgressRatio = Math.min(
    1,
    liveWordCount / Math.max(1, prompt.minWords),
  );
  const isLengthOptimal =
    liveWordCount >= prompt.minWords && liveWordCount <= prompt.maxWords + 25;

  const handleGrade = useCallback(async () => {
    if (!draft.trim() || isGrading) {
      return;
    }
    setIsGrading(true);
    setReinforcedNotice(null);

    const res = await evaluateWriting(draft, prompt, {
      useLanguageTool: true,
      geminiApiKey: geminiKey.trim() || undefined,
      ...evaluateOptions,
    });

    setEvaluation(res);
    setIsGrading(false);

    const usedCards = res.wordUsage.filter((w) => w.used).map((w) => w.card);
    const entry: WritingHistoryEntry = {
      id: `wh-${Date.now()}`,
      createdAt: Date.now(),
      difficulty: prompt.difficulty,
      topic: prompt.topic,
      score: res.score,
      band: res.band,
      wordCount: res.wordCount,
      targetWords: prompt.targetCards.map((c) => c.word),
      usedWords: usedCards.map((c) => c.word),
      textSnippet: draft.trim().slice(0, 120),
    };
    setHistory(saveWritingHistoryEntry(entry));

    if (res.score >= 70 && usedCards.length > 0 && onReinforceWords) {
      const learnedIds = new Set(learnedCards.map((c) => c.id));
      const eligible = usedCards.filter((c) => learnedIds.has(c.id));
      if (eligible.length > 0) {
        onReinforceWords(eligible);
        setReinforcedNotice(
          `Đã tự động củng cố FSRS (+Good) cho ${eligible.length} từ bạn vận dụng đúng trong bài.`,
        );
      }
    }
  }, [
    draft,
    isGrading,
    prompt,
    geminiKey,
    evaluateOptions,
    onReinforceWords,
    learnedCards,
  ]);

  // If Dexie hydrates learned cards asynchronously while fallback prompt is still empty, swap cleanly
  useEffect(() => {
    if (
      prompt.usedFallbackPool &&
      learnedCards.length > 0 &&
      draft.trim().length === 0 &&
      evaluation === null
    ) {
      const nextDiff = pickDefaultWritingDifficulty(learnedCards);
      setDifficulty(nextDiff);
      setPrompt(
        generateWritingPrompt({
          difficulty: nextDiff,
          learnedCards,
          allVocab,
        }),
      );
    }
  }, [prompt.usedFallbackPool, learnedCards, allVocab, draft, evaluation]);

  // Clear saved-key notice cleanly
  useEffect(() => {
    if (!keySavedFlash) {
      return;
    }
    const timer = window.setTimeout(() => setKeySavedFlash(false), 2400);
    return () => window.clearTimeout(timer);
  }, [keySavedFlash]);

  const meta = WRITING_DIFFICULTY_META[difficulty];

  const engineBadge =
    evaluation?.engineUsed === 'gemini'
      ? 'Chấm sâu Gemini AI'
      : evaluation?.engineUsed === 'languagetool'
        ? 'TOEIC Engine + LanguageTool'
        : 'Chấm chuẩn TOEIC ngoại tuyến';

  return (
    <section
      aria-label="Luyện viết TOEIC theo từ đã học"
      data-testid="writing-studio"
      className="w-full space-y-5"
    >
      {/* Top Bar: Title + 1-Tap Difficulty Switcher */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
            <h1 className="text-lg font-bold tracking-tight text-ink sm:text-xl">
              Luyện viết TOEIC
            </h1>
            <span className="inline-flex items-center rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted">
              {prompt.usedFallbackPool
                ? 'Kho TOEIC mẫu'
                : `${learnedCards.length} từ đã học`}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Viết theo từ bạn đã học — tự chấm điểm, chỉ lỗi và gợi ý cách sửa
            ngay lập tức.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <div
            role="group"
            aria-label="Chọn mức độ bài viết"
            className="inline-flex h-10 items-center gap-0.5 rounded-xl border border-line bg-surface p-1 text-xs"
          >
            {DIFFICULTY_ORDER.map((lvl) => {
              const active = difficulty === lvl;
              const info = WRITING_DIFFICULTY_META[lvl];
              return (
                <button
                  key={lvl}
                  type="button"
                  data-testid={`writing-level-${lvl}`}
                  aria-pressed={active}
                  onClick={() => startFreshPrompt(lvl)}
                  className={`relative inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 ${
                    active
                      ? 'text-accent-ink'
                      : 'text-muted hover:bg-surface-alt/60 hover:text-ink'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="writing-difficulty-pill"
                      transition={pillSpring}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-accent shadow-sm"
                    />
                  ) : null}
                  <span className="relative z-10 whitespace-nowrap">
                    {info.label}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="writing-new-prompt-btn"
            onClick={() =>
              startFreshPrompt(
                difficulty,
                prompt.targetCards.map((c) => c.id),
              )
            }
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Đổi đề</span>
          </button>
        </div>
      </div>

      {/* Prompt + Live Target Word Chips Card */}
      <div
        data-testid="writing-prompt-card"
        className="surface-card space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              <span>
                {meta.taskName} · {meta.toeicBand}
              </span>
              <span className="text-muted">·</span>
              <span className="text-muted">{prompt.topic}</span>
            </div>
            <h2 className="text-base font-bold text-ink sm:text-lg">
              {prompt.titleVi}
            </h2>
          </div>

          <span className="shrink-0 rounded-lg border border-line bg-bg px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-muted">
            Mục tiêu: {prompt.minWords}–{prompt.maxWords} từ
          </span>
        </div>

        <p className="text-xs leading-relaxed text-muted sm:text-sm">
          {prompt.instructionVi}
        </p>

        {/* Live Target Vocabulary Chips */}
        <div className="space-y-2 border-t border-line/70 pt-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
              Từ mục tiêu cần dùng ({liveUsedCount}/{prompt.targetCards.length})
            </span>
            <span className="text-[11px] text-muted">
              Chạm từ để xem gợi ý &amp; nghe phát âm
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {prompt.targetCards.map((card) => {
              const used = Boolean(liveUsageMap.get(card.id));
              const selectedHint = activeHintCardId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`writing-target-word-${card.word}`}
                  data-used={used ? 'true' : 'false'}
                  onClick={() =>
                    setActiveHintCardId((prev) =>
                      prev === card.id ? null : card.id,
                    )
                  }
                  className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition-colors duration-150 ${
                    used
                      ? 'animate-choice-pop border-success/55 bg-success-bg text-success'
                      : selectedHint
                        ? 'border-accent bg-surface-alt text-ink'
                        : 'border-border-ui/80 bg-bg text-ink hover:border-accent hover:bg-surface-alt/60'
                  }`}
                >
                  {used ? (
                    <Check
                      className="h-3.5 w-3.5 shrink-0"
                      strokeWidth={2.25}
                      aria-hidden="true"
                    />
                  ) : (
                    <PenLine
                      className="h-3 w-3 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-semibold">{card.word}</span>
                  <span className="text-[11px] opacity-80">
                    ({card.pos}) · {card.meaning_vi}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Inline Micro-Hint Drawer for tapped vocabulary chip */}
          <AnimatePresence initial={false}>
            {activeHintCard ? (
              <motion.div
                key={activeHintCard.id}
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -4 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-xl border border-line bg-bg px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-ink">{activeHintCard.word}</strong>{' '}
                    <span className="font-ipa text-muted">
                      ({activeHintCard.pos}) {activeHintCard.ipa}
                    </span>
                    {activeHintCard.collocations[0] ? (
                      <span className="ml-2 rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-accent">
                        {activeHintCard.collocations[0]}
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeakText(activeHintCard.word)}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[11px] font-medium text-ink hover:border-accent"
                  >
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                    <span>Nghe</span>
                  </button>
                </div>
                {activeHintCard.meaning_en ? (
                  <p className="mt-1 text-[11px] text-muted">
                    Cambridge: {activeHintCard.meaning_en}
                  </p>
                ) : null}
                <p className="mt-1 italic text-ink/90">
                  VD: &ldquo;{activeHintCard.example_en}&rdquo;
                </p>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Writing Textarea + Word Length Meter */}
        <div className="space-y-2.5 pt-1">
          <label htmlFor="writing-draft-textarea" className="sr-only">
            Nội dung bài viết tiếng Anh của bạn
          </label>
          <textarea
            id="writing-draft-textarea"
            data-testid="writing-textarea"
            rows={
              difficulty === 'basic' ? 4 : difficulty === 'intermediate' ? 6 : 8
            }
            placeholder={
              difficulty === 'intermediate'
                ? `Dear Team,\n\nViết email dùng các từ: ${prompt.targetCards.map((c) => c.word).join(', ')}...\n\nBest regards,`
                : `Viết tiếng Anh lồng ghép các từ: ${prompt.targetCards.map((c) => c.word).join(', ')}...`
            }
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleGrade();
              }
            }}
            className="w-full rounded-xl border border-border-ui bg-bg p-4 text-base leading-relaxed text-ink placeholder:text-muted/80 focus:border-accent"
          />

          {/* Length Meter Bar (GPU scaleX) */}
          <div className="space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/60">
              <div
                className={`h-full w-full origin-left transition-transform duration-200 ease-out ${
                  isLengthOptimal ? 'bg-success' : 'bg-accent'
                }`}
                style={{ transform: `scaleX(${lengthProgressRatio})` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                data-testid="writing-word-count"
                className="font-mono tabular-nums text-muted"
              >
                <strong className="text-ink">{liveWordCount}</strong> /{' '}
                {prompt.minWords}–{prompt.maxWords} từ · Đã dùng{' '}
                <strong className="text-ink">
                  {liveUsedCount}/{prompt.targetCards.length}
                </strong>{' '}
                từ mục tiêu
              </span>

              <div className="flex items-center gap-2">
                {draft.trim() ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft('');
                      setEvaluation(null);
                      setReinforcedNotice(null);
                    }}
                    className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl border border-border-ui bg-bg px-3 text-xs font-medium text-muted hover:border-accent hover:text-ink"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Viết lại</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  data-testid="writing-grade-btn"
                  disabled={!draft.trim() || isGrading}
                  onClick={() => void handleGrade()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-accent bg-accent px-5 text-sm font-semibold text-accent-ink shadow-sm transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isGrading ? 'Đang chấm bài...' : 'Chấm bài & chỉ lỗi'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* EVALUATION RESULT PANEL */}
      <AnimatePresence mode="wait">
        {evaluation ? (
          <motion.div
            key={`eval-${evaluation.score}-${evaluation.issues.length}`}
            data-testid="writing-result-panel"
            initial={
              prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            {/* Score Summary & 4-Criterion Rubric */}
            <div className="surface-card space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-4">
                  <div
                    data-testid="writing-total-score"
                    className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border-2 font-mono ${BAND_STYLE[evaluation.band]}`}
                  >
                    <span className="text-2xl font-bold leading-none tabular-nums">
                      {evaluation.score}
                    </span>
                    <span className="mt-1 text-[10px] font-semibold uppercase">
                      / 100
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold ${BAND_STYLE[evaluation.band]}`}
                      >
                        Band {evaluation.band} · ~TOEIC{' '}
                        {evaluation.toeicEstimate}/200
                      </span>
                      <span className="font-mono text-[11px] text-muted">
                        {engineBadge}
                      </span>
                    </div>
                    <p className="text-sm font-medium leading-snug text-ink">
                      {evaluation.overallFeedbackVi}
                    </p>
                    {reinforcedNotice ? (
                      <p className="text-xs font-medium text-success">
                        {reinforcedNotice}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* 4 Rubric Bars (GPU scaleX) */}
              <div className="grid grid-cols-1 gap-3 border-t border-line/70 pt-4 sm:grid-cols-2">
                {[
                  {
                    label: 'Từ vựng & Collocation',
                    val: evaluation.rubric.vocabulary,
                    max: 35,
                  },
                  {
                    label: 'Ngữ pháp & Chính tả',
                    val: evaluation.rubric.grammar,
                    max: 30,
                  },
                  {
                    label: 'Bố cục & Độ dài',
                    val: evaluation.rubric.structure,
                    max: 20,
                  },
                  {
                    label: 'Văn phong công sở',
                    val: evaluation.rubric.style,
                    max: 15,
                  },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted">{row.label}</span>
                      <span className="font-mono font-semibold tabular-nums text-ink">
                        {row.val}/{row.max}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/60">
                      <motion.div
                        initial={prefersReducedMotion ? false : { scaleX: 0 }}
                        animate={{
                          scaleX: Math.min(1, row.val / row.max),
                        }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 280, damping: 28 }
                        }
                        className="h-full w-full origin-left bg-accent"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Specific Error List & Concrete Corrections */}
            <div
              data-testid="writing-issues-list"
              className="surface-card space-y-3 rounded-2xl border border-line bg-surface p-5 sm:p-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">
                  Lỗi phát hiện &amp; Cách sửa ({evaluation.issues.length})
                </h3>
                <span className="font-mono text-[11px] text-muted">
                  Sai → Đúng
                </span>
              </div>

              {evaluation.issues.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-success/40 bg-success-bg px-4 py-3 text-xs font-medium text-success">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Không phát hiện lỗi ngữ pháp hay từ vựng nào — bài viết đạt
                    chuẩn TOEIC!
                  </span>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {evaluation.issues.map((issue) => {
                    const SevIcon =
                      issue.severity === 'error'
                        ? AlertCircle
                        : issue.severity === 'warning'
                          ? AlertTriangle
                          : Info;
                    const sevClass =
                      issue.severity === 'error'
                        ? 'border-danger/35 bg-danger-bg/60'
                        : issue.severity === 'warning'
                          ? 'border-warn/35 bg-warn-bg/60'
                          : 'border-line bg-bg';
                    const iconColor =
                      issue.severity === 'error'
                        ? 'text-danger'
                        : issue.severity === 'warning'
                          ? 'text-warn'
                          : 'text-accent';

                    return (
                      <li
                        key={issue.id}
                        className={`rounded-xl border p-3.5 text-xs ${sevClass}`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <SevIcon
                            className={`h-3.5 w-3.5 shrink-0 ${iconColor}`}
                            aria-hidden="true"
                          />
                          <span className="rounded-md border border-line bg-bg px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-ink">
                            {CATEGORY_LABEL[issue.category]}
                          </span>
                          <span className="font-mono font-semibold text-danger line-through decoration-danger/70">
                            {issue.excerpt}
                          </span>
                          {issue.suggestion ? (
                            <>
                              <ArrowRight
                                className="h-3 w-3 shrink-0 text-muted"
                                aria-hidden="true"
                              />
                              <span className="font-mono font-semibold text-success">
                                {issue.suggestion}
                              </span>
                            </>
                          ) : null}
                        </div>
                        <p className="mt-1.5 leading-relaxed text-ink">
                          {issue.explanationVi}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Suggested Polished Revision */}
            {evaluation.suggestedRevision ? (
              <div
                data-testid="writing-suggested-revision"
                className="surface-card space-y-3 rounded-2xl border border-line bg-surface p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                    <Wand2 className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>Bản sửa gợi ý</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeakText(evaluation.suggestedRevision)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-line bg-bg px-2.5 text-xs font-medium text-ink hover:border-accent"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Nghe bài sửa</span>
                  </button>
                </div>

                <p className="whitespace-pre-line rounded-xl border border-line bg-bg p-4 text-sm leading-relaxed text-ink">
                  {evaluation.suggestedRevision}
                </p>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    data-testid="writing-apply-revision-btn"
                    onClick={() => {
                      setDraft(evaluation.suggestedRevision);
                      setEvaluation(null);
                    }}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3.5 text-xs font-medium text-ink hover:border-accent hover:bg-surface-alt"
                  >
                    <span>Áp dụng bản sửa để luyện tiếp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      startFreshPrompt(
                        difficulty,
                        prompt.targetCards.map((c) => c.id),
                      )
                    }
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-90"
                  >
                    <span>Đề mới ngay</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Quiet Bottom Section: Recent History + Collapsible Optional Gemini Key */}
      <div className="space-y-3 border-t border-line/70 pt-4">
        {history.length > 0 ? (
          <div className="space-y-2 rounded-2xl border border-line/80 bg-surface/70 p-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
              Bài viết gần đây ({history.length})
            </p>
            <ul className="divide-y divide-line/60 text-xs">
              {history.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-ink">
                      {WRITING_DIFFICULTY_META[item.difficulty].label} ·{' '}
                      {item.topic}
                    </span>
                    <p className="truncate text-[11px] text-muted">
                      {item.textSnippet}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${BAND_STYLE[item.band]}`}
                  >
                    {item.score}/100 · Band {item.band}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="rounded-2xl border border-line/80 bg-surface/70 px-4 py-3 text-xs">
          <button
            type="button"
            onClick={() => setShowAdvancedAi((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left font-medium text-muted hover:text-ink"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles
                className="h-3.5 w-3.5 text-accent"
                aria-hidden="true"
              />
              <span>
                Chấm AI chuyên sâu (tùy chọn dán Gemini API Key cá nhân)
              </span>
            </span>
            {showAdvancedAi ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showAdvancedAi ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveWritingGeminiKey(geminiKey);
                setKeySavedFlash(true);
              }}
              className="mt-3 space-y-2 border-t border-line/60 pt-3"
            >
              <p className="text-[11px] leading-relaxed text-muted">
                Không bắt buộc: mặc định web đã chấm tự động bằng TOEIC Engine +
                LanguageTool miễn phí. Nếu muốn nhận xét sắc thái ngữ nghĩa sâu
                hơn, dán Gemini API Key (chỉ lưu trong trình duyệt của bạn).
              </p>
              <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
                <div className="relative min-w-0 flex-1">
                  <KeyRound
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="password"
                    autoComplete="off"
                    aria-label="Gemini API Key cá nhân"
                    placeholder="AIza..."
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    className="h-9 w-full rounded-xl border border-border-ui bg-bg pl-9 pr-3 font-mono text-xs text-ink placeholder:text-muted focus:border-accent"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-9 cursor-pointer items-center rounded-xl border border-accent bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:opacity-90"
                >
                  {keySavedFlash ? 'Đã lưu' : 'Lưu Key'}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </section>
  );
}
