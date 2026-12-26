import type { MemoryLevel, SrsCardState, VocabItem } from '../types/vocab';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const MEMORY_LEVELS: readonly MemoryLevel[] = [1, 2, 3, 4, 5] as const;

export const LEVEL_INTERVAL_MS: Record<MemoryLevel, number> = {
  1: 10 * MINUTE_MS, // Level 1 (Mới học): 10 phút
  2: 1 * DAY_MS, // Level 2 (Nhớ sơ sơ): 1 ngày
  3: 3 * DAY_MS, // Level 3 (Khá nhớ): 3 ngày
  4: 7 * DAY_MS, // Level 4 (Nhớ lâu): 7 ngày
  5: 30 * DAY_MS, // Level 5 (Thành thạo): 30 ngày
};

export const MEMORY_LEVEL_META: Record<
  MemoryLevel,
  { name: string; intervalLabel: string; barClass: string; badgeClass: string }
> = {
  1: {
    name: 'Mới học',
    intervalLabel: '10 phút',
    barClass: 'bg-lvl-1',
    badgeClass: 'text-lvl-1',
  },
  2: {
    name: 'Nhớ sơ sơ',
    intervalLabel: '1 ngày',
    barClass: 'bg-lvl-2',
    badgeClass: 'text-lvl-2',
  },
  3: {
    name: 'Khá nhớ',
    intervalLabel: '3 ngày',
    barClass: 'bg-lvl-3',
    badgeClass: 'text-lvl-3',
  },
  4: {
    name: 'Nhớ lâu',
    intervalLabel: '7 ngày',
    barClass: 'bg-lvl-4',
    badgeClass: 'text-lvl-4',
  },
  5: {
    name: 'Thành thạo',
    intervalLabel: '30 ngày',
    barClass: 'bg-lvl-5',
    badgeClass: 'text-lvl-5',
  },
};

export type SwipeOutcome = 'remembered' | 'forgot';

export function reviewCardBySwipe(
  prevState: SrsCardState | undefined,
  outcome: SwipeOutcome,
  now: number = Date.now(),
  cardIdFallback = '',
): SrsCardState {
  const cardId = prevState?.cardId || cardIdFallback || 'unknown-card';

  if (outcome === 'forgot') {
    return {
      cardId,
      level: 1,
      nextReview: now + LEVEL_INTERVAL_MS[1],
      lastReviewedAt: now,
      lapses: (prevState?.lapses ?? 0) + 1,
    };
  }

  const prevLevel = prevState?.level ?? 0;
  const nextLevel = Math.min(5, prevLevel + 1) as MemoryLevel;
  return {
    cardId,
    level: nextLevel,
    nextReview: now + LEVEL_INTERVAL_MS[nextLevel],
    lastReviewedAt: now,
    lapses: prevState?.lapses ?? 0,
  };
}

export function requeueForgottenCard<T>(
  queue: readonly T[],
  currentIndex: number,
): T[] {
  if (queue.length <= 1 || currentIndex < 0 || currentIndex >= queue.length) {
    return [...queue];
  }
  const forgotten = queue[currentIndex]!;
  return [
    ...queue.slice(0, currentIndex),
    ...queue.slice(currentIndex + 1),
    forgotten,
  ];
}

export function getLevelCounts(
  srsMap: Record<string, SrsCardState>,
): Record<MemoryLevel, number> {
  const counts: Record<MemoryLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const state of Object.values(srsMap)) {
    const lvl = state.level;
    if (lvl >= 1 && lvl <= 5) {
      counts[lvl as MemoryLevel] += 1;
    }
  }
  return counts;
}

export interface GoldenTimeSummary {
  learnedCount: number;
  dueCardIds: string[];
  nextGoldenTimeAt: number | null;
}

export function getGoldenTimeSummary(
  srsMap: Record<string, SrsCardState>,
  now: number = Date.now(),
): GoldenTimeSummary {
  const dueEntries: SrsCardState[] = [];
  let nextUpcoming: number | null = null;
  let learnedCount = 0;

  for (const state of Object.values(srsMap)) {
    learnedCount += 1;
    if (state.nextReview <= now) {
      dueEntries.push(state);
    } else if (nextUpcoming === null || state.nextReview < nextUpcoming) {
      nextUpcoming = state.nextReview;
    }
  }

  dueEntries.sort((a, b) => a.nextReview - b.nextReview);

  return {
    learnedCount,
    dueCardIds: dueEntries.map((s) => s.cardId),
    nextGoldenTimeAt: nextUpcoming,
  };
}

export function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, '0'))
    .join(':');
}

export function fastForwardSrsForDemo(
  srsMap: Record<string, SrsCardState>,
  allVocab: readonly VocabItem[],
  now: number = Date.now(),
): Record<string, SrsCardState> {
  const nextMap: Record<string, SrsCardState> = {};
  const keys = Object.keys(srsMap);

  if (keys.length === 0) {
    for (const card of allVocab.slice(0, 3)) {
      nextMap[card.id] = {
        cardId: card.id,
        level: 1,
        nextReview: now - 1000,
        lastReviewedAt: now - LEVEL_INTERVAL_MS[1],
        lapses: 0,
      };
    }
    return nextMap;
  }

  for (const key of keys) {
    const item = srsMap[key]!;
    nextMap[key] = {
      ...item,
      nextReview: now - 1000,
    };
  }
  return nextMap;
}

export function getGoldenDueCardsOnly(
  cards: readonly VocabItem[],
  srsMap: Record<string, SrsCardState>,
  now: number = Date.now(),
): VocabItem[] {
  return cards
    .filter((card) => {
      const st = srsMap[card.id];
      return Boolean(st && st.nextReview <= now);
    })
    .sort(
      (a, b) =>
        (srsMap[a.id]?.nextReview ?? 0) - (srsMap[b.id]?.nextReview ?? 0),
    );
}

export function getDueCards(
  cards: readonly VocabItem[],
  srsMap: Record<string, SrsCardState>,
  now: number = Date.now(),
): VocabItem[] {
  const dueLearned: VocabItem[] = [];
  const unlearned: VocabItem[] = [];

  for (const card of cards) {
    const state = srsMap[card.id];
    if (!state) {
      unlearned.push(card);
    } else if (state.nextReview <= now) {
      dueLearned.push(card);
    }
  }

  dueLearned.sort(
    (a, b) => (srsMap[a.id]?.nextReview ?? 0) - (srsMap[b.id]?.nextReview ?? 0),
  );

  return [...dueLearned, ...unlearned];
}

export function shuffleCards<T>(
  items: readonly T[],
  rng: () => number = Math.random,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  if (copy.length > 1 && copy[0] === items[0]) {
    const first = copy[0]!;
    copy[0] = copy[copy.length - 1]!;
    copy[copy.length - 1] = first;
  }
  return copy;
}
