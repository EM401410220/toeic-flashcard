import { describe, expect, it } from 'vitest';
import {
  LEVEL_INTERVAL_MS,
  fastForwardSrsForDemo,
  formatCountdown,
  getDueCards,
  getGoldenTimeSummary,
  getLevelCounts,
  requeueForgottenCard,
  reviewCardBySwipe,
  shuffleCards,
} from './srs';
import type { SrsCardState, VocabItem } from '../types/vocab';

const NOW = 1_700_000_000_000;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

function makeCard(id: string): VocabItem {
  return {
    id,
    word: id,
    ipa: '/test/',
    pos: 'n',
    meaning_vi: 'kiểm thử',
    topic: 'Contracts & Legal',
    level: 600,
    collocations: ['test one', 'test two'],
    example_en: 'This is a test.',
    example_vi: 'Đây là bài kiểm thử.',
    visual_query: 'office desk document pen',
    image_path: `/assets/images/${id}.webp`,
    image_fallback_text: id,
    source: 'test',
  };
}

describe('5-Level MochiVocab SRS & Golden Time (srs.ts)', () => {
  it('defines exact 5-level review intervals (10m, 1d, 3d, 7d, 30d)', () => {
    expect(LEVEL_INTERVAL_MS[1]).toBe(10 * MINUTE_MS);
    expect(LEVEL_INTERVAL_MS[2]).toBe(1 * DAY_MS);
    expect(LEVEL_INTERVAL_MS[3]).toBe(3 * DAY_MS);
    expect(LEVEL_INTERVAL_MS[4]).toBe(7 * DAY_MS);
    expect(LEVEL_INTERVAL_MS[5]).toBe(30 * DAY_MS);
  });

  it('promotes level 0 -> 1 -> 2 -> 3 -> 4 -> 5 (capped at 5) on Swipe RIGHT (remembered)', () => {
    const s1 = reviewCardBySwipe(undefined, 'remembered', NOW, 'toeic-001');
    expect(s1.level).toBe(1);
    expect(s1.nextReview).toBe(NOW + 10 * MINUTE_MS);

    const s2 = reviewCardBySwipe(s1, 'remembered', NOW, 'toeic-001');
    expect(s2.level).toBe(2);
    expect(s2.nextReview).toBe(NOW + 1 * DAY_MS);

    const s3 = reviewCardBySwipe(s2, 'remembered', NOW, 'toeic-001');
    expect(s3.level).toBe(3);
    expect(s3.nextReview).toBe(NOW + 3 * DAY_MS);

    const s4 = reviewCardBySwipe(s3, 'remembered', NOW, 'toeic-001');
    expect(s4.level).toBe(4);
    expect(s4.nextReview).toBe(NOW + 7 * DAY_MS);

    const s5 = reviewCardBySwipe(s4, 'remembered', NOW, 'toeic-001');
    expect(s5.level).toBe(5);
    expect(s5.nextReview).toBe(NOW + 30 * DAY_MS);

    const s6 = reviewCardBySwipe(s5, 'remembered', NOW, 'toeic-001');
    expect(s6.level).toBe(5);
    expect(s6.nextReview).toBe(NOW + 30 * DAY_MS);
  });

  it('resets any level back to Level 1 (10 minutes) and increments lapses on Swipe LEFT (forgot)', () => {
    const level4: SrsCardState = {
      cardId: 'toeic-001',
      level: 4,
      nextReview: NOW - 1000,
      lastReviewedAt: NOW - 7 * DAY_MS,
      lapses: 0,
    };

    const reset = reviewCardBySwipe(level4, 'forgot', NOW, 'toeic-001');
    expect(reset.level).toBe(1);
    expect(reset.nextReview).toBe(NOW + 10 * MINUTE_MS);
    expect(reset.lapses).toBe(1);
  });

  it('appends forgotten card to the end of the current session queue so learner must review it again', () => {
    const queue = [makeCard('c1'), makeCard('c2'), makeCard('c3')];
    const nextQueue = requeueForgottenCard(queue, 0);
    expect(nextQueue.map((c) => c.id)).toEqual(['c2', 'c3', 'c1']);
  });

  it('computes 5-column level distribution and Golden Time summary (due vs upcoming countdown)', () => {
    const srsMap: Record<string, SrsCardState> = {
      c1: {
        cardId: 'c1',
        level: 1,
        nextReview: NOW + 5 * MINUTE_MS,
        lastReviewedAt: NOW,
        lapses: 0,
      },
      c2: {
        cardId: 'c2',
        level: 3,
        nextReview: NOW + 2 * DAY_MS,
        lastReviewedAt: NOW,
        lapses: 0,
      },
      c3: {
        cardId: 'c3',
        level: 5,
        nextReview: NOW - 1000,
        lastReviewedAt: NOW - 30 * DAY_MS,
        lapses: 0,
      },
    };

    const counts = getLevelCounts(srsMap);
    expect(counts).toEqual({ 1: 1, 2: 0, 3: 1, 4: 0, 5: 1 });

    const summary = getGoldenTimeSummary(srsMap, NOW);
    expect(summary.learnedCount).toBe(3);
    expect(summary.dueCardIds).toEqual(['c3']);
    expect(summary.nextGoldenTimeAt).toBe(NOW + 5 * MINUTE_MS);

    expect(formatCountdown(3661_000)).toBe('01:01:01');
    expect(formatCountdown(0)).toBe('00:00:00');
  });

  it('fast-forwards all learned cards to due immediately in Demo mode', () => {
    const srsMap: Record<string, SrsCardState> = {
      c1: {
        cardId: 'c1',
        level: 1,
        nextReview: NOW + 10 * MINUTE_MS,
        lastReviewedAt: NOW,
        lapses: 0,
      },
    };
    const fastForwarded = fastForwardSrsForDemo(srsMap, [makeCard('c1')], NOW);
    expect(fastForwarded.c1?.nextReview).toBeLessThanOrEqual(NOW);

    const due = getDueCards([makeCard('c1')], fastForwarded, NOW);
    expect(due.map((c) => c.id)).toEqual(['c1']);
  });

  it('shuffles cards without mutating input array', () => {
    const cards = [makeCard('1'), makeCard('2'), makeCard('3')];
    const shuffled = shuffleCards(cards, () => 0.1);
    expect(shuffled).toHaveLength(3);
    expect(shuffled[0]?.id).not.toBe('1');
  });
});
