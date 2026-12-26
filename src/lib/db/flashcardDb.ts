import Dexie, { type Table } from 'dexie';
import type {
  AudioCacheEntry,
  FsrsCardRecord,
  MetaRecord,
  NoteRecord,
  ReviewLogEntry,
  SyncOutboxItem,
  VocabItem,
} from '../../types/vocab';
import {
  loadCustomVocab,
  loadFsrsMap,
  loadSentences,
  loadSrsMap,
  loadStudyPreferences,
} from '../../utils/storage';
import { migrateLegacySrsToFsrs } from '../srs/fsrsEngine';
import { loadReviewLogs } from '../srs/reviewLog';

export class ToeicFlashcardDB extends Dexie {
  fsrsCards!: Table<FsrsCardRecord, string>;
  reviewLogs!: Table<ReviewLogEntry, string>;
  customVocab!: Table<VocabItem, string>;
  notes!: Table<NoteRecord, string>;
  audioCache!: Table<AudioCacheEntry, string>;
  syncOutbox!: Table<SyncOutboxItem, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('ToeicFlashcardDB');
    this.version(1).stores({
      fsrsCards: 'cardId',
      reviewLogs: 'id, card_id, review_time',
      customVocab: 'id, word',
      notes: 'cardId',
      audioCache: 'hash',
      syncOutbox: 'id, createdAt',
      meta: 'key',
    });
  }
}

interface MemoryStore {
  fsrsCards: Map<string, FsrsCardRecord>;
  reviewLogs: Map<string, ReviewLogEntry>;
  customVocab: Map<string, VocabItem>;
  notes: Map<string, NoteRecord>;
  audioCache: Map<string, AudioCacheEntry>;
  syncOutbox: Map<string, SyncOutboxItem>;
  meta: Map<string, MetaRecord>;
}

function createMemoryStore(): MemoryStore {
  return {
    fsrsCards: new Map(),
    reviewLogs: new Map(),
    customVocab: new Map(),
    notes: new Map(),
    audioCache: new Map(),
    syncOutbox: new Map(),
    meta: new Map(),
  };
}

let memoryStore: MemoryStore = createMemoryStore();
let dexieInstance: ToeicFlashcardDB | null = null;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export function getDbInstance(): ToeicFlashcardDB | null {
  if (!hasIndexedDb()) {
    return null;
  }
  if (!dexieInstance) {
    dexieInstance = new ToeicFlashcardDB();
  }
  return dexieInstance;
}

export async function resetFlashcardDbForTests(): Promise<void> {
  memoryStore = createMemoryStore();
  if (dexieInstance) {
    await Promise.all([
      dexieInstance.fsrsCards.clear(),
      dexieInstance.reviewLogs.clear(),
      dexieInstance.customVocab.clear(),
      dexieInstance.notes.clear(),
      dexieInstance.audioCache.clear(),
      dexieInstance.syncOutbox.clear(),
      dexieInstance.meta.clear(),
    ]);
  }
}

export async function persistFsrsRecordToDb(
  record: FsrsCardRecord,
): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    memoryStore.fsrsCards.set(record.cardId, record);
    return;
  }
  await db.fsrsCards.put(record);
}

export async function persistFsrsMapToDb(
  fsrsMap: Record<string, FsrsCardRecord>,
): Promise<void> {
  const records = Object.values(fsrsMap);
  const db = getDbInstance();
  if (!db) {
    for (const r of records) {
      memoryStore.fsrsCards.set(r.cardId, r);
    }
    return;
  }
  if (records.length > 0) {
    await db.fsrsCards.bulkPut(records);
  }
}

export async function deleteFsrsRecordsFromDb(
  cardIds: readonly string[],
): Promise<void> {
  if (cardIds.length === 0) {
    return;
  }
  const db = getDbInstance();
  if (!db) {
    for (const id of cardIds) {
      memoryStore.fsrsCards.delete(id);
    }
    return;
  }
  await db.fsrsCards.bulkDelete([...cardIds]);
}

export async function persistReviewLogToDb(
  entry: ReviewLogEntry,
): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    memoryStore.reviewLogs.set(entry.id, entry);
    return;
  }
  await db.reviewLogs.put(entry);
}

export async function persistReviewLogsToDb(
  entries: readonly ReviewLogEntry[],
): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    for (const entry of entries) {
      memoryStore.reviewLogs.set(entry.id, entry);
    }
    return;
  }
  if (entries.length > 0) {
    await db.reviewLogs.bulkPut([...entries]);
  }
}

export async function persistCustomVocabToDb(
  items: readonly VocabItem[],
): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    for (const item of items) {
      memoryStore.customVocab.set(item.id, item);
    }
    return;
  }
  if (items.length > 0) {
    await db.customVocab.bulkPut([...items]);
  }
}

export async function persistNoteToDb(
  cardId: string,
  note: string,
  sentence?: string,
): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    const existing = memoryStore.notes.get(cardId);
    memoryStore.notes.set(cardId, {
      cardId,
      note,
      sentence: sentence ?? existing?.sentence,
      updatedAt: Date.now(),
    });
    return;
  }
  const existing = await db.notes.get(cardId);
  await db.notes.put({
    cardId,
    note,
    sentence: sentence ?? existing?.sentence,
    updatedAt: Date.now(),
  });
}

export async function persistAudioCacheToDb(
  entry: AudioCacheEntry,
): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    memoryStore.audioCache.set(entry.hash, entry);
    return;
  }
  await db.audioCache.put(entry);
}

export async function getAudioCacheFromDb(
  hash: string,
): Promise<AudioCacheEntry | undefined> {
  const db = getDbInstance();
  if (!db) {
    return memoryStore.audioCache.get(hash);
  }
  return db.audioCache.get(hash);
}

export async function loadAllAudioCacheFromDb(): Promise<AudioCacheEntry[]> {
  const db = getDbInstance();
  if (!db) {
    return Array.from(memoryStore.audioCache.values());
  }
  return db.audioCache.toArray();
}

export async function enqueueSyncOutbox(item: SyncOutboxItem): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    memoryStore.syncOutbox.set(item.id, item);
    return;
  }
  await db.syncOutbox.put(item);
}

export async function getSyncOutboxItems(): Promise<SyncOutboxItem[]> {
  const db = getDbInstance();
  const list = !db
    ? Array.from(memoryStore.syncOutbox.values())
    : await db.syncOutbox.orderBy('createdAt').toArray();
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteSyncOutboxItem(id: string): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    memoryStore.syncOutbox.delete(id);
    return;
  }
  await db.syncOutbox.delete(id);
}

export async function clearSyncOutbox(): Promise<void> {
  const db = getDbInstance();
  if (!db) {
    memoryStore.syncOutbox.clear();
    return;
  }
  await db.syncOutbox.clear();
}

export interface MigrationSummary {
  migrated: boolean;
  fsrsCount: number;
  reviewLogCount: number;
  customVocabCount: number;
  noteCount: number;
}

const MIGRATION_META_KEY = 'ls_migrated_v1'; // gitleaks:allow

export async function migrateFromLocalStorageOnce(
  now: number = Date.now(),
): Promise<MigrationSummary> {
  const db = getDbInstance();
  const existingFlag = !db
    ? memoryStore.meta.get(MIGRATION_META_KEY)
    : await db.meta.get(MIGRATION_META_KEY);

  if (existingFlag) {
    return {
      migrated: false,
      fsrsCount: 0,
      reviewLogCount: 0,
      customVocabCount: 0,
      noteCount: 0,
    };
  }

  // Copy localStorage stores idempotently WITHOUT deleting any localStorage key
  const legacySrs = loadSrsMap();
  const existingFsrs = loadFsrsMap();
  const mergedFsrs = migrateLegacySrsToFsrs(legacySrs, existingFsrs, now);
  const reviewLogs = loadReviewLogs();
  const customVocab = loadCustomVocab();
  const sentences = loadSentences();
  const prefs = loadStudyPreferences();

  const noteIds = new Set([
    ...Object.keys(sentences),
    ...Object.keys(prefs.customNotes),
  ]);
  const noteRecords: NoteRecord[] = [];
  for (const cardId of noteIds) {
    const note = prefs.customNotes[cardId] ?? '';
    const sentence = sentences[cardId];
    if (note || sentence) {
      noteRecords.push({
        cardId,
        note,
        sentence,
        updatedAt: now,
      });
    }
  }

  await persistFsrsMapToDb(mergedFsrs);
  await persistReviewLogsToDb(reviewLogs);
  await persistCustomVocabToDb(customVocab);
  if (!db) {
    for (const rec of noteRecords) {
      memoryStore.notes.set(rec.cardId, rec);
    }
    memoryStore.meta.set(MIGRATION_META_KEY, {
      key: MIGRATION_META_KEY,
      value: now,
    });
  } else {
    if (noteRecords.length > 0) {
      await db.notes.bulkPut(noteRecords);
    }
    await db.meta.put({ key: MIGRATION_META_KEY, value: now });
  }

  return {
    migrated: true,
    fsrsCount: Object.keys(mergedFsrs).length,
    reviewLogCount: reviewLogs.length,
    customVocabCount: customVocab.length,
    noteCount: noteRecords.length,
  };
}

export interface HydratedDexieState {
  fsrsMap: Record<string, FsrsCardRecord>;
  reviewLogs: ReviewLogEntry[];
  customVocab: VocabItem[];
  customNotes: Record<string, string>;
  sentences: Record<string, string>;
}

export async function hydrateFromDexie(): Promise<HydratedDexieState> {
  const db = getDbInstance();
  const [fsrsList, logList, customList, noteList] = !db
    ? [
        Array.from(memoryStore.fsrsCards.values()),
        Array.from(memoryStore.reviewLogs.values()),
        Array.from(memoryStore.customVocab.values()),
        Array.from(memoryStore.notes.values()),
      ]
    : await Promise.all([
        db.fsrsCards.toArray(),
        db.reviewLogs.orderBy('review_time').toArray(),
        db.customVocab.toArray(),
        db.notes.toArray(),
      ]);

  const fsrsMap: Record<string, FsrsCardRecord> = {};
  for (const rec of fsrsList) {
    fsrsMap[rec.cardId] = rec;
  }

  const customNotes: Record<string, string> = {};
  const sentences: Record<string, string> = {};
  for (const rec of noteList) {
    if (rec.note?.trim()) {
      customNotes[rec.cardId] = rec.note;
    }
    if (rec.sentence?.trim()) {
      sentences[rec.cardId] = rec.sentence;
    }
  }

  return {
    fsrsMap,
    reviewLogs: logList.sort((a, b) => a.review_time - b.review_time),
    customVocab: customList,
    customNotes,
    sentences,
  };
}
