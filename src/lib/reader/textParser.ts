import type {
  FsrsCardRecord,
  RecognitionLexiconItem,
  VocabItem,
} from '../../types/vocab';

const BASIC_ENGLISH_STOP_WORDS: readonly string[] = [
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'nor',
  'so',
  'yet',
  'for',
  'if',
  'as',
  'at',
  'by',
  'from',
  'in',
  'into',
  'of',
  'on',
  'onto',
  'off',
  'out',
  'over',
  'to',
  'up',
  'with',
  'without',
  'about',
  'after',
  'before',
  'between',
  'during',
  'through',
  'under',
  'above',
  'below',
  'i',
  'me',
  'my',
  'mine',
  'you',
  'your',
  'yours',
  'he',
  'him',
  'his',
  'she',
  'her',
  'hers',
  'it',
  'its',
  'we',
  'us',
  'our',
  'ours',
  'they',
  'them',
  'their',
  'theirs',
  'this',
  'that',
  'these',
  'those',
  'who',
  'whom',
  'whose',
  'which',
  'what',
  'where',
  'when',
  'why',
  'how',
  'am',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'will',
  'would',
  'shall',
  'should',
  'can',
  'could',
  'may',
  'might',
  'must',
  'not',
  'no',
  'yes',
  'all',
  'any',
  'some',
  'each',
  'every',
  'many',
  'much',
  'more',
  'most',
  'few',
  'little',
  'other',
  'another',
  'such',
  'only',
  'own',
  'same',
  'than',
  'too',
  'very',
  'just',
  'now',
  'then',
  'here',
  'there',
  'also',
  'well',
  'back',
  'even',
  'still',
  'already',
  'please',
  'thank',
  'thanks',
  'good',
  'new',
  'old',
  'first',
  'last',
  'next',
  'day',
  'days',
  'week',
  'month',
  'year',
  'time',
  'way',
  'work',
  'team',
  'office',
  'issue',
  'term',
  'friday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'saturday',
  'sunday',
  // Common English contractions
  'cannot',
  "don't",
  "doesn't",
  "didn't",
  "can't",
  "couldn't",
  "won't",
  "wouldn't",
  "shouldn't",
  "isn't",
  "aren't",
  "wasn't",
  "weren't",
  "haven't",
  "hasn't",
  "hadn't",
  "mustn't",
  "needn't",
  "shan't",
  "mightn't",
  "i'm",
  "you're",
  "we're",
  "they're",
  "who're",
  "he's",
  "she's",
  "it's",
  "that's",
  "there's",
  "here's",
  "what's",
  "who's",
  "where's",
  "when's",
  "how's",
  "i'll",
  "you'll",
  "we'll",
  "they'll",
  "he'll",
  "she'll",
  "it'll",
  "that'll",
  "there'll",
  "i've",
  "you've",
  "we've",
  "they've",
  "would've",
  "could've",
  "should've",
  "might've",
  "i'd",
  "you'd",
  "we'd",
  "they'd",
  "he'd",
  "she'd",
  "it'd",
  "let's",
];

const TIMESTAMP_LINE_RE =
  /^\s*(?:\d{2}:)?\d{2}:\d{2}[.,]\d{3}\s*-->\s*(?:\d{2}:)?\d{2}:\d{2}[.,]\d{3}.*$/;
const CUE_INDEX_RE = /^\s*\d+\s*$/;
const HTML_OR_VTT_TAG_RE = /<[^>]+>/g;

export function parseReaderInput(raw: string): string {
  const normalized = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!normalized) {
    return '';
  }

  const lines = normalized.split('\n');
  const isVtt = /^WEBVTT\b/i.test(lines[0]?.trim() ?? '');
  const cleanedLines: string[] = [];
  let inVttBlock = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      inVttBlock = false;
      continue;
    }

    if (isVtt && inVttBlock) {
      continue;
    }

    if (isVtt && /^(?:NOTE|STYLE|REGION)\b/i.test(trimmed)) {
      inVttBlock = true;
      continue;
    }

    if (
      isVtt &&
      (/^WEBVTT\b/i.test(trimmed) ||
        /^(?:Kind|Language)\b[:\s]?/i.test(trimmed))
    ) {
      continue;
    }

    if (TIMESTAMP_LINE_RE.test(trimmed)) {
      continue;
    }

    const nextTrimmed = lines[i + 1]?.trim() ?? '';
    if (CUE_INDEX_RE.test(trimmed) && TIMESTAMP_LINE_RE.test(nextTrimmed)) {
      continue;
    }

    const textOnly = trimmed.replace(HTML_OR_VTT_TAG_RE, '').trim();
    if (textOnly) {
      cleanedLines.push(textOnly);
    }
  }

  return cleanedLines.join('\n');
}

export function getLemmaCandidates(token: string): string[] {
  const rawNormalized = token
    .trim()
    .replace(/’/g, "'")
    .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
    .toLowerCase();

  if (!rawNormalized) {
    return [];
  }

  const candidates = new Set<string>([rawNormalized]);
  const clean = rawNormalized.replace(/(?:'s|'m|'re|'ve|'ll|'d|n't)$/i, '');
  if (clean && clean !== rawNormalized) {
    candidates.add(clean);
  }

  if (clean.endsWith('ies') && clean.length > 4) {
    candidates.add(`${clean.slice(0, -3)}y`);
  }
  if (clean.endsWith('ied') && clean.length > 4) {
    candidates.add(`${clean.slice(0, -3)}y`);
  }
  if (clean.endsWith('es') && clean.length > 3) {
    candidates.add(clean.slice(0, -1));
    candidates.add(clean.slice(0, -2));
  }
  if (clean.endsWith('s') && !clean.endsWith('ss') && clean.length > 3) {
    candidates.add(clean.slice(0, -1));
  }
  if (clean.endsWith('ed') && clean.length > 3) {
    candidates.add(clean.slice(0, -1));
    candidates.add(clean.slice(0, -2));
    if (
      clean.length >= 6 &&
      clean[clean.length - 3] === clean[clean.length - 4]
    ) {
      candidates.add(clean.slice(0, -3));
    }
  }
  if (clean.endsWith('ing') && clean.length > 4) {
    const stem = clean.slice(0, -3);
    candidates.add(stem);
    candidates.add(`${stem}e`);
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.add(stem.slice(0, -1));
    }
  }
  if (clean.endsWith('er') && clean.length > 3) {
    candidates.add(clean.slice(0, -1));
    candidates.add(clean.slice(0, -2));
  }
  if (clean.endsWith('est') && clean.length > 4) {
    candidates.add(clean.slice(0, -2));
    candidates.add(clean.slice(0, -3));
  }
  if (clean.endsWith('ly') && clean.length > 4) {
    candidates.add(clean.slice(0, -2));
    candidates.add(`${clean.slice(0, -2)}le`);
    if (clean.endsWith('ily') && clean.length > 5) {
      candidates.add(`${clean.slice(0, -3)}y`);
    }
  }

  return Array.from(candidates);
}

function defaultNormalizedLemma(rawClean: string): string {
  const clean = rawClean.replace(/['’]s$/i, '');
  if (clean.endsWith('ies') && clean.length > 4) {
    return `${clean.slice(0, -3)}y`;
  }
  if (clean.endsWith('ied') && clean.length > 4) {
    return `${clean.slice(0, -3)}y`;
  }
  if (/(?:ch|sh|x|z|ss)es$/.test(clean) && clean.length > 4) {
    return clean.slice(0, -2);
  }
  if (
    clean.endsWith('s') &&
    !/(?:ss|us|is|ics|as|os)$/.test(clean) &&
    clean.length > 3
  ) {
    return clean.slice(0, -1);
  }
  if (clean.endsWith('ed') && clean.length > 4) {
    return clean.slice(0, -2);
  }
  if (clean.endsWith('ing') && clean.length > 5) {
    return clean.slice(0, -3);
  }
  if (clean.endsWith('ly') && clean.length > 4) {
    return clean.slice(0, -2);
  }
  return clean;
}

export function lemmatizeToken(
  token: string,
  knownWordsSet?: ReadonlySet<string>,
): string {
  const candidates = getLemmaCandidates(token);
  if (candidates.length === 0) {
    return '';
  }

  if (knownWordsSet) {
    for (const candidate of candidates) {
      if (knownWordsSet.has(candidate)) {
        return candidate;
      }
    }
  }

  return defaultNormalizedLemma(candidates[0] ?? '');
}

export function buildKnownWordsSet(
  allVocab: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
  recognitionLexicon: readonly RecognitionLexiconItem[],
): Set<string> {
  const learnedVocabWords = new Set<string>();
  const unlearnedVocabWords = new Set<string>();

  for (const card of allVocab) {
    const w = card.word.trim().toLowerCase();
    if (!w) {
      continue;
    }
    const rec = fsrsMap[card.id];
    if (rec && (rec.state !== 0 || rec.reps > 0)) {
      learnedVocabWords.add(w);
    } else {
      unlearnedVocabWords.add(w);
    }
  }

  const known = new Set<string>();

  for (const sw of BASIC_ENGLISH_STOP_WORDS) {
    if (!unlearnedVocabWords.has(sw) || learnedVocabWords.has(sw)) {
      known.add(sw);
    }
  }

  for (const item of recognitionLexicon) {
    const w = item.word.trim().toLowerCase();
    if (w && (!unlearnedVocabWords.has(w) || learnedVocabWords.has(w))) {
      known.add(w);
    }
  }

  for (const w of learnedVocabWords) {
    known.add(w);
  }

  return known;
}

export interface ReaderToken {
  raw: string;
  isWord: boolean;
  lemma: string;
  isKnown: boolean;
}

export interface ParsedSentence {
  index: number;
  text: string;
  tokens: ReaderToken[];
  unknownTokens: ReaderToken[];
  isOneTarget: boolean;
}

export interface ReaderAnalysis {
  cleanedText: string;
  totalWordTokens: number;
  knownTokenCount: number;
  coveragePercent: number;
  isOptimalComprehensionZone: boolean;
  sentences: ParsedSentence[];
  oneTargetSentences: ParsedSentence[];
}

const WORD_PART_RE = /^[a-zA-Z]+(?:['’-][a-zA-Z]+)*$/;
const SPLIT_TOKENS_RE = /([a-zA-Z]+(?:['’-][a-zA-Z]+)*)/g;

function splitIntoSentences(cleanedText: string): string[] {
  if (!cleanedText) {
    return [];
  }
  const paragraphs = cleanedText.split(/\n+/);
  const sentences: string[] = [];

  for (const para of paragraphs) {
    const parts = para
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    sentences.push(...parts);
  }

  return sentences;
}

export function analyzeReaderText(
  rawText: string,
  knownWordsSet: ReadonlySet<string>,
): ReaderAnalysis {
  const cleanedText = parseReaderInput(rawText);
  const rawSentences = splitIntoSentences(cleanedText);

  let totalWordTokens = 0;
  let knownTokenCount = 0;
  const sentences: ParsedSentence[] = [];

  rawSentences.forEach((sentenceText, index) => {
    const pieces = sentenceText.split(SPLIT_TOKENS_RE).filter(Boolean);
    const tokens: ReaderToken[] = [];
    const unknownByLemma = new Map<string, ReaderToken>();

    for (const piece of pieces) {
      if (WORD_PART_RE.test(piece)) {
        const candidates = getLemmaCandidates(piece);
        const matchedKnown = candidates.find((c) => knownWordsSet.has(c));
        const lemma =
          matchedKnown ??
          defaultNormalizedLemma(candidates[0] ?? piece.toLowerCase());
        const isKnown = Boolean(matchedKnown);

        totalWordTokens += 1;
        if (isKnown) {
          knownTokenCount += 1;
        }

        const tokenObj: ReaderToken = {
          raw: piece,
          isWord: true,
          lemma,
          isKnown,
        };
        tokens.push(tokenObj);

        if (!isKnown && lemma && !unknownByLemma.has(lemma)) {
          unknownByLemma.set(lemma, tokenObj);
        }
      } else {
        tokens.push({
          raw: piece,
          isWord: false,
          lemma: '',
          isKnown: true,
        });
      }
    }

    const unknownTokens = Array.from(unknownByLemma.values());
    sentences.push({
      index,
      text: sentenceText,
      tokens,
      unknownTokens,
      isOneTarget: unknownTokens.length === 1,
    });
  });

  const coveragePercent =
    totalWordTokens > 0
      ? Math.round((knownTokenCount / totalWordTokens) * 1000) / 10
      : 0;

  return {
    cleanedText,
    totalWordTokens,
    knownTokenCount,
    coveragePercent,
    isOptimalComprehensionZone: coveragePercent >= 95 && coveragePercent <= 98,
    sentences,
    oneTargetSentences: sentences.filter((s) => s.isOneTarget),
  };
}

export interface LexiconLookupResult {
  word: string;
  ipa: string;
  pos: string;
  meaningVi: string;
  sourceType: 'vocab' | 'recognition';
  vocabItem?: VocabItem;
  recognitionItem?: RecognitionLexiconItem;
}

export function lookupWordInLexicon(
  token: string,
  allVocab: readonly VocabItem[],
  recognitionLexicon: readonly RecognitionLexiconItem[],
): LexiconLookupResult | null {
  const candidates = getLemmaCandidates(token);
  if (candidates.length === 0) {
    return null;
  }

  for (const candidate of candidates) {
    const vocabMatch = allVocab.find(
      (item) => item.word.trim().toLowerCase() === candidate,
    );
    if (vocabMatch) {
      return {
        word: vocabMatch.word,
        ipa: vocabMatch.ipa,
        pos: vocabMatch.pos,
        meaningVi: vocabMatch.meaning_vi,
        sourceType: 'vocab',
        vocabItem: vocabMatch,
      };
    }
  }

  for (const candidate of candidates) {
    const recMatch = recognitionLexicon.find(
      (item) => item.word.trim().toLowerCase() === candidate,
    );
    if (recMatch) {
      return {
        word: recMatch.word,
        ipa: recMatch.ipa,
        pos: recMatch.pos,
        meaningVi: recMatch.meaning_vi,
        sourceType: 'recognition',
        recognitionItem: recMatch,
      };
    }
  }

  return null;
}
