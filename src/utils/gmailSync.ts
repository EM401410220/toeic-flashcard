import GOOGLE_APPS_SCRIPT_CODE from '../../scripts/google_apps_script_backend.gs?raw';
import {
  deleteSyncOutboxItem,
  enqueueSyncOutbox,
  getSyncOutboxItems,
} from '../lib/db/flashcardDb';
import { isBrowserOffline } from '../lib/db/pwa';
import type {
  AppSettings,
  BackupPayload,
  GmailSyncConfig,
  MemoryLevel,
  SrsCardState,
  VocabItem,
} from '../types/vocab';

export { GOOGLE_APPS_SCRIPT_CODE };

export const GMAIL_SYNC_STORAGE_KEY = 'toeic_gmail_sync_v1';

export function detectLocalTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.trim().length > 0 ? tz : 'Asia/Ho_Chi_Minh';
  } catch {
    return 'Asia/Ho_Chi_Minh';
  }
}

export const DEFAULT_GMAIL_SYNC_CONFIG: GmailSyncConfig = {
  email: '',
  webappUrl: '',
  syncPasscode: '',
  autoSync: true,
  reminderEnabled: true,
  reminderTime: '20:00',
  timezone: detectLocalTimezone(),
  browserNotifyEnabled: false,
  lastSyncedAt: null,
  lastLocalNotifiedDate: null,
};

function normalizeReminderTime(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(str)) {
    return str;
  }
  return DEFAULT_GMAIL_SYNC_CONFIG.reminderTime;
}

export function loadGmailSyncConfig(): GmailSyncConfig {
  try {
    const raw = localStorage.getItem(GMAIL_SYNC_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_GMAIL_SYNC_CONFIG,
        timezone: detectLocalTimezone(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<GmailSyncConfig>;
    return {
      email: typeof parsed.email === 'string' ? parsed.email.trim() : '',
      webappUrl:
        typeof parsed.webappUrl === 'string' ? parsed.webappUrl.trim() : '',
      syncPasscode:
        typeof parsed.syncPasscode === 'string' ? parsed.syncPasscode : '',
      autoSync:
        typeof parsed.autoSync === 'boolean'
          ? parsed.autoSync
          : DEFAULT_GMAIL_SYNC_CONFIG.autoSync,
      reminderEnabled:
        typeof parsed.reminderEnabled === 'boolean'
          ? parsed.reminderEnabled
          : DEFAULT_GMAIL_SYNC_CONFIG.reminderEnabled,
      reminderTime: normalizeReminderTime(parsed.reminderTime),
      timezone:
        typeof parsed.timezone === 'string' && parsed.timezone.trim().length > 0
          ? parsed.timezone.trim()
          : detectLocalTimezone(),
      browserNotifyEnabled: Boolean(parsed.browserNotifyEnabled),
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'number' &&
        Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : null,
      lastLocalNotifiedDate:
        typeof parsed.lastLocalNotifiedDate === 'string'
          ? parsed.lastLocalNotifiedDate
          : null,
    };
  } catch {
    return {
      ...DEFAULT_GMAIL_SYNC_CONFIG,
      timezone: detectLocalTimezone(),
    };
  }
}

export function saveGmailSyncConfig(config: GmailSyncConfig): void {
  try {
    localStorage.setItem(GMAIL_SYNC_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function isValidGmailAddress(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isValidSyncEndpointUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
    );
  } catch {
    return false;
  }
}

export function createBackupPayload(params: {
  srs: Record<string, SrsCardState>;
  sentences: Record<string, string>;
  settings: AppSettings;
  customVocab?: VocabItem[];
}): BackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    srs: params.srs,
    sentences: params.sentences,
    settings: params.settings,
    customVocab: params.customVocab ?? [],
  };
}

function normalizeSrsEntry(
  id: string,
  raw: Partial<SrsCardState> | undefined,
): SrsCardState | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const rawLevel = Number(raw.level ?? 1);
  const level = Math.min(5, Math.max(1, Math.round(rawLevel))) as MemoryLevel;
  const nextReview = Number(raw.nextReview ?? 0);
  const lastReviewedAt =
    typeof raw.lastReviewedAt === 'number' &&
    Number.isFinite(raw.lastReviewedAt)
      ? raw.lastReviewedAt
      : null;
  const lapses = Math.max(0, Number(raw.lapses ?? 0) || 0);

  return {
    cardId: String(raw.cardId ?? id),
    level,
    nextReview: Number.isFinite(nextReview) ? nextReview : 0,
    lastReviewedAt,
    lapses,
  };
}

export function mergeBackupPayloads(
  local: BackupPayload,
  remote: Partial<BackupPayload> | null | undefined,
): BackupPayload {
  if (!remote || typeof remote !== 'object') {
    return local;
  }

  const mergedSrs: Record<string, SrsCardState> = {};
  const remoteSrs =
    remote.srs && typeof remote.srs === 'object' ? remote.srs : {};
  const allCardIds = new Set([
    ...Object.keys(remoteSrs),
    ...Object.keys(local.srs),
  ]);

  for (const cardId of allCardIds) {
    const localEntry = normalizeSrsEntry(cardId, local.srs[cardId]);
    const remoteEntry = normalizeSrsEntry(cardId, remoteSrs[cardId]);

    if (localEntry && !remoteEntry) {
      mergedSrs[cardId] = localEntry;
      continue;
    }
    if (!localEntry && remoteEntry) {
      mergedSrs[cardId] = remoteEntry;
      continue;
    }
    if (localEntry && remoteEntry) {
      const localTime = localEntry.lastReviewedAt ?? 0;
      const remoteTime = remoteEntry.lastReviewedAt ?? 0;
      if (remoteTime > localTime) {
        mergedSrs[cardId] = remoteEntry;
      } else if (localTime > remoteTime) {
        mergedSrs[cardId] = localEntry;
      } else if (remoteEntry.level > localEntry.level) {
        mergedSrs[cardId] = remoteEntry;
      } else {
        mergedSrs[cardId] = localEntry;
      }
    }
  }

  const mergedSentences: Record<string, string> = {};
  const remoteSentences =
    remote.sentences && typeof remote.sentences === 'object'
      ? remote.sentences
      : {};
  for (const [cardId, text] of Object.entries(remoteSentences)) {
    if (typeof text === 'string' && text.trim().length > 0) {
      mergedSentences[cardId] = text;
    }
  }
  for (const [cardId, text] of Object.entries(local.sentences)) {
    if (typeof text === 'string' && text.trim().length > 0) {
      mergedSentences[cardId] = text;
    }
  }

  const localCustom = Array.isArray(local.customVocab) ? local.customVocab : [];
  const remoteCustom = Array.isArray(remote.customVocab)
    ? remote.customVocab
    : [];
  const seenWords = new Set(
    localCustom.map((item) => item.word.trim().toLowerCase()),
  );
  const mergedCustomVocab = [...localCustom];
  for (const item of remoteCustom) {
    if (!item || typeof item.word !== 'string') {
      continue;
    }
    const key = item.word.trim().toLowerCase();
    if (!key || seenWords.has(key)) {
      continue;
    }
    seenWords.add(key);
    mergedCustomVocab.push(item);
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    srs: mergedSrs,
    sentences: mergedSentences,
    settings: local.settings,
    customVocab: mergedCustomVocab,
  };
}

interface CloudResponseShape {
  ok?: boolean;
  error?: string;
  message?: string;
  hasData?: boolean;
  payload?: BackupPayload | null;
  serverTime?: number;
}

async function postToAppsScript(
  webappUrl: string,
  body: Record<string, unknown>,
): Promise<CloudResponseShape> {
  if (!isValidSyncEndpointUrl(webappUrl)) {
    throw new Error('URL Google Apps Script Web App không hợp lệ.');
  }

  let response: Response;
  try {
    // Use text/plain;charset=utf-8 to avoid CORS preflight rejection on Google Apps Script
    response = await fetch(webappUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      'Không thể kết nối tới Google Apps Script. Hãy kiểm tra kết nối mạng và quyền "Anyone" của Web App.',
    );
  }

  if (!response.ok) {
    throw new Error(`Máy chủ đồng bộ trả về mã lỗi HTTP ${response.status}.`);
  }

  let data: CloudResponseShape;
  try {
    data = (await response.json()) as CloudResponseShape;
  } catch {
    throw new Error(
      'Phản hồi từ Web App không phải JSON. Hãy chắc chắn bạn dùng đúng URL kết thúc bằng /exec.',
    );
  }

  if (!data.ok) {
    throw new Error(data.error || 'Đồng bộ Gmail thất bại.');
  }

  return data;
}

function resolveAppUrl(explicitUrl?: string): string {
  if (explicitUrl && explicitUrl.trim().length > 0) {
    return explicitUrl.trim();
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.href;
  }
  return 'http://localhost:5173/';
}

export const OFFLINE_SYNC_NOTICE =
  'Cần kết nối mạng — đã xếp hàng chờ đồng bộ khi có mạng.';

export async function queueSyncOutbox(
  config: GmailSyncConfig,
  payload: BackupPayload,
): Promise<{ message: string; serverTime: number; queued: boolean }> {
  const now = Date.now();
  await enqueueSyncOutbox({
    id: `sync-${now}-${Math.random().toString(36).slice(2, 7)}`,
    action: 'push',
    config,
    payload,
    createdAt: now,
    attempts: 0,
  });
  return {
    message: OFFLINE_SYNC_NOTICE,
    serverTime: now,
    queued: true,
  };
}

export async function flushSyncOutbox(): Promise<{
  flushed: number;
  remaining: number;
}> {
  if (isBrowserOffline()) {
    const pending = await getSyncOutboxItems();
    return { flushed: 0, remaining: pending.length };
  }
  const items = await getSyncOutboxItems();
  let flushed = 0;
  for (const item of items) {
    if (isBrowserOffline()) {
      break;
    }
    try {
      await pushProgressToCloud(item.config, item.payload);
      await deleteSyncOutboxItem(item.id);
      flushed += 1;
    } catch {
      break;
    }
  }
  const remainingItems = await getSyncOutboxItems();
  return { flushed, remaining: remainingItems.length };
}

export async function pushProgressToCloud(
  config: GmailSyncConfig,
  payload: BackupPayload,
  appUrl?: string,
): Promise<{ message: string; serverTime: number; queued?: boolean }> {
  if (!isValidGmailAddress(config.email)) {
    throw new Error('Vui lòng nhập địa chỉ Gmail hợp lệ.');
  }
  if (isBrowserOffline()) {
    return queueSyncOutbox(config, payload);
  }
  const res = await postToAppsScript(config.webappUrl, {
    action: 'push',
    email: config.email.trim().toLowerCase(),
    passcode: config.syncPasscode,
    appUrl: resolveAppUrl(appUrl),
    reminderEnabled: config.reminderEnabled,
    reminderTime: config.reminderTime,
    timezone: config.timezone,
    payload,
  });

  return {
    message:
      res.message ||
      'Đã lưu tiến trình lên Google Drive & cập nhật lịch nhắc Gmail.',
    serverTime:
      typeof res.serverTime === 'number' ? res.serverTime : Date.now(),
  };
}

export async function pullProgressFromCloud(config: GmailSyncConfig): Promise<{
  hasData: boolean;
  payload: BackupPayload | null;
  serverTime: number;
}> {
  if (!isValidGmailAddress(config.email)) {
    throw new Error('Vui lòng nhập địa chỉ Gmail hợp lệ.');
  }
  if (isBrowserOffline()) {
    throw new Error('Cần kết nối mạng để tải dữ liệu từ đám mây.');
  }
  const res = await postToAppsScript(config.webappUrl, {
    action: 'pull',
    email: config.email.trim().toLowerCase(),
    passcode: config.syncPasscode,
  });

  return {
    hasData: Boolean(res.hasData && res.payload),
    payload: res.payload ?? null,
    serverTime:
      typeof res.serverTime === 'number' ? res.serverTime : Date.now(),
  };
}

export async function sendTestReminderEmail(
  config: GmailSyncConfig,
  payload: BackupPayload,
  appUrl?: string,
): Promise<{ message: string; serverTime: number }> {
  if (!isValidGmailAddress(config.email)) {
    throw new Error('Vui lòng nhập địa chỉ Gmail hợp lệ.');
  }
  if (isBrowserOffline()) {
    throw new Error('Cần kết nối mạng để gửi email nhắc thử.');
  }
  const res = await postToAppsScript(config.webappUrl, {
    action: 'test_email',
    email: config.email.trim().toLowerCase(),
    passcode: config.syncPasscode,
    appUrl: resolveAppUrl(appUrl),
    reminderEnabled: config.reminderEnabled,
    reminderTime: config.reminderTime,
    timezone: config.timezone,
    payload,
  });

  return {
    message: res.message || `Đã gửi email nhắc thử tới ${config.email.trim()}.`,
    serverTime:
      typeof res.serverTime === 'number' ? res.serverTime : Date.now(),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatCalendarLocalDateTime(d: Date): string {
  return (
    `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}` +
    `T${pad2(d.getHours())}${pad2(d.getMinutes())}00`
  );
}

export function buildGoogleCalendarReminderUrl(params: {
  email: string;
  reminderTime: string;
  timezone?: string;
  dueCount: number;
  learnedCount: number;
  appUrl?: string;
  now?: Date;
}): string {
  const baseNow = params.now ? new Date(params.now.getTime()) : new Date();
  const normalizedTime = normalizeReminderTime(params.reminderTime);
  const [hourStr, minStr] = normalizedTime.split(':');
  const hour = Number(hourStr);
  const minute = Number(minStr);

  const start = new Date(baseNow.getTime());
  start.setHours(hour, minute, 0, 0);
  if (start.getTime() <= baseNow.getTime()) {
    start.setDate(start.getDate() + 1);
  }
  const end = new Date(start.getTime() + 15 * 60 * 1000);

  const appLink = resolveAppUrl(params.appUrl);
  const title = 'Ôn từ vựng TOEIC — Thời điểm vàng';
  const details =
    `Nhắc học TOEIC Flashcard hàng ngày (${normalizedTime}).\n` +
    `Sổ tay hiện tại: ${params.learnedCount} từ (${params.dueCount} từ đến hạn Thời điểm vàng).\n` +
    `Mở học ngay: ${appLink}`;

  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    details,
    dates: `${formatCalendarLocalDateTime(start)}/${formatCalendarLocalDateTime(end)}`,
    recur: 'RRULE:FREQ=DAILY',
    ctz: params.timezone || detectLocalTimezone(),
  });

  if (isValidGmailAddress(params.email)) {
    query.set('add', params.email.trim().toLowerCase());
  }

  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

export function getLocalDateKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function shouldFireLocalDailyReminder(
  config: GmailSyncConfig,
  now: Date = new Date(),
): boolean {
  if (!config.reminderEnabled || !isValidGmailAddress(config.email)) {
    return false;
  }
  const todayKey = getLocalDateKey(now);
  if (config.lastLocalNotifiedDate === todayKey) {
    return false;
  }
  const normalizedTime = normalizeReminderTime(config.reminderTime);
  const [hourStr, minStr] = normalizedTime.split(':');
  const targetMinutes = Number(hourStr) * 60 + Number(minStr);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return currentMinutes >= targetMinutes;
}

export function formatLastSyncedAt(timestamp: number | null): string {
  if (!timestamp || !Number.isFinite(timestamp)) {
    return 'Chưa đồng bộ đám mây';
  }
  try {
    return new Date(timestamp).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return 'Đã đồng bộ';
  }
}
