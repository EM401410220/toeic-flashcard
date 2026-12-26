import { describe, expect, it } from 'vitest';
import {
  applyExamIntervalCap,
  computeExamSchedulingProfile,
  getDaysToExam,
} from './examScheduler';

const DAY_MS = 24 * 60 * 60 * 1000;

function toIsoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('examScheduler (Pre-exam cram & post-exam maintenance)', () => {
  it('enters cram mode within 30 days of exam and caps long intervals', () => {
    const now = new Date(2026, 5, 1, 9, 0, 0).getTime();
    const examDate = toIsoDate(now + 10 * DAY_MS);

    expect(getDaysToExam(examDate, now)).toBe(10);
    const profile = computeExamSchedulingProfile(examDate, 0.9, now);
    expect(profile.mode).toBe('cram');
    expect(profile.effectiveRetention).toBe(0.93);
    expect(profile.maxIntervalDays).toBe(6);

    const capped = applyExamIntervalCap(
      25,
      now + 25 * DAY_MS,
      now,
      examDate,
      0.9,
    );
    expect(capped.scheduledDays).toBe(6);
    expect(capped.dueMs).toBe(now + 6 * DAY_MS);
  });

  it('treats exam day itself (daysToExam === 0) as cram with maxIntervalDays 1 and avoids DST drift', () => {
    const examDayNow = new Date(2026, 2, 10, 9, 0, 0).getTime(); // March 10
    const examToday = toIsoDate(examDayNow);
    expect(getDaysToExam(examToday, examDayNow)).toBe(0);

    const todayProfile = computeExamSchedulingProfile(
      examToday,
      0.9,
      examDayNow,
    );
    expect(todayProfile.mode).toBe('cram');
    expect(todayProfile.maxIntervalDays).toBe(1);

    // Across DST boundary (March 1 -> March 15) calendar diff must remain exact 14 days
    const beforeDst = new Date(2026, 2, 1, 9, 0, 0).getTime();
    expect(getDaysToExam('2026-03-15', beforeDst)).toBe(14);
  });

  it('switches to maintenance mode after exam date passes', () => {
    const now = new Date(2026, 5, 15, 9, 0, 0).getTime();
    const pastExam = toIsoDate(now - 2 * DAY_MS);

    const profile = computeExamSchedulingProfile(pastExam, 0.9, now);
    expect(profile.mode).toBe('maintenance');
    expect(profile.effectiveRetention).toBe(0.85);
  });
});
