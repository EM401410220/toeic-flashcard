import type {
  ActiveStage,
  FsrsCardRecord,
  StudyPreferences,
  VocabItem,
} from '../../types/vocab';
import { splitTextByTargetWord } from '../../utils/textMatch';

export function resolveActiveStage(
  cardId: string,
  record: FsrsCardRecord | undefined,
  prefs: Pick<StudyPreferences, 'deckGoal' | 'stageOverrides'>,
): ActiveStage {
  if (prefs.deckGoal !== 'productive') {
    return 1;
  }

  const override = prefs.stageOverrides[cardId];
  if (override === 1 || override === 2 || override === 3 || override === 4) {
    return override;
  }

  if (!record || record.state === 0 || record.state === 1) {
    return 1;
  }

  const s = record.stability;
  if (s < 2) {
    return 1;
  }
  if (s < 7) {
    return 2;
  }
  if (s >= 21 && record.reps > 0 && record.reps % 3 === 0) {
    return 4;
  }
  return 3;
}

export interface ClozePrompt {
  maskedSentence: string;
  firstLetterHint: string;
  meaningHint: string;
}

function formatWordHint(word: string): string {
  const clean = word.trim();
  if (clean.length <= 1) {
    return `${clean} (${clean.length})`;
  }
  if (clean.length === 2) {
    return `${clean[0]}· (2)`;
  }
  return `${clean[0]}${'·'.repeat(Math.max(1, clean.length - 2))}${clean[clean.length - 1]} (${clean.length})`;
}

const CLOZE_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'in',
  'on',
  'at',
  'to',
  'of',
  'for',
  'out',
  'up',
  'down',
  'back',
  'from',
  'over',
  'with',
  'by',
  'into',
  'onto',
  'is',
  'are',
  'be',
  'all',
  'and',
  'or',
  'always',
  'right',
  'you',
  "one's",
  'someone',
]);

function maskWithCandidate(sentence: string, candidate: string): string | null {
  const segments = splitTextByTargetWord(sentence, candidate);
  let replaced = false;
  const masked = segments
    .map((seg) => {
      if (seg.matched) {
        replaced = true;
        return '_____';
      }
      return seg.text;
    })
    .join('');
  return replaced ? masked : null;
}

function buildClozeFallbackCandidates(
  card: Pick<VocabItem, 'word' | 'word_forms' | 'synonyms'>,
): string[] {
  const candidates: string[] = [];
  if (card.word_forms) {
    for (const wf of card.word_forms) {
      const cleaned = wf.replace(/\([^)]*\)/g, '').trim();
      if (cleaned) {
        candidates.push(cleaned);
      }
    }
  }

  const rawTokens = card.word
    .trim()
    .toLowerCase()
    .split(/[\s]+/)
    .filter(Boolean);

  // Try sub-phrases (longest first, skipping pure stopword spans)
  for (let len = rawTokens.length - 1; len >= 2; len -= 1) {
    for (let start = 0; start <= rawTokens.length - len; start += 1) {
      const slice = rawTokens.slice(start, start + len);
      if (slice.some((t) => !CLOZE_STOPWORDS.has(t))) {
        candidates.push(slice.join(' '));
      }
    }
  }

  // Try hyphen-split sub-phrases and individual distinctive tokens
  const flatParts = card.word
    .trim()
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean);
  for (let len = Math.min(3, flatParts.length - 1); len >= 2; len -= 1) {
    for (let start = 0; start <= flatParts.length - len; start += 1) {
      const slice = flatParts.slice(start, start + len);
      if (slice.some((t) => !CLOZE_STOPWORDS.has(t))) {
        candidates.push(slice.join(' '));
      }
    }
  }

  for (const tok of [...rawTokens, ...flatParts].sort(
    (a, b) => b.length - a.length,
  )) {
    if (!CLOZE_STOPWORDS.has(tok) && tok.length >= 3) {
      candidates.push(tok);
    }
  }

  // Try compound head subwords (e.g. keyboard -> key)
  for (const tok of flatParts) {
    if (tok.startsWith('key') && tok.length > 3) {
      candidates.push('key');
    }
  }

  return Array.from(new Set(candidates));
}

export function buildClozePrompt(
  sentence: string,
  card: Pick<
    VocabItem,
    'word' | 'meaning_vi' | 'meaning_en' | 'word_forms' | 'synonyms'
  >,
): ClozePrompt {
  let maskedSentence = maskWithCandidate(sentence, card.word);

  if (!maskedSentence) {
    for (const candidate of buildClozeFallbackCandidates(card)) {
      maskedSentence = maskWithCandidate(sentence, candidate);
      if (maskedSentence) {
        break;
      }
    }
  }

  return {
    maskedSentence: maskedSentence ?? `_____ — ${sentence}`,
    firstLetterHint: formatWordHint(card.word),
    meaningHint: card.meaning_vi,
  };
}

export function levenshteinDistance(a: string, b: string): number {
  const s = a.trim().toLowerCase();
  const t = b.trim().toLowerCase();
  if (s === t) {
    return 0;
  }
  if (s.length === 0) {
    return t.length;
  }
  if (t.length === 0) {
    return s.length;
  }

  const prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  const curr = new Array<number>(t.length + 1).fill(0);

  for (let i = 1; i <= s.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (curr[j - 1] ?? 0) + 1,
        (prev[j] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      );
    }
    for (let j = 0; j <= t.length; j += 1) {
      prev[j] = curr[j] ?? 0;
    }
  }

  return prev[t.length] ?? 0;
}

export interface TypingDiffChar {
  kind: 'match' | 'insert' | 'delete' | 'substitute';
  char: string;
  expected?: string;
}

export interface TypingEvaluation {
  accepted: boolean;
  distance: number;
  hasTypoWarning: boolean;
  normalizedInput: string;
  normalizedTarget: string;
  diffs: TypingDiffChar[];
}

function buildCharDiffs(input: string, target: string): TypingDiffChar[] {
  const m = input.length;
  const n = target.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );

  for (let i = 0; i <= m; i += 1) {
    dp[i]![0] = i;
  }
  for (let j = 0; j <= n; j += 1) {
    dp[0]![j] = j;
  }
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = input[i - 1] === target[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost,
      );
    }
  }

  const reversed: TypingDiffChar[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (
      i > 0 &&
      j > 0 &&
      input[i - 1] === target[j - 1] &&
      dp[i]![j] === dp[i - 1]![j - 1]
    ) {
      reversed.push({ kind: 'match', char: target[j - 1]! });
      i -= 1;
      j -= 1;
    } else if (i > 0 && j > 0 && dp[i]![j] === dp[i - 1]![j - 1]! + 1) {
      reversed.push({
        kind: 'substitute',
        char: input[i - 1]!,
        expected: target[j - 1]!,
      });
      i -= 1;
      j -= 1;
    } else if (i > 0 && dp[i]![j] === dp[i - 1]![j]! + 1) {
      reversed.push({ kind: 'insert', char: input[i - 1]! });
      i -= 1;
    } else {
      reversed.push({
        kind: 'delete',
        char: target[j - 1]!,
        expected: target[j - 1]!,
      });
      j -= 1;
    }
  }

  return reversed.reverse();
}

export function evaluateTypingAttempt(
  input: string,
  targetWord: string,
): TypingEvaluation {
  const normalizedInput = input.trim().toLowerCase();
  const normalizedTarget = targetWord.trim().toLowerCase();
  if (!normalizedInput) {
    return {
      accepted: false,
      distance: normalizedTarget.length,
      hasTypoWarning: false,
      normalizedInput,
      normalizedTarget,
      diffs: [],
    };
  }

  const distance = levenshteinDistance(normalizedInput, normalizedTarget);
  const accepted = distance <= 1;
  return {
    accepted,
    distance,
    hasTypoWarning: distance === 1,
    normalizedInput,
    normalizedTarget,
    diffs: buildCharDiffs(normalizedInput, normalizedTarget),
  };
}
