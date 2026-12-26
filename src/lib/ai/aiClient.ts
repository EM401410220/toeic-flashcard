import type { ContextPool } from '../../types/vocab';
import { containsTargetWord } from '../../utils/textMatch';

export type AiMode = 'mock' | 'proxy';

export interface AiClientConfig {
  mode?: AiMode;
  proxyEndpoint?: string;
  maxTokens?: number;
  fetchFn?: typeof fetch;
}

export interface SentenceCheckResult {
  is_natural: boolean;
  corrected_sentence: string;
  brief_explanation_vi: string;
  collocation_tip: string;
}

export interface RoleplayTurnResult {
  reply_en: string;
  used_target_words: string[];
  is_natural: boolean;
  correction_tip_vi: string;
  turn_number: number;
}

export type AiResponse<T> =
  { ok: true; data: T } | { ok: false; offline?: boolean; error: string };

export const DEFAULT_AI_MAX_TOKENS = 150;

export function buildPromptCacheKey(
  kind: 'sentence-check' | 'roleplay',
  keyPart: string,
): string {
  const normalized = keyPart
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-');
  return `toeic-ai:${kind}:${normalized || 'default'}`;
}

export function getCachedOrPoolExamples(
  word: string,
  contextPool: ContextPool,
  fallbackExample?: string,
): string[] {
  const normalized = word.trim().toLowerCase();
  if (!normalized) {
    return fallbackExample ? [fallbackExample] : [];
  }

  for (const [key, examples] of Object.entries(contextPool)) {
    if (key.trim().toLowerCase() === normalized && examples.length > 0) {
      return examples;
    }
  }

  return fallbackExample ? [fallbackExample] : [];
}

function buildMockSentenceCheck(input: {
  word: string;
  sentence: string;
  collocations?: readonly string[];
}): SentenceCheckResult {
  const target = input.word.trim();
  const sentence = input.sentence.trim();
  const primaryCollocation =
    input.collocations?.find((c) => c.trim().length > 0) ?? target;

  const hasTarget = containsTargetWord(sentence, target);
  const wordsCount = sentence.split(/\s+/).filter(Boolean).length;
  const endsWithPunctuation = /[.!?]$/.test(sentence);

  if (!hasTarget) {
    return {
      is_natural: false,
      corrected_sentence: `We need to ${target} the item before Friday.`,
      brief_explanation_vi: `Câu của bạn chưa dùng từ mục tiêu "${target}" đúng dạng trong ngữ cảnh công việc.`,
      collocation_tip: `Cụm hay dùng: ${primaryCollocation}`,
    };
  }

  if (wordsCount < 4) {
    return {
      is_natural: false,
      corrected_sentence: `Please ${sentence.replace(/[.!?]+$/, '').toLowerCase()} by tomorrow.`,
      brief_explanation_vi:
        'Câu hơi ngắn; hãy bổ sung tân ngữ hoặc mốc thời gian để câu tự nhiên hơn trong TOEIC.',
      collocation_tip: `Gợi ý kết hợp: ${primaryCollocation}`,
    };
  }

  const normalizedSentence = endsWithPunctuation ? sentence : `${sentence}.`;
  return {
    is_natural: true,
    corrected_sentence:
      normalizedSentence.charAt(0).toUpperCase() + normalizedSentence.slice(1),
    brief_explanation_vi:
      'Câu tự nhiên, đúng ngữ pháp và phù hợp văn phong công sở TOEIC.',
    collocation_tip: `Ghi nhớ cụm: ${primaryCollocation}`,
  };
}

function buildMockRoleplayTurn(input: {
  scenario: string;
  targetWords: readonly string[];
  userMessage: string;
  turnNumber: number;
  alreadyUsedWords?: readonly string[];
}): RoleplayTurnResult {
  const cleanMsg = input.userMessage.trim();
  const newlyDetected = input.targetWords.filter((w) =>
    containsTargetWord(cleanMsg, w),
  );
  const usedSet = new Set<string>([
    ...(input.alreadyUsedWords ?? []),
    ...newlyDetected,
  ]);
  const used_target_words = input.targetWords.filter((w) => usedSet.has(w));
  const remaining = input.targetWords.filter((w) => !usedSet.has(w));

  const wordsCount = cleanMsg.split(/\s+/).filter(Boolean).length;
  const is_natural = wordsCount >= 4 && newlyDetected.length > 0;

  const reply_en =
    input.turnNumber >= 5 || remaining.length === 0
      ? 'Thank you for clarifying all key points. I will send the final summary to the team today.'
      : `Got it. Could you also address "${remaining[0]}" regarding ${input.scenario.toLowerCase()}?`;

  const correction_tip_vi =
    newlyDetected.length > 0
      ? `Tốt! Bạn đã dùng ${newlyDetected.join(', ')}. ${
          remaining.length > 0
            ? `Lượt sau thử lồng thêm "${remaining[0]}".`
            : 'Bạn đã hoàn tất toàn bộ từ mục tiêu.'
        }`
      : `Lượt này chưa thấy từ mục tiêu nào. Hãy thử dùng "${remaining[0] ?? input.targetWords[0] ?? ''}".`;

  return {
    reply_en,
    used_target_words,
    is_natural,
    correction_tip_vi,
    turn_number: input.turnNumber,
  };
}

async function callProxyEndpoint<T>(
  kind: 'sentence-check' | 'roleplay',
  cacheSeed: string,
  payload: Record<string, unknown>,
  config: AiClientConfig,
): Promise<AiResponse<T>> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      offline: true,
      error: 'Cần kết nối mạng',
    };
  }

  const endpoint = config.proxyEndpoint?.trim();
  if (!endpoint) {
    return {
      ok: false,
      error: 'Chưa cấu hình proxy endpoint.',
    };
  }

  const fetchImpl = config.fetchFn ?? fetch;
  const maxTokens = Math.min(
    DEFAULT_AI_MAX_TOKENS,
    Math.max(1, config.maxTokens ?? DEFAULT_AI_MAX_TOKENS),
  );

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        task: kind,
        promptCacheKey: buildPromptCacheKey(kind, cacheSeed),
        maxTokens,
        payload,
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Máy chủ AI phản hồi lỗi (${response.status}).`,
      };
    }

    const data = (await response.json()) as T;
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      offline: typeof navigator !== 'undefined' && navigator.onLine === false,
      error:
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'Cần kết nối mạng'
          : 'Không thể kết nối máy chủ AI.',
    };
  }
}

export async function checkSentence(
  input: {
    word: string;
    sentence: string;
    meaningVi?: string;
    collocations?: readonly string[];
  },
  config: AiClientConfig = {},
): Promise<AiResponse<SentenceCheckResult>> {
  if (!input.sentence.trim()) {
    return { ok: false, error: 'Vui lòng nhập một câu tiếng Anh.' };
  }

  if (config.mode === 'proxy') {
    return callProxyEndpoint<SentenceCheckResult>(
      'sentence-check',
      input.word,
      input,
      config,
    );
  }

  return {
    ok: true,
    data: buildMockSentenceCheck(input),
  };
}

export async function runRoleplayTurn(
  input: {
    scenario: string;
    targetWords: readonly string[];
    userMessage: string;
    turnNumber: number;
    alreadyUsedWords?: readonly string[];
  },
  config: AiClientConfig = {},
): Promise<AiResponse<RoleplayTurnResult>> {
  if (!input.userMessage.trim()) {
    return { ok: false, error: 'Vui lòng nhập câu trả lời của bạn.' };
  }

  if (config.mode === 'proxy') {
    return callProxyEndpoint<RoleplayTurnResult>(
      'roleplay',
      input.targetWords.join(','),
      input,
      config,
    );
  }

  return {
    ok: true,
    data: buildMockRoleplayTurn(input),
  };
}
