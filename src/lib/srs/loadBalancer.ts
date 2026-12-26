import type { FsrsCardRecord, FsrsSettings } from '../../types/vocab';

const DAY_MS = 24 * 60 * 60 * 1000;

export function clampDesiredRetention(value: number): number {
  if (!Number.isFinite(value)) {
    return 0.9;
  }
  return Math.min(0.95, Math.max(0.7, Number(value.toFixed(2))));
}

function getLocalDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDailyDueCountMap(
  fsrsMap: Record<string, FsrsCardRecord>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const record of Object.values(fsrsMap)) {
    if (!record || record.state === 0 || record.suspended) {
      continue;
    }
    const key = getLocalDayKey(record.due);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export function applySmartFuzzAndEasyDays(
  dueMs: number,
  scheduledDays: number,
  now: number,
  fsrsMap: Record<string, FsrsCardRecord>,
  settings: Pick<FsrsSettings, 'enableFuzz' | 'easyDays'>,
  rng: () => number = Math.random,
): { dueMs: number; scheduledDays: number } {
  const easySet = new Set(settings.easyDays ?? []);
  if (scheduledDays < 2 || (!settings.enableFuzz && easySet.size === 0)) {
    return { dueMs, scheduledDays };
  }

  const maxDelta = settings.enableFuzz
    ? Math.max(1, Math.min(14, Math.round(scheduledDays * 0.1)))
    : Math.min(3, Math.floor(scheduledDays * 0.25));

  const dueCountMap = buildDailyDueCountMap(fsrsMap);
  const candidates: Array<{
    offset: number;
    candidateDueMs: number;
    candidateDays: number;
    score: number;
  }> = [];

  for (let offset = -maxDelta; offset <= maxDelta; offset += 1) {
    const candidateDays = scheduledDays + offset;
    if (candidateDays < 1) {
      continue;
    }
    const candidateDueMs = dueMs + offset * DAY_MS;
    if (candidateDueMs < now + DAY_MS * 0.5) {
      continue;
    }
    const key = getLocalDayKey(candidateDueMs);
    const weekday = new Date(candidateDueMs).getDay();
    const isEasyDay = easySet.has(weekday);
    const existingCount = dueCountMap.get(key) ?? 0;
    // Easy days carry a 2x effective load weight so ~50% fewer cards land on them
    const weight = isEasyDay ? 0.5 : 1.0;
    const score = (existingCount + 1) / weight + Math.abs(offset) * 0.02;

    candidates.push({
      offset,
      candidateDueMs,
      candidateDays,
      score,
    });
  }

  if (candidates.length === 0) {
    return { dueMs, scheduledDays };
  }

  let minScore = Infinity;
  for (const c of candidates) {
    if (c.score < minScore) {
      minScore = c.score;
    }
  }

  const bestTier = candidates.filter((c) => c.score - minScore <= 0.15);
  const pickedIndex = Math.min(
    bestTier.length - 1,
    Math.floor(Math.max(0, Math.min(0.999999, rng())) * bestTier.length),
  );
  const chosen = bestTier[pickedIndex] ?? candidates[0]!;

  return {
    dueMs: chosen.candidateDueMs,
    scheduledDays: chosen.candidateDays,
  };
}

export interface TimeBudgetSimulationInput {
  dailyNewCards: number;
  desiredRetention: number;
  avgSecondsPerReview?: number;
}

export interface TimeBudgetSimulationResult {
  reviewsPerDayAt90Days: number;
  minutesPerDayAt90Days: number;
  retentionWarning: boolean;
}

export function simulateTimeBudget(
  input: TimeBudgetSimulationInput,
): TimeBudgetSimulationResult {
  const dailyNew = Math.max(0, Math.min(200, Math.round(input.dailyNewCards)));
  const retention = clampDesiredRetention(input.desiredRetention);
  const avgSec = Math.max(3, Math.min(60, input.avgSecondsPerReview ?? 10));

  // At 90 days steady-state, each daily new card generates ongoing reviews
  // that scale inversely with (1 - retention) due to shorter FSRS intervals.
  const retentionMultiplier = 1.6 + 0.34 / Math.max(0.05, 1 - retention);
  const reviewsPerDayAt90Days = Math.round(dailyNew * retentionMultiplier);
  const minutesPerDayAt90Days = Math.max(
    0,
    Math.round((reviewsPerDayAt90Days * avgSec) / 60),
  );

  return {
    reviewsPerDayAt90Days,
    minutesPerDayAt90Days,
    retentionWarning: retention > 0.92,
  };
}
