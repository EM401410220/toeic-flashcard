export const DAY_MS = 24 * 60 * 60 * 1000;

export type ExamScheduleMode = 'normal' | 'cram' | 'maintenance';

export interface ExamSchedulingProfile {
  mode: ExamScheduleMode;
  daysToExam: number | null;
  effectiveRetention: number;
  maxIntervalDays: number;
}

export function parseExamDateMs(targetExamDate: string | null): number | null {
  if (!targetExamDate || typeof targetExamDate !== 'string') {
    return null;
  }
  const trimmed = targetExamDate.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const utcDate = new Date(utcMs);
  if (
    Number.isNaN(utcMs) ||
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

export function getDaysToExam(
  targetExamDate: string | null,
  now: number = Date.now(),
): number | null {
  const examUtcMs = parseExamDateMs(targetExamDate);
  if (examUtcMs === null) {
    return null;
  }
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const nowDate = new Date(safeNow);
  const todayUtcMs = Date.UTC(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  );
  return Math.round((examUtcMs - todayUtcMs) / DAY_MS);
}

export function computeExamSchedulingProfile(
  targetExamDate: string | null,
  baseRetention: number,
  now: number = Date.now(),
): ExamSchedulingProfile {
  const clampedBase = Math.min(0.95, Math.max(0.7, baseRetention));
  const daysToExam = getDaysToExam(targetExamDate, now);

  if (daysToExam === null) {
    return {
      mode: 'normal',
      daysToExam: null,
      effectiveRetention: clampedBase,
      maxIntervalDays: 36500,
    };
  }

  if (daysToExam < 0) {
    return {
      mode: 'maintenance',
      daysToExam,
      effectiveRetention: Math.min(clampedBase, 0.85),
      maxIntervalDays: 36500,
    };
  }

  if (daysToExam <= 30) {
    return {
      mode: 'cram',
      daysToExam,
      effectiveRetention: Math.min(
        0.95,
        Number((clampedBase + 0.03).toFixed(2)),
      ),
      maxIntervalDays: Math.max(1, Math.floor(daysToExam * 0.6)),
    };
  }

  return {
    mode: 'normal',
    daysToExam,
    effectiveRetention: clampedBase,
    maxIntervalDays: 36500,
  };
}

export function applyExamIntervalCap(
  scheduledDays: number,
  dueMs: number,
  now: number,
  targetExamDate: string | null,
  baseRetention: number = 0.9,
): { dueMs: number; scheduledDays: number } {
  const profile = computeExamSchedulingProfile(
    targetExamDate,
    baseRetention,
    now,
  );
  if (
    profile.mode === 'cram' &&
    scheduledDays >= 1 &&
    scheduledDays > profile.maxIntervalDays
  ) {
    const cappedDays = profile.maxIntervalDays;
    return {
      scheduledDays: cappedDays,
      dueMs: now + cappedDays * DAY_MS,
    };
  }
  return { dueMs, scheduledDays };
}
