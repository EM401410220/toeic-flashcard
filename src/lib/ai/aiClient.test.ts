import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContextPool } from '../../types/vocab';
import {
  buildPromptCacheKey,
  checkSentence,
  getCachedOrPoolExamples,
  runRoleplayTurn,
} from './aiClient';

describe('aiClient (Mock-First & Cost-Disciplined AI Practice)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('returns strict SentenceCheckResult JSON in default offline mock mode with zero API keys', async () => {
    const res = await checkSentence({
      word: 'reimburse',
      sentence: 'The company will reimburse my travel expenses tomorrow.',
      collocations: ['reimburse expenses'],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(typeof res.data.is_natural).toBe('boolean');
      expect(res.data.is_natural).toBe(true);
      expect(res.data.corrected_sentence).toBeTruthy();
      expect(res.data.brief_explanation_vi).toBeTruthy();
      expect(res.data.collocation_tip).toContain('reimburse');
    }
  });

  it('flags missing target word or short/unnatural sentence in mock checkSentence', async () => {
    const res = await checkSentence({
      word: 'stipulate',
      sentence: 'The paper says something about price.',
      collocations: ['stipulate terms'],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.is_natural).toBe(false);
      expect(res.data.corrected_sentence.toLowerCase()).toContain('stipulate');
      expect(res.data.brief_explanation_vi).toBeTruthy();
    }
  });

  it('tracks used target words via containsTargetWord across Roleplay turns in mock mode', async () => {
    const res = await runRoleplayTurn({
      scenario: 'Thương lượng gia hạn hợp đồng với đối tác',
      targetWords: ['reimburse', 'stipulate', 'allocate'],
      userMessage:
        'Our contract stipulates that we will reimburse approved travel costs.',
      turnNumber: 1,
      alreadyUsedWords: [],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.turn_number).toBe(1);
      expect(res.data.used_target_words).toEqual(
        expect.arrayContaining(['reimburse', 'stipulate']),
      );
      expect(res.data.used_target_words).not.toContain('allocate');
      expect(res.data.reply_en).toBeTruthy();
      expect(res.data.correction_tip_vi).toBeTruthy();
      expect(typeof res.data.is_natural).toBe('boolean');
    }
  });

  it('returns graceful offline notice ("Cần kết nối mạng") in proxy mode when navigator.onLine is false', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    const fetchSpy = vi.fn();
    const res = await checkSentence(
      {
        word: 'reimburse',
        sentence: 'We will reimburse you.',
      },
      {
        mode: 'proxy',
        proxyEndpoint: '/api/ai',
        fetchFn: fetchSpy as unknown as typeof fetch,
      },
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res).toEqual({
      ok: false,
      offline: true,
      error: 'Cần kết nối mạng',
    });
  });

  it('sends promptCacheKey and maxTokens <= 150 in proxy mode without any API key header', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        is_natural: true,
        corrected_sentence: 'We will reimburse your expenses.',
        brief_explanation_vi: 'Câu tự nhiên.',
        collocation_tip: 'reimburse expenses',
      }),
    });

    const res = await checkSentence(
      {
        word: 'reimburse',
        sentence: 'We will reimburse your expenses.',
      },
      {
        mode: 'proxy',
        proxyEndpoint: '/api/ai-practice',
        maxTokens: 150,
        fetchFn: fetchMock as unknown as typeof fetch,
      },
    );

    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/ai-practice');
    const parsedBody = JSON.parse(String(init.body)) as {
      promptCacheKey: string;
      maxTokens: number;
    };
    expect(parsedBody.promptCacheKey).toBe(
      buildPromptCacheKey('sentence-check', 'reimburse'),
    );
    expect(parsedBody.maxTokens).toBeLessThanOrEqual(150);
    expect(JSON.stringify(init.headers ?? {})).not.toMatch(
      /bearer|sk-|api.?key/i,
    );
  });

  it('reuses shared toeic_context_pool_v1 examples via getCachedOrPoolExamples', () => {
    const pool: ContextPool = {
      reimburse: ['We will reimburse your hotel bill.'],
    };

    expect(
      getCachedOrPoolExamples('Reimburse', pool, 'Fallback sentence.'),
    ).toEqual(['We will reimburse your hotel bill.']);

    expect(
      getCachedOrPoolExamples(
        'allocate',
        pool,
        'We allocate budget quarterly.',
      ),
    ).toEqual(['We allocate budget quarterly.']);
  });
});
