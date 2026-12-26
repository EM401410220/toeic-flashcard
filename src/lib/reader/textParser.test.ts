import { describe, expect, it } from 'vitest';
import type {
  FsrsCardRecord,
  RecognitionLexiconItem,
  VocabItem,
} from '../../types/vocab';
import {
  analyzeReaderText,
  buildKnownWordsSet,
  lemmatizeToken,
  lookupWordInLexicon,
  parseReaderInput,
} from './textParser';

function makeVocab(id: string, word: string, meaningVi: string): VocabItem {
  return {
    id,
    word,
    ipa: `/${word}/`,
    pos: 'v',
    meaning_vi: meaningVi,
    topic: 'Contracts & Legal',
    level: 600,
    collocations: [word],
    example_en: `We ${word} it.`,
    example_vi: meaningVi,
    visual_query: word,
    image_path: '',
    image_fallback_text: word,
    source: 'Test',
  };
}

function makeFsrs(
  cardId: string,
  state: 0 | 1 | 2 | 3,
  reps: number,
): FsrsCardRecord {
  return {
    cardId,
    due: Date.now() + 86_400_000,
    stability: state === 0 ? 0 : 4,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 4,
    learningSteps: 0,
    reps,
    lapses: 0,
    state,
    lastReview: state === 0 ? null : Date.now() - 86_400_000,
  };
}

describe('textParser (Lite Reader & 1T / i+1)', () => {
  it('parses .srt and .vtt subtitle formats by stripping indices, timestamps, headers, and HTML tags', () => {
    const srt = [
      '1',
      '00:00:01,000 --> 00:00:04,500',
      '<i>We will reimburse the travel expense.</i>',
      '',
      '2',
      '00:00:05,000 --> 00:00:08,000',
      'Please sign the contract.',
    ].join('\n');

    expect(parseReaderInput(srt)).toBe(
      'We will reimburse the travel expense.\nPlease sign the contract.',
    );

    const vtt = [
      'WEBVTT',
      'Kind: captions',
      '',
      '00:01.000 --> 00:04.000 align:start',
      '<b>Submit</b> the report before Friday.',
    ].join('\n');

    expect(parseReaderInput(vtt)).toBe('Submit the report before Friday.');
  });

  it('lemmatizes common English inflections against knownWordsSet', () => {
    const known = new Set(['reimburse', 'study', 'approve', 'stop', 'quick']);

    expect(lemmatizeToken('Reimburses,', known)).toBe('reimburse');
    expect(lemmatizeToken('reimbursed.', known)).toBe('reimburse');
    expect(lemmatizeToken('reimbursing!', known)).toBe('reimburse');
    expect(lemmatizeToken('studies', known)).toBe('study');
    expect(lemmatizeToken('studied', known)).toBe('study');
    expect(lemmatizeToken('approved', known)).toBe('approve');
    expect(lemmatizeToken('stopped', known)).toBe('stop');
    expect(lemmatizeToken('quickly', known)).toBe('quick');
    expect(lemmatizeToken('stipulate', known)).toBe('stipulate');
  });

  it('buildKnownWordsSet includes ONLY learned cards, stop-words, and recognition lexicon — NEVER unlearned BASE_VOCAB', () => {
    const vocab = [
      makeVocab('toeic-001', 'reimburse', 'hoàn tiền'), // learned
      makeVocab('toeic-002', 'stipulate', 'quy định'), // unlearned (missing from fsrsMap)
      makeVocab('toeic-003', 'allocate', 'phân bổ'), // unlearned (state=0, reps=0)
    ];
    const fsrsMap: Record<string, FsrsCardRecord> = {
      'toeic-001': makeFsrs('toeic-001', 2, 3),
      'toeic-003': makeFsrs('toeic-003', 0, 0),
    };
    const recognitionLexicon: RecognitionLexiconItem[] = [
      {
        id: 'rec-1',
        word: 'resolve',
        ipa: '/rɪˈzɑːlv/',
        pos: 'v',
        meaning_vi: 'giải quyết',
        tier: 'recognition',
        domain: '',
      },
    ];

    const known = buildKnownWordsSet(vocab, fsrsMap, recognitionLexicon);

    expect(known.has('reimburse')).toBe(true);
    expect(known.has('resolve')).toBe(true);
    expect(known.has('the')).toBe(true);
    expect(known.has('stipulate')).toBe(false);
    expect(known.has('allocate')).toBe(false);
  });

  it('computes coverage %, 95-98% optimal comprehension zone, and flags 1T (i+1) sentences', () => {
    const vocab = [
      makeVocab('toeic-001', 'contract', 'hợp đồng'),
      makeVocab('toeic-002', 'stipulate', 'quy định'),
      makeVocab('toeic-003', 'arbitration', 'trọng tài'),
    ];
    const fsrsMap: Record<string, FsrsCardRecord> = {
      'toeic-001': makeFsrs('toeic-001', 2, 2),
    };
    const known = buildKnownWordsSet(vocab, fsrsMap, []);

    // Sentence 1: 1 unknown word ('stipulate') -> isOneTarget: true
    // Sentence 2: 2 unknown words ('stipulate', 'arbitration') -> isOneTarget: false
    // Total tokens: 5 + 5 = 10, known: 4 + 3 = 7? Let's make an exact 96% sample too.
    const text =
      'The contract stipulates all of them. We have stipulate and arbitration here.';
    const analysis = analyzeReaderText(text, known);

    expect(analysis.sentences).toHaveLength(2);
    expect(analysis.sentences[0]?.isOneTarget).toBe(true);
    expect(analysis.sentences[0]?.unknownTokens.map((t) => t.lemma)).toEqual([
      'stipulate',
    ]);
    expect(analysis.sentences[1]?.isOneTarget).toBe(false);
    expect(analysis.oneTargetSentences).toHaveLength(1);

    // Build a 25-word text with 1 unknown word => 24/25 = 96.0% (Optimal 95-98% zone)
    const optimalText =
      'We have a good contract and we can do it for you on this day so they will be here with us and stipulate now.';
    const optimalAnalysis = analyzeReaderText(optimalText, known);
    expect(optimalAnalysis.coveragePercent).toBeGreaterThanOrEqual(95);
    expect(optimalAnalysis.coveragePercent).toBeLessThanOrEqual(98);
    expect(optimalAnalysis.isOptimalComprehensionZone).toBe(true);
  });

  it('recognizes English contractions in .srt as known words so 1T detection stays accurate', () => {
    const known = buildKnownWordsSet(
      [makeVocab('toeic-001', 'contract', 'hợp đồng')],
      { 'toeic-001': makeFsrs('toeic-001', 2, 1) },
      [],
    );
    const srt = [
      '1',
      '00:00:01,000 --> 00:00:04,000',
      "We don't do that if it's good, so we'll stipulate it now.",
      '',
      '2',
      '00:00:05,000 --> 00:00:08,000',
      "I'm here and they're out, so can't we stipulate this?",
    ].join('\n');

    const analysis = analyzeReaderText(srt, known);
    expect(analysis.sentences).toHaveLength(2);
    expect(analysis.sentences[0]?.isOneTarget).toBe(true);
    expect(analysis.sentences[0]?.unknownTokens.map((t) => t.lemma)).toEqual([
      'stipulate',
    ]);
    expect(analysis.sentences[1]?.isOneTarget).toBe(true);
    expect(analysis.sentences[1]?.unknownTokens.map((t) => t.lemma)).toEqual([
      'stipulate',
    ]);
  });

  it('strips multi-line WebVTT NOTE, STYLE, and REGION blocks without leaking into sentences', () => {
    const vtt = [
      'WEBVTT',
      'Kind: captions',
      '',
      'NOTE',
      'This is a multi-line comment',
      'that must not appear in output.',
      '',
      'STYLE',
      '::cue { color: white; }',
      '',
      'REGION',
      'id:fred',
      'width:40%',
      '',
      '00:01.000 --> 00:03.500',
      'Please sign the contract.',
    ].join('\n');

    expect(parseReaderInput(vtt)).toBe('Please sign the contract.');
  });

  it('never shadows unlearned BASE_VOCAB words office, term, team, or work in buildKnownWordsSet', () => {
    const vocab = [
      makeVocab('toeic-office', 'office', 'văn phòng'),
      makeVocab('toeic-term', 'term', 'điều khoản'),
      makeVocab('toeic-team', 'team', 'nhóm'),
      makeVocab('toeic-work', 'work', 'công việc'),
    ];
    const unlearnedKnown = buildKnownWordsSet(vocab, {}, []);

    expect(unlearnedKnown.has('office')).toBe(false);
    expect(unlearnedKnown.has('term')).toBe(false);
    expect(unlearnedKnown.has('team')).toBe(false);
    expect(unlearnedKnown.has('work')).toBe(false);

    const analysis = analyzeReaderText(
      'We are in the office now. This is our team.',
      unlearnedKnown,
    );
    expect(analysis.sentences[0]?.isOneTarget).toBe(true);
    expect(analysis.sentences[0]?.unknownTokens[0]?.lemma).toBe('office');
    expect(analysis.sentences[1]?.isOneTarget).toBe(true);
    expect(analysis.sentences[1]?.unknownTokens[0]?.lemma).toBe('team');

    const learnedKnown = buildKnownWordsSet(
      vocab,
      { 'toeic-office': makeFsrs('toeic-office', 2, 1) },
      [],
    );
    expect(learnedKnown.has('office')).toBe(true);
    expect(learnedKnown.has('team')).toBe(false);
  });

  it('looks up unknown word metadata from BASE_VOCAB or recognition_lexicon', () => {
    const vocab = [makeVocab('toeic-002', 'stipulate', 'quy định rõ')];
    const rec: RecognitionLexiconItem[] = [
      {
        id: 'rec-2',
        word: 'contractual',
        ipa: '/kənˈtræktʃuəl/',
        pos: 'adj',
        meaning_vi: 'thuộc hợp đồng',
        tier: 'recognition',
        domain: '',
      },
    ];

    const fromVocab = lookupWordInLexicon('stipulates', vocab, rec);
    expect(fromVocab?.sourceType).toBe('vocab');
    expect(fromVocab?.meaningVi).toBe('quy định rõ');
    expect(fromVocab?.vocabItem?.id).toBe('toeic-002');

    const fromRec = lookupWordInLexicon('contractual', vocab, rec);
    expect(fromRec?.sourceType).toBe('recognition');
    expect(fromRec?.meaningVi).toBe('thuộc hợp đồng');
  });
});
