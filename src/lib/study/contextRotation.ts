import type { ContextPool, FsrsCardRecord, VocabItem } from '../../types/vocab';

const DAY_MS = 24 * 60 * 60 * 1000;

function normalizeTerm(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .trim();
}

function areSemanticallyLinked(a: VocabItem, b: VocabItem): boolean {
  const wordA = normalizeTerm(a.word);
  const wordB = normalizeTerm(b.word);
  if (wordA === wordB) {
    return true;
  }

  const aLinks = new Set(
    [...(a.synonyms ?? []), ...(a.confusing_pairs ?? [])].map(normalizeTerm),
  );
  const bLinks = new Set(
    [...(b.synonyms ?? []), ...(b.confusing_pairs ?? [])].map(normalizeTerm),
  );

  if (aLinks.has(wordB) || bLinks.has(wordA)) {
    return true;
  }

  for (const link of aLinks) {
    if (link && bLinks.has(link)) {
      return true;
    }
  }

  return false;
}

export function selectContextSentence(
  card: Pick<VocabItem, 'word' | 'example_en'>,
  reps: number,
  contextPool: ContextPool,
): string {
  const extra =
    contextPool[card.word] ?? contextPool[card.word.toLowerCase()] ?? [];
  const pool: string[] = [];
  const seen = new Set<string>();

  for (const raw of [card.example_en, ...extra]) {
    const trimmed = raw.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      pool.push(trimmed);
    }
  }

  if (pool.length === 0) {
    return card.example_en;
  }
  const idx = Math.abs(Math.trunc(reps)) % pool.length;
  return pool[idx] ?? card.example_en;
}

export function disperseNewCardsAndSiblings(
  cards: readonly VocabItem[],
  allVocab: readonly VocabItem[] = cards,
): VocabItem[] {
  if (cards.length <= 1) {
    return [...cards];
  }

  const vocabByWord = new Map<string, VocabItem>();
  for (const item of allVocab) {
    vocabByWord.set(normalizeTerm(item.word), item);
  }

  const remaining = [...cards];
  const result: VocabItem[] = [];
  const LOOKAHEAD_LIMIT = 30;

  while (remaining.length > 0) {
    const prev = result[result.length - 1];
    if (!prev) {
      result.push(remaining.shift()!);
      continue;
    }

    const prevCanonical = vocabByWord.get(normalizeTerm(prev.word)) ?? prev;
    let pickedIndex = -1;
    let fallbackNonLinkedIndex = -1;
    const scanLimit = Math.min(remaining.length, LOOKAHEAD_LIMIT);

    for (let i = 0; i < scanLimit; i += 1) {
      const candidate = remaining[i]!;
      const candCanonical =
        vocabByWord.get(normalizeTerm(candidate.word)) ?? candidate;
      const linked =
        areSemanticallyLinked(prev, candidate) ||
        areSemanticallyLinked(prevCanonical, candCanonical);
      if (!linked && fallbackNonLinkedIndex === -1) {
        fallbackNonLinkedIndex = i;
      }
      if (!linked && candidate.topic !== prev.topic) {
        pickedIndex = i;
        break;
      }
    }

    if (pickedIndex === -1) {
      pickedIndex = fallbackNonLinkedIndex !== -1 ? fallbackNonLinkedIndex : 0;
    }

    result.push(remaining.splice(pickedIndex, 1)[0]!);
  }

  return result;
}

function toDayKey(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function disperseSiblings(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
): Record<string, FsrsCardRecord> {
  const nextMap: Record<string, FsrsCardRecord> = { ...fsrsMap };
  const groups = new Map<string, FsrsCardRecord[]>();

  for (const card of cards) {
    const rec = nextMap[card.id];
    if (
      !rec ||
      !rec.siblingGroupId ||
      rec.state === 0 ||
      rec.state === 1 ||
      rec.scheduledDays < 1 ||
      rec.suspended
    ) {
      continue;
    }
    const list = groups.get(rec.siblingGroupId) ?? [];
    list.push(rec);
    groups.set(rec.siblingGroupId, list);
  }

  for (const siblings of groups.values()) {
    if (siblings.length <= 1) {
      continue;
    }
    siblings.sort((a, b) => a.due - b.due);
    const usedDays = new Set<string>();

    for (const rec of siblings) {
      let targetDue = rec.due;
      while (usedDays.has(toDayKey(targetDue))) {
        targetDue += DAY_MS;
      }
      usedDays.add(toDayKey(targetDue));
      if (targetDue !== rec.due) {
        nextMap[rec.cardId] = {
          ...rec,
          due: targetDue,
        };
      }
    }
  }

  return nextMap;
}

function isContrastEligible(record: FsrsCardRecord | undefined): boolean {
  if (!record || record.suspended || record.state === 0) {
    return false;
  }
  return record.stability >= 7 || record.lapses >= 2;
}

export function buildContrastDrillPairs(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
): Array<[VocabItem, VocabItem]> {
  const byWord = new Map<string, VocabItem>();
  for (const card of cards) {
    const key = normalizeTerm(card.word);
    if (!byWord.has(key)) {
      byWord.set(key, card);
    }
  }

  const pairs: Array<[VocabItem, VocabItem]> = [];
  const seenPairs = new Set<string>();

  for (const card of cards) {
    if (!isContrastEligible(fsrsMap[card.id])) {
      continue;
    }
    const targets = [
      ...(card.confusing_pairs ?? []),
      ...(card.synonyms ?? []),
    ].map(normalizeTerm);

    for (const targetWord of targets) {
      const partner = byWord.get(targetWord);
      if (!partner || partner.id === card.id) {
        continue;
      }
      if (!isContrastEligible(fsrsMap[partner.id])) {
        continue;
      }
      const pairKey =
        card.id < partner.id
          ? `${card.id}::${partner.id}`
          : `${partner.id}::${card.id}`;
      if (!seenPairs.has(pairKey)) {
        seenPairs.add(pairKey);
        pairs.push([card, partner]);
      }
    }
  }

  return pairs;
}

export function buildContrastDrillQueue(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
): VocabItem[] {
  const pairs = buildContrastDrillPairs(cards, fsrsMap);
  const queue: VocabItem[] = [];
  const seenIds = new Set<string>();
  for (const [a, b] of pairs) {
    if (!seenIds.has(a.id)) {
      seenIds.add(a.id);
      queue.push(a);
    }
    if (!seenIds.has(b.id)) {
      seenIds.add(b.id);
      queue.push(b);
    }
  }
  return queue;
}
