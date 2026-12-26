import type {
  FsrsCardStateKind,
  FsrsRatingValue,
  ReviewLogEntry,
} from '../../types/vocab';

export const REVIEW_LOGS_STORAGE_KEY = 'toeic_review_logs_v1';
export const MAX_RESPONSE_LATENCY_MS = 30_000;
const MAX_LOCAL_LOG_ENTRIES = 5000;

export function sanitizeResponseLatency(
  latencyMs: number | null | undefined,
): number | null {
  if (
    typeof latencyMs !== 'number' ||
    !Number.isFinite(latencyMs) ||
    latencyMs < 0 ||
    latencyMs > MAX_RESPONSE_LATENCY_MS
  ) {
    return null;
  }
  return Math.round(latencyMs);
}

export function createReviewLogEntry(params: {
  cardId: string;
  rating: FsrsRatingValue;
  reviewTime: number;
  responseLatencyMs?: number | null;
  elapsedDays: number;
  scheduledDays: number;
  stateBefore: FsrsCardStateKind;
  stabilityAfter: number;
  difficultyAfter: number;
  id?: string;
}): ReviewLogEntry {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return {
    id: params.id ?? `${params.cardId}-${params.reviewTime}-${randomSuffix}`,
    card_id: params.cardId,
    rating: params.rating,
    review_time: params.reviewTime,
    response_latency_ms: sanitizeResponseLatency(params.responseLatencyMs),
    elapsed_days: Math.max(0, Number(params.elapsedDays) || 0),
    scheduled_days: Math.max(0, Number(params.scheduledDays) || 0),
    state_before: params.stateBefore,
    stability_after: Number.isFinite(params.stabilityAfter)
      ? Number(params.stabilityAfter.toFixed(4))
      : 0,
    difficulty_after: Number.isFinite(params.difficultyAfter)
      ? Number(params.difficultyAfter.toFixed(4))
      : 0,
  };
}

export function loadReviewLogs(): ReviewLogEntry[] {
  try {
    const raw = localStorage.getItem(REVIEW_LOGS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is ReviewLogEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ReviewLogEntry).id === 'string' &&
        typeof (item as ReviewLogEntry).card_id === 'string',
    );
  } catch {
    return [];
  }
}

export function saveReviewLogs(logs: readonly ReviewLogEntry[]): void {
  const bounded =
    logs.length > MAX_LOCAL_LOG_ENTRIES
      ? logs.slice(logs.length - MAX_LOCAL_LOG_ENTRIES)
      : logs;
  try {
    localStorage.setItem(REVIEW_LOGS_STORAGE_KEY, JSON.stringify(bounded));
  } catch {
    // Compact aggressively on quota pressure while keeping newest history
    try {
      const compact = bounded.slice(Math.max(0, bounded.length - 1000));
      localStorage.setItem(REVIEW_LOGS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage errors gracefully
    }
  }
}

export function appendReviewLog(entry: ReviewLogEntry): ReviewLogEntry[] {
  const current = loadReviewLogs();
  const next = [...current, entry];
  saveReviewLogs(next);
  return next;
}

export function mergeReviewLogs(
  existing: readonly ReviewLogEntry[],
  incoming: readonly ReviewLogEntry[],
): ReviewLogEntry[] {
  const byId = new Map<string, ReviewLogEntry>();
  for (const item of existing) {
    if (item && typeof item.id === 'string') {
      byId.set(item.id, item);
    }
  }
  for (const item of incoming) {
    if (item && typeof item.id === 'string' && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => a.review_time - b.review_time,
  );
}
