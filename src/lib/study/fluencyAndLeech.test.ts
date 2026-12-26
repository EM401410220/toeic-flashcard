import { describe, expect, it } from 'vitest';
import {
  buildFluencySprintQueue,
  countFastRecall,
  filterValidLatencyMs,
  findSimilarAndConfusingWords,
  getLeechCards,
  isCardLeech,
} from './fluencyAndLeech';
import type {
  FsrsCardRecord,
  ReviewLogEntry,
  VocabItem,
} from '../../types/vocab';

function makeCard(
  overrides: Partial<VocabItem> & { id: string; word: string },
): VocabItem {
  return {
    ipa: `/${overrides.word}/`,
    pos: 'v',
    meaning_vi: 'nghĩa mẫu',
    topic: 'Office & Administration',
    level: 600,
    collocations: [],
    example_en: `Example with ${overrides.word}.`,
    example_vi: 'Ví dụ.',
    visual_query: overrides.word,
    image_path: '',
    image_fallback_text: overrides.word,
    source: 'test',
    ...overrides,
  };
}

function makeFsrs(
  cardId: string,
  overrides: Partial<FsrsCardRecord> = {},
): FsrsCardRecord {
  return {
    cardId,
    due: 1_700_000_000_000,
    stability: 10,
    difficulty: 5,
    elapsedDays: 2,
    scheduledDays: 7,
    learningSteps: 0,
    reps: 4,
    lapses: 0,
    state: 2,
    lastReview: 1_699_900_000_000,
    ...overrides,
  };
}

function makeLog(
  cardId: string,
  latency: number | null,
  reviewTime = 1_700_000_000_000,
): ReviewLogEntry {
  return {
    id: `${cardId}-${reviewTime}`,
    card_id: cardId,
    rating: 3,
    review_time: reviewTime,
    response_latency_ms: latency,
    elapsed_days: 1,
    scheduled_days: 3,
    state_before: 2,
    stability_after: 10,
    difficulty_after: 5,
  };
}

describe('fluencyAndLeech (Latency Filtering, Fluency Sprint & Leech Clinic)', () => {
  it('excludes AFK response latency > 30,000ms and negative values as null', () => {
    expect(filterValidLatencyMs(1250)).toBe(1250);
    expect(filterValidLatencyMs(30_000)).toBe(30_000);
    expect(filterValidLatencyMs(30_001)).toBeNull();
    expect(filterValidLatencyMs(-100)).toBeNull();
    expect(filterValidLatencyMs(null)).toBeNull();
  });

  it('filters Fluency Sprint queue to mature (S >= 7) slow cards (> 3500ms) with 0 new cards', () => {
    const c1 = makeCard({ id: 'slow-mature', word: 'reimburse' });
    const c2 = makeCard({ id: 'fast-mature', word: 'budget' });
    const c3 = makeCard({ id: 'slow-young', word: 'invoice' });
    const c4 = makeCard({ id: 'new-card', word: 'account' });
    const c5 = makeCard({ id: 'afk-mature', word: 'audit' });

    const fsrsMap: Record<string, FsrsCardRecord> = {
      'slow-mature': makeFsrs('slow-mature', { stability: 12 }),
      'fast-mature': makeFsrs('fast-mature', { stability: 15 }),
      'slow-young': makeFsrs('slow-young', { stability: 3 }),
      'afk-mature': makeFsrs('afk-mature', { stability: 14 }),
    };

    const logs: ReviewLogEntry[] = [
      makeLog('slow-mature', 4800, 1000),
      makeLog('fast-mature', 1400, 1000),
      makeLog('slow-young', 5200, 1000),
      makeLog('afk-mature', 45_000, 1000), // AFK -> excluded
      makeLog('afk-mature', 1800, 900),
    ];

    const queue = buildFluencySprintQueue([c1, c2, c3, c4, c5], fsrsMap, logs);
    expect(queue.map((c) => c.id)).toEqual(['slow-mature']);
    expect(countFastRecall(logs, 2000)).toBe(2);
  });

  it('flags leeches at lapses >= 5 and finds similar/confusing lookalike words', () => {
    const adapt = makeCard({
      id: 'c1',
      word: 'adapt',
      confusing_pairs: ['adopt'],
      synonyms: ['adjust'],
    });
    const adopt = makeCard({ id: 'c2', word: 'adopt' });
    const adept = makeCard({ id: 'c3', word: 'adept' });
    const invoice = makeCard({ id: 'c4', word: 'invoice' });

    expect(isCardLeech(makeFsrs('c1', { lapses: 4 }))).toBe(false);
    expect(isCardLeech(makeFsrs('c1', { lapses: 5 }))).toBe(true);

    const fsrsMap: Record<string, FsrsCardRecord> = {
      c1: makeFsrs('c1', { lapses: 5 }),
      c2: makeFsrs('c2', { lapses: 1 }),
    };

    const leeches = getLeechCards([adapt, adopt, adept, invoice], fsrsMap);
    expect(leeches.map((c) => c.id)).toEqual(['c1']);

    const similar = findSimilarAndConfusingWords(adapt, [
      adapt,
      adopt,
      adept,
      invoice,
    ]);
    const similarWords = similar.map((c) => c.word);
    expect(similarWords).toContain('adopt');
    expect(similarWords).toContain('adept');
    expect(similarWords).not.toContain('invoice');
  });
});
