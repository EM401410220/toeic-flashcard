import type {
  FsrsCardRecord,
  FsrsSettings,
  VocabItem,
} from '../../types/vocab';
import { computeRetrievability, getFsrsDueCards } from './fsrsEngine';

export const BACKLOG_OVERDUE_THRESHOLD = 50;
export const BACKLOG_MIN_DAILY_LIMIT = 60;
export const BACKLOG_MAX_DAILY_LIMIT = 80;

export interface BacklogDetectionResult {
  overdueCount: number;
  isBacklog: boolean;
  threshold: number;
}

export function detectBacklog(
  fsrsMap: Record<string, FsrsCardRecord>,
  now: number = Date.now(),
  threshold: number = BACKLOG_OVERDUE_THRESHOLD,
): BacklogDetectionResult {
  let overdueCount = 0;
  for (const record of Object.values(fsrsMap)) {
    if (!record || record.state === 0 || record.suspended) {
      continue;
    }
    if (record.due <= now) {
      overdueCount += 1;
    }
  }

  return {
    overdueCount,
    isBacklog: overdueCount > threshold,
    threshold,
  };
}

export function clampBacklogDailyLimit(limit: number): number {
  if (!Number.isFinite(limit)) {
    return 70;
  }
  return Math.min(
    BACKLOG_MAX_DAILY_LIMIT,
    Math.max(BACKLOG_MIN_DAILY_LIMIT, Math.round(limit)),
  );
}

export function buildBacklogTriageQueue(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
  now: number = Date.now(),
  dailyLimit: number = 70,
): VocabItem[] {
  const effectiveLimit = clampBacklogDailyLimit(dailyLimit);

  // Lock new cards to 0: only include learned cards currently overdue and not suspended
  const overdueCards = cards
    .map((card) => {
      const record = fsrsMap[card.id];
      if (
        !record ||
        record.state === 0 ||
        record.suspended ||
        record.due > now
      ) {
        return null;
      }
      return {
        card,
        due: record.due,
        retrievability: computeRetrievability(record, now),
      };
    })
    .filter(
      (
        item,
      ): item is { card: VocabItem; due: number; retrievability: number } =>
        item !== null,
    );

  // Sort by Descending Retrievability so 80-90% recall cards lock in quick wins first
  overdueCards.sort((a, b) => {
    const diff = b.retrievability - a.retrievability;
    if (Math.abs(diff) > 1e-6) {
      return diff;
    }
    return a.due - b.due;
  });

  return overdueCards.slice(0, effectiveLimit).map((item) => item.card);
}

export function buildDailySessionQueue(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
  now: number = Date.now(),
  settings: Pick<
    FsrsSettings,
    'backlogRescueActive' | 'backlogDailyLimit' | 'dailyNewCardLimit'
  >,
): VocabItem[] {
  if (settings.backlogRescueActive) {
    return buildBacklogTriageQueue(
      cards,
      fsrsMap,
      now,
      settings.backlogDailyLimit,
    );
  }

  const uncapped = getFsrsDueCards(cards, fsrsMap, now);
  const dueLearned: VocabItem[] = [];
  const newCards: VocabItem[] = [];

  for (const card of uncapped) {
    const record = fsrsMap[card.id];
    if (!record || record.state === 0) {
      newCards.push(card);
    } else {
      dueLearned.push(card);
    }
  }

  const rawNewLimit = Number(settings.dailyNewCardLimit);
  const newLimit = Number.isFinite(rawNewLimit)
    ? Math.max(0, Math.round(rawNewLimit))
    : 20;
  return [...dueLearned, ...newCards.slice(0, newLimit)];
}
