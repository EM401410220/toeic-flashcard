import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearSyncOutbox,
  deleteSyncOutboxItem,
  enqueueSyncOutbox,
  getAudioCacheFromDb,
  getSyncOutboxItems,
  hydrateFromDexie,
  migrateFromLocalStorageOnce,
  persistAudioCacheToDb,
  persistCustomVocabToDb,
  persistFsrsRecordToDb,
  persistNoteToDb,
  persistReviewLogToDb,
  resetFlashcardDbForTests,
} from './flashcardDb';
import {
  DEFAULT_GMAIL_SYNC_CONFIG,
  createBackupPayload,
} from '../../utils/gmailSync';
import { DEFAULT_SETTINGS } from '../../utils/storage';

describe('flashcardDb (Dexie Local-First Store & Migration)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetFlashcardDbForTests();
  });

  it('operates safely without indexedDB in jsdom and persists/hydrates records', async () => {
    await persistFsrsRecordToDb({
      cardId: 'toeic-001',
      due: 1_700_000_000_000,
      stability: 4.5,
      difficulty: 5.1,
      elapsedDays: 1,
      scheduledDays: 4,
      learningSteps: 0,
      reps: 2,
      lapses: 0,
      state: 2,
      lastReview: 1_699_900_000_000,
    });

    await persistReviewLogToDb({
      id: 'log-1',
      card_id: 'toeic-001',
      rating: 3,
      review_time: 1_700_000_000_000,
      response_latency_ms: 1400,
      elapsed_days: 1,
      scheduled_days: 4,
      state_before: 1,
      stability_after: 4.5,
      difficulty_after: 5.1,
    });

    await persistCustomVocabToDb([
      {
        id: 'custom-1',
        word: 'onboarding',
        ipa: '/ˈɒnbɔːrdɪŋ/',
        pos: 'n',
        meaning_vi: 'hội nhập nhân sự mới',
        topic: 'Human Resources & Recruitment',
        level: 600,
        collocations: ['employee onboarding'],
        example_en: 'Employee onboarding takes two weeks.',
        example_vi: 'Quá trình hội nhập nhân sự mất hai tuần.',
        visual_query: 'onboarding office',
        image_path: '',
        image_fallback_text: 'onboarding',
        source: 'test',
      },
    ]);

    await persistNoteToDb('toeic-001', 're + imburse', 'We reimburse costs.');
    await persistAudioCacheToDb({
      hash: 'hash-1',
      text: 'reimburse',
      accent: 'en-US',
      rate: 1,
      audioUrl: 'https://cdn.example.com/reimburse.mp3',
      updatedAt: 1_700_000_000_000,
    });

    const hydrated = await hydrateFromDexie();
    expect(hydrated.fsrsMap['toeic-001']?.stability).toBe(4.5);
    expect(hydrated.reviewLogs).toHaveLength(1);
    expect(hydrated.customVocab[0]?.word).toBe('onboarding');
    expect(hydrated.customNotes['toeic-001']).toBe('re + imburse');
    expect(hydrated.sentences['toeic-001']).toBe('We reimburse costs.');
    const cachedAudio = await getAudioCacheFromDb('hash-1');
    expect(cachedAudio?.audioUrl).toBe('https://cdn.example.com/reimburse.mp3');
  });

  it('idempotently migrates legacy localStorage keys without deleting any localStorage key', async () => {
    localStorage.setItem(
      'toeic_srs_v1',
      JSON.stringify({
        'toeic-001': {
          cardId: 'toeic-001',
          level: 3,
          nextReview: 1_700_500_000_000,
          lastReviewedAt: 1_700_000_000_000,
          lapses: 1,
        },
      }),
    );
    localStorage.setItem(
      'toeic_sentences_v1',
      JSON.stringify({ 'toeic-001': 'Legacy sentence preserved.' }),
    );
    localStorage.setItem(
      'toeic_review_logs_v1',
      JSON.stringify([
        {
          id: 'log-legacy-1',
          card_id: 'toeic-001',
          rating: 3,
          review_time: 1_700_000_000_000,
          response_latency_ms: 1100,
          elapsed_days: 0,
          scheduled_days: 4,
          state_before: 0,
          stability_after: 4,
          difficulty_after: 5,
        },
      ]),
    );

    const firstRun = await migrateFromLocalStorageOnce();
    expect(firstRun.migrated).toBe(true);
    expect(firstRun.fsrsCount).toBe(1);
    expect(firstRun.reviewLogCount).toBe(1);
    expect(firstRun.noteCount).toBe(1);

    // Legacy localStorage keys MUST remain intact
    expect(localStorage.getItem('toeic_srs_v1')).not.toBeNull();
    expect(localStorage.getItem('toeic_sentences_v1')).not.toBeNull();
    expect(localStorage.getItem('toeic_review_logs_v1')).not.toBeNull();

    // Second run is a no-op (idempotent)
    const secondRun = await migrateFromLocalStorageOnce();
    expect(secondRun.migrated).toBe(false);

    const hydrated = await hydrateFromDexie();
    expect(hydrated.fsrsMap['toeic-001']?.stability).toBe(4);
    expect(hydrated.sentences['toeic-001']).toBe('Legacy sentence preserved.');
  });

  it('queues, lists, and removes offline sync outbox items cleanly', async () => {
    const payload = createBackupPayload({
      srs: {},
      sentences: {},
      settings: DEFAULT_SETTINGS,
    });
    await enqueueSyncOutbox({
      id: 'sync-1',
      action: 'push',
      config: DEFAULT_GMAIL_SYNC_CONFIG,
      payload,
      createdAt: 1000,
      attempts: 0,
    });
    await enqueueSyncOutbox({
      id: 'sync-2',
      action: 'push',
      config: DEFAULT_GMAIL_SYNC_CONFIG,
      payload,
      createdAt: 2000,
      attempts: 0,
    });

    const items = await getSyncOutboxItems();
    expect(items.map((i) => i.id)).toEqual(['sync-1', 'sync-2']);

    await deleteSyncOutboxItem('sync-1');
    expect((await getSyncOutboxItems()).map((i) => i.id)).toEqual(['sync-2']);

    await clearSyncOutbox();
    expect(await getSyncOutboxItems()).toHaveLength(0);
  });
});
