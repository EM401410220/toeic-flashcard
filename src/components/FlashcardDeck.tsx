import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { resolveActiveStage } from '../lib/study/activeStages';
import { selectContextSentence } from '../lib/study/contextRotation';
import type {
  ActiveStage,
  AppSettings,
  ContextPool,
  DeckGoal,
  FsrsCardRecord,
  FsrsRatingValue,
  RatingMode,
  StudyPreferences,
  VocabItem,
} from '../types/vocab';
import { Flashcard } from './Flashcard';

export type SwipeResult = 'remembered' | 'forgot';
export const SWIPE_THRESHOLD = 120;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export interface FlashcardDeckProps {
  cards: readonly VocabItem[];
  currentIndex: number;
  isFlipped: boolean;
  settings: AppSettings;
  sentences?: Record<string, string>;
  ratingMode?: RatingMode;
  studyPrefs?: StudyPreferences;
  fsrsMap?: Record<string, FsrsCardRecord>;
  contextPool?: ContextPool;
  audioFirst?: boolean;
  onSaveStage4Sentence?: (cardId: string, sentence: string) => void;
  onFlip: () => void;
  onSwipeResult: (card: VocabItem, result: SwipeResult) => void;
  onRateFsrs?: (card: VocabItem, rating: FsrsRatingValue) => void;
  onSpeakText: (text: string) => void;
  onToggleAccent: () => void;
  onToggleAutoSpeak: () => void;
}

interface DraggableTopCardProps {
  card: VocabItem;
  isFlipped: boolean;
  settings: AppSettings;
  exitDirection: 'left' | 'right' | null;
  deckGoal?: DeckGoal;
  activeStage?: ActiveStage;
  audioFirst?: boolean;
  contextSentence?: string;
  personalNote?: string;
  onSaveStage4Sentence?: (cardId: string, sentence: string) => void;
  onFlip: () => void;
  onCommitSwipe: (result: SwipeResult) => void;
  onSpeakText: (text: string) => void;
  onToggleAccent: () => void;
  onToggleAutoSpeak: () => void;
}

function DraggableTopCard({
  card,
  isFlipped,
  settings,
  exitDirection,
  deckGoal,
  activeStage,
  audioFirst,
  contextSentence,
  personalNote,
  onSaveStage4Sentence,
  onFlip,
  onCommitSwipe,
  onSpeakText,
  onToggleAccent,
  onToggleAutoSpeak,
}: DraggableTopCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-14, 0, 14]);
  const rememberedOpacity = useTransform(x, [25, SWIPE_THRESHOLD], [0, 1]);
  const rememberedScale = useTransform(x, [25, SWIPE_THRESHOLD], [0.88, 1]);
  const forgotOpacity = useTransform(x, [-SWIPE_THRESHOLD, -25], [1, 0]);
  const forgotScale = useTransform(x, [-SWIPE_THRESHOLD, -25], [1, 0.88]);
  const isDraggingRef = useRef<boolean>(false);

  const handleDragStart = () => {
    isDraggingRef.current = true;
  };

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.x > SWIPE_THRESHOLD) {
      onCommitSwipe('remembered');
    } else if (info.offset.x < -SWIPE_THRESHOLD) {
      onCommitSwipe('forgot');
    }
    window.setTimeout(() => {
      isDraggingRef.current = false;
    }, 60);
  };

  const exitX =
    exitDirection === 'right' ? 560 : exitDirection === 'left' ? -560 : 0;
  const exitRotate =
    exitDirection === 'right' ? 20 : exitDirection === 'left' ? -20 : 0;

  return (
    <motion.div
      key={card.id}
      data-testid="active-swipe-card"
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      dragTransition={{ bounceStiffness: 320, bounceDamping: 26 }}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      whileDrag={prefersReducedMotion ? undefined : { scale: 1.015 }}
      style={{ x, rotate, willChange: 'transform' }}
      initial={
        prefersReducedMotion
          ? { opacity: 1 }
          : { scale: 0.96, y: 12, opacity: 0.85 }
      }
      animate={{ scale: 1, y: 0, opacity: 1 }}
      exit={
        prefersReducedMotion || exitDirection === null
          ? { opacity: 0, transition: { duration: 0 } }
          : {
              x: exitX,
              rotate: exitRotate,
              opacity: 0,
              transition: { duration: 0.2, ease: 'easeOut' },
            }
      }
      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
      className="relative z-20 w-full touch-pan-y"
    >
      {/* Swipe Right Stamp: ĐÃ THUỘC */}
      <motion.div
        aria-hidden="true"
        data-testid="stamp-remembered"
        style={{ opacity: rememberedOpacity, scale: rememberedScale }}
        className="pointer-events-none absolute left-5 top-5 z-30 -rotate-12 rounded-lg border-2 border-success bg-bg/95 px-3 py-1 font-mono text-sm font-bold tracking-wider text-success shadow-sm"
      >
        ĐÃ THUỘC
      </motion.div>

      {/* Swipe Left Stamp: CHƯA THUỘC */}
      <motion.div
        aria-hidden="true"
        data-testid="stamp-forgot"
        style={{ opacity: forgotOpacity, scale: forgotScale }}
        className="pointer-events-none absolute right-5 top-5 z-30 rotate-12 rounded-lg border-2 border-danger bg-bg/95 px-3 py-1 font-mono text-sm font-bold tracking-wider text-danger shadow-sm"
      >
        CHƯA THUỘC
      </motion.div>

      <Flashcard
        card={card}
        isFlipped={isFlipped}
        settings={settings}
        isDraggingRef={isDraggingRef}
        deckGoal={deckGoal}
        activeStage={activeStage}
        audioFirst={audioFirst}
        contextSentence={contextSentence}
        personalNote={personalNote}
        onSaveStage4Sentence={onSaveStage4Sentence}
        onFlip={onFlip}
        onSpeakText={onSpeakText}
        onToggleAccent={onToggleAccent}
        onToggleAutoSpeak={onToggleAutoSpeak}
      />
    </motion.div>
  );
}

export function FlashcardDeck({
  cards,
  currentIndex,
  isFlipped,
  settings,
  ratingMode = '2-button',
  studyPrefs,
  fsrsMap,
  contextPool,
  audioFirst,
  onSaveStage4Sentence,
  onFlip,
  onSwipeResult,
  onRateFsrs,
  onSpeakText,
  onToggleAccent,
  onToggleAutoSpeak,
}: FlashcardDeckProps) {
  const prefersReducedMotion = useReducedMotion();
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | null>(
    null,
  );
  const activeCard = cards[currentIndex];
  const behindCards = cards.slice(currentIndex + 1, currentIndex + 3);
  const activeRecord =
    activeCard && fsrsMap ? fsrsMap[activeCard.id] : undefined;
  const resolvedStage: ActiveStage =
    activeCard && studyPrefs
      ? resolveActiveStage(activeCard.id, activeRecord, studyPrefs)
      : 1;
  const resolvedContext =
    activeCard && contextPool
      ? selectContextSentence(activeCard, activeRecord?.reps ?? 0, contextPool)
      : activeCard?.example_en;
  const resolvedNote =
    activeCard && (activeRecord?.note || studyPrefs?.customNotes[activeCard.id])
      ? (activeRecord?.note ?? studyPrefs?.customNotes[activeCard.id])
      : undefined;

  const commitSwipe = useCallback(
    (result: SwipeResult) => {
      if (!activeCard) {
        return;
      }
      setExitDirection(result === 'remembered' ? 'right' : 'left');
      onSwipeResult(activeCard, result);
    },
    [activeCard, onSwipeResult],
  );

  const commitRating = useCallback(
    (rating: FsrsRatingValue) => {
      if (!activeCard) {
        return;
      }
      setExitDirection(rating === 1 ? 'left' : 'right');
      if (onRateFsrs) {
        onRateFsrs(activeCard, rating);
      } else {
        onSwipeResult(activeCard, rating === 1 ? 'forgot' : 'remembered');
      }
    },
    [activeCard, onRateFsrs, onSwipeResult],
  );

  // Keyboard ArrowLeft / ArrowRight & 1-4 FSRS quick actions (guarded outside inputs & modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) {
        return;
      }
      if (
        isEditableElement(e.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commitSwipe('forgot');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        commitSwipe('remembered');
      } else if (ratingMode === '2-button') {
        if (e.key === '1') {
          e.preventDefault();
          commitRating(1);
        } else if (e.key === '3') {
          e.preventDefault();
          commitRating(3);
        }
      } else if (
        e.key === '1' ||
        e.key === '2' ||
        e.key === '3' ||
        e.key === '4'
      ) {
        e.preventDefault();
        commitRating(Number(e.key) as FsrsRatingValue);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commitSwipe, commitRating, ratingMode]);

  if (!activeCard) {
    return null;
  }

  return (
    <section aria-label="Bộ thẻ Flashcard" className="w-full">
      {/* Stacked Deck Stage: inset-0 behind cards automatically match active card height */}
      <div className="mb-7">
        <div className="relative mx-auto w-full">
          {[...behindCards].reverse().map((behindCard, revIdx) => {
            const depth = behindCards.length - revIdx;
            const scale = depth === 1 ? 0.965 : 0.93;
            const translateY = depth === 1 ? 14 : 26;
            const opacity = depth === 1 ? 0.78 : 0.45;

            return (
              <motion.div
                key={behindCard.id}
                data-testid="stacked-card-behind"
                aria-hidden="true"
                animate={{ scale, y: translateY, opacity }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 280, damping: 26 }
                }
                className={`pointer-events-none absolute inset-0 z-10 rounded-2xl border ${
                  depth === 1
                    ? 'border-accent-soft/75 bg-surface-alt/90 dark:border-accent-mid/45 dark:bg-surface-alt/85'
                    : 'border-accent-mid/45 bg-accent-soft/60 dark:border-line dark:bg-accent-mid/30'
                }`}
              />
            );
          })}

          {/* Active Draggable + Flippable Top Card */}
          <AnimatePresence mode="popLayout" custom={exitDirection}>
            <DraggableTopCard
              key={activeCard.id}
              card={activeCard}
              isFlipped={isFlipped}
              settings={settings}
              exitDirection={exitDirection}
              deckGoal={studyPrefs?.deckGoal}
              activeStage={resolvedStage}
              audioFirst={audioFirst ?? studyPrefs?.audioFirst}
              contextSentence={resolvedContext}
              personalNote={resolvedNote}
              onSaveStage4Sentence={onSaveStage4Sentence}
              onFlip={onFlip}
              onCommitSwipe={commitSwipe}
              onSpeakText={onSpeakText}
              onToggleAccent={onToggleAccent}
              onToggleAutoSpeak={onToggleAutoSpeak}
            />
          </AnimatePresence>
        </div>
      </div>

      {/* Rating Action Buttons Below Deck (2-button default or 4-button FSRS) */}
      {ratingMode === '4-button' ? (
        <div
          data-testid="fsrs-4button-controls"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          <button
            type="button"
            data-testid="btn-rate-1"
            onClick={() => commitRating(1)}
            className="flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-xl border border-border-ui bg-surface px-3 py-2 text-center text-ink transition-all duration-150 hover:-translate-y-0.5 hover:border-danger hover:bg-danger-bg hover:text-danger hover:shadow-sm"
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted">
                1
              </kbd>
              <span>Quên</span>
            </div>
            <span className="mt-0.5 text-[10px] leading-tight text-muted">
              Học lại ngay
            </span>
          </button>

          <button
            type="button"
            data-testid="btn-rate-2"
            onClick={() => commitRating(2)}
            className="flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-xl border border-border-ui bg-surface px-3 py-2 text-center text-ink transition-all duration-150 hover:-translate-y-0.5 hover:border-warn hover:bg-warn-bg hover:text-warn hover:shadow-sm"
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted">
                2
              </kbd>
              <span>Khó</span>
            </div>
            <span className="mt-0.5 text-[10px] leading-tight text-muted">
              Nhớ đúng nhưng rất chật vật
            </span>
          </button>

          <button
            type="button"
            data-testid="btn-rate-3"
            onClick={() => commitRating(3)}
            className="flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-xl border border-border-ui bg-surface px-3 py-2 text-center text-ink transition-all duration-150 hover:-translate-y-0.5 hover:border-success hover:bg-success-bg hover:text-success hover:shadow-sm"
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted">
                3
              </kbd>
              <span>Tốt</span>
            </div>
            <span className="mt-0.5 text-[10px] leading-tight text-muted">
              Nhớ chuẩn xác
            </span>
          </button>

          <button
            type="button"
            data-testid="btn-rate-4"
            onClick={() => commitRating(4)}
            className="flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-xl border border-border-ui bg-surface px-3 py-2 text-center text-ink transition-all duration-150 hover:-translate-y-0.5 hover:border-accent hover:bg-surface-alt hover:text-accent hover:shadow-sm"
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted">
                4
              </kbd>
              <span>Dễ</span>
            </div>
            <span className="mt-0.5 text-[10px] leading-tight text-muted">
              Nhớ tức thì
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="btn-forgot"
            onClick={() => commitSwipe('forgot')}
            className="flex min-h-[50px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface/90 px-4 py-3 text-sm font-medium text-ink shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-danger/60 hover:bg-danger-bg hover:text-danger hover:shadow-md"
          >
            <ArrowLeft
              className="h-4 w-4"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Chưa thuộc</span>
          </button>

          <button
            type="button"
            data-testid="btn-remembered"
            onClick={() => commitSwipe('remembered')}
            className="flex min-h-[50px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-accent bg-accent px-4 py-3 text-sm font-semibold text-accent-ink shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-accent-mid hover:bg-accent-mid hover:shadow-md"
          >
            <span>Đã thuộc</span>
            <ArrowRight
              className="h-4 w-4"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>
      )}
    </section>
  );
}
