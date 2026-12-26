import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyThemeToDocument,
  createBackupJson,
  DEFAULT_SETTINGS,
  importFromJsonString,
  loadCustomVocab,
  loadFsrsMap,
  loadSentences,
  loadSettings,
  loadSrsMap,
  saveSentence,
  saveSettings,
  saveSrsMap,
} from './storage';
import { reviewCardBySwipe } from './srs';
import type { VocabItem } from '../types/vocab';

const BASE_VOCAB: VocabItem[] = [
  {
    id: 'toeic-001',
    word: 'reimburse',
    ipa: '/ˌriː.ɪmˈbɜːrs/',
    pos: 'v',
    meaning_vi: 'hoàn tiền',
    topic: 'Finance, Banking & Accounting',
    level: 750,
    collocations: ['reimburse expenses', 'reimburse employees'],
    example_en: 'We reimburse approved expenses.',
    example_vi: 'Chúng tôi hoàn chi phí được duyệt.',
    visual_query: 'business expense receipt cash refund',
    image_path: '/assets/images/toeic-001.webp',
    image_fallback_text: 'reimburse',
    source: 'test',
  },
];

describe('LocalStorage & JSON Backup (storage.ts)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('persists and loads SRS progress, user sentences, and settings', () => {
    const reviewed = reviewCardBySwipe(
      undefined,
      'remembered',
      1_700_000_000_000,
      'toeic-001',
    );
    saveSrsMap({ 'toeic-001': reviewed });
    saveSentence('toeic-001', 'They will reimburse travel expenses tomorrow.');
    saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark', accent: 'en-GB' });

    expect(loadSrsMap()['toeic-001']?.level).toBe(1);
    expect(loadSentences()['toeic-001']).toBe(
      'They will reimburse travel expenses tomorrow.',
    );
    expect(loadSettings().theme).toBe('dark');
    expect(loadSettings().accent).toBe('en-GB');
  });

  it('toggles dark class on documentElement and syncs toeic_theme key', () => {
    applyThemeToDocument('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('toeic_theme')).toBe('dark');

    applyThemeToDocument('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('toeic_theme')).toBe('light');
  });

  it('exports full backup JSON and restores it cleanly via importFromJsonString', () => {
    const reviewed = reviewCardBySwipe(
      undefined,
      'remembered',
      1_700_000_000_000,
      'toeic-001',
    );
    const jsonText = createBackupJson({
      srs: { 'toeic-001': reviewed },
      sentences: { 'toeic-001': 'Please reimburse my hotel bill.' },
      settings: {
        theme: 'dark',
        accent: 'en-GB',
        autoSpeak: true,
        showImage: false,
      },
      customVocab: [],
    });

    localStorage.clear();
    const result = importFromJsonString(jsonText, BASE_VOCAB);

    expect(result.restoredProgressCount).toBe(1);
    expect(loadSentences()['toeic-001']).toBe(
      'Please reimburse my hotel bill.',
    );
    expect(loadSettings().accent).toBe('en-GB');
    expect(loadSettings().theme).toBe('dark');
  });

  it('supports importing an array of new vocabulary items without duplicating existing words', () => {
    const newWordsJson = JSON.stringify([
      {
        word: 'reimburse', // duplicate of BASE_VOCAB -> should be skipped
        meaning_vi: 'trùng',
      },
      {
        word: 'subordinate',
        ipa: '/səˈbɔːr.də.nət/',
        pos: 'n',
        meaning_vi: 'cấp dưới, nhân viên thuộc quyền',
        topic: 'Human Resources & Recruitment',
        level: 900,
        collocations: ['direct subordinate', 'delegate to subordinates'],
        example_en: 'Managers should mentor their direct subordinates.',
        example_vi: 'Quản lý nên hướng dẫn các cấp dưới trực tiếp.',
      },
    ]);

    const result = importFromJsonString(newWordsJson, BASE_VOCAB);
    expect(result.addedVocabCount).toBe(1);
    const custom = loadCustomVocab();
    expect(custom).toHaveLength(1);
    expect(custom[0]?.word).toBe('subordinate');
  });

  it('sanitizes corrupt NaN/Infinity/out-of-range fields when loading SRS and FSRS maps', () => {
    localStorage.setItem(
      'toeic_srs_v1',
      JSON.stringify({
        'toeic-001': {
          cardId: 'toeic-001',
          level: 'bad-level',
          nextReview: 1e25,
          lastReviewedAt: 'not-a-number',
          lapses: -3,
        },
      }),
    );
    localStorage.setItem(
      'toeic_fsrs_v1',
      JSON.stringify({
        'toeic-001': {
          cardId: 'toeic-001',
          state: 'corrupt',
          due: 1e25,
          stability: -10,
          difficulty: null,
          elapsedDays: 'bad',
          scheduledDays: -1,
          learningSteps: -2,
          reps: 'x',
          lapses: -4,
          lastReview: 1e25,
        },
      }),
    );

    const srs = loadSrsMap();
    expect(srs['toeic-001']?.level).toBe(1);
    expect(srs['toeic-001']?.nextReview).toBe(0);
    expect(srs['toeic-001']?.lastReviewedAt).toBeNull();
    expect(srs['toeic-001']?.lapses).toBe(0);

    const fsrs = loadFsrsMap();
    expect(fsrs['toeic-001']?.state).toBe(0);
    expect(fsrs['toeic-001']?.due).toBe(0);
    expect(fsrs['toeic-001']?.stability).toBe(0);
    expect(fsrs['toeic-001']?.lapses).toBe(0);
    expect(fsrs['toeic-001']?.lastReview).toBeNull();
  });
});
