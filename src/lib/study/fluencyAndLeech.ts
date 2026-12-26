import type {
  FsrsCardRecord,
  ReviewLogEntry,
  VocabItem,
} from '../../types/vocab';
import { sanitizeResponseLatency } from '../srs/reviewLog';
import { levenshteinDistance } from './activeStages';

export const FLUENCY_MIN_STABILITY_DAYS = 7;
export const FLUENCY_SLOW_THRESHOLD_MS = 3500;
export const FLUENCY_FAST_THRESHOLD_MS = 2000;
export const FLUENCY_SPRINT_SECONDS = 90;
export const LEECH_LAPSES_THRESHOLD = 5;

export function filterValidLatencyMs(
  latencyMs: number | null | undefined,
): number | null {
  return sanitizeResponseLatency(latencyMs);
}

export function buildCardLatencyMap(
  logs: readonly ReviewLogEntry[],
): Map<string, number> {
  const perCard = new Map<string, number[]>();
  const sorted = [...logs].sort((a, b) => a.review_time - b.review_time);

  for (const log of sorted) {
    const valid = filterValidLatencyMs(log.response_latency_ms);
    if (valid === null) {
      continue;
    }
    const list = perCard.get(log.card_id) ?? [];
    list.push(valid);
    perCard.set(log.card_id, list);
  }

  const recentAvg = new Map<string, number>();
  for (const [cardId, values] of perCard.entries()) {
    const tail = values.slice(-3);
    const sum = tail.reduce((acc, v) => acc + v, 0);
    recentAvg.set(cardId, Math.round(sum / tail.length));
  }
  return recentAvg;
}

export function buildFluencySprintQueue(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
  logs: readonly ReviewLogEntry[],
): VocabItem[] {
  const latencyMap = buildCardLatencyMap(logs);
  const candidates: Array<{ card: VocabItem; latency: number }> = [];

  for (const card of cards) {
    const rec = fsrsMap[card.id];
    if (!rec || rec.suspended || rec.state === 0) {
      continue;
    }
    if (rec.stability < FLUENCY_MIN_STABILITY_DAYS) {
      continue;
    }
    const avgLatency = latencyMap.get(card.id);
    if (
      typeof avgLatency === 'number' &&
      avgLatency > FLUENCY_SLOW_THRESHOLD_MS
    ) {
      candidates.push({ card, latency: avgLatency });
    }
  }

  candidates.sort((a, b) => b.latency - a.latency);
  return candidates.map((entry) => entry.card);
}

export function countFastRecall(
  logs: readonly ReviewLogEntry[],
  thresholdMs: number = FLUENCY_FAST_THRESHOLD_MS,
): number {
  let count = 0;
  for (const log of logs) {
    const valid = filterValidLatencyMs(log.response_latency_ms);
    if (valid !== null && valid < thresholdMs) {
      count += 1;
    }
  }
  return count;
}

export function isCardLeech(record: FsrsCardRecord | undefined): boolean {
  if (!record || record.suspended) {
    return false;
  }
  return Boolean(record.isLeech) || record.lapses >= LEECH_LAPSES_THRESHOLD;
}

export function getLeechCards(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
): VocabItem[] {
  return cards
    .filter((card) => isCardLeech(fsrsMap[card.id]))
    .sort(
      (a, b) => (fsrsMap[b.id]?.lapses ?? 0) - (fsrsMap[a.id]?.lapses ?? 0),
    );
}

export function findSimilarAndConfusingWords(
  card: VocabItem,
  allVocab: readonly VocabItem[],
  limit = 6,
): VocabItem[] {
  const target = card.word.trim().toLowerCase();
  const explicitSet = new Set(
    [...(card.confusing_pairs ?? []), ...(card.synonyms ?? [])].map((w) =>
      w
        .trim()
        .toLowerCase()
        .replace(/\([^)]*\)/g, '')
        .trim(),
    ),
  );

  const scored: Array<{ item: VocabItem; score: number }> = [];

  for (const candidate of allVocab) {
    if (candidate.id === card.id) {
      continue;
    }
    const candWord = candidate.word.trim().toLowerCase();
    if (!candWord || candWord === target) {
      continue;
    }

    if (explicitSet.has(candWord)) {
      scored.push({ item: candidate, score: 0 });
      continue;
    }

    const maxDist = target.length <= 5 ? 2 : 3;
    if (Math.abs(candWord.length - target.length) <= maxDist) {
      const dist = levenshteinDistance(target, candWord);
      if (dist > 0 && dist <= maxDist) {
        scored.push({ item: candidate, score: dist });
      }
    }
  }

  scored.sort(
    (a, b) => a.score - b.score || a.item.word.localeCompare(b.item.word),
  );
  return scored.slice(0, limit).map((s) => s.item);
}
