import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackupPayload, GmailSyncConfig } from '../types/vocab';
import {
  DEFAULT_GMAIL_SYNC_CONFIG,
  GOOGLE_APPS_SCRIPT_CODE,
  OFFLINE_SYNC_NOTICE,
  buildGoogleCalendarReminderUrl,
  createBackupPayload,
  flushSyncOutbox,
  getLocalDateKey,
  isValidGmailAddress,
  isValidSyncEndpointUrl,
  loadGmailSyncConfig,
  mergeBackupPayloads,
  pullProgressFromCloud,
  pushProgressToCloud,
  saveGmailSyncConfig,
  sendTestReminderEmail,
  shouldFireLocalDailyReminder,
} from './gmailSync';
import { resetFlashcardDbForTests } from '../lib/db/flashcardDb';
import { DEFAULT_SETTINGS } from './storage';

describe('gmailSync utilities', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports non-empty Google Apps Script backend template', () => {
    expect(GOOGLE_APPS_SCRIPT_CODE).toContain('function doPost');
    expect(GOOGLE_APPS_SCRIPT_CODE).toContain('sendDailyStudyReminder');
  });

  it('persists and normalizes GmailSyncConfig in localStorage', () => {
    const custom: GmailSyncConfig = {
      ...DEFAULT_GMAIL_SYNC_CONFIG,
      email: '  learner@gmail.com ',
      webappUrl: ' https://script.google.com/macros/s/abc/exec ',
      reminderTime: '07:30',
      reminderEnabled: true,
      autoSync: true,
    };
    saveGmailSyncConfig(custom);

    const loaded = loadGmailSyncConfig();
    expect(loaded.email).toBe('learner@gmail.com');
    expect(loaded.webappUrl).toBe(
      'https://script.google.com/macros/s/abc/exec',
    );
    expect(loaded.reminderTime).toBe('07:30');
  });

  it('validates Gmail addresses and sync endpoint URLs', () => {
    expect(isValidGmailAddress('student@gmail.com')).toBe(true);
    expect(isValidGmailAddress('learner@company.edu.vn')).toBe(true);
    expect(isValidGmailAddress('not-an-email')).toBe(false);
    expect(isValidGmailAddress('')).toBe(false);

    expect(
      isValidSyncEndpointUrl('https://script.google.com/macros/s/id123/exec'),
    ).toBe(true);
    expect(isValidSyncEndpointUrl('http://localhost:8787/sync')).toBe(true);
    expect(isValidSyncEndpointUrl('http://evil.example.com/sync')).toBe(false);
    expect(isValidSyncEndpointUrl('')).toBe(false);
  });

  it('non-destructively merges local and remote SRS, sentences, and customVocab', () => {
    const local: BackupPayload = createBackupPayload({
      srs: {
        'toeic-001': {
          cardId: 'toeic-001',
          level: 2,
          nextReview: 2000,
          lastReviewedAt: 1500,
          lapses: 0,
        },
        'toeic-002': {
          cardId: 'toeic-002',
          level: 4,
          nextReview: 9000,
          lastReviewedAt: 5000,
          lapses: 1,
        },
      },
      sentences: {
        'toeic-001': 'Local sentence wins.',
      },
      settings: DEFAULT_SETTINGS,
      customVocab: [],
    });

    const remote: BackupPayload = createBackupPayload({
      srs: {
        'toeic-001': {
          cardId: 'toeic-001',
          level: 3,
          nextReview: 6000,
          lastReviewedAt: 4000, // Newer than local 1500 -> remote wins
          lapses: 0,
        },
        'toeic-002': {
          cardId: 'toeic-002',
          level: 1,
          nextReview: 1000,
          lastReviewedAt: 2000, // Older than local 5000 -> local wins
          lapses: 0,
        },
        'toeic-003': {
          cardId: 'toeic-003',
          level: 5,
          nextReview: 99000,
          lastReviewedAt: 7000,
          lapses: 0,
        },
      },
      sentences: {
        'toeic-001': 'Older remote sentence.',
        'toeic-003': 'Remote sentence preserved.',
      },
      settings: { ...DEFAULT_SETTINGS, theme: 'dark' },
      customVocab: [],
    });

    const merged = mergeBackupPayloads(local, remote);
    expect(merged.srs['toeic-001'].level).toBe(3);
    expect(merged.srs['toeic-002'].level).toBe(4);
    expect(merged.srs['toeic-003'].level).toBe(5);
    expect(merged.sentences['toeic-001']).toBe('Local sentence wins.');
    expect(merged.sentences['toeic-003']).toBe('Remote sentence preserved.');
  });

  it('calls push, pull, and test_email endpoints with CORS-safe text/plain content type', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        hasData: true,
        message: 'OK synced',
        serverTime: 1700000000000,
        payload: createBackupPayload({
          srs: {},
          sentences: { 'toeic-001': 'Cloud sentence' },
          settings: DEFAULT_SETTINGS,
        }),
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const cfg: GmailSyncConfig = {
      ...DEFAULT_GMAIL_SYNC_CONFIG,
      email: 'toeic@gmail.com',
      webappUrl: 'https://script.google.com/macros/s/demo/exec',
      syncPasscode: '1234',
      reminderEnabled: true,
      reminderTime: '20:30',
    };
    const payload = createBackupPayload({
      srs: {},
      sentences: {},
      settings: DEFAULT_SETTINGS,
    });

    const pushRes = await pushProgressToCloud(
      cfg,
      payload,
      'https://app.example.com',
    );
    expect(pushRes.message).toBe('OK synced');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://script.google.com/macros/s/demo/exec',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      }),
    );

    const pullRes = await pullProgressFromCloud(cfg);
    expect(pullRes.hasData).toBe(true);
    expect(pullRes.payload?.sentences['toeic-001']).toBe('Cloud sentence');

    const testEmailRes = await sendTestReminderEmail(
      cfg,
      payload,
      'https://app.example.com',
    );
    expect(testEmailRes.serverTime).toBe(1700000000000);
  });

  it('builds recurring daily Google Calendar reminder URL and evaluates local reminder firing', () => {
    const fixedNow = new Date(2026, 11, 26, 19, 0, 0);
    const calUrl = buildGoogleCalendarReminderUrl({
      email: 'learner@gmail.com',
      reminderTime: '20:00',
      timezone: 'Asia/Ho_Chi_Minh',
      dueCount: 12,
      learnedCount: 85,
      appUrl: 'http://localhost:5173/',
      now: fixedNow,
    });

    expect(calUrl).toContain('https://calendar.google.com/calendar/render?');
    expect(calUrl).toContain('RRULE%3AFREQ%3DDAILY');
    expect(calUrl).toContain('add=learner%40gmail.com');

    const cfg: GmailSyncConfig = {
      ...DEFAULT_GMAIL_SYNC_CONFIG,
      email: 'learner@gmail.com',
      reminderEnabled: true,
      reminderTime: '20:00',
      lastLocalNotifiedDate: null,
    };

    // Before 20:00 -> false
    expect(
      shouldFireLocalDailyReminder(cfg, new Date(2026, 11, 26, 19, 59, 0)),
    ).toBe(false);

    // At 20:00 -> true
    const at20 = new Date(2026, 11, 26, 20, 0, 0);
    expect(shouldFireLocalDailyReminder(cfg, at20)).toBe(true);

    // Once notified today -> false
    const notifiedCfg: GmailSyncConfig = {
      ...cfg,
      lastLocalNotifiedDate: getLocalDateKey(at20),
    };
    expect(shouldFireLocalDailyReminder(notifiedCfg, at20)).toBe(false);
  });

  it('queues pushes in offline syncOutbox when offline and flushes once back online', async () => {
    await resetFlashcardDbForTests();
    const originalOnLine = navigator.onLine;
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    const cfg: GmailSyncConfig = {
      ...DEFAULT_GMAIL_SYNC_CONFIG,
      email: 'offline@gmail.com',
      webappUrl: 'https://script.google.com/macros/s/demo/exec',
    };
    const payload = createBackupPayload({
      srs: {},
      sentences: { 'toeic-001': 'Offline sentence' },
      settings: DEFAULT_SETTINGS,
    });

    const pushRes = await pushProgressToCloud(cfg, payload);
    expect(pushRes.queued).toBe(true);
    expect(pushRes.message).toBe(OFFLINE_SYNC_NOTICE);

    // Go back online and flush
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        message: 'Flushed',
        serverTime: 1700000001000,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const flushed = await flushSyncOutbox();
    expect(flushed).toEqual({ flushed: 1, remaining: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: originalOnLine,
    });
  });
});
