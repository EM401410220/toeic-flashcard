import {
  DEFAULT_FSRS_SETTINGS,
  migrateLegacySrsToFsrs,
} from '../lib/srs/fsrsEngine';
import { clampDesiredRetention } from '../lib/srs/loadBalancer';
import {
  loadReviewLogs,
  mergeReviewLogs,
  saveReviewLogs,
} from '../lib/srs/reviewLog';
import {
  TOEIC_LEVELS,
  TOEIC_TOPICS,
  type ActiveStage,
  type AppSettings,
  type BackupPayload,
  type ContextPool,
  type FsrsCardRecord,
  type FsrsCardStateKind,
  type FsrsSettings,
  type PlaybackRate,
  type ReviewLogEntry,
  type SrsCardState,
  type StudyPreferences,
  type ThemeMode,
  type ToeicLevel,
  type VocabItem,
} from '../types/vocab';

const STORAGE_KEYS = {
  srs: 'toeic_srs_v1',
  sentences: 'toeic_sentences_v1',
  settings: 'toeic_settings_v1',
  customVocab: 'toeic_custom_vocab_v1',
  themeLegacy: 'toeic_theme',
  fsrs: 'toeic_fsrs_v1',
  fsrsSettings: 'toeic_fsrs_settings_v1',
  studyPrefs: 'toeic_study_prefs_v1',
  contextPool: 'toeic_context_pool_v1',
} as const;

export const DEFAULT_STUDY_PREFS: StudyPreferences = {
  deckGoal: 'receptive',
  stageOverrides: {},
  customNotes: {},
  tier2Open: false,
  dailyMicroFloorTarget: 5,
  bedtimeReminderEnabled: false,
  bedtimeReminderTime: '22:00',
  lastBedtimeNotifiedDate: null,
  audioFirst: false,
  playbackRate: 1,
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  accent: 'en-US',
  autoSpeak: false,
  showImage: true,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute(
        'content',
        theme === 'dark' ? '#171D18' : '#F1FFFA',
      );
    }
  }
  try {
    localStorage.setItem(STORAGE_KEYS.themeLegacy, theme);
  } catch {
    // Ignore storage errors
  }
}

const MAX_DATE_MS = 8.64e15;

function finiteOr(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function nonNegFiniteOr(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function validDateMsOr(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.abs(value) <= MAX_DATE_MS ? value : fallback;
}

export function loadSrsMap(): Record<string, SrsCardState> {
  const raw = readJson<Record<string, Record<string, unknown>>>(
    STORAGE_KEYS.srs,
    {},
  );
  const normalized: Record<string, SrsCardState> = {};
  for (const [id, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const rawLevel = Number(entry.level ?? entry.repetition ?? 1);
    const clampedLevel = (
      Number.isFinite(rawLevel)
        ? Math.min(5, Math.max(1, Math.round(rawLevel)))
        : 1
    ) as 1 | 2 | 3 | 4 | 5;
    const rawNextReview = Number(entry.nextReview ?? entry.dueAt ?? 0);
    const nextReview =
      Number.isFinite(rawNextReview) && Math.abs(rawNextReview) <= MAX_DATE_MS
        ? rawNextReview
        : 0;
    const lastReviewedAt =
      typeof entry.lastReviewedAt === 'number' &&
      Number.isFinite(entry.lastReviewedAt) &&
      Math.abs(entry.lastReviewedAt) <= MAX_DATE_MS
        ? entry.lastReviewedAt
        : null;
    const lapses = Math.round(nonNegFiniteOr(entry.lapses, 0));
    normalized[id] = {
      cardId: String(entry.cardId ?? id),
      level: clampedLevel,
      nextReview,
      lastReviewedAt,
      lapses,
    };
  }
  return normalized;
}

export function saveSrsMap(srsMap: Record<string, SrsCardState>): void {
  writeJson(STORAGE_KEYS.srs, srsMap);
}

export function loadSentences(): Record<string, string> {
  return readJson<Record<string, string>>(STORAGE_KEYS.sentences, {});
}

export function saveSentencesMap(sentences: Record<string, string>): void {
  writeJson(STORAGE_KEYS.sentences, sentences);
}

export function saveSentence(
  cardId: string,
  sentence: string,
): Record<string, string> {
  const current = loadSentences();
  const next = { ...current };
  if (sentence.trim().length === 0) {
    delete next[cardId];
  } else {
    next[cardId] = sentence;
  }
  saveSentencesMap(next);
  return next;
}

export function loadSettings(): AppSettings {
  const saved = readJson<Partial<AppSettings> | null>(
    STORAGE_KEYS.settings,
    null,
  );
  const legacyTheme = localStorage.getItem(STORAGE_KEYS.themeLegacy);
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const resolvedTheme: ThemeMode =
    saved?.theme === 'dark' || saved?.theme === 'light'
      ? saved.theme
      : legacyTheme === 'dark' || legacyTheme === 'light'
        ? legacyTheme
        : prefersDark
          ? 'dark'
          : DEFAULT_SETTINGS.theme;

  return {
    theme: resolvedTheme,
    accent: saved?.accent === 'en-GB' ? 'en-GB' : 'en-US',
    autoSpeak: Boolean(saved?.autoSpeak ?? DEFAULT_SETTINGS.autoSpeak),
    showImage:
      typeof saved?.showImage === 'boolean'
        ? saved.showImage
        : DEFAULT_SETTINGS.showImage,
  };
}

export function saveSettings(settings: AppSettings): void {
  writeJson(STORAGE_KEYS.settings, settings);
  applyThemeToDocument(settings.theme);
}

export function loadCustomVocab(): VocabItem[] {
  return readJson<VocabItem[]>(STORAGE_KEYS.customVocab, []);
}

export function saveCustomVocab(items: VocabItem[]): void {
  writeJson(STORAGE_KEYS.customVocab, items);
}

export function loadFsrsMap(): Record<string, FsrsCardRecord> {
  const raw = readJson<Record<string, Record<string, unknown>>>(
    STORAGE_KEYS.fsrs,
    {},
  );
  const normalized: Record<string, FsrsCardRecord> = {};
  for (const [id, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const rawState = finiteOr(entry.state, 0);
    const state = Math.min(
      3,
      Math.max(0, Math.round(rawState)),
    ) as FsrsCardStateKind;
    const due = validDateMsOr(Number(entry.due ?? 0), 0);
    const lastReview =
      typeof entry.lastReview === 'number' &&
      Number.isFinite(entry.lastReview) &&
      Math.abs(entry.lastReview) <= MAX_DATE_MS
        ? entry.lastReview
        : null;
    normalized[id] = {
      cardId: String(entry.cardId ?? id),
      due,
      stability: nonNegFiniteOr(entry.stability, 0),
      difficulty: nonNegFiniteOr(entry.difficulty, 0),
      elapsedDays: nonNegFiniteOr(entry.elapsedDays, 0),
      scheduledDays: nonNegFiniteOr(entry.scheduledDays, 0),
      learningSteps: Math.round(nonNegFiniteOr(entry.learningSteps, 0)),
      reps: Math.round(nonNegFiniteOr(entry.reps, 0)),
      lapses: Math.round(nonNegFiniteOr(entry.lapses, 0)),
      state,
      lastReview,
      isLeech: Boolean(entry.isLeech),
      suspended: Boolean(entry.suspended),
      tags: Array.isArray(entry.tags)
        ? entry.tags.map((t) => String(t))
        : undefined,
      note: typeof entry.note === 'string' ? entry.note : undefined,
      siblingGroupId:
        typeof entry.siblingGroupId === 'string'
          ? entry.siblingGroupId
          : undefined,
    };
  }
  return normalized;
}

export function saveFsrsMap(fsrsMap: Record<string, FsrsCardRecord>): void {
  writeJson(STORAGE_KEYS.fsrs, fsrsMap);
}

export function loadFsrsSettings(): FsrsSettings {
  const saved = readJson<Partial<FsrsSettings> | null>(
    STORAGE_KEYS.fsrsSettings,
    null,
  );
  if (!saved || typeof saved !== 'object') {
    return { ...DEFAULT_FSRS_SETTINGS };
  }

  const easyDays = Array.isArray(saved.easyDays)
    ? Array.from(
        new Set(
          saved.easyDays
            .map((d) => Number(d))
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        ),
      )
    : [];

  return {
    ratingMode: saved.ratingMode === '4-button' ? '4-button' : '2-button',
    desiredRetention: clampDesiredRetention(
      Number(saved.desiredRetention ?? DEFAULT_FSRS_SETTINGS.desiredRetention),
    ),
    enableFuzz:
      typeof saved.enableFuzz === 'boolean'
        ? saved.enableFuzz
        : DEFAULT_FSRS_SETTINGS.enableFuzz,
    easyDays,
    dailyNewCardLimit: Math.max(
      0,
      Math.min(
        200,
        Math.round(
          Number(
            saved.dailyNewCardLimit ?? DEFAULT_FSRS_SETTINGS.dailyNewCardLimit,
          ) || 0,
        ),
      ),
    ),
    backlogRescueActive: Boolean(saved.backlogRescueActive),
    backlogDailyLimit: Math.min(
      80,
      Math.max(
        60,
        Math.round(
          Number(
            saved.backlogDailyLimit ?? DEFAULT_FSRS_SETTINGS.backlogDailyLimit,
          ) || 70,
        ),
      ),
    ),
    targetExamDate:
      typeof saved.targetExamDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(saved.targetExamDate.trim())
        ? saved.targetExamDate.trim()
        : null,
  };
}

export function saveFsrsSettings(settings: FsrsSettings): void {
  writeJson(STORAGE_KEYS.fsrsSettings, settings);
}

export { loadReviewLogs, saveReviewLogs };

export function createBackupJson(params: {
  srs: Record<string, SrsCardState>;
  sentences: Record<string, string>;
  settings: AppSettings;
  customVocab?: VocabItem[];
  fsrs?: Record<string, FsrsCardRecord>;
  reviewLogs?: ReviewLogEntry[];
  fsrsSettings?: FsrsSettings;
}): string {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    srs: params.srs,
    sentences: params.sentences,
    settings: params.settings,
    customVocab: params.customVocab ?? [],
    ...(params.fsrs ? { fsrs: params.fsrs } : {}),
    ...(params.reviewLogs ? { reviewLogs: params.reviewLogs } : {}),
    ...(params.fsrsSettings ? { fsrsSettings: params.fsrsSettings } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

function normalizeImportedVocabList(
  rawList: unknown[],
  existingBaseVocab: readonly VocabItem[],
  existingCustomVocab: readonly VocabItem[],
): { mergedCustom: VocabItem[]; addedCount: number } {
  const seenWords = new Set<string>(
    [...existingBaseVocab, ...existingCustomVocab].map((item) =>
      item.word.trim().toLowerCase(),
    ),
  );
  const mergedCustom = [...existingCustomVocab];
  let addedCount = 0;

  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') {
      continue;
    }
    const obj = raw as Record<string, unknown>;
    const word = String(obj.word ?? '')
      .trim()
      .toLowerCase();
    const meaningVi = String(obj.meaning_vi ?? '').trim();
    if (!word || !meaningVi || seenWords.has(word)) {
      continue;
    }

    const rawLevel = Number(obj.level ?? 600) as ToeicLevel;
    const level: ToeicLevel = TOEIC_LEVELS.includes(rawLevel) ? rawLevel : 600;
    const rawTopic = String(obj.topic ?? '').trim();
    const topic = (TOEIC_TOPICS as readonly string[]).includes(rawTopic)
      ? rawTopic
      : TOEIC_TOPICS[0];
    const collocations = Array.isArray(obj.collocations)
      ? obj.collocations.map((c) => String(c).trim()).filter(Boolean)
      : [word];

    const nextIndex = existingBaseVocab.length + mergedCustom.length + 1;
    const id = String(obj.id ?? `custom-${nextIndex}`).trim();

    mergedCustom.push({
      id,
      word,
      ipa: String(obj.ipa ?? `/${word}/`).trim(),
      pos: String(obj.pos ?? 'n').trim(),
      meaning_vi: meaningVi,
      topic,
      level,
      collocations: collocations.length > 0 ? collocations : [word],
      example_en: String(obj.example_en ?? `Example using ${word}.`).trim(),
      example_vi: String(obj.example_vi ?? meaningVi).trim(),
      visual_query: String(
        obj.visual_query ?? `${word} business office`,
      ).trim(),
      image_path: String(obj.image_path ?? '').trim(),
      image_fallback_text: word,
      source: String(obj.source ?? 'Imported JSON').trim(),
    });
    seenWords.add(word);
    addedCount += 1;
  }

  return { mergedCustom, addedCount };
}

export interface ImportSummary {
  restoredProgressCount: number;
  restoredSentenceCount: number;
  addedVocabCount: number;
}

export function importFromJsonString(
  jsonText: string,
  existingBaseVocab: readonly VocabItem[],
): ImportSummary {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('File JSON không hợp lệ.');
  }

  if (Array.isArray(parsed)) {
    const existingCustom = loadCustomVocab();
    const { mergedCustom, addedCount } = normalizeImportedVocabList(
      parsed,
      existingBaseVocab,
      existingCustom,
    );
    saveCustomVocab(mergedCustom);
    return {
      restoredProgressCount: 0,
      restoredSentenceCount: 0,
      addedVocabCount: addedCount,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Cấu trúc dữ liệu JSON không được hỗ trợ.');
  }

  const record = parsed as Record<string, unknown>;
  let restoredProgressCount = 0;
  let restoredSentenceCount = 0;
  let addedVocabCount = 0;

  let mergedSrs = loadSrsMap();
  if (record.srs && typeof record.srs === 'object') {
    mergedSrs = {
      ...mergedSrs,
      ...(record.srs as Record<string, SrsCardState>),
    };
    saveSrsMap(mergedSrs);
    restoredProgressCount = Object.keys(record.srs as object).length;
  }

  const currentFsrs = loadFsrsMap();
  const incomingFsrs =
    record.fsrs && typeof record.fsrs === 'object'
      ? (record.fsrs as Record<string, FsrsCardRecord>)
      : {};
  const mergedFsrs = migrateLegacySrsToFsrs(mergedSrs, {
    ...currentFsrs,
    ...incomingFsrs,
  });
  if (
    Object.keys(mergedFsrs).length > 0 ||
    Object.keys(incomingFsrs).length > 0
  ) {
    saveFsrsMap(mergedFsrs);
    if (restoredProgressCount === 0) {
      restoredProgressCount = Object.keys(incomingFsrs).length;
    }
  }

  if (Array.isArray(record.reviewLogs)) {
    const mergedLogs = mergeReviewLogs(
      loadReviewLogs(),
      record.reviewLogs as ReviewLogEntry[],
    );
    saveReviewLogs(mergedLogs);
  }

  if (record.fsrsSettings && typeof record.fsrsSettings === 'object') {
    const currentFsrsSettings = loadFsrsSettings();
    const rawFsrsSettings = record.fsrsSettings as Partial<FsrsSettings>;
    saveFsrsSettings({
      ...currentFsrsSettings,
      ...rawFsrsSettings,
      desiredRetention: clampDesiredRetention(
        Number(
          rawFsrsSettings.desiredRetention ??
            currentFsrsSettings.desiredRetention,
        ),
      ),
    });
  }

  if (record.sentences && typeof record.sentences === 'object') {
    const mergedSentences = {
      ...loadSentences(),
      ...(record.sentences as Record<string, string>),
    };
    saveSentencesMap(mergedSentences);
    restoredSentenceCount = Object.keys(record.sentences as object).length;
  }

  if (record.settings && typeof record.settings === 'object') {
    const rawSettings = record.settings as Partial<AppSettings>;
    const current = loadSettings();
    const nextSettings: AppSettings = {
      theme:
        rawSettings.theme === 'dark' || rawSettings.theme === 'light'
          ? rawSettings.theme
          : current.theme,
      accent:
        rawSettings.accent === 'en-GB' || rawSettings.accent === 'en-US'
          ? rawSettings.accent
          : current.accent,
      autoSpeak:
        typeof rawSettings.autoSpeak === 'boolean'
          ? rawSettings.autoSpeak
          : current.autoSpeak,
      showImage:
        typeof rawSettings.showImage === 'boolean'
          ? rawSettings.showImage
          : current.showImage,
    };
    saveSettings(nextSettings);
  }

  const incomingVocab = Array.isArray(record.customVocab)
    ? record.customVocab
    : Array.isArray(record.vocab)
      ? record.vocab
      : null;

  if (incomingVocab) {
    const existingCustom = loadCustomVocab();
    const { mergedCustom, addedCount } = normalizeImportedVocabList(
      incomingVocab,
      existingBaseVocab,
      existingCustom,
    );
    saveCustomVocab(mergedCustom);
    addedVocabCount = addedCount;
  }

  return {
    restoredProgressCount,
    restoredSentenceCount,
    addedVocabCount,
  };
}

export function loadStudyPreferences(): StudyPreferences {
  const raw = readJson<Partial<StudyPreferences> | null>(
    STORAGE_KEYS.studyPrefs,
    null,
  );
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_STUDY_PREFS,
      stageOverrides: {},
      customNotes: {},
    };
  }
  const stageOverrides: Record<string, ActiveStage> = {};
  if (raw.stageOverrides && typeof raw.stageOverrides === 'object') {
    for (const [cardId, val] of Object.entries(raw.stageOverrides)) {
      const stage = Number(val);
      if (stage === 1 || stage === 2 || stage === 3 || stage === 4) {
        stageOverrides[cardId] = stage;
      }
    }
  }
  const customNotes: Record<string, string> = {};
  if (raw.customNotes && typeof raw.customNotes === 'object') {
    for (const [cardId, note] of Object.entries(raw.customNotes)) {
      if (typeof note === 'string' && note.trim().length > 0) {
        customNotes[cardId] = note;
      }
    }
  }
  const rawMicroFloor = Number(raw.dailyMicroFloorTarget ?? 5);
  const dailyMicroFloorTarget = Number.isFinite(rawMicroFloor)
    ? Math.min(10, Math.max(5, Math.round(rawMicroFloor)))
    : 5;
  const rawTime =
    typeof raw.bedtimeReminderTime === 'string'
      ? raw.bedtimeReminderTime.trim()
      : '';
  const bedtimeReminderTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(rawTime)
    ? rawTime
    : '22:00';

  const rawRate = Number(raw.playbackRate ?? 1);
  const playbackRate: PlaybackRate =
    rawRate === 0.75 || rawRate === 1.25 ? rawRate : 1;

  return {
    deckGoal: raw.deckGoal === 'productive' ? 'productive' : 'receptive',
    stageOverrides,
    customNotes,
    tier2Open: Boolean(raw.tier2Open),
    dailyMicroFloorTarget,
    bedtimeReminderEnabled: Boolean(raw.bedtimeReminderEnabled),
    bedtimeReminderTime,
    lastBedtimeNotifiedDate:
      typeof raw.lastBedtimeNotifiedDate === 'string'
        ? raw.lastBedtimeNotifiedDate
        : null,
    audioFirst: Boolean(raw.audioFirst),
    playbackRate,
  };
}

export function saveStudyPreferences(prefs: StudyPreferences): void {
  writeJson(STORAGE_KEYS.studyPrefs, prefs);
}

export function loadContextPool(): ContextPool {
  const raw = readJson<Record<string, unknown>>(STORAGE_KEYS.contextPool, {});
  const normalized: ContextPool = {};
  for (const [word, list] of Object.entries(raw)) {
    if (Array.isArray(list)) {
      const cleaned = list.map((s) => String(s).trim()).filter(Boolean);
      if (cleaned.length > 0) {
        normalized[word] = cleaned;
      }
    }
  }
  return normalized;
}

export function saveContextPool(pool: ContextPool): void {
  writeJson(STORAGE_KEYS.contextPool, pool);
}
