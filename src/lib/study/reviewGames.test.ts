import { describe, expect, it } from 'vitest';
import type {
  FsrsCardRecord,
  SrsCardState,
  VocabItem,
} from '../../types/vocab';
import {
  buildMissingLettersMask,
  buildReviewGameQuestions,
  evaluateGameTextAnswer,
  formatMaskedSlots,
  getLearnedReviewPool,
  pickSmartDistractors,
} from './reviewGames';

const SAMPLE_VOCAB: VocabItem[] = [
  {
    id: 'toeic-001',
    word: 'reimburse',
    ipa: '/ˌriːɪmˈbɜːrs/',
    pos: 'v',
    meaning_en: 'to pay back money to someone who has spent it.',
    meaning_vi: 'hoàn tiền, bồi hoàn chi phí',
    topic: 'Finance, Banking & Accounting',
    level: 750,
    collocations: ['reimburse expenses'],
    example_en: 'The company will reimburse employees for travel expenses.',
    example_vi: 'Công ty sẽ hoàn trả chi phí đi lại cho nhân viên.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'reimburse',
    source: 'test',
  },
  {
    id: 'toeic-002',
    word: 'deposit',
    ipa: '/dɪˈpɒzɪt/',
    pos: 'v',
    meaning_en: 'to put money into a bank account.',
    meaning_vi: 'gửi tiền vào tài khoản, đặt cọc',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['deposit cash'],
    example_en: 'Branches must deposit daily cash earnings before five.',
    example_vi: 'Các chi nhánh phải nộp tiền mặt trước năm giờ.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'deposit',
    source: 'test',
  },
  {
    id: 'toeic-003',
    word: 'deduct',
    ipa: '/dɪˈdʌkt/',
    pos: 'v',
    meaning_en: 'to take away an amount from a total.',
    meaning_vi: 'khấu trừ',
    topic: 'Finance, Banking & Accounting',
    level: 600,
    collocations: ['deduct tax'],
    example_en: 'Payroll will deduct taxes automatically each month.',
    example_vi: 'Bộ phận lương sẽ tự động khấu trừ thuế hằng tháng.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'deduct',
    source: 'test',
  },
  {
    id: 'toeic-004',
    word: 'withdraw',
    ipa: '/wɪðˈdrɔː/',
    pos: 'v',
    meaning_en: 'to take money out of a bank account.',
    meaning_vi: 'rút tiền',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['withdraw cash'],
    example_en: 'Customers can withdraw cash at any partner ATM.',
    example_vi: 'Khách hàng có thể rút tiền mặt tại mọi cây ATM đối tác.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'withdraw',
    source: 'test',
  },
  {
    id: 'toeic-005',
    word: 'rent check',
    ipa: '/rent tʃek/',
    pos: 'n',
    meaning_en: 'a written order directing a bank to pay rent.',
    meaning_vi: 'séc trả tiền thuê',
    topic: 'Real Estate & Facilities',
    level: 600,
    collocations: ['mail a rent check'],
    example_en: 'Tenants switched from paper rent checks to bank drafts.',
    example_vi: 'Khách thuê chuyển từ séc trả tiền thuê sang trích nợ tự động.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'rent check',
    source: 'test',
  },
];

function deterministicRng(): () => number {
  let state = 42;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('reviewGames engine', () => {
  it('filters learned non-suspended cards sorted by earliest due timestamp', () => {
    const srsMap: Record<string, SrsCardState> = {
      'toeic-001': {
        cardId: 'toeic-001',
        level: 3,
        nextReview: 5000,
        lastReviewedAt: 1000,
        lapses: 0,
      },
      'toeic-002': {
        cardId: 'toeic-002',
        level: 2,
        nextReview: 2000,
        lastReviewedAt: 1000,
        lapses: 0,
      },
      'toeic-003': {
        cardId: 'toeic-003',
        level: 4,
        nextReview: 1000,
        lastReviewedAt: 900,
        lapses: 0,
      },
    };
    const fsrsMap: Record<string, FsrsCardRecord> = {
      'toeic-003': {
        cardId: 'toeic-003',
        due: 1000,
        stability: 5,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 5,
        learningSteps: 0,
        reps: 2,
        lapses: 0,
        state: 2,
        lastReview: 900,
        suspended: true,
      },
    };

    const pool = getLearnedReviewPool(SAMPLE_VOCAB, srsMap, fsrsMap);
    expect(pool.map((c) => c.id)).toEqual(['toeic-002', 'toeic-001']);
  });

  it('picks smart distractors prioritizing same topic and POS without duplicating target', () => {
    const distractors = pickSmartDistractors(
      SAMPLE_VOCAB[0]!,
      SAMPLE_VOCAB,
      3,
      deterministicRng(),
    );
    expect(distractors).toHaveLength(3);
    expect(distractors.every((d) => d.id !== 'toeic-001')).toBe(true);
    expect(
      distractors.every(
        (d) => d.topic === 'Finance, Banking & Accounting' && d.pos === 'v',
      ),
    ).toBe(true);
  });

  it('masks ~50% of inner letters while preserving first letter of each word and spaces', () => {
    const slots = buildMissingLettersMask('rent check', deterministicRng());
    const formatted = formatMaskedSlots(slots);
    expect(formatted[0]).toBe('r');
    expect(formatted[4]).toBe(' ');
    expect(formatted[5]).toBe('c');
    expect(formatted).toContain('_');
  });

  it('builds valid questions across mixed and individual modes with 4 unique options and typo-tolerant typing check', () => {
    const mixed = buildReviewGameQuestions({
      pool: SAMPLE_VOCAB,
      allVocab: SAMPLE_VOCAB,
      mode: 'mixed',
      count: 5,
      rng: deterministicRng(),
    });
    expect(mixed).toHaveLength(5);
    const types = new Set(mixed.map((q) => q.type));
    expect(types.size).toBe(5);

    const mc = buildReviewGameQuestions({
      pool: SAMPLE_VOCAB,
      allVocab: SAMPLE_VOCAB,
      mode: 'multiple_choice',
      count: 2,
      rng: deterministicRng(),
    });
    expect(mc[0]!.options).toHaveLength(4);
    expect(mc[0]!.options!.filter((o) => o.isCorrect)).toHaveLength(1);

    const cloze = buildReviewGameQuestions({
      pool: [SAMPLE_VOCAB[0]!],
      allVocab: SAMPLE_VOCAB,
      mode: 'cloze_fill',
      count: 1,
      rng: deterministicRng(),
    });
    expect(cloze[0]!.clozeSentence).toContain('_____');

    expect(evaluateGameTextAnswer('reimburse', 'reimburse').accepted).toBe(
      true,
    );
    expect(evaluateGameTextAnswer('reimburs', 'reimburse').accepted).toBe(true);
    expect(evaluateGameTextAnswer('account', 'reimburse').accepted).toBe(false);
  });
});
