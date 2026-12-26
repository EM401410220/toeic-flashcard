export interface TextSegment {
  text: string;
  matched: boolean;
}

const IRREGULAR_WORD_FORMS: Record<string, readonly string[]> = {
  a: ['a', 'an', 'the'],
  an: ['a', 'an', 'the'],
  the: ['the', 'a', 'an'],
  be: ['was', 'were', 'been', 'being', 'am', 'is', 'are'],
  begin: ['began', 'begun', 'beginning'],
  bend: ['bent', 'bending'],
  bid: ['bidding', 'bids'],
  break: ['broke', 'broken', 'breaking'],
  bring: ['brought', 'bringing'],
  build: ['built', 'building'],
  buy: ['bought', 'buying'],
  catch: ['caught', 'catching'],
  choose: ['chose', 'chosen', 'choosing'],
  come: ['came', 'coming'],
  cut: ['cutting', 'cuts'],
  do: ['did', 'done', 'doing', 'does'],
  draw: ['drew', 'drawn', 'drawing'],
  drive: ['drove', 'driven', 'driving'],
  fall: ['fell', 'fallen', 'falling'],
  feel: ['felt', 'feeling'],
  find: ['found', 'finding'],
  fly: ['flew', 'flown', 'flying'],
  forget: ['forgot', 'forgotten', 'forgetting'],
  freeze: ['froze', 'frozen', 'freezing'],
  get: ['got', 'gotten', 'getting'],
  give: ['gave', 'given', 'giving'],
  go: ['went', 'gone', 'going', 'goes'],
  grow: ['grew', 'grown', 'growing'],
  have: ['had', 'has', 'having'],
  hear: ['heard', 'hearing'],
  hold: ['held', 'holding'],
  janitor: ['janitorial'],
  keep: ['kept', 'keeping'],
  know: ['knew', 'known', 'knowing'],
  lay: ['laid', 'laying'],
  lead: ['led', 'leading'],
  leave: ['left', 'leaving'],
  lend: ['lent', 'lending'],
  let: ['letting', 'lets'],
  lie: ['lay', 'lain', 'lying'],
  lose: ['lost', 'losing'],
  make: ['made', 'making'],
  mean: ['meant', 'meaning'],
  meet: ['met', 'meeting'],
  pay: ['paid', 'paying'],
  put: ['putting', 'puts'],
  read: ['reading', 'reads'],
  ring: ['rang', 'rung', 'ringing'],
  rise: ['rose', 'risen', 'rising'],
  run: ['ran', 'running', 'runs'],
  see: ['saw', 'seen', 'seeing'],
  seek: ['sought', 'seeking'],
  sell: ['sold', 'selling'],
  send: ['sent', 'sending'],
  set: ['setting', 'sets'],
  show: ['showed', 'shown', 'showing'],
  shut: ['shutting', 'shuts'],
  sit: ['sat', 'sitting'],
  speak: ['spoke', 'spoken', 'speaking'],
  spend: ['spent', 'spending'],
  spin: ['spun', 'spinning'],
  stand: ['stood', 'standing'],
  stick: ['stuck', 'sticking'],
  strike: ['struck', 'striking'],
  take: ['took', 'taken', 'taking'],
  teach: ['taught', 'teaching'],
  tear: ['tore', 'torn', 'tearing'],
  tell: ['told', 'telling'],
  think: ['thought', 'thinking'],
  understand: ['understood', 'understanding'],
  wear: ['wore', 'worn', 'wearing'],
  wifi: ['wi-fi'],
  win: ['won', 'winning'],
  wind: ['wound', 'winding'],
  withdraw: ['withdrew', 'withdrawn', 'withdrawing'],
  withhold: ['withheld', 'withholding'],
  write: ['wrote', 'written', 'writing'],
  you: ['you', 'they', 'we', 'he', 'she', 'i'],
  "one's": [
    "one's",
    'my',
    'your',
    'his',
    'her',
    'its',
    'our',
    'their',
    "(?:the\\s+)?[a-z]+(?:'s|s')",
  ],
  someone: ["(?:[a-z0-9'-]+\\s+){0,2}[a-z0-9'-]+"],
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSingleTokenAlternatives(token: string): string {
  const clean = token.trim().toLowerCase();
  if (!clean) {
    return '';
  }

  if (clean.includes('-') && !clean.startsWith('-')) {
    const parts = clean.split('-');
    const last = parts.pop()!;
    const prefix = parts.map(escapeRegExp).join('-');
    const lastAlts = buildSingleTokenAlternatives(last);
    return `(?:${escapeRegExp(clean)}|${prefix}-${lastAlts}|${prefix}\\s+${lastAlts})`;
  }

  const variants = new Set<string>([escapeRegExp(clean)]);
  const irregulars = IRREGULAR_WORD_FORMS[clean];
  if (irregulars) {
    for (const form of irregulars) {
      if (form.startsWith('(')) {
        variants.add(form);
      } else {
        variants.add(escapeRegExp(form));
      }
    }
  }

  if (clean === "one's" || clean === 'someone') {
    return `(?:${Array.from(variants).join('|')})`;
  }

  variants.add(`${escapeRegExp(clean)}(?:s|es|d|ed|ing|er|ers|est|ly)?`);

  if (clean.endsWith('e') && clean.length > 3) {
    const stem = escapeRegExp(clean.slice(0, -1));
    variants.add(`${stem}(?:e|es|ed|ing|er|ers|ion|ions)`);
  }
  if (clean.endsWith('y') && clean.length > 3) {
    const stem = escapeRegExp(clean.slice(0, -1));
    variants.add(`${stem}(?:y|ies|ied|ying|ier|iest)`);
  }
  if (clean.endsWith('f') && clean.length > 2) {
    variants.add(`${escapeRegExp(clean.slice(0, -1))}ves`);
  } else if (clean.endsWith('fe') && clean.length > 3) {
    variants.add(`${escapeRegExp(clean.slice(0, -2))}ves`);
  }
  if (clean.endsWith('c') && clean.length > 2) {
    variants.add(`${escapeRegExp(clean)}k(?:ed|ing|er|ers)`);
  }
  if (
    /[^aeiou][aeiou][b-df-hj-np-tv-z]$/.test(clean) &&
    !/[wxy]$/.test(clean)
  ) {
    const lastChar = escapeRegExp(clean.slice(-1));
    variants.add(`${escapeRegExp(clean)}${lastChar}(?:ed|ing|er|ers|est)`);
  }

  return `(?:${Array.from(variants).join('|')})`;
}

function buildTargetWordFormsPattern(word: string): RegExp | null {
  const clean = word.trim().toLowerCase();
  if (!clean) {
    return null;
  }

  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) {
    const alt = buildSingleTokenAlternatives(clean);
    return alt ? new RegExp(`(\\b${alt}\\b)`, 'gi') : null;
  }

  const tokenAlts = tokens.map(buildSingleTokenAlternatives);
  const tightPhrase = tokenAlts.join('[\\s-]+');
  const closedCompound = tokens.length === 2 ? tokenAlts.join('') : null;
  const gappedPhrase = tokenAlts.join(
    "(?:[\\s-]+|(?:\\s+[\\w'-]+){1,5}[\\s-]+)",
  );
  const allForms = closedCompound
    ? `${tightPhrase}|${closedCompound}|${gappedPhrase}`
    : `${tightPhrase}|${gappedPhrase}`;
  return new RegExp(`(\\b(?:${allForms})\\b)`, 'gi');
}

export function containsTargetWord(
  sentence: string,
  targetWord: string,
): boolean {
  const regex = buildTargetWordFormsPattern(targetWord);
  if (!regex || !sentence.trim()) {
    return false;
  }
  return regex.test(sentence);
}

function splitByRegex(text: string, regex: RegExp): TextSegment[] {
  if (!text) {
    return [];
  }
  const parts = text.split(regex);
  const segments: TextSegment[] = [];
  for (const part of parts) {
    if (!part) {
      continue;
    }
    regex.lastIndex = 0;
    const matched = regex.test(part);
    regex.lastIndex = 0;
    segments.push({ text: part, matched });
  }
  return segments;
}

export function splitTextByTargetWord(
  sentence: string,
  targetWord: string,
): TextSegment[] {
  const regex = buildTargetWordFormsPattern(targetWord);
  if (!regex) {
    return sentence ? [{ text: sentence, matched: false }] : [];
  }
  return splitByRegex(sentence, regex);
}

export function splitTextByHighlightPhrase(
  sentence: string,
  collocations: readonly string[],
  fallbackWord: string,
): TextSegment[] {
  const sortedPhrases = [...collocations]
    .map((c) => c.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  for (const phrase of sortedPhrases) {
    const phraseRegex = new RegExp(`(${escapeRegExp(phrase)})`, 'gi');
    if (phraseRegex.test(sentence)) {
      phraseRegex.lastIndex = 0;
      return splitByRegex(sentence, phraseRegex);
    }
  }

  return splitTextByTargetWord(sentence, fallbackWord);
}

export function insertCollocationIntoSentence(
  currentSentence: string,
  collocation: string,
): string {
  const phrase = collocation.trim();
  if (!phrase) {
    return currentSentence;
  }
  if (!currentSentence.trim()) {
    return phrase;
  }
  const needsSpace = !/\s$/.test(currentSentence);
  return `${currentSentence}${needsSpace ? ' ' : ''}${phrase}`;
}
