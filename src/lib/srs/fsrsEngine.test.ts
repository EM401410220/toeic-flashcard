import { createElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FlashcardDeck } from '../../components/FlashcardDeck';
import { FsrsSettingsModal } from '../../components/FsrsSettingsModal';
import type { AppSettings, SrsCardState, VocabItem } from '../../types/vocab';
import {
  computeRetrievability,
  createInitialFsrsRecord,
  DEFAULT_FSRS_SETTINGS,
  fastForwardFsrsForDemo,
  getFsrsDueCards,
  migrateLegacySrsToFsrs,
  reviewWithFsrs,
  syncFsrsToLegacySrs,
} from './fsrsEngine';

const NOW = 1_735_000_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const SAMPLE_VOCAB: VocabItem[] = [
  {
    id: 'toeic-001',
    word: 'reimburse',
    ipa: '/ˌriːɪmˈbɜːrs/',
    pos: 'v',
    meaning_vi: 'hoàn tiền',
    topic: 'Finance, Banking & Accounting',
    level: 750,
    collocations: ['reimburse expenses'],
    example_en: 'We reimburse travel expenses.',
    example_vi: 'Chúng tôi hoàn chi phí công tác.',
    visual_query: 'receipt',
    image_path: '',
    image_fallback_text: 'reimburse',
    source: 'test',
  },
  {
    id: 'toeic-002',
    word: 'account',
    ipa: '/əˈkaʊnt/',
    pos: 'n',
    meaning_vi: 'tài khoản',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['bank account'],
    example_en: 'Open a corporate bank account.',
    example_vi: 'Mở tài khoản ngân hàng doanh nghiệp.',
    visual_query: 'bank',
    image_path: '',
    image_fallback_text: 'account',
    source: 'test',
  },
];

describe('fsrsEngine (FSRS-6 core & legacy migration)', () => {
  it('idempotently migrates legacy toeic_srs_v1 cards and never throws on null lastReviewedAt', () => {
    const legacyMap: Record<string, SrsCardState> = {
      'toeic-001': {
        cardId: 'toeic-001',
        level: 3,
        nextReview: NOW + 3 * DAY_MS,
        lastReviewedAt: null,
        lapses: 1,
      },
      'toeic-002': {
        cardId: 'toeic-002',
        level: 1,
        nextReview: NOW + 600_000,
        lastReviewedAt: NOW,
        lapses: 0,
      },
    };

    const migrated = migrateLegacySrsToFsrs(legacyMap, {}, NOW);
    expect(migrated['toeic-001']?.state).toBe(2);
    expect(migrated['toeic-001']?.stability).toBe(4);
    expect(migrated['toeic-001']?.lastReview).not.toBeNull();
    expect(migrated['toeic-001']?.lapses).toBe(1);
    expect(migrated['toeic-002']?.state).toBe(1);

    // Must never throw in ts-fsrs retrievability()
    const r1 = computeRetrievability(migrated['toeic-001'], NOW);
    expect(r1).toBeGreaterThan(0);
    expect(r1).toBeLessThanOrEqual(1);

    // Idempotent second pass preserves modified FSRS records
    const customized = {
      ...migrated,
      'toeic-001': { ...migrated['toeic-001']!, stability: 12.5 },
    };
    const secondPass = migrateLegacySrsToFsrs(legacyMap, customized, NOW);
    expect(secondPass['toeic-001']?.stability).toBe(12.5);
  });

  it('computes retrievability 0 for New cards and reviews across all 4 grades', () => {
    const fresh = createInitialFsrsRecord('toeic-001', NOW);
    expect(computeRetrievability(fresh, NOW)).toBe(0);

    const goodRes = reviewWithFsrs({
      cardId: 'toeic-001',
      prevRecord: fresh,
      rating: 3,
      now: NOW,
      responseLatencyMs: 1450,
      settings: DEFAULT_FSRS_SETTINGS,
    });
    expect(goodRes.record.reps).toBe(1);
    expect(goodRes.record.stability).toBeGreaterThan(0);
    expect(goodRes.legacyState.level).toBe(1);
    expect(goodRes.legacyState.nextReview).toBeGreaterThan(NOW);
    expect(goodRes.log.response_latency_ms).toBe(1450);

    // Easy gives larger initial stability/interval than Again
    const easyRes = reviewWithFsrs({
      cardId: 'toeic-002',
      rating: 4,
      now: NOW,
      settings: DEFAULT_FSRS_SETTINGS,
    });
    const againRes = reviewWithFsrs({
      cardId: 'toeic-002',
      rating: 1,
      now: NOW,
      settings: DEFAULT_FSRS_SETTINGS,
    });
    expect(easyRes.record.stability).toBeGreaterThan(againRes.record.stability);
  });

  it('mirrors FSRS stability back to legacy levels 1..5 and excludes suspended cards from queue', () => {
    const lvl5 = syncFsrsToLegacySrs({
      ...createInitialFsrsRecord('toeic-001', NOW),
      state: 2,
      stability: 25,
      due: NOW + 25 * DAY_MS,
      lastReview: NOW,
    });
    expect(lvl5.level).toBe(5);

    const fsrsMap = {
      'toeic-001': {
        ...createInitialFsrsRecord('toeic-001', NOW),
        suspended: true,
      },
    };
    const queue = getFsrsDueCards(SAMPLE_VOCAB, fsrsMap, NOW);
    expect(queue.map((c) => c.id)).toEqual(['toeic-002']);

    const fastForwarded = fastForwardFsrsForDemo({}, SAMPLE_VOCAB, NOW);
    expect(Object.keys(fastForwarded)).toHaveLength(2);
    expect(fastForwarded['toeic-001']?.due).toBeLessThan(NOW);
  });

  it('never throws or emits NaN on corrupt FsrsCardRecord or out-of-bounds dates', () => {
    const corruptLegacy = {
      'toeic-001': {
        cardId: 'toeic-001',
        level: Number.NaN as unknown as 1,
        nextReview: 1e20,
        lastReviewedAt: Number.NaN,
        lapses: -5,
      },
    };
    const migrated = migrateLegacySrsToFsrs(corruptLegacy, {}, NOW);
    expect(Number.isFinite(migrated['toeic-001']?.due)).toBe(true);
    expect(Number.isFinite(migrated['toeic-001']?.lastReview)).toBe(true);
    expect(migrated['toeic-001']?.lapses).toBe(0);

    const corruptFsrs = {
      cardId: 'toeic-002',
      due: 1e20,
      stability: 0,
      difficulty: 99,
      elapsedDays: Number.NaN,
      scheduledDays: -2,
      learningSteps: Number.NaN,
      reps: Number.NaN,
      lapses: Number.NaN,
      state: 2 as const,
      lastReview: Number.NaN,
    };

    const r = computeRetrievability(corruptFsrs, NOW);
    expect(Number.isFinite(r)).toBe(true);
    expect(r).toBeGreaterThanOrEqual(0);
    expect(r).toBeLessThanOrEqual(1);

    const reviewed = reviewWithFsrs({
      cardId: 'toeic-002',
      prevRecord: corruptFsrs,
      rating: 3,
      now: NOW,
      settings: DEFAULT_FSRS_SETTINGS,
    });
    expect(Number.isFinite(reviewed.record.stability)).toBe(true);
    expect(Number.isFinite(reviewed.record.difficulty)).toBe(true);
    expect(Number.isFinite(reviewed.record.due)).toBe(true);
  });

  it('caps Exam Cram interval AFTER Smart Fuzz so fuzz never exceeds maxIntervalDays', () => {
    const examDate = new Date(NOW + 10 * DAY_MS).toISOString().slice(0, 10);
    // maxIntervalDays = floor(10 * 0.6) = 6
    const matureCard = {
      ...createInitialFsrsRecord('toeic-001', NOW - 10 * DAY_MS),
      state: 2 as const,
      stability: 15,
      difficulty: 3,
      reps: 4,
      due: NOW - 1000,
      lastReview: NOW - 10 * DAY_MS,
    };

    const res = reviewWithFsrs({
      cardId: 'toeic-001',
      prevRecord: matureCard,
      rating: 4,
      now: NOW,
      settings: {
        ...DEFAULT_FSRS_SETTINGS,
        enableFuzz: true,
        targetExamDate: examDate,
      },
      rng: () => 0.99,
    });
    expect(res.record.scheduledDays).toBeLessThanOrEqual(6);
    expect(res.record.due).toBeLessThanOrEqual(NOW + 6 * DAY_MS);
  });

  it('prioritizes enrolled New cards (in fsrsMap with state 0) ahead of un-enrolled New cards', () => {
    const enrolled = createInitialFsrsRecord('toeic-002', NOW);
    const queue = getFsrsDueCards(SAMPLE_VOCAB, { 'toeic-002': enrolled }, NOW);
    expect(queue.map((c) => c.id)).toEqual(['toeic-002', 'toeic-001']);
  });

  it('renders 4-button rating mode in FlashcardDeck with Hard sublabel and guards keyboard shortcuts inside modals', () => {
    const onRateFsrs = vi.fn();
    const appSettings: AppSettings = {
      theme: 'light',
      accent: 'en-US',
      autoSpeak: false,
      showImage: true,
    };

    const { rerender } = render(
      createElement(FlashcardDeck, {
        cards: SAMPLE_VOCAB,
        currentIndex: 0,
        isFlipped: true,
        settings: appSettings,
        ratingMode: '4-button',
        onFlip: vi.fn(),
        onSwipeResult: vi.fn(),
        onRateFsrs,
        onSpeakText: vi.fn(),
        onToggleAccent: vi.fn(),
        onToggleAutoSpeak: vi.fn(),
      }),
    );

    expect(screen.getByText('Nhớ đúng nhưng rất chật vật')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('btn-rate-2'));
    expect(onRateFsrs).toHaveBeenCalledWith(SAMPLE_VOCAB[0], 2);

    fireEvent.keyDown(window, { key: '4' });
    expect(onRateFsrs).toHaveBeenCalledWith(SAMPLE_VOCAB[0], 4);

    // Open FsrsSettingsModal (has aria-modal="true") -> key '1' must be blocked
    onRateFsrs.mockClear();
    const onClose = vi.fn();
    rerender(
      createElement(
        'div',
        null,
        createElement(FlashcardDeck, {
          cards: SAMPLE_VOCAB,
          currentIndex: 0,
          isFlipped: true,
          settings: appSettings,
          ratingMode: '4-button',
          onFlip: vi.fn(),
          onSwipeResult: vi.fn(),
          onRateFsrs,
          onSpeakText: vi.fn(),
          onToggleAccent: vi.fn(),
          onToggleAutoSpeak: vi.fn(),
        }),
        createElement(FsrsSettingsModal, {
          isOpen: true,
          settings: { ...DEFAULT_FSRS_SETTINGS, desiredRetention: 0.94 },
          onClose,
          onUpdateSettings: vi.fn(),
        }),
      ),
    );

    expect(
      screen.getByTestId('retention-overload-warning'),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '1' });
    expect(onRateFsrs).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
