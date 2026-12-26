import { describe, expect, it } from 'vitest';
import type { FsrsCardRecord } from '../../types/vocab';
import {
  applySmartFuzzAndEasyDays,
  clampDesiredRetention,
  simulateTimeBudget,
} from './loadBalancer';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('loadBalancer (Smart Fuzz, Easy Days & Time-Budget Simulator)', () => {
  it('clamps desired retention between 0.70 and 0.95', () => {
    expect(clampDesiredRetention(0.5)).toBe(0.7);
    expect(clampDesiredRetention(0.99)).toBe(0.95);
    expect(clampDesiredRetention(0.9)).toBe(0.9);
  });

  it('shifts due dates away from configured Easy Days when interval >= 2 days', () => {
    // Pick a known Monday 2026-12-28 10:00 local time
    const now = new Date(2026, 11, 28, 10, 0, 0, 0).getTime();
    const scheduledDays = 5; // nominal due = Saturday 2027-01-02 (weekday 6)
    const nominalDue = now + scheduledDays * DAY_MS;

    const fsrsMap: Record<string, FsrsCardRecord> = {};
    const result = applySmartFuzzAndEasyDays(
      nominalDue,
      scheduledDays,
      now,
      fsrsMap,
      { enableFuzz: true, easyDays: [0, 6] }, // Saturday & Sunday are Easy Days
      () => 0.5,
    );

    const resultingWeekday = new Date(result.dueMs).getDay();
    expect([0, 6]).not.toContain(resultingWeekday);
    expect(result.scheduledDays).toBeGreaterThanOrEqual(4);
    expect(result.scheduledDays).toBeLessThanOrEqual(6);
  });

  it('simulates monotonic workload growth with dailyNewCards and desiredRetention and flags > 0.92', () => {
    const base = simulateTimeBudget({
      dailyNewCards: 20,
      desiredRetention: 0.9,
    });
    const moreNew = simulateTimeBudget({
      dailyNewCards: 40,
      desiredRetention: 0.9,
    });
    const higherRet = simulateTimeBudget({
      dailyNewCards: 20,
      desiredRetention: 0.95,
    });

    expect(base.retentionWarning).toBe(false);
    expect(moreNew.reviewsPerDayAt90Days).toBeGreaterThan(
      base.reviewsPerDayAt90Days,
    );
    expect(higherRet.reviewsPerDayAt90Days).toBeGreaterThan(
      base.reviewsPerDayAt90Days,
    );
    expect(higherRet.minutesPerDayAt90Days).toBeGreaterThan(
      base.minutesPerDayAt90Days,
    );
    expect(higherRet.retentionWarning).toBe(true);
  });
});
