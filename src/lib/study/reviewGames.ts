import type {
  FsrsCardRecord,
  SrsCardState,
  VocabItem,
} from '../../types/vocab';
import {
  buildClozePrompt,
  evaluateTypingAttempt,
  type TypingEvaluation,
} from './activeStages';

export type ReviewGameMode =
  | 'mixed'
  | 'multiple_choice'
  | 'cloze_fill'
  | 'missing_letters'
  | 'typing_recall'
  | 'listening_choice';

export type ConcreteGameType = Exclude<ReviewGameMode, 'mixed'>;

export type ReviewGameScope = 'learned' | 'due' | 'sample';

export interface GameChoiceOption {
  id: string;
  label: string;
  sublabel?: string;
  isCorrect: boolean;
}

export interface MissingLetterSlot {
  char: string;
  masked: boolean;
  isLetter: boolean;
}

export interface ReviewGameQuestion {
  id: string;
  type: ConcreteGameType;
  card: VocabItem;
  /** Multiple choice & listening options (4 items) */
  options?: GameChoiceOption[];
  /** Direction for multiple_choice: en->vi or vi->en */
  choiceDirection?: 'en_to_vi' | 'vi_to_en';
  /** Context sentence with blank for cloze_fill */
  clozeSentence?: string;
  /** First-letter hint for cloze_fill / typing */
  firstLetterHint?: string;
  /** Character slots for missing_letters */
  letterSlots?: MissingLetterSlot[];
}

export const GAME_MODE_META: Record<
  ReviewGameMode,
  { label: string; shortDesc: string }
> = {
  mixed: {
    label: 'Trộn tổng hợp',
    shortDesc: 'Xen kẽ cả 5 dạng bài giúp não ghi nhớ sâu nhất',
  },
  multiple_choice: {
    label: 'Trắc nghiệm',
    shortDesc: 'Chọn nghĩa / từ đúng từ 4 đáp án cùng chủ đề',
  },
  cloze_fill: {
    label: 'Điền từ vào câu',
    shortDesc: 'Điền từ mục tiêu vào câu ví dụ TOEIC thực tế',
  },
  missing_letters: {
    label: 'Điền chữ còn thiếu',
    shortDesc: 'Hoàn thiện chính tả từ các ký tự bị khuyết',
  },
  typing_recall: {
    label: 'Gõ từ chủ động',
    shortDesc: 'Nhìn nghĩa Việt + Cambridge rồi tự gõ từ tiếng Anh',
  },
  listening_choice: {
    label: 'Nghe & Chọn',
    shortDesc: 'Nghe phát âm không nhìn chữ và chọn đúng từ',
  },
};

const ALL_CONCRETE_TYPES: readonly ConcreteGameType[] = [
  'multiple_choice',
  'cloze_fill',
  'missing_letters',
  'typing_recall',
  'listening_choice',
];

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/**
 * Collect all learned (non-suspended) vocabulary items, ordered so cards closest
 * to forgetting (lowest stability / earliest due) appear first.
 */
export function getLearnedReviewPool(
  allVocab: readonly VocabItem[],
  srsMap: Record<string, SrsCardState>,
  fsrsMap?: Record<string, FsrsCardRecord>,
): VocabItem[] {
  const learned: Array<{ card: VocabItem; priority: number }> = [];

  for (const card of allVocab) {
    const fsrs = fsrsMap?.[card.id];
    if (fsrs?.suspended) {
      continue;
    }
    const legacy = srsMap[card.id];
    const isLearned = Boolean(
      legacy || (fsrs && (fsrs.reps > 0 || fsrs.state !== 0)),
    );
    if (!isLearned) {
      continue;
    }
    const priority = fsrs?.due ?? legacy?.nextReview ?? 0;
    learned.push({ card, priority });
  }

  learned.sort((a, b) => a.priority - b.priority);
  return learned.map((entry) => entry.card);
}

/**
 * Pick realistic distractors: prefer same topic & same POS, excluding the target
 * word and its direct synonyms.
 */
export function pickSmartDistractors(
  target: VocabItem,
  allVocab: readonly VocabItem[],
  count: number = 3,
  rng: () => number = Math.random,
): VocabItem[] {
  const targetWord = target.word.trim().toLowerCase();
  const targetMeaning = target.meaning_vi.trim().toLowerCase();
  const synSet = new Set(
    (target.synonyms ?? []).map((s) => s.trim().toLowerCase()),
  );

  const tier1: VocabItem[] = [];
  const tier2: VocabItem[] = [];
  const tier3: VocabItem[] = [];

  for (const cand of allVocab) {
    const w = cand.word.trim().toLowerCase();
    if (
      cand.id === target.id ||
      w === targetWord ||
      synSet.has(w) ||
      cand.meaning_vi.trim().toLowerCase() === targetMeaning
    ) {
      continue;
    }
    if (cand.topic === target.topic && cand.pos === target.pos) {
      tier1.push(cand);
    } else if (cand.topic === target.topic || cand.pos === target.pos) {
      tier2.push(cand);
    } else {
      tier3.push(cand);
    }
  }

  const picked: VocabItem[] = [];
  const seen = new Set<string>();
  for (const bucket of [tier1, tier2, tier3]) {
    if (picked.length >= count) {
      break;
    }
    for (const item of shuffleWithRng(bucket, rng)) {
      if (picked.length >= count) {
        break;
      }
      const key = item.word.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        picked.push(item);
      }
    }
  }

  return picked;
}

/**
 * Mask ~45% of letters in a word or phrase while always showing the first letter
 * of each word and keeping spaces / hyphens / apostrophes intact.
 */
export function buildMissingLettersMask(
  word: string,
  rng: () => number = Math.random,
): MissingLetterSlot[] {
  const chars = Array.from(word.trim());
  const maskableIndices: number[] = [];

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const isLetter = /[a-zA-Z]/.test(ch);
    const prev = i > 0 ? chars[i - 1]! : ' ';
    const isWordStart = i === 0 || !/[a-zA-Z]/.test(prev);
    if (isLetter && !isWordStart) {
      maskableIndices.push(i);
    }
  }

  const targetMaskCount =
    maskableIndices.length <= 1
      ? maskableIndices.length
      : Math.max(1, Math.round(maskableIndices.length * 0.5));

  const shuffled = shuffleWithRng(maskableIndices, rng);
  const maskedSet = new Set<number>(shuffled.slice(0, targetMaskCount));

  return chars.map((char, idx) => ({
    char,
    isLetter: /[a-zA-Z]/.test(char),
    masked: maskedSet.has(idx),
  }));
}

export function formatMaskedSlots(slots: readonly MissingLetterSlot[]): string {
  return slots.map((s) => (s.masked ? '_' : s.char)).join('');
}

export function evaluateGameTextAnswer(
  input: string,
  targetWord: string,
): TypingEvaluation {
  return evaluateTypingAttempt(input, targetWord);
}

export function buildReviewGameQuestions(params: {
  pool: readonly VocabItem[];
  allVocab: readonly VocabItem[];
  mode: ReviewGameMode;
  count?: number;
  rng?: () => number;
}): ReviewGameQuestion[] {
  const rng = params.rng ?? Math.random;
  const count = Math.max(1, Math.min(params.count ?? 10, params.pool.length));
  if (params.pool.length === 0) {
    return [];
  }

  // Pick from top priority items with slight shuffle for freshness
  const windowSize = Math.min(params.pool.length, Math.max(count * 2, count));
  const selectedCards = shuffleWithRng(
    params.pool.slice(0, windowSize),
    rng,
  ).slice(0, count);

  const mixedTypes = shuffleWithRng(ALL_CONCRETE_TYPES, rng);

  return selectedCards.map((card, idx) => {
    const type: ConcreteGameType =
      params.mode === 'mixed'
        ? mixedTypes[idx % mixedTypes.length]!
        : params.mode;

    if (type === 'multiple_choice') {
      const choiceDirection = idx % 2 === 0 ? 'en_to_vi' : 'vi_to_en';
      const distractors = pickSmartDistractors(card, params.allVocab, 3, rng);
      const rawOptions: GameChoiceOption[] = [card, ...distractors].map(
        (item) => ({
          id: item.id,
          label: choiceDirection === 'en_to_vi' ? item.meaning_vi : item.word,
          sublabel:
            choiceDirection === 'en_to_vi'
              ? undefined
              : `(${item.pos}) ${item.ipa}`,
          isCorrect: item.id === card.id,
        }),
      );
      return {
        id: `q-${card.id}-${idx}`,
        type,
        card,
        choiceDirection,
        options: shuffleWithRng(rawOptions, rng),
      };
    }

    if (type === 'listening_choice') {
      const distractors = pickSmartDistractors(card, params.allVocab, 3, rng);
      const rawOptions: GameChoiceOption[] = [card, ...distractors].map(
        (item) => ({
          id: item.id,
          label: item.word,
          sublabel: item.meaning_vi,
          isCorrect: item.id === card.id,
        }),
      );
      return {
        id: `q-${card.id}-${idx}`,
        type,
        card,
        options: shuffleWithRng(rawOptions, rng),
      };
    }

    if (type === 'cloze_fill') {
      const cloze = buildClozePrompt(card.example_en, card);
      return {
        id: `q-${card.id}-${idx}`,
        type,
        card,
        clozeSentence: cloze.maskedSentence,
        firstLetterHint: cloze.firstLetterHint,
      };
    }

    if (type === 'missing_letters') {
      const letterSlots = buildMissingLettersMask(card.word, rng);
      return {
        id: `q-${card.id}-${idx}`,
        type,
        card,
        letterSlots,
      };
    }

    // typing_recall
    const cloze = buildClozePrompt(card.example_en, card);
    return {
      id: `q-${card.id}-${idx}`,
      type: 'typing_recall',
      card,
      firstLetterHint: cloze.firstLetterHint,
    };
  });
}
