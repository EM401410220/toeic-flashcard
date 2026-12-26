import { beforeEach, describe, expect, it } from 'vitest';
import {
  appendReviewLog,
  createReviewLogEntry,
  loadReviewLogs,
  MAX_RESPONSE_LATENCY_MS,
  mergeReviewLogs,
  sanitizeResponseLatency,
} from './reviewLog';

describe('reviewLog (append-only review logging & AFK latency sanitization)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('sanitizes latency > 30,000ms or negative values to null', () => {
    expect(sanitizeResponseLatency(1250)).toBe(1250);
    expect(sanitizeResponseLatency(MAX_RESPONSE_LATENCY_MS)).toBe(30_000);
    expect(sanitizeResponseLatency(MAX_RESPONSE_LATENCY_MS + 1)).toBeNull();
    expect(sanitizeResponseLatency(-10)).toBeNull();
    expect(sanitizeResponseLatency(undefined)).toBeNull();
  });

  it('appends and merges review log entries cleanly without duplicates', () => {
    const e1 = createReviewLogEntry({
      id: 'log-1',
      cardId: 'toeic-001',
      rating: 3,
      reviewTime: 1000,
      responseLatencyMs: 2100,
      elapsedDays: 0,
      scheduledDays: 1,
      stateBefore: 0,
      stabilityAfter: 2.3,
      difficultyAfter: 2.1,
    });
    const e2 = createReviewLogEntry({
      id: 'log-2',
      cardId: 'toeic-002',
      rating: 1,
      reviewTime: 2000,
      responseLatencyMs: 45_000,
      elapsedDays: 2,
      scheduledDays: 0,
      stateBefore: 2,
      stabilityAfter: 0.9,
      difficultyAfter: 6.5,
    });

    appendReviewLog(e1);
    appendReviewLog(e2);
    const loaded = loadReviewLogs();
    expect(loaded).toHaveLength(2);
    expect(loaded[0]?.response_latency_ms).toBe(2100);
    expect(loaded[1]?.response_latency_ms).toBeNull();

    const merged = mergeReviewLogs(loaded, [
      e1,
      { ...e2, id: 'log-3', review_time: 1500 },
    ]);
    expect(merged.map((m) => m.id)).toEqual(['log-1', 'log-3', 'log-2']);
  });
});
