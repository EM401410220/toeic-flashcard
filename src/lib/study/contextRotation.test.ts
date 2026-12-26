import { describe, expect, it } from 'vitest';
import {
  buildContrastDrillPairs,
  disperseNewCardsAndSiblings,
  disperseSiblings,
  selectContextSentence,
} from './contextRotation';
import type { ContextPool, FsrsCardRecord, VocabItem } from '../../types/vocab';

function makeCard(
  overrides: Partial<VocabItem> & { id: string; word: string },
): VocabItem {
  return {
    ipa: `/${overrides.word}/`,
    pos: 'n',
    meaning_vi: 'nghĩa mẫu',
    topic: 'Office & Administration',
    level: 600,
    collocations: [],
    example_en: `Default example for ${overrides.word}.`,
    example_vi: 'Ví dụ mẫu.',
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
    elapsedDays: 1,
    scheduledDays: 5,
    learningSteps: 0,
    reps: 3,
    lapses: 0,
    state: 2,
    lastReview: 1_699_900_000_000,
    ...overrides,
  };
}

describe('contextRotation (Dynamic Context, Semantic Dispersion & Contrast Drill)', () => {
  it('rotates example sentences deterministically across reps', () => {
    const card = makeCard({ id: 'c1', word: 'budget' });
    const pool: ContextPool = {
      budget: [
        'We need to approve the Q4 marketing budget.',
        'The department stayed strictly under budget.',
      ],
    };

    expect(selectContextSentence(card, 0, pool)).toBe(card.example_en);
    expect(selectContextSentence(card, 1, pool)).toBe(pool.budget![0]);
    expect(selectContextSentence(card, 2, pool)).toBe(pool.budget![1]);
    expect(selectContextSentence(card, 3, pool)).toBe(card.example_en);
  });

  it('disperses new cards so same-topic, synonym, and confusing pairs are not adjacent', () => {
    const cards: VocabItem[] = [
      makeCard({
        id: '1',
        word: 'affect',
        topic: 'Office & Administration',
        confusing_pairs: ['effect'],
      }),
      makeCard({
        id: '2',
        word: 'effect',
        topic: 'Office & Administration',
        confusing_pairs: ['affect'],
      }),
      makeCard({
        id: '3',
        word: 'invoice',
        topic: 'Finance, Banking & Accounting',
        synonyms: ['bill'],
      }),
      makeCard({
        id: '4',
        word: 'shipment',
        topic: 'Logistics, Shipping & Supply Chain',
      }),
      makeCard({
        id: '5',
        word: 'bill',
        topic: 'Finance, Banking & Accounting',
        synonyms: ['invoice'],
      }),
    ];

    const dispersed = disperseNewCardsAndSiblings(cards, cards);
    expect(dispersed).toHaveLength(5);

    const idxAffect = dispersed.findIndex((c) => c.word === 'affect');
    const idxEffect = dispersed.findIndex((c) => c.word === 'effect');
    expect(Math.abs(idxAffect - idxEffect)).toBeGreaterThan(1);

    const idxInvoice = dispersed.findIndex((c) => c.word === 'invoice');
    const idxBill = dispersed.findIndex((c) => c.word === 'bill');
    expect(Math.abs(idxInvoice - idxBill)).toBeGreaterThan(1);
  });

  it('spaces learned sibling cards onto different local calendar days and never shifts Learning (<1d) cards', () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const localDayKey = (ms: number) => {
      const d = new Date(ms);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const morningLocal = new Date(2026, 0, 10, 9, 0, 0).getTime();
    const eveningLocal = new Date(2026, 0, 10, 23, 30, 0).getTime();
    const learningDue = morningLocal + 10 * 60 * 1000;

    const cards = [
      makeCard({ id: 'a1', word: 'comply' }),
      makeCard({ id: 'a2', word: 'comply (split)' }),
      makeCard({ id: 'a3', word: 'comply (learning)' }),
      makeCard({ id: 'b1', word: 'budget' }),
    ];
    const fsrsMap: Record<string, FsrsCardRecord> = {
      a1: makeFsrs('a1', {
        due: morningLocal,
        scheduledDays: 3,
        state: 2,
        siblingGroupId: 'grp-comply',
      }),
      a2: makeFsrs('a2', {
        due: eveningLocal,
        scheduledDays: 5,
        state: 2,
        siblingGroupId: 'grp-comply',
      }),
      a3: makeFsrs('a3', {
        due: learningDue,
        scheduledDays: 0,
        state: 1,
        siblingGroupId: 'grp-comply',
      }),
      b1: makeFsrs('b1', { due: morningLocal + dayMs }),
    };

    const spaced = disperseSiblings(cards, fsrsMap);
    expect(localDayKey(spaced.a1!.due)).not.toBe(localDayKey(spaced.a2!.due));
    expect(spaced.a3!.due).toBe(learningDue);
    expect(spaced.b1!.due).toBe(morningLocal + dayMs);
  });

  it('builds Contrast Drill pairs only when cards are mature (S >= 7) or high-lapse (lapses >= 2)', () => {
    const c1 = makeCard({
      id: '1',
      word: 'adapt',
      confusing_pairs: ['adopt'],
    });
    const c2 = makeCard({
      id: '2',
      word: 'adopt',
      confusing_pairs: ['adapt'],
    });
    const c3 = makeCard({
      id: '3',
      word: 'verify',
      synonyms: ['confirm'],
    });
    const c4 = makeCard({
      id: '4',
      word: 'confirm',
      synonyms: ['verify'],
    });

    const fsrsMap: Record<string, FsrsCardRecord> = {
      '1': makeFsrs('1', { stability: 9, lapses: 0 }),
      '2': makeFsrs('2', { stability: 1, lapses: 2 }),
      '3': makeFsrs('3', { stability: 2, lapses: 0 }), // not eligible
      '4': makeFsrs('4', { stability: 8, lapses: 0 }),
    };

    const pairs = buildContrastDrillPairs([c1, c2, c3, c4], fsrsMap);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.map((c) => c.word)).toEqual(['adapt', 'adopt']);
  });
});
