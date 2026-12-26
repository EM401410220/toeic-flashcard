import type {
  FsrsCardRecord,
  ReviewLogEntry,
  StudyPreferences,
  VocabItem,
} from '../../types/vocab';
import { getLocalDateKey } from '../../utils/gmailSync';
import { sanitizeResponseLatency } from '../srs/reviewLog';
import {
  FLUENCY_FAST_THRESHOLD_MS,
  FLUENCY_MIN_STABILITY_DAYS,
} from '../study/fluencyAndLeech';

const ROLLING_WINDOW_DAYS = 30;

function toLocalMidnight(ms: number): Date {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function buildActiveDaySet(logs: readonly ReviewLogEntry[]): Set<string> {
  const days = new Set<string>();
  for (const log of logs) {
    if (
      typeof log.review_time === 'number' &&
      Number.isFinite(log.review_time)
    ) {
      days.add(getLocalDateKey(new Date(log.review_time)));
    }
  }
  return days;
}

export interface ConsistencyScoreResult {
  score: number;
  activeDaysIn30: number;
  expectedActiveDays: number;
  allowedRestDays: number;
}

export function computeConsistencyScore(
  logs: readonly ReviewLogEntry[],
  now: number = Date.now(),
  restDaysPerWeek = 2,
): ConsistencyScoreResult {
  const safeRest = Math.max(0, Math.min(6, restDaysPerWeek));
  const allowedRestDays = Math.floor((ROLLING_WINDOW_DAYS / 7) * safeRest);
  const expectedActiveDays = Math.max(1, ROLLING_WINDOW_DAYS - allowedRestDays);
  const activeDays = buildActiveDaySet(logs);
  const anchor = toLocalMidnight(now);

  let activeDaysIn30 = 0;
  for (let offset = 0; offset < ROLLING_WINDOW_DAYS; offset += 1) {
    const day = new Date(
      anchor.getFullYear(),
      anchor.getMonth(),
      anchor.getDate() - offset,
    );
    if (activeDays.has(getLocalDateKey(day))) {
      activeDaysIn30 += 1;
    }
  }

  const score = Math.min(
    100,
    Math.round((activeDaysIn30 / expectedActiveDays) * 100),
  );

  return {
    score,
    activeDaysIn30,
    expectedActiveDays,
    allowedRestDays,
  };
}

export function getTodayReviewCount(
  logs: readonly ReviewLogEntry[],
  now: number = Date.now(),
): number {
  const todayKey = getLocalDateKey(new Date(now));
  let count = 0;
  for (const log of logs) {
    if (
      typeof log.review_time === 'number' &&
      Number.isFinite(log.review_time) &&
      getLocalDateKey(new Date(log.review_time)) === todayKey
    ) {
      count += 1;
    }
  }
  return count;
}

export function isMicroFloorMetToday(
  logs: readonly ReviewLogEntry[],
  now: number = Date.now(),
  targetCards = 5,
): boolean {
  const safeTarget = Math.max(1, Math.round(targetCards));
  return getTodayReviewCount(logs, now) >= safeTarget;
}

export function needsGentleTwoDayNudge(
  logs: readonly ReviewLogEntry[],
  now: number = Date.now(),
): boolean {
  const pastLogs = logs.filter(
    (log) =>
      typeof log.review_time === 'number' &&
      Number.isFinite(log.review_time) &&
      log.review_time <= now,
  );
  if (pastLogs.length === 0) {
    return false;
  }

  const activeDays = buildActiveDaySet(pastLogs);
  const anchor = toLocalMidnight(now);
  if (activeDays.has(getLocalDateKey(anchor))) {
    return false;
  }

  let consecutiveMissedDays = 0;
  for (let offset = 1; offset <= ROLLING_WINDOW_DAYS; offset += 1) {
    const day = new Date(
      anchor.getFullYear(),
      anchor.getMonth(),
      anchor.getDate() - offset,
    );
    if (activeDays.has(getLocalDateKey(day))) {
      break;
    }
    consecutiveMissedDays += 1;
  }

  return consecutiveMissedDays >= 2;
}

export interface FluencyAndMasteryResult {
  fastFluencyWordsCount: number;
  masteredCount: number;
  totalCards: number;
  masteryPercent: number;
}

export function computeFluencyAndMastery(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
  logs: readonly ReviewLogEntry[],
): FluencyAndMasteryResult {
  const latestValidLatency = new Map<
    string,
    { time: number; latency: number }
  >();

  for (const log of logs) {
    const valid = sanitizeResponseLatency(log.response_latency_ms);
    if (valid === null) {
      continue;
    }
    const prev = latestValidLatency.get(log.card_id);
    if (!prev || log.review_time >= prev.time) {
      latestValidLatency.set(log.card_id, {
        time: log.review_time,
        latency: valid,
      });
    }
  }

  let fastFluencyWordsCount = 0;
  let masteredCount = 0;

  for (const card of cards) {
    const rec = fsrsMap[card.id];
    if (rec?.suspended) {
      continue;
    }
    const latencyEntry = latestValidLatency.get(card.id);
    if (latencyEntry && latencyEntry.latency < FLUENCY_FAST_THRESHOLD_MS) {
      fastFluencyWordsCount += 1;
    }
    if (rec && rec.state !== 0 && rec.stability >= FLUENCY_MIN_STABILITY_DAYS) {
      masteredCount += 1;
    }
  }

  const totalCards = cards.length;
  const masteryPercent =
    totalCards > 0 ? Math.round((masteredCount / totalCards) * 100) : 0;

  return {
    fastFluencyWordsCount,
    masteredCount,
    totalCards,
    masteryPercent,
  };
}

export function shouldFireBedtimeReminder(
  prefs: Pick<
    StudyPreferences,
    'bedtimeReminderEnabled' | 'bedtimeReminderTime' | 'lastBedtimeNotifiedDate'
  >,
  now: number = Date.now(),
): boolean {
  if (!prefs.bedtimeReminderEnabled) {
    return false;
  }
  const timeStr = (prefs.bedtimeReminderTime ?? '22:00').trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr);
  if (!match) {
    return false;
  }

  const date = new Date(now);
  const todayKey = getLocalDateKey(date);
  if (prefs.lastBedtimeNotifiedDate === todayKey) {
    return false;
  }

  const targetMinutes = Number(match[1]) * 60 + Number(match[2]);
  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  return currentMinutes >= targetMinutes;
}
