import { describe, expect, it } from 'vitest';
import vocabData from '../../data/vocab.json';
import {
  buildClozePrompt,
  evaluateTypingAttempt,
  levenshteinDistance,
  resolveActiveStage,
} from './activeStages';
import type {
  FsrsCardRecord,
  StudyPreferences,
  VocabItem,
} from '../../types/vocab';

function makeRecord(overrides: Partial<FsrsCardRecord> = {}): FsrsCardRecord {
  return {
    cardId: 'toeic-001',
    due: 1_700_000_000_000,
    stability: 0,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    state: 0,
    lastReview: null,
    ...overrides,
  };
}

const SAMPLE_CARD: VocabItem = {
  id: 'toeic-001',
  word: 'reimburse',
  ipa: '/ˌriːɪmˈbɜːrs/',
  pos: 'v',
  meaning_en: 'to pay back money to someone who has spent it for you',
  meaning_vi: 'hoàn tiền, bồi hoàn chi phí',
  topic: 'Finance, Banking & Accounting',
  level: 750,
  collocations: ['reimburse expenses'],
  example_en:
    'The company will reimburse employees for approved travel expenses.',
  example_vi: 'Công ty sẽ hoàn trả chi phí công tác cho nhân viên.',
  visual_query: 'receipt',
  image_path: '',
  image_fallback_text: 'reimburse',
  source: 'test',
};

describe('activeStages (4-Stage Atomic Recall & Levenshtein)', () => {
  it('stays on Stage 1 in receptive mode regardless of stability', () => {
    const prefs: StudyPreferences = {
      deckGoal: 'receptive',
      stageOverrides: {},
      customNotes: {},
    };
    const mature = makeRecord({ state: 2, stability: 25, reps: 6 });
    expect(resolveActiveStage('toeic-001', mature, prefs)).toBe(1);
  });

  it('derives Stage 1..4 from FSRS stability and respects stageOverrides in productive mode', () => {
    const prefs: StudyPreferences = {
      deckGoal: 'productive',
      stageOverrides: {},
      customNotes: {},
    };

    expect(resolveActiveStage('toeic-001', undefined, prefs)).toBe(1);
    expect(
      resolveActiveStage(
        'toeic-001',
        makeRecord({ state: 1, stability: 5, reps: 2 }),
        prefs,
      ),
    ).toBe(1);
    expect(
      resolveActiveStage(
        'toeic-001',
        makeRecord({ state: 2, stability: 1.5, reps: 2 }),
        prefs,
      ),
    ).toBe(1);
    expect(
      resolveActiveStage(
        'toeic-001',
        makeRecord({ state: 2, stability: 4.5, reps: 3 }),
        prefs,
      ),
    ).toBe(2);
    expect(
      resolveActiveStage(
        'toeic-001',
        makeRecord({ state: 2, stability: 12, reps: 4 }),
        prefs,
      ),
    ).toBe(3);
    expect(
      resolveActiveStage(
        'toeic-001',
        makeRecord({ state: 2, stability: 25, reps: 6 }),
        prefs,
      ),
    ).toBe(4);
    expect(
      resolveActiveStage(
        'toeic-001',
        makeRecord({ state: 2, stability: 25, reps: 7 }),
        prefs,
      ),
    ).toBe(3);

    const overriddenPrefs: StudyPreferences = {
      deckGoal: 'productive',
      stageOverrides: { 'toeic-001': 2 },
      customNotes: {},
    };
    expect(
      resolveActiveStage(
        'toeic-001',
        makeRecord({ state: 2, stability: 25, reps: 6 }),
        overriddenPrefs,
      ),
    ).toBe(2);
  });

  it('masks target word in Cloze prompt and provides first-letter + meaning hint', () => {
    const cloze = buildClozePrompt(SAMPLE_CARD.example_en, SAMPLE_CARD);
    expect(cloze.maskedSentence).toContain('_____');
    expect(cloze.maskedSentence.toLowerCase()).not.toContain('reimburse');
    expect(cloze.firstLetterHint).toBe('r·······e (9)');
    expect(cloze.meaningHint).toContain('hoàn tiền');
  });

  it('computes Levenshtein distance and accepts distance <= 1 with diff highlights', () => {
    expect(levenshteinDistance('reimburse', 'reimburse')).toBe(0);
    expect(levenshteinDistance('reimburs', 'reimburse')).toBe(1);
    expect(levenshteinDistance('reimburce', 'reimburse')).toBe(1);
    expect(levenshteinDistance('account', 'reimburse')).toBeGreaterThanOrEqual(
      2,
    );

    const exact = evaluateTypingAttempt('Reimburse ', 'reimburse');
    expect(exact.accepted).toBe(true);
    expect(exact.distance).toBe(0);
    expect(exact.hasTypoWarning).toBe(false);

    const typo = evaluateTypingAttempt('reimburs', 'reimburse');
    expect(typo.accepted).toBe(true);
    expect(typo.distance).toBe(1);
    expect(typo.hasTypoWarning).toBe(true);
    expect(typo.diffs.some((d) => d.kind !== 'match')).toBe(true);

    const wrong = evaluateTypingAttempt('reimbrs', 'reimburse');
    expect(wrong.accepted).toBe(false);
    expect(wrong.distance).toBe(2);
  });

  it('masks target word in Cloze across all 2,880 TOEIC cards without trailing fallback or answer leak', () => {
    const cards = vocabData as VocabItem[];
    expect(cards.length).toBe(2880);

    const failures: Array<{ id: string; word: string; example: string }> = [];
    for (const card of cards) {
      const cloze = buildClozePrompt(card.example_en, card);
      const leakedBase = new RegExp(
        `\\b${card.word
          .trim()
          .toLowerCase()
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
        'i',
      ).test(cloze.maskedSentence);
      if (
        !cloze.maskedSentence.includes('_____') ||
        cloze.maskedSentence.endsWith('(_____)') ||
        leakedBase
      ) {
        failures.push({
          id: card.id,
          word: card.word,
          example: card.example_en,
        });
      }
    }

    expect(failures).toEqual([]);
  });
});
