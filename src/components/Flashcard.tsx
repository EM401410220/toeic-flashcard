import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Volume2,
} from 'lucide-react';
import {
  buildClozePrompt,
  evaluateTypingAttempt,
  type TypingEvaluation,
} from '../lib/study/activeStages';
import type {
  ActiveStage,
  AppSettings,
  DeckGoal,
  VocabItem,
} from '../types/vocab';
import { splitTextByHighlightPhrase } from '../utils/textMatch';

const TAP_MAX_DISTANCE_PX = 8;

export interface FlashcardProps {
  card: VocabItem;
  isFlipped: boolean;
  settings?: AppSettings;
  isDraggingRef?: MutableRefObject<boolean>;
  deckGoal?: DeckGoal;
  activeStage?: ActiveStage;
  audioFirst?: boolean;
  contextSentence?: string;
  personalNote?: string;
  onSaveStage4Sentence?: (cardId: string, sentence: string) => void;
  onFlip: () => void;
  onSpeakText: (text: string) => void;
  onToggleAccent?: () => void;
  onToggleAutoSpeak?: () => void;
}

export function Flashcard({
  card,
  isFlipped,
  isDraggingRef,
  deckGoal = 'receptive',
  activeStage = 1,
  audioFirst = false,
  contextSentence,
  personalNote,
  onSaveStage4Sentence,
  onFlip,
  onSpeakText,
}: FlashcardProps) {
  const prefersReducedMotion = useReducedMotion();

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const movedBeyondTapRef = useRef<boolean>(false);
  const [showExampleVi, setShowExampleVi] = useState<boolean>(false);
  const [showLexicalProfile, setShowLexicalProfile] = useState<boolean>(false);
  const [audioWordRevealed, setAudioWordRevealed] = useState<boolean>(false);
  const [answerInput, setAnswerInput] = useState<string>('');
  const [typingEval, setTypingEval] = useState<TypingEvaluation | null>(null);
  const [stage4Input, setStage4Input] = useState<string>('');
  const [stage4Skipped, setStage4Skipped] = useState<boolean>(false);
  const [stage4Saved, setStage4Saved] = useState<boolean>(false);
  const [exampleSpeakPulse, setExampleSpeakPulse] = useState<boolean>(false);
  const speakTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setShowExampleVi(false);
    setShowLexicalProfile(false);
    setAudioWordRevealed(false);
    setAnswerInput('');
    setTypingEval(null);
    setStage4Input('');
    setStage4Skipped(false);
    setStage4Saved(false);
    setExampleSpeakPulse(false);
  }, [card.id, activeStage, deckGoal]);

  useEffect(() => {
    return () => {
      if (speakTimerRef.current !== null) {
        window.clearTimeout(speakTimerRef.current);
      }
    };
  }, []);

  const activeExample = contextSentence?.trim() || card.example_en;
  const modelSegments = splitTextByHighlightPhrase(
    activeExample,
    card.collocations,
    card.word,
  );
  const cambridgeSlug = encodeURIComponent(
    card.word.trim().toLowerCase().replace(/\s+/g, '-'),
  );
  const cambridgeUrl = `https://dictionary.cambridge.org/dictionary/english/${cambridgeSlug}`;
  const englishMeaning = card.meaning_en?.trim() || '';
  const wordLength = card.word.trim().length;
  const wordSizeClass =
    wordLength <= 12
      ? 'text-[3.25rem] sm:text-[4.5rem]'
      : wordLength <= 20
        ? 'text-[2.5rem] sm:text-[3.75rem]'
        : 'text-[2rem] sm:text-[3rem]';

  const isProductive = deckGoal === 'productive';
  const isClozeOrTyping =
    isProductive && (activeStage === 2 || activeStage === 3);
  const isAudioFirstHidden =
    audioFirst && !isFlipped && !audioWordRevealed && !isClozeOrTyping;
  const isFrontWordHidden =
    (isClozeOrTyping && typingEval === null && !isFlipped) ||
    isAudioFirstHidden;
  const clozePrompt =
    isProductive && activeStage === 2
      ? buildClozePrompt(activeExample, card)
      : null;
  const hasLexicalDetails = Boolean(
    card.word_forms?.length ||
    card.collocations.length ||
    card.synonyms?.length ||
    card.confusing_pairs?.length ||
    card.register_note ||
    personalNote?.trim(),
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    movedBeyondTapRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current) {
      return;
    }
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    if (Math.hypot(dx, dy) >= TAP_MAX_DISTANCE_PX) {
      movedBeyondTapRef.current = true;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartRef.current) {
      const dx = e.clientX - pointerStartRef.current.x;
      const dy = e.clientY - pointerStartRef.current.y;
      if (Math.hypot(dx, dy) >= TAP_MAX_DISTANCE_PX) {
        movedBeyondTapRef.current = true;
      }
    }
    pointerStartRef.current = null;
  };

  const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select')) {
      return;
    }
    if (movedBeyondTapRef.current || isDraggingRef?.current) {
      movedBeyondTapRef.current = false;
      return;
    }
    onFlip();
  };

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      data-testid="flashcard-3d-scene"
      style={{ perspective: '1000px' }}
      className="w-full select-none"
    >
      <motion.div
        data-testid="flashcard-tap-surface"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={handleCardClick}
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.992 }}
        transition={
          prefersReducedMotion
            ? { duration: 0.01 }
            : { type: 'spring', stiffness: 300, damping: 28, mass: 0.72 }
        }
        style={{ transformStyle: 'preserve-3d', willChange: 'transform' }}
        className="relative grid min-h-[380px] w-full cursor-pointer grid-cols-1 sm:min-h-[430px]"
      >
        {/* FRONT FACE */}
        <article
          aria-label="Mặt trước thẻ từ vựng"
          aria-hidden={isFlipped}
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(0deg)',
          }}
          className={`surface-card col-start-1 row-start-1 flex min-h-[380px] w-full flex-col justify-between rounded-2xl border border-line bg-surface p-6 sm:min-h-[430px] sm:p-9 ${
            isFlipped ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          {/* Subtle Top Topic Eyebrow */}
          <div className="flex items-center justify-center">
            <span className="truncate text-xs font-semibold tracking-wide text-accent">
              {card.topic}
            </span>
          </div>

          {/* Optical Center: Enlarged Word (or Productive Stage 2/3/4 Prompt / Audio-First Reveal) */}
          <div className="flex flex-1 flex-col items-center justify-center gap-3.5 px-2 py-6 text-center">
            {isAudioFirstHidden ? (
              <div
                onPointerDown={stopBubble}
                onClick={stopBubble}
                className="flex flex-wrap items-center justify-center gap-3"
              >
                <button
                  type="button"
                  aria-label="Nghe lại từ vựng"
                  onClick={() => onSpeakText(card.word)}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-bg/70 px-3.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>Nghe lại</span>
                </button>
                <button
                  type="button"
                  data-testid="audio-first-reveal-btn"
                  onClick={() => setAudioWordRevealed(true)}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 border-b border-border-ui px-3 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>Hiện chữ</span>
                </button>
              </div>
            ) : !isFrontWordHidden ? (
              <h1
                className={`max-w-full text-balance break-words font-bold leading-[1.08] tracking-tight text-ink ${wordSizeClass} ${audioWordRevealed ? 'animate-soft-reveal' : ''}`}
              >
                {card.word}
              </h1>
            ) : null}

            <div className="font-ipa flex max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-lg leading-relaxed text-muted sm:text-[1.375rem]">
              <span className="italic">({card.pos})</span>
              {!isFrontWordHidden ? (
                <span className="tracking-normal">{card.ipa}</span>
              ) : null}
            </div>

            {isProductive && activeStage === 2 && clozePrompt ? (
              <div
                data-testid="stage-2-cloze"
                onPointerDown={stopBubble}
                onClick={stopBubble}
                className="mt-2 w-full max-w-md space-y-2.5 text-center"
              >
                <p className="text-sm leading-relaxed text-ink sm:text-[15px]">
                  {clozePrompt.maskedSentence}
                </p>
                <p className="font-mono text-xs text-muted">
                  {clozePrompt.firstLetterHint} · {clozePrompt.meaningHint}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setTypingEval(
                      evaluateTypingAttempt(answerInput, card.word),
                    );
                  }}
                  className="flex items-center justify-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    aria-label="Điền từ vào chỗ trống"
                    placeholder="Nhập từ còn thiếu..."
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    className="h-9 w-48 rounded-sm border-0 border-b border-border-ui bg-transparent px-1 text-center font-mono text-sm text-ink placeholder:text-muted transition-colors duration-150 focus:border-accent"
                  />
                  <button
                    type="submit"
                    className="h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-alt"
                  >
                    Kiểm tra
                  </button>
                </form>
              </div>
            ) : null}

            {isProductive && activeStage === 3 ? (
              <div
                data-testid="stage-3-typing"
                onPointerDown={stopBubble}
                onClick={stopBubble}
                className="mt-2 w-full max-w-md space-y-2.5 text-center"
              >
                <p className="text-base font-semibold text-ink">
                  {card.meaning_vi}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setTypingEval(
                      evaluateTypingAttempt(answerInput, card.word),
                    );
                  }}
                  className="flex items-center justify-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    aria-label="Gõ chính tả từ vựng"
                    placeholder="Gõ từ tiếng Anh..."
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    className="h-9 w-52 rounded-sm border-0 border-b border-border-ui bg-transparent px-1 text-center font-mono text-sm text-ink placeholder:text-muted transition-colors duration-150 focus:border-accent"
                  />
                  <button
                    type="submit"
                    className="h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-alt"
                  >
                    Kiểm tra
                  </button>
                </form>
              </div>
            ) : null}

            {typingEval ? (
              <div
                key={`${card.id}-${typingEval.distance}-${answerInput}`}
                data-testid="typing-eval-result"
                className={`space-y-1 text-xs ${
                  typingEval.accepted
                    ? 'animate-soft-reveal'
                    : 'animate-gentle-shake'
                }`}
              >
                <p
                  className={`font-medium ${
                    typingEval.accepted
                      ? typingEval.hasTypoWarning
                        ? 'text-warn'
                        : 'text-success'
                      : 'text-danger'
                  }`}
                >
                  {typingEval.distance === 0
                    ? 'Chính xác!'
                    : typingEval.distance === 1
                      ? 'Gần đúng (sai 1 ký tự — vẫn được ghi nhận):'
                      : `Chưa đúng — đáp án: ${card.word}`}
                </p>
                {typingEval.hasTypoWarning ? (
                  <p className="font-mono text-xs tracking-wide">
                    {typingEval.diffs.map((d, idx) =>
                      d.kind === 'match' ? (
                        <span key={idx} className="text-ink">
                          {d.char}
                        </span>
                      ) : (
                        <span
                          key={idx}
                          className="font-bold text-danger underline decoration-danger"
                          title={
                            d.expected
                              ? `Ký tự đúng: ${d.expected}`
                              : 'Dư ký tự'
                          }
                        >
                          {d.expected ?? d.char}
                        </span>
                      ),
                    )}
                  </p>
                ) : null}
              </div>
            ) : null}

            {isProductive && activeStage === 4 && !stage4Skipped ? (
              <div
                data-testid="stage-4-sentence"
                onPointerDown={stopBubble}
                onClick={stopBubble}
                className="mt-2 w-full max-w-md space-y-2 text-center"
              >
                <p className="font-mono text-[11px] text-muted">
                  Đặt 1 câu ngắn với “{card.word}” (tùy chọn)
                </p>
                {stage4Saved ? (
                  <p className="text-xs font-medium text-success">
                    Đã lưu câu thực tế vào hồ sơ từ.
                  </p>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = stage4Input.trim();
                      if (trimmed && onSaveStage4Sentence) {
                        onSaveStage4Sentence(card.id, trimmed);
                        setStage4Saved(true);
                      }
                    }}
                    className="flex flex-wrap items-center justify-center gap-2"
                  >
                    <input
                      type="text"
                      aria-label="Đặt 1 câu ngắn"
                      placeholder="Viết 1 câu ngắn thực tế..."
                      value={stage4Input}
                      onChange={(e) => setStage4Input(e.target.value)}
                      className="h-9 min-w-[190px] flex-1 rounded-sm border-0 border-b border-border-ui bg-transparent px-1 text-center text-xs text-ink placeholder:text-muted transition-colors duration-150 focus:border-accent"
                    />
                    <button
                      type="submit"
                      className="h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-alt"
                    >
                      Lưu
                    </button>
                    <button
                      type="button"
                      onClick={() => setStage4Skipped(true)}
                      className="h-8 cursor-pointer rounded-lg px-2.5 text-xs text-muted transition-colors duration-150 hover:bg-surface-alt hover:text-ink"
                    >
                      Bỏ qua
                    </button>
                  </form>
                )}
              </div>
            ) : null}
          </div>

          {/* Bottom Anchor: Cambridge English Definition (Borderless) */}
          {englishMeaning && !isFrontWordHidden ? (
            <div className="w-full pt-2 text-center">
              <div className="mb-1.5 flex items-center justify-center gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-accent">
                  Cambridge · English
                </span>
                <a
                  href={cambridgeUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Tra từ ${card.word} trên Cambridge Dictionary`}
                  onPointerDown={stopBubble}
                  onClick={stopBubble}
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-muted transition-colors duration-150 hover:text-accent"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              <p
                data-testid="card-meaning-en"
                className="mx-auto max-w-lg text-balance text-sm leading-relaxed text-ink/90 sm:text-[15px]"
              >
                {englishMeaning}
              </p>
            </div>
          ) : (
            <div aria-hidden="true" className="h-4" />
          )}
        </article>

        {/* BACK FACE */}
        <article
          data-testid="card-back"
          aria-label="Mặt sau thẻ từ vựng"
          aria-hidden={!isFlipped}
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
          }}
          className={`surface-card col-start-1 row-start-1 flex min-h-[380px] w-full flex-col justify-between rounded-2xl border border-line bg-surface p-6 sm:min-h-[430px] sm:p-9 ${
            isFlipped ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {/* Compact Top Word Recap */}
          <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5 text-center">
            <span className="text-base font-semibold tracking-tight text-ink">
              {card.word}
            </span>
            <span className="font-ipa text-sm text-muted">
              {`(${card.pos}) ${card.ipa}`}
            </span>
          </div>

          {/* Optical Center: Prominent Vietnamese Meaning */}
          <div className="flex flex-1 flex-col items-center justify-center px-2 py-6 text-center">
            <p className="max-w-2xl text-balance text-[2rem] font-bold leading-[1.2] tracking-tight text-ink sm:text-[2.75rem]">
              {card.meaning_vi}
            </p>
          </div>

          {/* Bottom Context Block: Borderless Example Sentence + Audio + Translation + Collapsed Lexical Profile */}
          <div className="space-y-2 pt-2 text-center">
            <div className="flex flex-col items-center gap-2">
              <p className="max-w-lg text-balance text-[15px] leading-relaxed text-ink sm:text-base">
                {modelSegments.map((seg, idx) =>
                  seg.matched ? (
                    <strong
                      key={idx}
                      className="rounded bg-accent-soft/45 px-1 py-0.5 font-semibold text-ink underline decoration-accent underline-offset-4 dark:bg-accent-mid/35"
                    >
                      {seg.text}
                    </strong>
                  ) : (
                    <span key={idx}>{seg.text}</span>
                  ),
                )}
              </p>
              {showExampleVi ? (
                <p
                  data-testid="card-example-vi"
                  className="animate-soft-reveal max-w-lg text-balance text-xs leading-relaxed text-muted sm:text-sm"
                >
                  {card.example_vi}
                </p>
              ) : null}

              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  aria-label="Phát âm câu ví dụ"
                  title="Đọc cả câu ví dụ"
                  onPointerDown={stopBubble}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSpeakText(activeExample);
                    setExampleSpeakPulse(false);
                    if (speakTimerRef.current !== null) {
                      window.clearTimeout(speakTimerRef.current);
                    }
                    window.requestAnimationFrame(() => {
                      setExampleSpeakPulse(true);
                      speakTimerRef.current = window.setTimeout(() => {
                        setExampleSpeakPulse(false);
                      }, 420);
                    });
                  }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted transition-colors duration-150 hover:bg-surface-alt hover:text-ink"
                >
                  <Volume2
                    className={`h-3.5 w-3.5 ${exampleSpeakPulse ? 'animate-speak-wave text-accent' : ''}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Nghe câu</span>
                </button>

                <button
                  type="button"
                  data-testid="toggle-example-vi-btn"
                  aria-expanded={showExampleVi}
                  onPointerDown={stopBubble}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowExampleVi((prev) => !prev);
                  }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted transition-colors duration-150 hover:bg-surface-alt hover:text-ink"
                >
                  {showExampleVi ? (
                    <>
                      <EyeOff
                        className="h-3.5 w-3.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Ẩn dịch</span>
                    </>
                  ) : (
                    <>
                      <Eye
                        className="h-3.5 w-3.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Xem dịch</span>
                    </>
                  )}
                </button>

                {hasLexicalDetails ? (
                  <button
                    type="button"
                    data-testid="toggle-lexical-profile-btn"
                    aria-expanded={showLexicalProfile}
                    onPointerDown={stopBubble}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowLexicalProfile((prev) => !prev);
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-muted transition-colors duration-150 hover:bg-surface-alt hover:text-ink"
                  >
                    <span>Hồ sơ từ điển</span>
                    {showLexicalProfile ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                ) : null}
              </div>

              {showLexicalProfile && hasLexicalDetails ? (
                <div
                  data-testid="lexical-profile-drawer"
                  onPointerDown={stopBubble}
                  onClick={stopBubble}
                  className="animate-soft-reveal mt-1.5 w-full max-w-lg space-y-1 border-t border-line/70 pt-2.5 text-left text-xs text-muted"
                >
                  {card.word_forms?.length ? (
                    <p>
                      <span className="font-mono font-semibold text-ink">
                        Họ từ:{' '}
                      </span>
                      {card.word_forms.join(', ')}
                    </p>
                  ) : null}
                  {card.collocations.length ? (
                    <p>
                      <span className="font-mono font-semibold text-ink">
                        Collocations:{' '}
                      </span>
                      {card.collocations.join(' · ')}
                    </p>
                  ) : null}
                  {card.synonyms?.length ? (
                    <p>
                      <span className="font-mono font-semibold text-ink">
                        Đồng nghĩa:{' '}
                      </span>
                      {card.synonyms.join(', ')}
                    </p>
                  ) : null}
                  {card.confusing_pairs?.length ? (
                    <p>
                      <span className="font-mono font-semibold text-ink">
                        Dễ nhầm:{' '}
                      </span>
                      {card.confusing_pairs.join(', ')}
                    </p>
                  ) : null}
                  {card.register_note ? (
                    <p>
                      <span className="font-mono font-semibold text-ink">
                        Ngữ vực:{' '}
                      </span>
                      {card.register_note}
                    </p>
                  ) : null}
                  {personalNote?.trim() ? (
                    <p>
                      <span className="font-mono font-semibold text-ink">
                        Mẹo nhớ:{' '}
                      </span>
                      {personalNote}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </article>
      </motion.div>
    </div>
  );
}
