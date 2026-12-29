import { describe, expect, it, vi } from 'vitest';
import type { VocabItem } from '../../types/vocab';
import {
  evaluateWriting,
  evaluateWritingLocally,
  generateWritingPrompt,
  pickDefaultWritingDifficulty,
} from './writingEngine';

const SAMPLE_VOCAB: VocabItem[] = [
  {
    id: 'toeic-001',
    word: 'reimburse',
    ipa: '/ˌriːɪmˈbɜːrs/',
    pos: 'v',
    meaning_en: 'to pay back money spent',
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
    confusing_pairs: ['disburse'],
  },
  {
    id: 'toeic-002',
    word: 'invoice',
    ipa: '/ˈɪnvɔɪs/',
    pos: 'n',
    meaning_en: 'a bill for goods or services',
    meaning_vi: 'hóa đơn thanh toán',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['submit an invoice'],
    example_en: 'Please submit an invoice before Friday.',
    example_vi: 'Vui lòng gửi hóa đơn trước thứ Sáu.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'invoice',
    source: 'test',
  },
  {
    id: 'toeic-003',
    word: 'budget',
    ipa: '/ˈbʌdʒɪt/',
    pos: 'n',
    meaning_en: 'a financial plan',
    meaning_vi: 'ngân sách',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['annual budget'],
    example_en: 'The department reviewed its annual budget carefully.',
    example_vi: 'Phòng ban đã xem xét kỹ ngân sách hằng năm.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'budget',
    source: 'test',
  },
  {
    id: 'toeic-004',
    word: 'audit',
    ipa: '/ˈɔːdɪt/',
    pos: 'n',
    meaning_en: 'official inspection of financial accounts',
    meaning_vi: 'kiểm toán',
    topic: 'Finance, Banking & Accounting',
    level: 750,
    collocations: ['internal audit'],
    example_en: 'An internal audit will start next Monday.',
    example_vi: 'Một đợt kiểm toán nội bộ sẽ bắt đầu vào thứ Hai tới.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'audit',
    source: 'test',
  },
  {
    id: 'toeic-005',
    word: 'allocate',
    ipa: '/ˈæləkeɪt/',
    pos: 'v',
    meaning_en: 'to distribute resources for a purpose',
    meaning_vi: 'phân bổ nguồn lực',
    topic: 'Finance, Banking & Accounting',
    level: 900,
    collocations: ['allocate funds'],
    example_en: 'Management decided to allocate funds for staff training.',
    example_vi: 'Ban lãnh đạo quyết định phân bổ quỹ cho đào tạo nhân sự.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'allocate',
    source: 'test',
  },
];

describe('writingEngine (Prompts, Local Grader, Hybrid LanguageTool)', () => {
  it('picks sensible default difficulty and generates topic-matched prompts from learned cards', () => {
    expect(pickDefaultWritingDifficulty([SAMPLE_VOCAB[0]!])).toBe('basic');
    expect(pickDefaultWritingDifficulty(SAMPLE_VOCAB)).toBe('intermediate');

    const basicPrompt = generateWritingPrompt({
      difficulty: 'basic',
      learnedCards: SAMPLE_VOCAB,
      allVocab: SAMPLE_VOCAB,
      rng: () => 0.1,
    });
    expect(basicPrompt.targetCards).toHaveLength(2);
    expect(basicPrompt.usedFallbackPool).toBe(false);
    expect(basicPrompt.topic).toBe('Finance, Banking & Accounting');

    const advancedPrompt = generateWritingPrompt({
      difficulty: 'advanced',
      learnedCards: SAMPLE_VOCAB,
      allVocab: SAMPLE_VOCAB,
      rng: () => 0.1,
    });
    expect(advancedPrompt.targetCards).toHaveLength(5);
    expect(advancedPrompt.minWords).toBe(90);
  });

  it('scores a polished intermediate email highly when all learned words and email structure are present', () => {
    const prompt = generateWritingPrompt({
      difficulty: 'intermediate',
      learnedCards: SAMPLE_VOCAB.slice(0, 3),
      allVocab: SAMPLE_VOCAB,
      rng: () => 0.1,
    });

    const strongEmail = [
      'Dear Finance Team,',
      'I am writing to submit an invoice for my business trip to Hanoi last week. Please review the attached receipts so the company can reimburse expenses under our quarterly travel budget before Friday afternoon. Let me know if you need any additional documents to process the request smoothly.',
      'Best regards,',
    ].join('\n\n');

    const result = evaluateWritingLocally(strongEmail, prompt);
    expect(result.score).toBeGreaterThanOrEqual(88);
    expect(result.band).toBe('A');
    expect(result.wordUsage.every((w) => w.used)).toBe(true);
    expect(result.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('pinpoints TOEIC grammar errors, near-miss spelling, missing words, and produces a corrected revision', () => {
    const prompt = generateWritingPrompt({
      difficulty: 'basic',
      learnedCards: [SAMPLE_VOCAB[0]!, SAMPLE_VOCAB[1]!],
      allVocab: SAMPLE_VOCAB,
      rng: () => 0.1,
    });

    const flawed =
      'i want to discuss about the trip and reimburs the travel cost despite of the delay';
    const result = evaluateWritingLocally(flawed, prompt);

    expect(result.score).toBeLessThan(70);
    expect(result.issues.some((i) => i.excerpt === 'i')).toBe(true);
    expect(
      result.issues.some((i) => i.excerpt.toLowerCase() === 'discuss about'),
    ).toBe(true);
    expect(
      result.issues.some((i) => i.excerpt.toLowerCase() === 'despite of'),
    ).toBe(true);
    expect(
      result.issues.some(
        (i) => i.category === 'spelling' && i.suggestion === 'reimburse',
      ),
    ).toBe(true);
    expect(
      result.issues.some((i) => i.excerpt.includes('Thiếu từ "invoice"')),
    ).toBe(true);

    // Suggested revision auto-fixes concrete errors cleanly
    expect(result.suggestedRevision).toContain('I want to discuss the trip');
    expect(result.suggestedRevision).toContain('reimburse');
    expect(result.suggestedRevision).toContain('despite the delay.');
  });

  it('merges LanguageTool findings when online and falls back cleanly to local engine on network failure', async () => {
    const prompt = generateWritingPrompt({
      difficulty: 'basic',
      learnedCards: [SAMPLE_VOCAB[0]!, SAMPLE_VOCAB[1]!],
      allVocab: SAMPLE_VOCAB,
      rng: () => 0.1,
    });
    const text =
      'i want to receive a invoice and reimburse the travel fee soon.';

    const mockOkFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        matches: [
          {
            message: 'Use "to receive" cleanly.',
            shortMessage: 'Verb check',
            offset: 10,
            length: 7,
            replacements: [{ value: 'submit' }],
            rule: { issueType: 'grammar', category: { id: 'GRAMMAR' } },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const onlineRes = await evaluateWriting(text, prompt, {
      useLanguageTool: true,
      fetchFn: mockOkFetch,
    });
    expect(onlineRes.engineUsed).toBe('languagetool');
    expect(
      onlineRes.issues.some(
        (i) => i.source === 'languagetool' && i.suggestion === 'submit',
      ),
    ).toBe(true);
    // Exact autoFix span replacement: never duplicates "invoice invoice" or "want to"
    expect(onlineRes.suggestedRevision).toBe(
      'I want to submit an invoice and reimburse the travel fee soon.',
    );

    const mockFailFetch = vi
      .fn()
      .mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    const fallbackRes = await evaluateWriting(text, prompt, {
      useLanguageTool: true,
      fetchFn: mockFailFetch,
    });
    expect(fallbackRes.engineUsed).toBe('local');
    expect(fallbackRes.score).toBeGreaterThan(0);
  });
});
