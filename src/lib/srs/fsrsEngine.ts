import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card,
  type FSRS,
  type Grade,
} from 'ts-fsrs';
import type {
  FsrsCardRecord,
  FsrsCardStateKind,
  FsrsRatingValue,
  FsrsSettings,
  MemoryLevel,
  ReviewLogEntry,
  SrsCardState,
  VocabItem,
} from '../../types/vocab';
import { LEVEL_INTERVAL_MS } from '../../utils/srs';
import {
  applyExamIntervalCap,
  computeExamSchedulingProfile,
} from './examScheduler';
import {
  applySmartFuzzAndEasyDays,
  clampDesiredRetention,
} from './loadBalancer';
import { createReviewLogEntry } from './reviewLog';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DATE_MS = 8.64e15;

function clampDateMs(ms: unknown, fallback: number): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) {
    return fallback;
  }
  return Math.abs(ms) <= MAX_DATE_MS ? ms : fallback;
}

function nonNegInt(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
}

export const DEFAULT_FSRS_SETTINGS: FsrsSettings = {
  ratingMode: '2-button',
  desiredRetention: 0.9,
  enableFuzz: true,
  easyDays: [],
  dailyNewCardLimit: 20,
  backlogRescueActive: false,
  backlogDailyLimit: 70,
  targetExamDate: null,
};

const MIGRATION_STABILITY_BY_LEVEL: Record<MemoryLevel, number> = {
  1: 0.5,
  2: 1.5,
  3: 4,
  4: 10,
  5: 30,
};

const MIGRATION_DAYS_BY_LEVEL: Record<MemoryLevel, number> = {
  1: 0,
  2: 1,
  3: 3,
  4: 7,
  5: 30,
};

const DEFAULT_FSRS_INSTANCE = fsrs({
  request_retention: 0.9,
  enable_fuzz: false,
  maximum_interval: 36500,
});

function createSchedulerForSettings(
  settings: Pick<FsrsSettings, 'desiredRetention' | 'targetExamDate'>,
  now: number,
): FSRS {
  const baseRetention = clampDesiredRetention(settings.desiredRetention);
  const examProfile = computeExamSchedulingProfile(
    settings.targetExamDate,
    baseRetention,
    now,
  );
  return fsrs({
    request_retention: examProfile.effectiveRetention,
    enable_fuzz: false,
    maximum_interval: examProfile.maxIntervalDays,
  });
}

function toTsFsrsGrade(rating: FsrsRatingValue): Grade {
  switch (rating) {
    case 1:
      return Rating.Again;
    case 2:
      return Rating.Hard;
    case 3:
      return Rating.Good;
    case 4:
      return Rating.Easy;
  }
}

export function createInitialFsrsRecord(
  cardId: string,
  now: number = Date.now(),
): FsrsCardRecord {
  const empty = createEmptyCard(new Date(now));
  return {
    cardId,
    due: empty.due.getTime(),
    stability: empty.stability,
    difficulty: empty.difficulty,
    elapsedDays: 0,
    scheduledDays: empty.scheduled_days,
    learningSteps: empty.learning_steps,
    reps: empty.reps,
    lapses: empty.lapses,
    state: empty.state as FsrsCardStateKind,
    lastReview: null,
  };
}

export function toTsFsrsCard(
  record: FsrsCardRecord,
  fallbackNow: number = Date.now(),
): Card {
  const safeNow = clampDateMs(fallbackNow, Date.now());
  const rawState = Number(record.state);
  const state = (
    Number.isFinite(rawState)
      ? Math.min(3, Math.max(0, Math.round(rawState)))
      : 0
  ) as State;
  const safeDueMs = clampDateMs(record.due, safeNow);
  const isNew = state === State.New;
  const safeLastReviewMs = clampDateMs(
    record.lastReview,
    clampDateMs(safeDueMs - DAY_MS, safeNow - DAY_MS),
  );

  const rawStability = Number(record.stability);
  const stability = isNew
    ? 0
    : Number.isFinite(rawStability)
      ? Math.max(0.1, rawStability)
      : 0.1;

  const rawDifficulty = Number(record.difficulty);
  const difficulty = isNew
    ? 0
    : Number.isFinite(rawDifficulty)
      ? Math.min(10, Math.max(1, rawDifficulty))
      : 5;

  return {
    due: new Date(safeDueMs),
    stability,
    difficulty,
    scheduled_days: nonNegInt(record.scheduledDays),
    learning_steps: nonNegInt(record.learningSteps),
    reps: nonNegInt(record.reps),
    lapses: nonNegInt(record.lapses),
    state,
    last_review: isNew ? undefined : new Date(safeLastReviewMs),
  };
}

export function computeRetrievability(
  record: FsrsCardRecord | undefined,
  now: number = Date.now(),
): number {
  if (!record) {
    return 0;
  }
  const safeNow = clampDateMs(now, Date.now());
  const tsCard = toTsFsrsCard(record, safeNow);
  if (tsCard.state === State.New) {
    return 0;
  }
  const value = DEFAULT_FSRS_INSTANCE.retrievability(tsCard, new Date(safeNow));
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

export function migrateLegacySrsToFsrs(
  legacyMap: Record<string, SrsCardState>,
  existingFsrsMap: Record<string, FsrsCardRecord> = {},
  now: number = Date.now(),
): Record<string, FsrsCardRecord> {
  const safeNow = clampDateMs(now, Date.now());
  const merged: Record<string, FsrsCardRecord> = { ...existingFsrsMap };

  for (const [id, legacy] of Object.entries(legacyMap)) {
    if (!legacy || typeof legacy !== 'object') {
      continue;
    }
    const cardId = legacy.cardId || id;
    if (merged[cardId]) {
      continue;
    }

    const rawLevel = Number(legacy.level ?? 1);
    const level = (
      Number.isFinite(rawLevel)
        ? Math.min(5, Math.max(1, Math.round(rawLevel)))
        : 1
    ) as MemoryLevel;
    const intervalMs = LEVEL_INTERVAL_MS[level] ?? DAY_MS;

    const safeDue =
      typeof legacy.nextReview === 'number' &&
      Number.isFinite(legacy.nextReview) &&
      Math.abs(legacy.nextReview) <= MAX_DATE_MS &&
      legacy.nextReview > 0
        ? legacy.nextReview
        : safeNow + intervalMs;

    const defaultLastReview = clampDateMs(
      Math.min(safeNow, safeDue - intervalMs),
      safeNow - DAY_MS,
    );
    const synthesizedLastReview = clampDateMs(
      legacy.lastReviewedAt,
      defaultLastReview,
    );

    const scheduledDays = MIGRATION_DAYS_BY_LEVEL[level];
    const elapsedDays = Math.max(
      0,
      Math.round((safeNow - synthesizedLastReview) / DAY_MS),
    );

    merged[cardId] = {
      cardId,
      due: safeDue,
      stability: MIGRATION_STABILITY_BY_LEVEL[level],
      difficulty: 5,
      elapsedDays,
      scheduledDays,
      learningSteps: level === 1 ? 1 : 0,
      reps: level,
      lapses: nonNegInt(legacy.lapses),
      state: (level === 1 ? State.Learning : State.Review) as FsrsCardStateKind,
      lastReview: synthesizedLastReview,
    };
  }

  return merged;
}

export function syncFsrsToLegacySrs(record: FsrsCardRecord): SrsCardState {
  let level: MemoryLevel;
  if (
    record.state === State.Learning ||
    record.state === State.Relearning ||
    record.stability < 1
  ) {
    level = 1;
  } else if (record.stability < 3) {
    level = 2;
  } else if (record.stability < 7) {
    level = 3;
  } else if (record.stability < 21) {
    level = 4;
  } else {
    level = 5;
  }

  return {
    cardId: record.cardId,
    level,
    nextReview: record.due,
    lastReviewedAt: record.lastReview,
    lapses: record.lapses,
  };
}

export function syncAllFsrsToLegacySrs(
  fsrsMap: Record<string, FsrsCardRecord>,
  existingLegacy: Record<string, SrsCardState> = {},
): Record<string, SrsCardState> {
  const next: Record<string, SrsCardState> = { ...existingLegacy };
  for (const [cardId, record] of Object.entries(fsrsMap)) {
    if (!record || record.state === State.New) {
      continue;
    }
    next[cardId] = syncFsrsToLegacySrs(record);
  }
  return next;
}

export interface ReviewWithFsrsInput {
  cardId: string;
  prevRecord?: FsrsCardRecord;
  rating: FsrsRatingValue;
  now?: number;
  responseLatencyMs?: number | null;
  settings?: FsrsSettings;
  allFsrsMap?: Record<string, FsrsCardRecord>;
  rng?: () => number;
}

export interface ReviewWithFsrsOutput {
  record: FsrsCardRecord;
  legacyState: SrsCardState;
  log: ReviewLogEntry;
}

export function reviewWithFsrs(
  input: ReviewWithFsrsInput,
): ReviewWithFsrsOutput {
  const now = clampDateMs(input.now, Date.now());
  const settings = input.settings ?? DEFAULT_FSRS_SETTINGS;
  const allFsrsMap = input.allFsrsMap ?? {};

  const baseRecord =
    input.prevRecord ?? createInitialFsrsRecord(input.cardId, now);
  const tsCard = toTsFsrsCard(baseRecord, now);
  const scheduler = createSchedulerForSettings(settings, now);
  const grade = toTsFsrsGrade(input.rating);

  const scheduled = scheduler.next(tsCard, new Date(now), grade);
  const nextCard = scheduled.card;

  let dueMs = clampDateMs(nextCard.due.getTime(), now);
  let scheduledDays = nonNegInt(nextCard.scheduled_days);

  // Run Smart Fuzz & Easy Days BEFORE Exam Cram cap so fuzz never overshoots maxIntervalDays
  if (scheduledDays >= 2) {
    const balanced = applySmartFuzzAndEasyDays(
      dueMs,
      scheduledDays,
      now,
      allFsrsMap,
      settings,
      input.rng,
    );
    dueMs = balanced.dueMs;
    scheduledDays = balanced.scheduledDays;
  }

  if (scheduledDays >= 1) {
    const examAdjusted = applyExamIntervalCap(
      scheduledDays,
      dueMs,
      now,
      settings.targetExamDate,
      settings.desiredRetention,
    );
    dueMs = examAdjusted.dueMs;
    scheduledDays = examAdjusted.scheduledDays;
  }

  const validLastReview =
    typeof baseRecord.lastReview === 'number' &&
    Number.isFinite(baseRecord.lastReview) &&
    Math.abs(baseRecord.lastReview) <= MAX_DATE_MS
      ? baseRecord.lastReview
      : null;
  const elapsedDays =
    validLastReview !== null
      ? Math.max(0, Math.round((now - validLastReview) / DAY_MS))
      : 0;

  const safeStability = Number.isFinite(nextCard.stability)
    ? nextCard.stability
    : tsCard.stability;
  const safeDifficulty = Number.isFinite(nextCard.difficulty)
    ? nextCard.difficulty
    : tsCard.difficulty;

  const nextRecord: FsrsCardRecord = {
    ...baseRecord,
    cardId: input.cardId,
    due: dueMs,
    stability: safeStability,
    difficulty: safeDifficulty,
    elapsedDays,
    scheduledDays,
    learningSteps: nonNegInt(nextCard.learning_steps),
    reps: nonNegInt(nextCard.reps),
    lapses: nonNegInt(nextCard.lapses),
    state: nextCard.state as FsrsCardStateKind,
    lastReview: now,
    isLeech: baseRecord.isLeech || nonNegInt(nextCard.lapses) >= 5,
  };

  const log = createReviewLogEntry({
    cardId: input.cardId,
    rating: input.rating,
    reviewTime: now,
    responseLatencyMs: input.responseLatencyMs,
    elapsedDays,
    scheduledDays,
    stateBefore: tsCard.state as FsrsCardStateKind,
    stabilityAfter: nextRecord.stability,
    difficultyAfter: nextRecord.difficulty,
  });

  return {
    record: nextRecord,
    legacyState: syncFsrsToLegacySrs(nextRecord),
    log,
  };
}

export function fastForwardFsrsForDemo(
  fsrsMap: Record<string, FsrsCardRecord>,
  allVocab: readonly VocabItem[],
  now: number = Date.now(),
): Record<string, FsrsCardRecord> {
  const next: Record<string, FsrsCardRecord> = {};
  const entries = Object.entries(fsrsMap);

  if (entries.length === 0) {
    for (const card of allVocab.slice(0, 3)) {
      next[card.id] = {
        cardId: card.id,
        due: now - 1000,
        stability: 0.5,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 0,
        learningSteps: 1,
        reps: 1,
        lapses: 0,
        state: State.Learning as FsrsCardStateKind,
        lastReview: now - 10 * 60 * 1000,
      };
    }
    return next;
  }

  for (const [id, record] of entries) {
    next[id] = {
      ...record,
      due: now - 1000,
      lastReview: record.lastReview ?? now - DAY_MS,
    };
  }
  return next;
}

export function getFsrsDueCards(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
  now: number = Date.now(),
): VocabItem[] {
  const dueLearned: VocabItem[] = [];
  const enrolledNew: VocabItem[] = [];
  const unlearned: VocabItem[] = [];

  for (const card of cards) {
    const record = fsrsMap[card.id];
    if (record?.suspended) {
      continue;
    }
    if (!record) {
      unlearned.push(card);
    } else if (record.state === State.New) {
      enrolledNew.push(card);
    } else if (record.due <= now) {
      dueLearned.push(card);
    }
  }

  dueLearned.sort(
    (a, b) => (fsrsMap[a.id]?.due ?? 0) - (fsrsMap[b.id]?.due ?? 0),
  );
  enrolledNew.sort(
    (a, b) => (fsrsMap[a.id]?.due ?? 0) - (fsrsMap[b.id]?.due ?? 0),
  );

  return [...dueLearned, ...enrolledNew, ...unlearned];
}
