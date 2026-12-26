import { describe, expect, it } from 'vitest';
import type {
  FsrsCardRecord,
  ReviewLogEntry,
  VocabItem,
} from '../../types/vocab';
import {
  computeConsistencyScore,
  computeFluencyAndMastery,
  getTodayReviewCount,
  isMicroFloorMetToday,
  needsGentleTwoDayNudge,
  shouldFireBedtimeReminder,
} from './consistency';

const DAY_MS = 24 * 60 * 60 * 1000;
// Local midday timestamp so calendar-day math is immune to DST edges
const NOW = new Date(2026, 11, 20, 12, 0, 0, 0).getTime();

function makeLog(
  cardId: string,
  reviewTime: number,
  latencyMs: number | null = 1200,
): ReviewLogEntry {
  return {
    id: `${cardId}-${reviewTime}`,
    card_id: cardId,
    rating: 3,
    review_time: reviewTime,
    response_latency_ms: latencyMs,
    elapsed_days: 1,
    scheduled_days: 3,
    state_before: 1,
    stability_after: 4,
    difficulty_after: 5,
  };
}

function makeCard(id: string, word = id): VocabItem {
  return {
    id,
    word,
    ipa: `/${word}/`,
    pos: 'n',
    meaning_vi: 'nghĩa',
    topic: 'Office & Administration',
    level: 600,
    collocations: [],
    example_en: `Example ${word}.`,
    example_vi: `Ví dụ ${word}.`,
    visual_query: word,
    image_path: '',
    image_fallback_text: word,
    source: 'test',
  };
}

function makeFsrs(
  cardId: string,
  stability: number,
  overrides: Partial<FsrsCardRecord> = {},
): FsrsCardRecord {
  return {
    cardId,
    due: NOW + DAY_MS,
    stability,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 7,
    learningSteps: 0,
    reps: 3,
    lapses: 0,
    state: 2,
    lastReview: NOW - DAY_MS,
    ...overrides,
  };
}

describe('consistency analytics (Module 3)', () => {
  it('computes 30-day rolling consistency score allowing 2 rest days/week (expected 22 active days) without resetting to 0', () => {
    const logs: ReviewLogEntry[] = [];
    // Active for 22 distinct days out of 30 (missing 8 days, ~2 rest days/week)
    for (let i = 0; i < 22; i += 1) {
      logs.push(makeLog(`c-${i}`, NOW - i * DAY_MS));
    }
    const full = computeConsistencyScore(logs, NOW, 2);
    expect(full.allowedRestDays).toBe(8);
    expect(full.expectedActiveDays).toBe(22);
    expect(full.activeDaysIn30).toBe(22);
    expect(full.score).toBe(100);

    // Missing yesterday & day before does NOT reset score to 0
    const partialLogs = [
      makeLog('c-a', NOW - 3 * DAY_MS),
      makeLog('c-b', NOW - 4 * DAY_MS),
      makeLog('c-c', NOW - 5 * DAY_MS),
    ];
    const partial = computeConsistencyScore(partialLogs, NOW, 2);
    expect(partial.activeDaysIn30).toBe(3);
    expect(partial.score).toBe(Math.round((3 / 22) * 100));
    expect(partial.score).toBeGreaterThan(0);
  });

  it('tracks No-Zero-Days daily micro-floor (5-10 cards)', () => {
    const logs = [
      makeLog('c-1', NOW - 10_000),
      makeLog('c-2', NOW - 20_000),
      makeLog('c-3', NOW - 30_000),
      makeLog('c-4', NOW - 40_000),
      makeLog('c-5', NOW - DAY_MS), // yesterday - excluded from today
    ];

    expect(getTodayReviewCount(logs, NOW)).toBe(4);
    expect(isMicroFloorMetToday(logs, NOW, 5)).toBe(false);

    logs.push(makeLog('c-6', NOW - 5_000));
    expect(getTodayReviewCount(logs, NOW)).toBe(5);
    expect(isMicroFloorMetToday(logs, NOW, 5)).toBe(true);
    expect(isMicroFloorMetToday(logs, NOW, 8)).toBe(false);
  });

  it('triggers gentle 2-day nudge only when >= 2 consecutive days were missed', () => {
    expect(needsGentleTwoDayNudge([], NOW)).toBe(false);
    expect(needsGentleTwoDayNudge([makeLog('c-1', NOW)], NOW)).toBe(false);
    expect(
      needsGentleTwoDayNudge([makeLog('c-1', NOW - 1 * DAY_MS)], NOW),
    ).toBe(false);
    expect(
      needsGentleTwoDayNudge([makeLog('c-1', NOW - 2 * DAY_MS)], NOW),
    ).toBe(false);
    expect(
      needsGentleTwoDayNudge([makeLog('c-1', NOW - 3 * DAY_MS)], NOW),
    ).toBe(true);
  });

  it('computes <2s fluency words count and TOEIC mastery percentage (stability >= 7 days)', () => {
    const cards = [
      makeCard('c-1'),
      makeCard('c-2'),
      makeCard('c-3'),
      makeCard('c-4'),
    ];
    const fsrsMap: Record<string, FsrsCardRecord> = {
      'c-1': makeFsrs('c-1', 10),
      'c-2': makeFsrs('c-2', 7),
      'c-3': makeFsrs('c-3', 3),
      'c-4': makeFsrs('c-4', 15, { suspended: true }),
    };
    const logs: ReviewLogEntry[] = [
      makeLog('c-1', NOW - 20_000, 3200),
      makeLog('c-1', NOW - 10_000, 1400), // latest valid < 2000ms
      makeLog('c-2', NOW - 10_000, 2400), // >= 2000ms
      makeLog('c-3', NOW - 10_000, null), // ignored
      makeLog('c-4', NOW - 10_000, 900), // suspended card excluded
    ];

    const stats = computeFluencyAndMastery(cards, fsrsMap, logs);
    expect(stats.fastFluencyWordsCount).toBe(1);
    expect(stats.masteredCount).toBe(2);
    expect(stats.masteryPercent).toBe(50);
  });

  it('evaluates 5-min bedtime reminder once per day after target time', () => {
    const evening = new Date(2026, 11, 20, 22, 5, 0, 0).getTime();
    const morning = new Date(2026, 11, 20, 9, 0, 0, 0).getTime();

    expect(
      shouldFireBedtimeReminder(
        {
          bedtimeReminderEnabled: false,
          bedtimeReminderTime: '22:00',
          lastBedtimeNotifiedDate: null,
        },
        evening,
      ),
    ).toBe(false);

    expect(
      shouldFireBedtimeReminder(
        {
          bedtimeReminderEnabled: true,
          bedtimeReminderTime: '22:00',
          lastBedtimeNotifiedDate: null,
        },
        morning,
      ),
    ).toBe(false);

    expect(
      shouldFireBedtimeReminder(
        {
          bedtimeReminderEnabled: true,
          bedtimeReminderTime: '22:00',
          lastBedtimeNotifiedDate: null,
        },
        evening,
      ),
    ).toBe(true);

    expect(
      shouldFireBedtimeReminder(
        {
          bedtimeReminderEnabled: true,
          bedtimeReminderTime: '22:00',
          lastBedtimeNotifiedDate: '2026-12-20',
        },
        evening,
      ),
    ).toBe(false);
  });
});
