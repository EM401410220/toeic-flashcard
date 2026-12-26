import { describe, expect, it } from 'vitest';
import {
  containsTargetWord,
  insertCollocationIntoSentence,
  splitTextByHighlightPhrase,
  splitTextByTargetWord,
} from './textMatch';

describe('Target word & collocation text matching (textMatch.ts)', () => {
  it('detects base word and common English inflections (-s, -ed, -ing, -ies)', () => {
    expect(
      containsTargetWord(
        'Our firm reimbursed all hotel expenses.',
        'reimburse',
      ),
    ).toBe(true);
    expect(
      containsTargetWord('Every factory complies with safety rules.', 'comply'),
    ).toBe(true);
    expect(
      containsTargetWord('Unrelated sentence about coffee.', 'reimburse'),
    ).toBe(false);
  });

  it('splits learner sentence into highlighted target-word segments', () => {
    const segments = splitTextByTargetWord(
      'We will reimburse your flight ticket.',
      'reimburse',
    );
    expect(segments).toEqual([
      { text: 'We will ', matched: false },
      { text: 'reimburse', matched: true },
      { text: ' your flight ticket.', matched: false },
    ]);
  });

  it('highlights matching collocation or fallback target word in model sentences', () => {
    const segments = splitTextByHighlightPhrase(
      'The company will reimburse employees for all approved expenses.',
      ['reimburse expenses', 'reimburse employees'],
      'reimburse',
    );
    expect(
      segments.some((s) => s.matched && s.text === 'reimburse employees'),
    ).toBe(true);
  });

  it('inserts clicked collocation cleanly with spacing', () => {
    expect(insertCollocationIntoSentence('', 'reimburse expenses')).toBe(
      'reimburse expenses',
    );
    expect(
      insertCollocationIntoSentence('We always', 'reimburse expenses'),
    ).toBe('We always reimburse expenses');
  });

  it('matches phrasal verbs, CVC-doubled verbs, hyphenated forms, and irregular inflections', () => {
    expect(
      containsTargetWord(
        'The two airlines entered into a codeshare agreement.',
        'enter into',
      ),
    ).toBe(true);
    expect(
      containsTargetWord(
        'Administration quickly sorted out the room booking.',
        'sort out',
      ),
    ).toBe(true);
    expect(
      containsTargetWord(
        'External auditors concurred with the assessment.',
        'concur',
      ),
    ).toBe(true);
    expect(
      containsTargetWord(
        'Modern buyers resist aggressive hard-sell tactics.',
        'hard sell',
      ),
    ).toBe(true);
    expect(
      containsTargetWord(
        'Several engineers brought up server latency.',
        'bring up',
      ),
    ).toBe(true);
    expect(
      containsTargetWord('Clerks restocked the beverage shelves.', 'shelf'),
    ).toBe(true);
  });
});
