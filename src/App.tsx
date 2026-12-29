import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Gamepad2, Sparkles, Volume2 } from 'lucide-react';
import rawVocabData from './data/vocab.json';
import { AiPracticeModal } from './components/AiPracticeModal';
import { BacklogTriageBanner } from './components/BacklogTriageBanner';
import { DataSovereigntyModal } from './components/DataSovereigntyModal';
import { FlashcardDeck, type SwipeResult } from './components/FlashcardDeck';
import { FluencySprintBar } from './components/FluencySprintBar';
import { FsrsSettingsModal } from './components/FsrsSettingsModal';
import { GmailSyncModal } from './components/GmailSyncModal';
import { GoldenTimeDashboard } from './components/GoldenTimeDashboard';
import { LeechClinicModal } from './components/LeechClinicModal';
import { LiteReader } from './components/LiteReader';
import { ReviewGamesModal } from './components/ReviewGamesModal';
import { ShortcutFooter } from './components/ShortcutFooter';
import { TopBar } from './components/TopBar';
import { WritingStudio } from './components/WritingStudio';
import { shouldFireBedtimeReminder } from './lib/analytics/consistency';
import {
  PLAYBACK_RATES,
  createCommuteController,
  hydrateAudioCache,
  isCardAudioPlaying,
  pickNextVoiceCharacter,
  playCardAudio,
  playCommuteAnswerAudio,
  prefetchCardVoiceAudio,
  setupMediaSession,
  stopCardAudio,
  subscribeActiveSpeaker,
  type ActiveSpeakerInfo,
  type CommuteController,
  type CommuteState,
} from './lib/audio/audioEngine';
import {
  getKokoroState,
  initKokoroEngine,
  setKokoroEnabled,
  subscribeKokoroState,
  type KokoroEngineState,
} from './lib/audio/kokoroClient';
import type {
  CharacterVoiceProfile,
  VoiceRegionScope,
} from './lib/audio/voiceCast';
import {
  exportBackupJsonString,
  exportCsvString,
  exportMarkdownString,
  importApkgBuffer,
  importCsvString,
  importJsonBackup,
} from './lib/db/dataSovereignty';
import {
  deleteFsrsRecordsFromDb,
  getSyncOutboxItems,
  hydrateFromDexie,
  migrateFromLocalStorageOnce,
  persistCustomVocabToDb,
  persistFsrsMapToDb,
  persistFsrsRecordToDb,
  persistNoteToDb,
  persistReviewLogToDb,
  persistReviewLogsToDb,
} from './lib/db/flashcardDb';
import {
  buildBacklogTriageQueue,
  buildDailySessionQueue,
  detectBacklog,
} from './lib/srs/backlogTriage';
import {
  createInitialFsrsRecord,
  fastForwardFsrsForDemo,
  getFsrsDueCards,
  migrateLegacySrsToFsrs,
  reviewWithFsrs,
  syncAllFsrsToLegacySrs,
  syncFsrsToLegacySrs,
} from './lib/srs/fsrsEngine';
import {
  appendReviewLog,
  loadReviewLogs,
  mergeReviewLogs,
  saveReviewLogs,
} from './lib/srs/reviewLog';
import {
  buildContrastDrillPairs,
  buildContrastDrillQueue,
  disperseNewCardsAndSiblings,
  disperseSiblings,
} from './lib/study/contextRotation';
import {
  buildFluencySprintQueue,
  FLUENCY_FAST_THRESHOLD_MS,
  FLUENCY_SPRINT_SECONDS,
  getLeechCards,
} from './lib/study/fluencyAndLeech';
import { getLearnedReviewPool } from './lib/study/reviewGames';
import {
  TOEIC_TOPICS,
  type ActiveStage,
  type AppSettings,
  type AppTab,
  type ContextPool,
  type DeckGoal,
  type FsrsCardRecord,
  type FsrsRatingValue,
  type FsrsSettings,
  type GmailSyncConfig,
  type RecognitionLexiconItem,
  type ReviewLogEntry,
  type SrsCardState,
  type StudyMode,
  type StudyPreferences,
  type ToeicLevel,
  type VocabItem,
} from './types/vocab';
import {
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
} from './utils/gmailSync';
import {
  fastForwardSrsForDemo,
  getGoldenDueCardsOnly,
  getGoldenTimeSummary,
  requeueForgottenCard,
  shuffleCards,
} from './utils/srs';
import {
  applyThemeToDocument,
  loadContextPool,
  loadCustomVocab,
  loadFsrsMap,
  loadFsrsSettings,
  loadSentences,
  loadSettings,
  loadSrsMap,
  loadStudyPreferences,
  saveContextPool,
  saveCustomVocab,
  saveFsrsMap,
  saveFsrsSettings,
  saveSentencesMap,
  saveSettings,
  saveSrsMap,
  saveStudyPreferences,
} from './utils/storage';

const BASE_VOCAB = rawVocabData as VocabItem[];
let cachedRecognitionLexicon: RecognitionLexiconItem[] | null = null;

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không thể đọc file JSON.'));
    reader.readAsText(file, 'utf-8');
  });
}

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Không thể đọc file nhị phân.'));
    reader.readAsArrayBuffer(file);
  });
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('study');
  const [customVocab, setCustomVocab] = useState<VocabItem[]>(() =>
    loadCustomVocab(),
  );
  const [srsMap, setSrsMap] = useState<Record<string, SrsCardState>>(() =>
    loadSrsMap(),
  );
  const [fsrsMap, setFsrsMap] = useState<Record<string, FsrsCardRecord>>(() => {
    const legacy = loadSrsMap();
    const existing = loadFsrsMap();
    const migrated = migrateLegacySrsToFsrs(legacy, existing, Date.now());
    if (Object.keys(migrated).length > Object.keys(existing).length) {
      saveFsrsMap(migrated);
    }
    return migrated;
  });
  const [fsrsSettings, setFsrsSettings] = useState<FsrsSettings>(() =>
    loadFsrsSettings(),
  );
  const [studyPrefs, setStudyPrefs] = useState<StudyPreferences>(() =>
    loadStudyPreferences(),
  );
  const [contextPool, setContextPool] = useState<ContextPool>(() =>
    loadContextPool(),
  );
  const [reviewLogs, setReviewLogs] = useState<ReviewLogEntry[]>(() =>
    loadReviewLogs(),
  );
  const [sentences, setSentences] = useState<Record<string, string>>(() =>
    loadSentences(),
  );
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [selectedTopic, setSelectedTopic] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<'all' | ToeicLevel>('all');
  const [studyMode, setStudyMode] = useState<StudyMode>('due');

  const [sessionQueue, setSessionQueue] = useState<VocabItem[]>(() => {
    const initialVocab = [...BASE_VOCAB, ...loadCustomVocab()];
    const initialFsrs = migrateLegacySrsToFsrs(
      loadSrsMap(),
      loadFsrsMap(),
      Date.now(),
    );
    return getFsrsDueCards(initialVocab, initialFsrs, Date.now());
  });
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [gmailConfig, setGmailConfig] = useState<GmailSyncConfig>(() =>
    loadGmailSyncConfig(),
  );
  const [isGmailModalOpen, setIsGmailModalOpen] = useState<boolean>(false);
  const [isFsrsModalOpen, setIsFsrsModalOpen] = useState<boolean>(false);
  const [isLeechModalOpen, setIsLeechModalOpen] = useState<boolean>(false);
  const [isDataModalOpen, setIsDataModalOpen] = useState<boolean>(false);
  const [isLiteReaderOpen, setIsLiteReaderOpen] = useState<boolean>(false);
  const [isAiPracticeOpen, setIsAiPracticeOpen] = useState<boolean>(false);
  const [isReviewGamesOpen, setIsReviewGamesOpen] = useState<boolean>(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState<boolean>(false);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [pendingOutboxCount, setPendingOutboxCount] = useState<number>(0);
  const [commuteState, setCommuteState] = useState<CommuteState>({
    active: false,
    phase: 'idle',
    countdownSeconds: 4,
  });
  const [fluencySprint, setFluencySprint] = useState<{
    active: boolean;
    secondsLeft: number;
    fastCount: number;
    reviewedCount: number;
    totalCount: number;
  }>({
    active: false,
    secondsLeft: FLUENCY_SPRINT_SECONDS,
    fastCount: 0,
    reviewedCount: 0,
    totalCount: 0,
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [dirtyRevision, setDirtyRevision] = useState<number>(0);
  const [kokoroState, setKokoroState] = useState<KokoroEngineState>(() =>
    getKokoroState(),
  );
  const [activeSpeaker, setActiveSpeaker] = useState<ActiveSpeakerInfo | null>(
    null,
  );
  const [voiceRegionScope, setVoiceRegionScope] =
    useState<VoiceRegionScope>('mix');
  const [recognitionLexicon, setRecognitionLexicon] = useState<
    RecognitionLexiconItem[]
  >(() => cachedRecognitionLexicon ?? []);

  const hasInitialPulledRef = useRef<boolean>(false);
  const cardShownAtRef = useRef<number>(Date.now());
  const cardFlippedLatencyRef = useRef<number | null>(null);
  const commuteControllerRef = useRef<CommuteController | null>(null);

  useEffect(() => {
    applyThemeToDocument(settings.theme);
  }, [settings.theme]);

  // Subscribe to Kokoro-82M AI Voice Worker & Active Character Speaker updates
  useEffect(() => {
    const unsubKokoro = subscribeKokoroState(setKokoroState);
    const unsubSpeaker = subscribeActiveSpeaker(setActiveSpeaker);
    // Defer background AI model init slightly so initial paint stays instant
    const bootTimer = window.setTimeout(() => {
      initKokoroEngine(false);
    }, 1500);
    return () => {
      window.clearTimeout(bootTimer);
      unsubKokoro();
      unsubSpeaker();
    };
  }, []);

  // Auto-fade the quiet active-speaker chip 2.4s after playback ends
  useEffect(() => {
    if (!activeSpeaker || activeSpeaker.speaking) {
      return;
    }
    const timer = window.setTimeout(() => {
      setActiveSpeaker((prev) => (prev && !prev.speaking ? null : prev));
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [activeSpeaker]);

  // Auto-dismiss transient status notices so the learner never has to close toasts manually
  useEffect(() => {
    if (!statusNotice) {
      return;
    }
    const timer = window.setTimeout(() => {
      setStatusNotice(null);
    }, 3800);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  // Live 1-second clock tick ONLY on Dashboard (where HH:MM:SS countdown is visible);
  // 1-minute tick on Study tab prevents 60x/min idle re-renders during card flips/swipes.
  useEffect(() => {
    const intervalMs = activeTab === 'dashboard' ? 1000 : 60_000;
    if (activeTab === 'dashboard') {
      setNow(Date.now());
    }
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeTab]);

  // Lazy-load 6,067-word recognition lexicon (~1.5MB) only when LiteReader opens
  useEffect(() => {
    if (!isLiteReaderOpen || cachedRecognitionLexicon !== null) {
      return;
    }
    let cancelled = false;
    void import('./data/recognition_lexicon.json').then((mod) => {
      const list = (mod.default ?? []) as RecognitionLexiconItem[];
      cachedRecognitionLexicon = list;
      if (!cancelled) {
        setRecognitionLexicon(list);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isLiteReaderOpen]);

  const allVocab = useMemo(
    () => [...BASE_VOCAB, ...customVocab],
    [customVocab],
  );

  const filterVocab = useCallback(
    (list: readonly VocabItem[], topic: string, level: 'all' | ToeicLevel) => {
      return list.filter((item) => {
        if (topic !== 'all' && item.topic !== topic) {
          return false;
        }
        if (level !== 'all' && item.level !== level) {
          return false;
        }
        return true;
      });
    },
    [],
  );

  const rebuildQueue = useCallback(
    (
      nextTopic: string,
      nextLevel: 'all' | ToeicLevel,
      nextMode: StudyMode,
      nextFsrs: Record<string, FsrsCardRecord>,
      nextAllVocab: readonly VocabItem[],
      nextDeckGoal: DeckGoal = studyPrefs.deckGoal,
    ) => {
      const filtered = filterVocab(nextAllVocab, nextTopic, nextLevel).filter(
        (item) => !nextFsrs[item.id]?.suspended,
      );
      if (nextMode === 'shuffle') {
        setSessionQueue(shuffleCards(filtered));
      } else {
        const dueCards = getFsrsDueCards(filtered, nextFsrs, Date.now());
        if (nextDeckGoal === 'productive') {
          const learnedDue = dueCards.filter((c) => {
            const r = nextFsrs[c.id];
            return r && r.state !== 0;
          });
          const unlearned = dueCards.filter((c) => {
            const r = nextFsrs[c.id];
            return !r || r.state === 0;
          });
          setSessionQueue([
            ...learnedDue,
            ...disperseNewCardsAndSiblings(unlearned, nextAllVocab),
          ]);
        } else {
          setSessionQueue(dueCards);
        }
      }
      setCurrentIndex(0);
      setIsFlipped(false);
    },
    [filterVocab, studyPrefs.deckGoal],
  );

  const activeSrsMap = useMemo(() => {
    const filtered: Record<string, SrsCardState> = {};
    for (const [id, entry] of Object.entries(srsMap)) {
      if (!fsrsMap[id]?.suspended) {
        filtered[id] = entry;
      }
    }
    return filtered;
  }, [srsMap, fsrsMap]);

  const goldenSummary = useMemo(
    () => getGoldenTimeSummary(activeSrsMap, now),
    [activeSrsMap, now],
  );
  const backlogStatus = useMemo(
    () => detectBacklog(fsrsMap, now),
    [fsrsMap, now],
  );
  const leechCards = useMemo(
    () =>
      activeTab === 'dashboard' || isLeechModalOpen
        ? getLeechCards(allVocab, fsrsMap)
        : [],
    [activeTab, isLeechModalOpen, allVocab, fsrsMap],
  );
  const fluencyQueue = useMemo(
    () =>
      activeTab === 'dashboard'
        ? buildFluencySprintQueue(allVocab, fsrsMap, reviewLogs)
        : [],
    [activeTab, allVocab, fsrsMap, reviewLogs],
  );
  const learnedReviewPool = useMemo(
    () =>
      isReviewGamesOpen || activeTab === 'writing' || sessionQueue.length === 0
        ? getLearnedReviewPool(allVocab, srsMap, fsrsMap)
        : [],
    [
      isReviewGamesOpen,
      activeTab,
      sessionQueue.length,
      allVocab,
      srsMap,
      fsrsMap,
    ],
  );
  const dueReviewPool = useMemo(
    () =>
      isReviewGamesOpen
        ? getGoldenDueCardsOnly(allVocab, activeSrsMap, now)
        : [],
    [isReviewGamesOpen, allVocab, activeSrsMap, now],
  );
  const contrastPairs = useMemo(
    () =>
      activeTab === 'dashboard'
        ? buildContrastDrillPairs(allVocab, fsrsMap)
        : [],
    [activeTab, allVocab, fsrsMap],
  );
  const aiTargetWords = useMemo(() => {
    if (!isAiPracticeOpen) {
      return [];
    }
    const byId = new Map(allVocab.map((item) => [item.id, item]));
    const picked: VocabItem[] = [];
    const seen = new Set<string>();

    for (let i = reviewLogs.length - 1; i >= 0 && picked.length < 5; i--) {
      const log = reviewLogs[i];
      if (!log || seen.has(log.card_id)) {
        continue;
      }
      const item = byId.get(log.card_id);
      if (item && !fsrsMap[item.id]?.suspended) {
        seen.add(item.id);
        picked.push(item);
      }
    }

    for (const item of allVocab) {
      if (picked.length >= 5) {
        break;
      }
      if (!seen.has(item.id) && !fsrsMap[item.id]?.suspended) {
        seen.add(item.id);
        picked.push(item);
      }
    }

    return picked;
  }, [isAiPracticeOpen, allVocab, fsrsMap, reviewLogs]);

  const safeIndex =
    sessionQueue.length > 0
      ? Math.min(currentIndex, sessionQueue.length - 1)
      : 0;
  const activeCard = sessionQueue[safeIndex];

  useEffect(() => {
    if (activeTab === 'study' && activeCard) {
      cardShownAtRef.current = Date.now();
      cardFlippedLatencyRef.current = null;
    }
  }, [activeTab, activeCard]);

  useEffect(() => {
    if (
      activeTab === 'study' &&
      !commuteState.active &&
      (settings.autoSpeak || studyPrefs.audioFirst) &&
      activeCard
    ) {
      playCardAudio(
        activeCard.word,
        settings.accent,
        studyPrefs.playbackRate ?? 1,
        { scope: voiceRegionScope, cardId: activeCard.id },
      );
    }
  }, [
    activeTab,
    activeCard,
    commuteState.active,
    settings.autoSpeak,
    settings.accent,
    studyPrefs.audioFirst,
    studyPrefs.playbackRate,
    voiceRegionScope,
  ]);

  // Background pre-fetch current & next card audio with random non-repeating characters when Kokoro AI is ready
  useEffect(() => {
    if (
      activeTab !== 'study' ||
      !activeCard ||
      !kokoroState.enabled ||
      kokoroState.status !== 'ready'
    ) {
      return;
    }
    const rate = studyPrefs.playbackRate ?? 1;
    prefetchCardVoiceAudio(
      activeCard.id,
      activeCard.word,
      activeCard.example_en,
      voiceRegionScope,
      rate,
    );
    const nextCard = sessionQueue[safeIndex + 1];
    if (nextCard) {
      prefetchCardVoiceAudio(
        nextCard.id,
        nextCard.word,
        undefined,
        voiceRegionScope,
        rate,
      );
    }
  }, [
    activeTab,
    activeCard,
    sessionQueue,
    safeIndex,
    kokoroState.enabled,
    kokoroState.status,
    studyPrefs.playbackRate,
    voiceRegionScope,
  ]);

  const handleFlipCard = useCallback(() => {
    if (!isFlipped && cardFlippedLatencyRef.current === null) {
      cardFlippedLatencyRef.current = Date.now() - cardShownAtRef.current;
    }
    setIsFlipped((prev) => !prev);
  }, [isFlipped]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const updateFsrsSettings = useCallback((next: FsrsSettings) => {
    setFsrsSettings(next);
    saveFsrsSettings(next);
  }, []);

  const updateStudyPrefs = useCallback(
    (updater: (prev: StudyPreferences) => StudyPreferences) => {
      setStudyPrefs((prev) => {
        const next = updater(prev);
        saveStudyPreferences(next);
        return next;
      });
    },
    [],
  );

  useEffect(() => {
    if (!fluencySprint.active) {
      return;
    }
    if (activeTab !== 'study') {
      setFluencySprint((prev) => ({ ...prev, active: false }));
      return;
    }
    const timer = window.setInterval(() => {
      setFluencySprint((prev) => {
        if (!prev.active) {
          return prev;
        }
        return { ...prev, secondsLeft: Math.max(0, prev.secondsLeft - 1) };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fluencySprint.active, activeTab]);

  useEffect(() => {
    if (!fluencySprint.active || fluencySprint.secondsLeft > 0) {
      return;
    }
    setFluencySprint((prev) => ({ ...prev, active: false }));
    setStatusNotice(
      `Hết 90s Fluency Sprint: ${fluencySprint.fastCount}/${fluencySprint.reviewedCount} từ phản xạ dưới 2 giây.`,
    );
  }, [
    fluencySprint.active,
    fluencySprint.secondsLeft,
    fluencySprint.fastCount,
    fluencySprint.reviewedCount,
  ]);

  const handleTopicChange = useCallback(
    (topic: string) => {
      setSelectedTopic(topic);
      rebuildQueue(topic, selectedLevel, studyMode, fsrsMap, allVocab);
    },
    [selectedLevel, studyMode, fsrsMap, allVocab, rebuildQueue],
  );

  const handleLevelChange = useCallback(
    (level: 'all' | ToeicLevel) => {
      setSelectedLevel(level);
      rebuildQueue(selectedTopic, level, studyMode, fsrsMap, allVocab);
    },
    [selectedTopic, studyMode, fsrsMap, allVocab, rebuildQueue],
  );

  const handleStudyModeChange = useCallback(
    (mode: StudyMode) => {
      setStudyMode(mode);
      rebuildQueue(selectedTopic, selectedLevel, mode, fsrsMap, allVocab);
    },
    [selectedTopic, selectedLevel, fsrsMap, allVocab, rebuildQueue],
  );

  const handleRateFsrs = useCallback(
    (card: VocabItem, rating: FsrsRatingValue) => {
      const reviewNow = Date.now();
      const elapsedLatencyMs =
        cardFlippedLatencyRef.current ?? reviewNow - cardShownAtRef.current;
      cardFlippedLatencyRef.current = null;
      cardShownAtRef.current = reviewNow;

      const prevRecord = fsrsMap[card.id];
      const { record, log } = reviewWithFsrs({
        cardId: card.id,
        prevRecord,
        rating,
        now: reviewNow,
        responseLatencyMs: elapsedLatencyMs,
        settings: fsrsSettings,
        allFsrsMap: fsrsMap,
      });

      const beforeDisperse = {
        ...fsrsMap,
        [card.id]: record,
      };
      const spacedFsrsMap = disperseSiblings(allVocab, beforeDisperse);
      const changedFsrsRecords: Record<string, FsrsCardRecord> = {
        [card.id]: spacedFsrsMap[card.id] ?? record,
      };
      const nextSrsMap: Record<string, SrsCardState> = {
        ...srsMap,
        [card.id]: syncFsrsToLegacySrs(changedFsrsRecords[card.id]!),
      };
      for (const [id, spacedRec] of Object.entries(spacedFsrsMap)) {
        if (id !== card.id && beforeDisperse[id]?.due !== spacedRec.due) {
          changedFsrsRecords[id] = spacedRec;
          nextSrsMap[id] = syncFsrsToLegacySrs(spacedRec);
        }
      }

      setFsrsMap(spacedFsrsMap);
      saveFsrsMap(spacedFsrsMap);
      void persistFsrsMapToDb(changedFsrsRecords);
      setSrsMap(nextSrsMap);
      saveSrsMap(nextSrsMap);
      const nextLogs = appendReviewLog(log);
      setReviewLogs(nextLogs);
      void persistReviewLogToDb(log);
      setNow(reviewNow);
      setIsFlipped(false);
      setDirtyRevision((rev) => rev + 1);

      if (!prevRecord?.isLeech && record.isLeech) {
        setStatusNotice(
          `Từ "${card.word}" đã vào Phòng khám Leech (Quên >= 5 lần).`,
        );
      }

      if (fluencySprint.active) {
        const isFast =
          log.response_latency_ms !== null &&
          log.response_latency_ms < FLUENCY_FAST_THRESHOLD_MS;
        const nextFast = fluencySprint.fastCount + (isFast ? 1 : 0);
        const nextReviewed = fluencySprint.reviewedCount + 1;
        const willFinish = rating !== 1 && safeIndex + 1 >= sessionQueue.length;
        setFluencySprint((prev) => ({
          ...prev,
          active: willFinish ? false : prev.active,
          fastCount: prev.fastCount + (isFast ? 1 : 0),
          reviewedCount: prev.reviewedCount + 1,
        }));
        if (willFinish) {
          setStatusNotice(
            `Hoàn thành Fluency Sprint: ${nextFast}/${nextReviewed} từ phản xạ dưới 2 giây.`,
          );
        }
      }

      if (rating === 1) {
        // Push Again/forgotten card to the end of the current session queue
        const nextQueue = requeueForgottenCard(sessionQueue, safeIndex);
        setSessionQueue(nextQueue);
        if (commuteState.active) {
          commuteLatestRef.current.sessionQueue = nextQueue;
          commuteLatestRef.current.activeCard = nextQueue[safeIndex];
          commuteControllerRef.current?.restartCycle();
        }
        return;
      }

      // Hard / Good / Easy: advance to next card or complete session
      if (safeIndex + 1 < sessionQueue.length) {
        const nextIdx = safeIndex + 1;
        setCurrentIndex(nextIdx);
        if (commuteState.active) {
          commuteLatestRef.current.currentIndex = nextIdx;
          commuteLatestRef.current.activeCard = sessionQueue[nextIdx];
          commuteControllerRef.current?.restartCycle();
        }
      } else {
        setSessionQueue([]);
        setCurrentIndex(0);
      }
    },
    [
      allVocab,
      commuteState.active,
      fluencySprint.active,
      fluencySprint.fastCount,
      fluencySprint.reviewedCount,
      fsrsMap,
      fsrsSettings,
      srsMap,
      safeIndex,
      sessionQueue,
    ],
  );

  const handleSwipeResult = useCallback(
    (card: VocabItem, result: SwipeResult) => {
      handleRateFsrs(card, result === 'forgot' ? 1 : 3);
    },
    [handleRateFsrs],
  );

  const handleStartBacklogRescue = useCallback(() => {
    const rescueQueue = buildBacklogTriageQueue(
      allVocab,
      fsrsMap,
      Date.now(),
      fsrsSettings.backlogDailyLimit,
    );
    setSelectedTopic('all');
    setSelectedLevel('all');
    setStudyMode('due');
    setSessionQueue(rescueQueue);
    setCurrentIndex(0);
    setIsFlipped(false);
    setActiveTab('study');
  }, [allVocab, fsrsMap, fsrsSettings.backlogDailyLimit]);

  const handleToggleBacklogRescue = useCallback(() => {
    const nextActive = !fsrsSettings.backlogRescueActive;
    const nextSettings: FsrsSettings = {
      ...fsrsSettings,
      backlogRescueActive: nextActive,
    };
    updateFsrsSettings(nextSettings);
    setStatusNotice(
      nextActive
        ? `Đã bật Chế độ Giải cứu Backlog (0 từ mới · tối đa ${nextSettings.backlogDailyLimit} thẻ/ngày).`
        : 'Đã tắt Chế độ Giải cứu Backlog.',
    );
  }, [fsrsSettings, updateFsrsSettings]);

  const handleStartGoldenReview = useCallback(() => {
    const dueOnly = fsrsSettings.backlogRescueActive
      ? buildBacklogTriageQueue(
          allVocab,
          fsrsMap,
          Date.now(),
          fsrsSettings.backlogDailyLimit,
        )
      : getGoldenDueCardsOnly(allVocab, srsMap, Date.now()).filter(
          (card) => !fsrsMap[card.id]?.suspended,
        );
    setSelectedTopic('all');
    setSelectedLevel('all');
    setStudyMode('due');
    setSessionQueue(dueOnly);
    setCurrentIndex(0);
    setIsFlipped(false);
    setActiveTab('study');
  }, [allVocab, fsrsMap, fsrsSettings, srsMap]);

  const handleStartDailySession = useCallback(() => {
    const nowMs = Date.now();
    const detected = detectBacklog(fsrsMap, nowMs);
    const effectiveSettings: FsrsSettings =
      detected.isBacklog && !fsrsSettings.backlogRescueActive
        ? { ...fsrsSettings, backlogRescueActive: true }
        : fsrsSettings;
    const dailyQueue = buildDailySessionQueue(
      allVocab,
      fsrsMap,
      nowMs,
      effectiveSettings,
    );
    setSelectedTopic('all');
    setSelectedLevel('all');
    setStudyMode('due');
    setSessionQueue(dailyQueue);
    setCurrentIndex(0);
    setIsFlipped(false);
    setActiveTab('study');
  }, [allVocab, fsrsMap, fsrsSettings]);

  const handleQuickAddWord = useCallback(
    (input: { word: string; meaningVi: string; exampleEn?: string }) => {
      const normalizedWord = input.word.trim().toLowerCase();
      const meaningVi = input.meaningVi.trim();
      if (!normalizedWord || !meaningVi) {
        return false;
      }
      if (
        allVocab.some(
          (item) => item.word.trim().toLowerCase() === normalizedWord,
        )
      ) {
        setStatusNotice(`Từ "${normalizedWord}" đã có trong kho từ vựng.`);
        return false;
      }
      const newCard: VocabItem = {
        id: `custom-${Date.now()}`,
        word: normalizedWord,
        ipa: `/${normalizedWord}/`,
        pos: 'n',
        meaning_vi: meaningVi,
        topic: TOEIC_TOPICS[0],
        level: 600,
        collocations: [normalizedWord],
        example_en:
          input.exampleEn?.trim() || `Example using ${normalizedWord}.`,
        example_vi: meaningVi,
        visual_query: `${normalizedWord} business office`,
        image_path: '',
        image_fallback_text: normalizedWord,
        source: 'Quick Capture',
      };
      const nextCustom = [...customVocab, newCard];
      const nextAll = [...BASE_VOCAB, ...nextCustom];
      setCustomVocab(nextCustom);
      saveCustomVocab(nextCustom);
      void persistCustomVocabToDb(nextCustom);
      setDirtyRevision((rev) => rev + 1);
      rebuildQueue(selectedTopic, selectedLevel, studyMode, fsrsMap, nextAll);
      setStatusNotice(`Đã lưu nhanh từ "${normalizedWord}" vào sổ tay.`);
      return true;
    },
    [
      allVocab,
      customVocab,
      fsrsMap,
      rebuildQueue,
      selectedLevel,
      selectedTopic,
      studyMode,
    ],
  );

  const handleSaveMinedWord = useCallback(
    (payload: {
      word: string;
      meaningVi: string;
      sourceSentence: string;
      existingVocabItem?: VocabItem;
    }) => {
      const normalizedWord = payload.word.trim().toLowerCase();
      const sourceSentence = payload.sourceSentence.trim();
      if (!normalizedWord || !sourceSentence) {
        return;
      }

      const existingInVocab =
        payload.existingVocabItem ??
        allVocab.find(
          (item) => item.word.trim().toLowerCase() === normalizedWord,
        );

      if (existingInVocab) {
        const poolKey = existingInVocab.word;
        const existingPool = contextPool[poolKey] ?? [];
        if (!existingPool.includes(sourceSentence)) {
          const nextPool: ContextPool = {
            ...contextPool,
            [poolKey]: [...existingPool, sourceSentence],
          };
          setContextPool(nextPool);
          saveContextPool(nextPool);
        }

        if (!fsrsMap[existingInVocab.id]) {
          const enrolledRecord: FsrsCardRecord = {
            ...createInitialFsrsRecord(existingInVocab.id, Date.now()),
            due: Date.now(),
          };
          const nextFsrs: Record<string, FsrsCardRecord> = {
            ...fsrsMap,
            [existingInVocab.id]: enrolledRecord,
          };
          setFsrsMap(nextFsrs);
          saveFsrsMap(nextFsrs);
          void persistFsrsRecordToDb(enrolledRecord);
          rebuildQueue(
            selectedTopic,
            selectedLevel,
            studyMode,
            nextFsrs,
            allVocab,
          );
        }
        setDirtyRevision((rev) => rev + 1);
        setStatusNotice(
          `Đã lưu câu nguồn cho từ "${existingInVocab.word}" vào vòng ngữ cảnh.`,
        );
        return;
      }

      const newCard: VocabItem = {
        id: `custom-${Date.now()}`,
        word: normalizedWord,
        ipa: `/${normalizedWord}/`,
        pos: 'n',
        meaning_vi: payload.meaningVi.trim() || normalizedWord,
        topic: TOEIC_TOPICS[0],
        level: 600,
        collocations: [normalizedWord],
        example_en: sourceSentence,
        example_vi: payload.meaningVi.trim() || normalizedWord,
        visual_query: `${normalizedWord} business office`,
        image_path: '',
        image_fallback_text: normalizedWord,
        source: 'Lite Reader 1T',
      };
      const nextCustom = [...customVocab, newCard];
      const nextAll = [...BASE_VOCAB, ...nextCustom];
      setCustomVocab(nextCustom);
      saveCustomVocab(nextCustom);
      void persistCustomVocabToDb(nextCustom);
      setDirtyRevision((rev) => rev + 1);
      rebuildQueue(selectedTopic, selectedLevel, studyMode, fsrsMap, nextAll);
      setStatusNotice(`Đã đào thẻ 1T mới "${normalizedWord}" vào sổ tay.`);
    },
    [
      allVocab,
      contextPool,
      customVocab,
      fsrsMap,
      rebuildQueue,
      selectedLevel,
      selectedTopic,
      studyMode,
    ],
  );

  const handleBulkAddTag = useCallback(
    (cardIds: string[], tag: string) => {
      const cleanTag = tag.trim();
      if (!cleanTag || cardIds.length === 0) {
        return;
      }
      const nowMs = Date.now();
      const nextFsrs: Record<string, FsrsCardRecord> = { ...fsrsMap };
      const updatedSubset: Record<string, FsrsCardRecord> = {};
      for (const cardId of cardIds) {
        const base = nextFsrs[cardId] ?? createInitialFsrsRecord(cardId, nowMs);
        const existingTags = base.tags ?? [];
        const mergedTags = existingTags.includes(cleanTag)
          ? existingTags
          : [...existingTags, cleanTag];
        const updated = { ...base, tags: mergedTags };
        nextFsrs[cardId] = updated;
        updatedSubset[cardId] = updated;
      }
      setFsrsMap(nextFsrs);
      saveFsrsMap(nextFsrs);
      void persistFsrsMapToDb(updatedSubset);
      setStatusNotice(`Đã gán nhãn #${cleanTag} cho ${cardIds.length} thẻ.`);
    },
    [fsrsMap],
  );

  const handleBulkSuspend = useCallback(
    (cardIds: string[], suspended: boolean) => {
      if (cardIds.length === 0) {
        return;
      }
      const nowMs = Date.now();
      const nextFsrs: Record<string, FsrsCardRecord> = { ...fsrsMap };
      const updatedSubset: Record<string, FsrsCardRecord> = {};
      for (const cardId of cardIds) {
        const base = nextFsrs[cardId] ?? createInitialFsrsRecord(cardId, nowMs);
        const updated = { ...base, suspended };
        nextFsrs[cardId] = updated;
        updatedSubset[cardId] = updated;
      }
      setFsrsMap(nextFsrs);
      saveFsrsMap(nextFsrs);
      void persistFsrsMapToDb(updatedSubset);
      rebuildQueue(selectedTopic, selectedLevel, studyMode, nextFsrs, allVocab);
      setStatusNotice(
        suspended
          ? `Đã tạm ẩn ${cardIds.length} thẻ khỏi hàng đợi học.`
          : `Đã bỏ ẩn ${cardIds.length} thẻ.`,
      );
    },
    [allVocab, fsrsMap, rebuildQueue, selectedLevel, selectedTopic, studyMode],
  );

  const handleBulkResetFsrs = useCallback(
    (cardIds: string[]) => {
      if (cardIds.length === 0) {
        return;
      }
      const nextFsrs: Record<string, FsrsCardRecord> = { ...fsrsMap };
      const nextSrs: Record<string, SrsCardState> = { ...srsMap };
      for (const cardId of cardIds) {
        delete nextFsrs[cardId];
        delete nextSrs[cardId];
      }
      setFsrsMap(nextFsrs);
      saveFsrsMap(nextFsrs);
      void deleteFsrsRecordsFromDb(cardIds);
      setSrsMap(nextSrs);
      saveSrsMap(nextSrs);
      rebuildQueue(selectedTopic, selectedLevel, studyMode, nextFsrs, allVocab);
      setStatusNotice(`Đã đặt lại tiến độ FSRS cho ${cardIds.length} thẻ.`);
    },
    [
      allVocab,
      fsrsMap,
      rebuildQueue,
      selectedLevel,
      selectedTopic,
      srsMap,
      studyMode,
    ],
  );

  const handleStartFreePractice = useCallback(() => {
    setFluencySprint((prev) => ({ ...prev, active: false }));
    setStudyMode('shuffle');
    rebuildQueue(selectedTopic, selectedLevel, 'shuffle', fsrsMap, allVocab);
    setActiveTab('study');
  }, [selectedTopic, selectedLevel, fsrsMap, allVocab, rebuildQueue]);

  const handleChangeDeckGoal = useCallback(
    (goal: DeckGoal) => {
      updateStudyPrefs((prev) => ({ ...prev, deckGoal: goal }));
      rebuildQueue(
        selectedTopic,
        selectedLevel,
        studyMode,
        fsrsMap,
        allVocab,
        goal,
      );
      setStatusNotice(
        goal === 'productive'
          ? 'Đã chuyển sang chế độ Sản sinh 4 bậc (tự động nâng cấp Cloze -> Gõ từ -> Đặt câu theo FSRS).'
          : 'Đã chuyển về chế độ Nhận diện mặc định.',
      );
    },
    [
      updateStudyPrefs,
      rebuildQueue,
      selectedTopic,
      selectedLevel,
      studyMode,
      fsrsMap,
      allVocab,
    ],
  );

  const handleStartFluencySprint = useCallback(() => {
    if (fluencyQueue.length === 0) {
      setStatusNotice(
        'Chưa có thẻ thuộc chắc (> 7 ngày) nhưng phản xạ > 3.5 giây.',
      );
      return;
    }
    setSelectedTopic('all');
    setSelectedLevel('all');
    setStudyMode('due');
    setSessionQueue(fluencyQueue);
    setCurrentIndex(0);
    setIsFlipped(false);
    setFluencySprint({
      active: true,
      secondsLeft: FLUENCY_SPRINT_SECONDS,
      fastCount: 0,
      reviewedCount: 0,
      totalCount: fluencyQueue.length,
    });
    setActiveTab('study');
  }, [fluencyQueue]);

  const handleStartContrastDrill = useCallback(() => {
    const drillQueue = buildContrastDrillQueue(allVocab, fsrsMap);
    if (drillQueue.length === 0) {
      setStatusNotice('Chưa có cặp từ dễ nhầm đủ điều kiện luyện phân biệt.');
      return;
    }
    setFluencySprint((prev) => ({ ...prev, active: false }));
    setSelectedTopic('all');
    setSelectedLevel('all');
    setStudyMode('due');
    setSessionQueue(drillQueue);
    setCurrentIndex(0);
    setIsFlipped(false);
    setActiveTab('study');
  }, [allVocab, fsrsMap]);

  const handleSplitLeechCard = useCallback(
    (card: VocabItem) => {
      const groupId = fsrsMap[card.id]?.siblingGroupId ?? `sib-${card.id}`;
      const focusedCollocation = card.collocations[0] ?? card.word;
      const cloneId = `split-${card.id}-${Date.now()}`;
      const cloneCard: VocabItem = {
        ...card,
        id: cloneId,
        word: focusedCollocation,
        meaning_vi: `${card.meaning_vi} (tách thẻ)`,
        source: 'Leech Split',
      };

      const nextCustom = [...customVocab, cloneCard];
      setCustomVocab(nextCustom);
      saveCustomVocab(nextCustom);
      void persistCustomVocabToDb(nextCustom);

      const baseRecord =
        fsrsMap[card.id] ?? createInitialFsrsRecord(card.id, Date.now());
      const cloneRecord: FsrsCardRecord = {
        ...createInitialFsrsRecord(cloneId, Date.now()),
        siblingGroupId: groupId,
      };
      const beforeDisperse = {
        ...fsrsMap,
        [card.id]: { ...baseRecord, siblingGroupId: groupId },
        [cloneId]: cloneRecord,
      };
      const nextFsrs = disperseSiblings(
        [...allVocab, cloneCard],
        beforeDisperse,
      );
      const changedSubset: Record<string, FsrsCardRecord> = {
        [card.id]: nextFsrs[card.id]!,
        [cloneId]: nextFsrs[cloneId]!,
      };
      const nextSrs: Record<string, SrsCardState> = { ...srsMap };
      let srsChanged = false;
      for (const [id, rec] of Object.entries(nextFsrs)) {
        if (
          id !== card.id &&
          id !== cloneId &&
          beforeDisperse[id]?.due !== rec.due
        ) {
          changedSubset[id] = rec;
          if (rec.state !== 0) {
            nextSrs[id] = syncFsrsToLegacySrs(rec);
            srsChanged = true;
          }
        }
      }
      setFsrsMap(nextFsrs);
      saveFsrsMap(nextFsrs);
      void persistFsrsMapToDb(changedSubset);
      if (srsChanged) {
        setSrsMap(nextSrs);
        saveSrsMap(nextSrs);
      }
      setStatusNotice(
        `Đã tách thẻ "${focusedCollocation}" với nhóm giãn cách sibling.`,
      );
    },
    [allVocab, customVocab, fsrsMap, srsMap],
  );

  const handleSetStageOverride = useCallback(
    (cardId: string, stage: ActiveStage) => {
      updateStudyPrefs((prev) => ({
        ...prev,
        deckGoal: 'productive',
        stageOverrides: {
          ...prev.stageOverrides,
          [cardId]: stage,
        },
      }));
      setStatusNotice('Đã chuyển thẻ sang chế độ Cloze (Bậc 2).');
    },
    [updateStudyPrefs],
  );

  const handleSaveMnemonicNote = useCallback(
    (cardId: string, note: string) => {
      updateStudyPrefs((prev) => {
        const nextNotes = { ...prev.customNotes };
        if (note) {
          nextNotes[cardId] = note;
        } else {
          delete nextNotes[cardId];
        }
        return { ...prev, customNotes: nextNotes };
      });
      void persistNoteToDb(cardId, note, sentences[cardId]);
      const existing = fsrsMap[cardId];
      if (existing) {
        const nextFsrs: Record<string, FsrsCardRecord> = {
          ...fsrsMap,
          [cardId]: { ...existing, note: note || undefined },
        };
        setFsrsMap(nextFsrs);
        saveFsrsMap(nextFsrs);
        void persistFsrsRecordToDb(nextFsrs[cardId]);
      }
      setStatusNotice('Đã lưu mẹo nhớ cá nhân.');
    },
    [fsrsMap, sentences, updateStudyPrefs],
  );

  const handleSaveStage4Sentence = useCallback(
    (cardId: string, sentence: string) => {
      const trimmed = sentence.trim();
      if (!trimmed) {
        return;
      }
      const nextSentences = { ...sentences, [cardId]: trimmed };
      setSentences(nextSentences);
      saveSentencesMap(nextSentences);
      void persistNoteToDb(
        cardId,
        studyPrefs.customNotes[cardId] ?? '',
        trimmed,
      );

      const card = allVocab.find((c) => c.id === cardId);
      if (card) {
        const existingList = contextPool[card.word] ?? [];
        if (!existingList.includes(trimmed)) {
          const nextPool: ContextPool = {
            ...contextPool,
            [card.word]: [...existingList, trimmed],
          };
          setContextPool(nextPool);
          saveContextPool(nextPool);
        }
      }
      setDirtyRevision((rev) => rev + 1);
      setStatusNotice('Đã lưu câu thực tế vào vòng ngữ cảnh.');
    },
    [allVocab, contextPool, sentences, studyPrefs.customNotes],
  );

  const handleTriggerDemoFastForward = useCallback(() => {
    const demoNow = Date.now();
    const updatedSrs = fastForwardSrsForDemo(srsMap, allVocab, demoNow);
    const updatedFsrs = fastForwardFsrsForDemo(
      migrateLegacySrsToFsrs(updatedSrs, fsrsMap, demoNow),
      allVocab,
      demoNow,
    );
    const syncedSrs = syncAllFsrsToLegacySrs(updatedFsrs, updatedSrs);
    setFsrsMap(updatedFsrs);
    saveFsrsMap(updatedFsrs);
    void persistFsrsMapToDb(updatedFsrs);
    setSrsMap(syncedSrs);
    saveSrsMap(syncedSrs);
    setNow(demoNow);
    setStatusNotice(
      'Chế độ Demo: Đã giả lập hết giờ chờ — toàn bộ từ đã sẵn sàng ở Thời điểm vàng!',
    );
  }, [srsMap, fsrsMap, allVocab]);

  const handleSpeakText = useCallback(
    (text: string) => {
      playCardAudio(text, settings.accent, studyPrefs.playbackRate ?? 1, {
        scope: voiceRegionScope,
        cardId:
          activeTab === 'study' && activeCard && text === activeCard.word
            ? activeCard.id
            : undefined,
      });
    },
    [
      settings.accent,
      studyPrefs.playbackRate,
      voiceRegionScope,
      activeTab,
      activeCard,
    ],
  );

  const downloadTextFile = useCallback(
    (content: string, filename: string, mimeType: string) => {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    [],
  );

  const handleExportBackup = useCallback(() => {
    const json = exportBackupJsonString({
      srs: srsMap,
      sentences,
      settings,
      customVocab,
      fsrs: fsrsMap,
      reviewLogs,
      fsrsSettings,
    });
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      json,
      `toeic-flashcard-backup-${dateTag}.json`,
      'application/json;charset=utf-8',
    );
    setStatusNotice('Đã xuất file JSON sao lưu.');
  }, [
    srsMap,
    sentences,
    settings,
    customVocab,
    fsrsMap,
    reviewLogs,
    fsrsSettings,
    downloadTextFile,
  ]);

  const handleExportCsv = useCallback(() => {
    const csv = exportCsvString(allVocab, fsrsMap);
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      csv,
      `toeic-flashcard-${dateTag}.csv`,
      'text/csv;charset=utf-8',
    );
    setStatusNotice('Đã xuất file CSV kèm chỉ số FSRS.');
  }, [allVocab, fsrsMap, downloadTextFile]);

  const handleExportMarkdown = useCallback(() => {
    const md = exportMarkdownString(allVocab, fsrsMap);
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      md,
      `toeic-flashcard-${dateTag}.md`,
      'text/markdown;charset=utf-8',
    );
    setStatusNotice('Đã xuất file Markdown theo chủ đề.');
  }, [allVocab, fsrsMap, downloadTextFile]);

  const applyImportedState = useCallback(() => {
    const loadedSrs = loadSrsMap();
    const loadedFsrs = migrateLegacySrsToFsrs(
      loadedSrs,
      loadFsrsMap(),
      Date.now(),
    );
    saveFsrsMap(loadedFsrs);
    const loadedFsrsSettings = loadFsrsSettings();
    const loadedCustom = loadCustomVocab();
    const mergedVocab = [...BASE_VOCAB, ...loadedCustom];
    setSrsMap(loadedSrs);
    setFsrsMap(loadedFsrs);
    setFsrsSettings(loadedFsrsSettings);
    setReviewLogs(loadReviewLogs());
    setSentences(loadSentences());
    setSettings(loadSettings());
    setCustomVocab(loadedCustom);
    setDirtyRevision((rev) => rev + 1);
    rebuildQueue(
      selectedTopic,
      selectedLevel,
      studyMode,
      loadedFsrs,
      mergedVocab,
    );
  }, [selectedTopic, selectedLevel, studyMode, rebuildQueue]);

  const handleImportSovereignFile = useCallback(
    async (file: File): Promise<string> => {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.apkg')) {
        const buffer = await readFileAsArrayBuffer(file);
        const summary = await importApkgBuffer(buffer, BASE_VOCAB);
        applyImportedState();
        const msg = `Đã nhập Anki .apkg (+${summary.addedVocabCount} từ mới, ${summary.restoredProgressCount} tiến độ).`;
        setStatusNotice(msg);
        return msg;
      }

      const text = await readFileAsText(file);
      if (lowerName.endsWith('.csv')) {
        const summary = await importCsvString(text, BASE_VOCAB);
        applyImportedState();
        const msg = `Đã nhập CSV (+${summary.addedVocabCount} từ mới).`;
        setStatusNotice(msg);
        return msg;
      }

      const summary = await importJsonBackup(text, BASE_VOCAB);
      applyImportedState();
      const msg = `Đã nhập JSON (${summary.restoredProgressCount} tiến độ, ${summary.restoredSentenceCount} câu, +${summary.addedVocabCount} từ mới).`;
      setStatusNotice(msg);
      return msg;
    },
    [applyImportedState],
  );

  const handleImportFile = useCallback(
    async (file: File) => {
      try {
        await handleImportSovereignFile(file);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể đọc file dữ liệu.';
        setStatusNotice(msg);
      }
    },
    [handleImportSovereignFile],
  );

  const handlePushToCloud = useCallback(
    async (cfg: GmailSyncConfig): Promise<string> => {
      setIsSyncing(true);
      try {
        const payload = createBackupPayload({
          srs: srsMap,
          sentences,
          settings,
          customVocab,
        });
        const res = await pushProgressToCloud(cfg, payload);
        const updatedCfg: GmailSyncConfig = {
          ...cfg,
          lastSyncedAt: res.serverTime,
        };
        setGmailConfig(updatedCfg);
        saveGmailSyncConfig(updatedCfg);
        setStatusNotice(res.message);
        return res.message;
      } finally {
        setIsSyncing(false);
      }
    },
    [srsMap, sentences, settings, customVocab],
  );

  const handlePullFromCloud = useCallback(
    async (cfg: GmailSyncConfig): Promise<string> => {
      setIsSyncing(true);
      try {
        const res = await pullProgressFromCloud(cfg);
        if (!res.hasData || !res.payload) {
          const updatedCfg: GmailSyncConfig = {
            ...cfg,
            lastSyncedAt: res.serverTime,
          };
          setGmailConfig(updatedCfg);
          saveGmailSyncConfig(updatedCfg);
          return 'Chưa có dữ liệu lưu trên Google Drive cho địa chỉ Gmail này.';
        }

        const localPayload = createBackupPayload({
          srs: srsMap,
          sentences,
          settings,
          customVocab,
        });
        const merged = mergeBackupPayloads(localPayload, res.payload);
        const nextCustom = merged.customVocab ?? [];
        const mergedFsrs = migrateLegacySrsToFsrs(
          merged.srs,
          {
            ...fsrsMap,
            ...(res.payload.fsrs && typeof res.payload.fsrs === 'object'
              ? res.payload.fsrs
              : {}),
          },
          Date.now(),
        );
        const mergedLogs = Array.isArray(res.payload.reviewLogs)
          ? mergeReviewLogs(
              mergeReviewLogs(reviewLogs, loadReviewLogs()),
              res.payload.reviewLogs,
            )
          : null;
        if (mergedLogs) {
          saveReviewLogs(mergedLogs);
          setReviewLogs(mergedLogs);
        }

        saveSrsMap(merged.srs);
        saveFsrsMap(mergedFsrs);
        saveSentencesMap(merged.sentences);
        saveCustomVocab(nextCustom);

        setSrsMap(merged.srs);
        setFsrsMap(mergedFsrs);
        setSentences(merged.sentences);
        setCustomVocab(nextCustom);

        void persistFsrsMapToDb(mergedFsrs);
        if (mergedLogs) {
          void persistReviewLogsToDb(mergedLogs);
        }
        if (nextCustom.length > 0) {
          void persistCustomVocabToDb(nextCustom);
        }
        for (const [cardId, sentence] of Object.entries(merged.sentences)) {
          if (sentence.trim()) {
            void persistNoteToDb(
              cardId,
              studyPrefs.customNotes[cardId] ?? '',
              sentence,
            );
          }
        }

        rebuildQueue(selectedTopic, selectedLevel, studyMode, mergedFsrs, [
          ...BASE_VOCAB,
          ...nextCustom,
        ]);

        const updatedCfg: GmailSyncConfig = {
          ...cfg,
          lastSyncedAt: res.serverTime,
        };
        setGmailConfig(updatedCfg);
        saveGmailSyncConfig(updatedCfg);

        const msg = `Đã đồng bộ tiến trình từ Gmail (${Object.keys(merged.srs).length} từ trong sổ tay).`;
        setStatusNotice(msg);
        return msg;
      } finally {
        setIsSyncing(false);
      }
    },
    [
      srsMap,
      fsrsMap,
      reviewLogs,
      sentences,
      settings,
      customVocab,
      studyPrefs.customNotes,
      selectedTopic,
      selectedLevel,
      studyMode,
      rebuildQueue,
    ],
  );

  const handleSendTestEmail = useCallback(
    async (cfg: GmailSyncConfig): Promise<string> => {
      setIsSyncing(true);
      try {
        const payload = createBackupPayload({
          srs: srsMap,
          sentences,
          settings,
          customVocab,
        });
        const res = await sendTestReminderEmail(cfg, payload);
        const updatedCfg: GmailSyncConfig = {
          ...cfg,
          lastSyncedAt: res.serverTime,
        };
        setGmailConfig(updatedCfg);
        saveGmailSyncConfig(updatedCfg);
        setStatusNotice(res.message);
        return res.message;
      } finally {
        setIsSyncing(false);
      }
    },
    [srsMap, sentences, settings, customVocab],
  );

  const handleSaveGmailConfig = useCallback(
    (nextConfig: GmailSyncConfig) => {
      setGmailConfig(nextConfig);
      saveGmailSyncConfig(nextConfig);
      if (isValidGmailAddress(nextConfig.email)) {
        setStatusNotice(
          nextConfig.reminderEnabled
            ? `Đã lưu Gmail (${nextConfig.email}) — nhắc học lúc ${nextConfig.reminderTime} mỗi ngày.`
            : `Đã lưu Gmail (${nextConfig.email}).`,
        );
      } else {
        setStatusNotice('Đã cập nhật cài đặt Gmail & Nhắc học.');
      }

      if (
        nextConfig.autoSync &&
        isValidGmailAddress(nextConfig.email) &&
        isValidSyncEndpointUrl(nextConfig.webappUrl)
      ) {
        void handlePushToCloud(nextConfig).catch(() => {
          // Error feedback handled inside modal or next manual sync
        });
      }
    },
    [handlePushToCloud],
  );

  // Auto-pull & merge once on initial load when Gmail Cloud Sync is configured
  useEffect(() => {
    if (hasInitialPulledRef.current) {
      return;
    }
    if (
      !gmailConfig.autoSync ||
      !isValidGmailAddress(gmailConfig.email) ||
      !isValidSyncEndpointUrl(gmailConfig.webappUrl)
    ) {
      return;
    }
    hasInitialPulledRef.current = true;
    void handlePullFromCloud(gmailConfig).catch(() => {
      // Offline-first fallback: silently keep local progress if offline on startup
    });
  }, [gmailConfig, handlePullFromCloud]);

  // Debounced auto-push when learner reviews cards or writes sentences
  useEffect(() => {
    if (dirtyRevision === 0) {
      return;
    }
    if (
      !gmailConfig.autoSync ||
      !isValidGmailAddress(gmailConfig.email) ||
      !isValidSyncEndpointUrl(gmailConfig.webappUrl)
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      const payload = createBackupPayload({
        srs: srsMap,
        sentences,
        settings,
        customVocab,
      });
      void pushProgressToCloud(gmailConfig, payload)
        .then((res) => {
          setGmailConfig((prev) => {
            const next = { ...prev, lastSyncedAt: res.serverTime };
            saveGmailSyncConfig(next);
            return next;
          });
        })
        .catch(() => {
          // Keep local progress intact when offline
        });
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [dirtyRevision, gmailConfig, srsMap, sentences, settings, customVocab]);

  // Local daily reminder trigger (in-app notice + optional Web Notification)
  useEffect(() => {
    const currentDate = new Date(now);
    if (!shouldFireLocalDailyReminder(gmailConfig, currentDate)) {
      return;
    }
    const todayKey = getLocalDateKey(currentDate);
    const updatedCfg: GmailSyncConfig = {
      ...gmailConfig,
      lastLocalNotifiedDate: todayKey,
    };
    setGmailConfig(updatedCfg);
    saveGmailSyncConfig(updatedCfg);

    const dueCount = goldenSummary.dueCardIds.length;
    const reminderText =
      dueCount > 0
        ? `Nhắc học hàng ngày (${gmailConfig.reminderTime} · ${gmailConfig.email}): Bạn có ${dueCount} từ ở Thời điểm vàng cần ôn ngay!`
        : `Nhắc học hàng ngày (${gmailConfig.reminderTime} · ${gmailConfig.email}): Đến giờ luyện từ vựng TOEIC hôm nay!`;
    setStatusNotice(reminderText);

    if (
      gmailConfig.browserNotifyEnabled &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification('TOEIC Flashcard — Nhắc học mỗi ngày', {
          body: reminderText,
        });
      } catch {
        // Ignore browser notification errors in restricted contexts
      }
    }
  }, [now, gmailConfig, goldenSummary.dueCardIds.length]);

  // Bedtime 5-minute reminder check
  useEffect(() => {
    if (!shouldFireBedtimeReminder(studyPrefs, now)) {
      return;
    }
    const todayKey = getLocalDateKey(new Date(now));
    updateStudyPrefs((prev) => ({
      ...prev,
      lastBedtimeNotifiedDate: todayKey,
    }));
    const target = studyPrefs.dailyMicroFloorTarget ?? 5;
    setStatusNotice(
      `Nhắc ôn 5 phút trước ngủ (${studyPrefs.bedtimeReminderTime ?? '22:00'}): Hoàn thành ${target} thẻ nhẹ nhàng trước khi nghỉ ngơi nhé.`,
    );
  }, [now, studyPrefs, updateStudyPrefs]);

  useEffect(() => {
    if (!isNoteModalOpen) {
      return;
    }
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNoteModalOpen(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [isNoteModalOpen]);

  // Keep latest snapshots accessible for startup hydration & Commute Mode without stale closures
  const startupHydrationRef = useRef({
    fsrsMap,
    customVocab,
    selectedTopic,
    selectedLevel,
    studyMode,
    deckGoal: studyPrefs.deckGoal,
    rebuildQueue,
  });
  startupHydrationRef.current = {
    fsrsMap,
    customVocab,
    selectedTopic,
    selectedLevel,
    studyMode,
    deckGoal: studyPrefs.deckGoal,
    rebuildQueue,
  };

  // Local-First Dexie startup migration & hydration + AudioCache hydration + Online Outbox flush
  useEffect(() => {
    let cancelled = false;
    void migrateFromLocalStorageOnce()
      .then(() =>
        Promise.all([
          hydrateFromDexie(),
          hydrateAudioCache(),
          getSyncOutboxItems(),
        ]),
      )
      .then(([hydrated, , outboxItems]) => {
        if (cancelled) {
          return;
        }
        setPendingOutboxCount(outboxItems.length);
        const snap = startupHydrationRef.current;
        let nextFsrsForQueue = snap.fsrsMap;
        let fsrsChanged = false;

        if (Object.keys(hydrated.fsrsMap).length > 0) {
          const merged = { ...snap.fsrsMap };
          for (const [id, rec] of Object.entries(hydrated.fsrsMap)) {
            if (!merged[id] || (rec.reps ?? 0) > (merged[id]?.reps ?? 0)) {
              merged[id] = rec;
              fsrsChanged = true;
            }
          }
          if (fsrsChanged) {
            nextFsrsForQueue = merged;
            setFsrsMap(merged);
          }
        }
        if (hydrated.reviewLogs.length > 0) {
          setReviewLogs((prev) => mergeReviewLogs(prev, hydrated.reviewLogs));
        }

        let nextCustomForQueue = snap.customVocab;
        let customChanged = false;
        if (hydrated.customVocab.length > 0) {
          const seen = new Set(
            snap.customVocab.map((v) => v.word.trim().toLowerCase()),
          );
          const additions = hydrated.customVocab.filter(
            (v) => !seen.has(v.word.trim().toLowerCase()),
          );
          if (additions.length > 0) {
            nextCustomForQueue = [...snap.customVocab, ...additions];
            customChanged = true;
            setCustomVocab(nextCustomForQueue);
          }
        }

        if (Object.keys(hydrated.sentences).length > 0) {
          setSentences((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const [cardId, text] of Object.entries(hydrated.sentences)) {
              if (!next[cardId] && text.trim()) {
                next[cardId] = text;
                changed = true;
              }
            }
            if (changed) {
              saveSentencesMap(next);
            }
            return changed ? next : prev;
          });
        }

        if (fsrsChanged || customChanged) {
          snap.rebuildQueue(
            snap.selectedTopic,
            snap.selectedLevel,
            snap.studyMode,
            nextFsrsForQueue,
            [...BASE_VOCAB, ...nextCustomForQueue],
            snap.deckGoal,
          );
        }
      })
      .catch(() => {
        // Fallback silently to localStorage state
      });

    const onOnline = () => {
      void flushSyncOutbox().then((res) => {
        setPendingOutboxCount(res.remaining);
        if (res.flushed > 0) {
          setStatusNotice(
            `Đã có mạng trở lại: đồng bộ ${res.flushed} bản lưu chờ lên đám mây.`,
          );
        }
      });
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // Commute Mode Controller & MediaSession setup
  const commuteLatestRef = useRef<{
    activeCard: VocabItem | undefined;
    currentIndex: number;
    sessionQueue: VocabItem[];
    settings: AppSettings;
    playbackRate: number;
    sessionLength: number;
    voiceRegionScope: VoiceRegionScope;
    currentCharacter?: CharacterVoiceProfile;
  }>({
    activeCard,
    currentIndex: safeIndex,
    sessionQueue,
    settings,
    playbackRate: studyPrefs.playbackRate ?? 1,
    sessionLength: sessionQueue.length,
    voiceRegionScope,
  });
  commuteLatestRef.current = {
    activeCard,
    currentIndex: safeIndex,
    sessionQueue,
    settings,
    playbackRate: studyPrefs.playbackRate ?? 1,
    sessionLength: sessionQueue.length,
    voiceRegionScope,
    currentCharacter: commuteLatestRef.current.currentCharacter,
  };

  useEffect(() => {
    if (
      commuteState.active &&
      (activeTab !== 'study' || sessionQueue.length === 0)
    ) {
      commuteControllerRef.current?.stop();
    }
  }, [commuteState.active, activeTab, sessionQueue.length]);

  // Keep mobile screen awake while hands-free Commute Mode is actively playing
  useEffect(() => {
    if (!commuteState.active || commuteState.phase === 'paused') {
      return;
    }
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
      };
    };
    if (!nav.wakeLock) {
      return;
    }
    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    void nav.wakeLock
      .request('screen')
      .then((lock) => {
        if (cancelled) {
          void lock.release().catch(() => {});
        } else {
          sentinel = lock;
        }
      })
      .catch(() => {
        // Ignore unsupported or battery-saver wake-lock rejections
      });
    return () => {
      cancelled = true;
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [commuteState.active, commuteState.phase]);

  useEffect(() => {
    const controller = createCommuteController({
      countdownSeconds: 4,
      answerDurationMs: 3200,
      maxAnswerWaitMs: 15000,
      postSpeechDelayMs: 900,
      onStateChange: setCommuteState,
      onStopAudio: stopCardAudio,
      isSpeaking: isCardAudioPlaying,
      onSpeakQuestion: () => {
        setIsFlipped(false);
        const cur = commuteLatestRef.current;
        if (cur.activeCard) {
          const character = pickNextVoiceCharacter(cur.voiceRegionScope);
          cur.currentCharacter = character;
          playCardAudio(
            cur.activeCard.word,
            cur.settings.accent,
            cur.playbackRate,
            { scope: cur.voiceRegionScope, character },
          );
        }
      },
      onRevealAndSpeakAnswer: (onSpeechDone) => {
        setIsFlipped(true);
        const cur = commuteLatestRef.current;
        if (cur.activeCard) {
          playCommuteAnswerAudio(
            cur.activeCard.meaning_vi,
            cur.activeCard.example_en,
            cur.settings.accent,
            cur.playbackRate,
            onSpeechDone,
            {
              scope: cur.voiceRegionScope,
              character: cur.currentCharacter,
            },
          );
        }
      },
      onNextCard: () => {
        setIsFlipped(false);
        const cur = commuteLatestRef.current;
        const len = cur.sessionQueue.length;
        if (len <= 0) {
          cur.currentIndex = 0;
          cur.activeCard = undefined;
          setCurrentIndex(0);
          return;
        }
        const nextIndex = (cur.currentIndex + 1) % len;
        cur.currentIndex = nextIndex;
        cur.activeCard = cur.sessionQueue[nextIndex];
        setCurrentIndex(nextIndex);
      },
    });
    commuteControllerRef.current = controller;

    const cleanupMedia = setupMediaSession({
      onPlay: () => {
        if (commuteLatestRef.current.activeCard) {
          controller.resume();
        }
      },
      onPause: () => controller.pause(),
      onNext: () => controller.next(),
      onPrev: () => {
        setIsFlipped(false);
        const cur = commuteLatestRef.current;
        const len = cur.sessionQueue.length;
        if (len <= 0) {
          cur.currentIndex = 0;
          cur.activeCard = undefined;
          setCurrentIndex(0);
          return;
        }
        const prevIndex = (cur.currentIndex - 1 + len) % len;
        cur.currentIndex = prevIndex;
        cur.activeCard = cur.sessionQueue[prevIndex];
        setCurrentIndex(prevIndex);
        controller.restartCycle();
      },
    });

    return () => {
      controller.stop();
      stopCardAudio();
      cleanupMedia();
      commuteControllerRef.current = null;
    };
  }, []);

  const handleToggleCommute = useCallback(() => {
    const ctrl = commuteControllerRef.current;
    if (!ctrl || !activeCard) {
      return;
    }
    if (commuteState.active) {
      ctrl.stop();
    } else {
      ctrl.start();
    }
  }, [activeCard, commuteState.active]);

  const handleCyclePlaybackRate = useCallback(() => {
    updateStudyPrefs((prev) => {
      const currentRate = prev.playbackRate ?? 1;
      const idx = PLAYBACK_RATES.indexOf(currentRate);
      const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length] ?? 1;
      return { ...prev, playbackRate: nextRate };
    });
  }, [updateStudyPrefs]);

  useEffect(() => {
    if (
      activeTab !== 'study' ||
      isGmailModalOpen ||
      isFsrsModalOpen ||
      isLeechModalOpen ||
      isDataModalOpen ||
      isLiteReaderOpen ||
      isAiPracticeOpen ||
      isReviewGamesOpen ||
      isNoteModalOpen
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) {
        return;
      }
      if (
        isEditableElement(e.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (e.key === ' ' || e.code === 'Space') {
        if (!activeCard) {
          return;
        }
        e.preventDefault();
        handleFlipCard();
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        if (!activeCard) {
          return;
        }
        e.preventDefault();
        handleSpeakText(activeCard.word);
        return;
      }

      if (e.key === 'e' || e.key === 'E') {
        if (!activeCard) {
          return;
        }
        e.preventDefault();
        const existingNote =
          fsrsMap[activeCard.id]?.note ??
          studyPrefs.customNotes[activeCard.id] ??
          '';
        setNoteDraft(existingNote);
        setIsNoteModalOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    activeCard,
    fsrsMap,
    handleFlipCard,
    handleSpeakText,
    isGmailModalOpen,
    isFsrsModalOpen,
    isLeechModalOpen,
    isDataModalOpen,
    isLiteReaderOpen,
    isAiPracticeOpen,
    isReviewGamesOpen,
    isNoteModalOpen,
    studyPrefs.customNotes,
  ]);

  const handleRecordGameResult = useCallback(
    (card: VocabItem, passed: boolean) => {
      const reviewNow = Date.now();
      const existingFsrs = fsrsMap[card.id];
      const existingLegacy = srsMap[card.id];
      if (!existingFsrs && !existingLegacy) {
        return;
      }
      const rating: FsrsRatingValue = passed ? 3 : 1;
      const { record, log } = reviewWithFsrs({
        cardId: card.id,
        prevRecord: existingFsrs,
        rating,
        now: reviewNow,
        settings: fsrsSettings,
        allFsrsMap: fsrsMap,
      });
      const nextFsrsMap = { ...fsrsMap, [card.id]: record };
      const nextSrsMap = {
        ...srsMap,
        [card.id]: syncFsrsToLegacySrs(record),
      };
      const nextLogs = appendReviewLog(log);

      setFsrsMap(nextFsrsMap);
      saveFsrsMap(nextFsrsMap);
      void persistFsrsRecordToDb(record);
      setSrsMap(nextSrsMap);
      saveSrsMap(nextSrsMap);
      setReviewLogs(nextLogs);
      void persistReviewLogToDb(log);
      setNow(reviewNow);
      setDirtyRevision((rev) => rev + 1);
    },
    [fsrsMap, srsMap, fsrsSettings],
  );

  const handleReinforceWritingWords = useCallback(
    (cards: readonly VocabItem[]) => {
      if (cards.length === 0) {
        return;
      }
      const reviewNow = Date.now();
      let nextFsrsMap = { ...fsrsMap };
      let nextSrsMap = { ...srsMap };
      const changedRecords: Record<string, FsrsCardRecord> = {};
      let latestLogs = reviewLogs;

      for (const card of cards) {
        const existingFsrs = nextFsrsMap[card.id];
        const existingLegacy = nextSrsMap[card.id];
        if (!existingFsrs && !existingLegacy) {
          continue;
        }
        const { record, log } = reviewWithFsrs({
          cardId: card.id,
          prevRecord: existingFsrs,
          rating: 3,
          now: reviewNow,
          settings: fsrsSettings,
          allFsrsMap: nextFsrsMap,
        });
        nextFsrsMap = { ...nextFsrsMap, [card.id]: record };
        nextSrsMap = {
          ...nextSrsMap,
          [card.id]: syncFsrsToLegacySrs(record),
        };
        changedRecords[card.id] = record;
        latestLogs = appendReviewLog(log);
        void persistReviewLogToDb(log);
      }

      if (Object.keys(changedRecords).length === 0) {
        return;
      }

      setFsrsMap(nextFsrsMap);
      saveFsrsMap(nextFsrsMap);
      void persistFsrsMapToDb(changedRecords);
      setSrsMap(nextSrsMap);
      saveSrsMap(nextSrsMap);
      setReviewLogs(latestLogs);
      setNow(reviewNow);
      setDirtyRevision((rev) => rev + 1);
    },
    [fsrsMap, srsMap, fsrsSettings, reviewLogs],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh flex-col overflow-x-hidden bg-bg text-ink">
        <TopBar
          activeTab={activeTab}
          goldenDueCount={goldenSummary.dueCardIds.length}
          selectedTopic={selectedTopic}
          selectedLevel={selectedLevel}
          studyMode={studyMode}
          currentPosition={sessionQueue.length > 0 ? safeIndex + 1 : 0}
          totalCount={sessionQueue.length}
          theme={settings.theme}
          gmailConnected={isValidGmailAddress(gmailConfig.email)}
          isSyncing={isSyncing}
          accent={settings.accent}
          autoSpeak={settings.autoSpeak}
          audioFirst={Boolean(studyPrefs.audioFirst)}
          playbackRate={studyPrefs.playbackRate ?? 1}
          commuteActive={commuteState.active}
          canSpeak={Boolean(activeCard)}
          kokoroState={kokoroState}
          onToggleKokoroAi={() => setKokoroEnabled(!kokoroState.enabled)}
          onTabChange={setActiveTab}
          onTopicChange={handleTopicChange}
          onLevelChange={handleLevelChange}
          onStudyModeChange={handleStudyModeChange}
          onToggleTheme={() =>
            updateSettings({
              theme: settings.theme === 'dark' ? 'light' : 'dark',
            })
          }
          onExportBackup={handleExportBackup}
          onImportFile={handleImportFile}
          onOpenGmailSync={() => setIsGmailModalOpen(true)}
          onSpeakCurrent={() => {
            if (activeCard) {
              handleSpeakText(activeCard.word);
            }
          }}
          onToggleAccent={() => {
            const nextAccent = settings.accent === 'en-US' ? 'en-GB' : 'en-US';
            updateSettings({ accent: nextAccent });
            setVoiceRegionScope(nextAccent);
          }}
          onToggleAutoSpeak={() =>
            updateSettings({ autoSpeak: !settings.autoSpeak })
          }
          onToggleAudioFirst={() =>
            updateStudyPrefs((prev) => ({
              ...prev,
              audioFirst: !prev.audioFirst,
            }))
          }
          onCyclePlaybackRate={handleCyclePlaybackRate}
          onToggleCommute={handleToggleCommute}
        />

        {/* Whisper-thin GPU session progress hairline (zero clutter while TopBar stays hidden) */}
        {activeTab === 'study' && sessionQueue.length > 0 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[2.5px] bg-line/40"
          >
            <div
              className="h-full w-full origin-left bg-accent/80 transition-transform duration-200 ease-out"
              style={{
                transform: `scaleX(${Math.min(1, Math.max(0, (safeIndex + 1) / sessionQueue.length))})`,
              }}
            />
          </div>
        ) : null}

        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 pb-5 pt-8 sm:px-6 sm:pb-8 sm:pt-10">
          <AnimatePresence>
            {statusNotice ? (
              <motion.div
                key="status-notice"
                role="status"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  y: -6,
                  transition: { duration: 0.12, ease: 'easeIn' },
                }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="mb-4 flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-ink shadow-sm"
              >
                <span>{statusNotice}</span>
                <button
                  type="button"
                  onClick={() => setStatusNotice(null)}
                  className="ml-3 cursor-pointer rounded-md px-2 py-1 font-mono text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-alt"
                >
                  Đóng
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {activeTab === 'study' &&
          (backlogStatus.isBacklog || fsrsSettings.backlogRescueActive) ? (
            <div className="mb-4">
              <BacklogTriageBanner
                overdueCount={backlogStatus.overdueCount}
                backlogRescueActive={fsrsSettings.backlogRescueActive}
                backlogDailyLimit={fsrsSettings.backlogDailyLimit}
                onToggleBacklogRescue={handleToggleBacklogRescue}
                onStartBacklogRescue={handleStartBacklogRescue}
              />
            </div>
          ) : null}

          {activeTab === 'study' && fluencySprint.active ? (
            <FluencySprintBar
              secondsRemaining={fluencySprint.secondsLeft}
              fastRecallCount={fluencySprint.fastCount}
              reviewedCount={fluencySprint.reviewedCount}
              totalCards={fluencySprint.totalCount}
              onStop={() => {
                setFluencySprint((prev) => ({ ...prev, active: false }));
                setStatusNotice(
                  `Đã dừng Fluency Sprint (${fluencySprint.fastCount}/${fluencySprint.reviewedCount} từ phản xạ < 2 giây).`,
                );
              }}
            />
          ) : null}

          {activeTab === 'study' && commuteState.active ? (
            <div
              data-testid="commute-mode-bar"
              className="animate-soft-reveal mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-2.5 text-xs shadow-sm"
            >
              <span className="font-mono font-medium text-ink tabular-nums">
                {commuteState.phase === 'countdown'
                  ? `Rảnh tay · Đọc đáp án sau ${commuteState.countdownSeconds}s`
                  : commuteState.phase === 'answer'
                    ? 'Rảnh tay · Đang đọc nghĩa & ví dụ...'
                    : 'Rảnh tay · Đã tạm dừng'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {commuteState.phase === 'paused' ? (
                  <button
                    type="button"
                    onClick={() => commuteControllerRef.current?.resume()}
                    className="h-8 cursor-pointer rounded-lg border border-accent bg-accent px-3 font-medium text-accent-ink transition-opacity duration-150 hover:opacity-95"
                  >
                    Tiếp tục
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => commuteControllerRef.current?.pause()}
                    className="h-8 cursor-pointer rounded-lg border border-border-ui bg-bg px-3 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                  >
                    Tạm dừng
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const cur = commuteLatestRef.current;
                    const len = cur.sessionQueue.length;
                    if (len <= 0) {
                      return;
                    }
                    const prevIndex = (cur.currentIndex - 1 + len) % len;
                    cur.currentIndex = prevIndex;
                    cur.activeCard = cur.sessionQueue[prevIndex];
                    setCurrentIndex(prevIndex);
                    commuteControllerRef.current?.restartCycle();
                  }}
                  className="h-8 cursor-pointer rounded-lg border border-border-ui bg-bg px-3 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                >
                  Thẻ trước
                </button>
                <button
                  type="button"
                  onClick={() => commuteControllerRef.current?.next()}
                  className="h-8 cursor-pointer rounded-lg border border-border-ui bg-bg px-3 font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                >
                  Thẻ tiếp
                </button>
                <button
                  type="button"
                  onClick={() => commuteControllerRef.current?.stop()}
                  className="h-8 cursor-pointer rounded-lg border border-border-ui bg-bg px-3 font-medium text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-alt hover:text-ink"
                >
                  Dừng
                </button>
              </div>
            </div>
          ) : null}

          {activeTab === 'writing' ? (
            <div key="tab-writing" className="animate-soft-reveal w-full">
              <WritingStudio
                learnedCards={learnedReviewPool}
                allVocab={allVocab}
                onSpeakText={handleSpeakText}
                onReinforceWords={handleReinforceWritingWords}
              />
            </div>
          ) : activeTab === 'dashboard' ? (
            <div key="tab-dashboard" className="animate-soft-reveal w-full">
              <GoldenTimeDashboard
                srsMap={srsMap}
                now={now}
                gmailConfig={gmailConfig}
                isSyncing={isSyncing}
                fsrsMap={fsrsMap}
                fsrsSettings={fsrsSettings}
                allVocab={allVocab}
                reviewLogs={reviewLogs}
                tier2Open={Boolean(studyPrefs.tier2Open)}
                dailyMicroFloorTarget={studyPrefs.dailyMicroFloorTarget ?? 5}
                bedtimeReminderEnabled={Boolean(
                  studyPrefs.bedtimeReminderEnabled,
                )}
                bedtimeReminderTime={studyPrefs.bedtimeReminderTime ?? '22:00'}
                deckGoal={studyPrefs.deckGoal}
                fluencyEligibleCount={fluencyQueue.length}
                contrastPairCount={contrastPairs.length}
                leechCount={leechCards.length}
                onStartGoldenReview={handleStartGoldenReview}
                onStartDailySession={handleStartDailySession}
                onStartFreePractice={handleStartFreePractice}
                onTriggerDemoFastForward={handleTriggerDemoFastForward}
                onOpenGmailModal={() => setIsGmailModalOpen(true)}
                onQuickSyncNow={() => {
                  void handlePushToCloud(gmailConfig).catch((err) => {
                    setStatusNotice(
                      err instanceof Error
                        ? err.message
                        : 'Đồng bộ Gmail thất bại.',
                    );
                  });
                }}
                onOpenDataSovereignty={() => setIsDataModalOpen(true)}
                onOpenLiteReader={() => setIsLiteReaderOpen(true)}
                onOpenAiPractice={() => setIsAiPracticeOpen(true)}
                onOpenReviewGames={() => setIsReviewGamesOpen(true)}
                onOpenFsrsSettings={() => setIsFsrsModalOpen(true)}
                onToggleBacklogRescue={handleToggleBacklogRescue}
                onStartBacklogRescue={handleStartBacklogRescue}
                onChangeDeckGoal={handleChangeDeckGoal}
                onStartFluencySprint={handleStartFluencySprint}
                onStartContrastDrill={handleStartContrastDrill}
                onOpenLeechClinic={() => setIsLeechModalOpen(true)}
                onToggleTier2={() =>
                  updateStudyPrefs((prev) => ({
                    ...prev,
                    tier2Open: !prev.tier2Open,
                  }))
                }
                onChangeMicroFloorTarget={(target) =>
                  updateStudyPrefs((prev) => ({
                    ...prev,
                    dailyMicroFloorTarget: Math.min(10, Math.max(5, target)),
                  }))
                }
                onToggleBedtimeReminder={(enabled) =>
                  updateStudyPrefs((prev) => ({
                    ...prev,
                    bedtimeReminderEnabled: enabled,
                  }))
                }
                onChangeBedtimeReminderTime={(time) =>
                  updateStudyPrefs((prev) => ({
                    ...prev,
                    bedtimeReminderTime: time,
                  }))
                }
                onQuickAddWord={handleQuickAddWord}
                onBulkAddTag={handleBulkAddTag}
                onBulkSuspend={handleBulkSuspend}
                onBulkResetFsrs={handleBulkResetFsrs}
              />
            </div>
          ) : activeCard ? (
            <div key="tab-study" className="animate-soft-reveal w-full">
              <FlashcardDeck
                cards={sessionQueue}
                currentIndex={safeIndex}
                isFlipped={isFlipped}
                settings={settings}
                ratingMode={fsrsSettings.ratingMode}
                studyPrefs={studyPrefs}
                fsrsMap={fsrsMap}
                contextPool={contextPool}
                onSaveStage4Sentence={handleSaveStage4Sentence}
                onFlip={handleFlipCard}
                onSwipeResult={handleSwipeResult}
                onRateFsrs={handleRateFsrs}
                onSpeakText={handleSpeakText}
                onToggleAccent={() =>
                  updateSettings({
                    accent: settings.accent === 'en-US' ? 'en-GB' : 'en-US',
                  })
                }
                onToggleAutoSpeak={() =>
                  updateSettings({ autoSpeak: !settings.autoSpeak })
                }
              />
            </div>
          ) : (
            <section className="animate-soft-reveal surface-card rounded-2xl border border-line bg-surface p-7 text-center sm:p-8">
              <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-ink shadow-sm">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <motion.path
                    d="M5 13l4 4L19 7"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>
              </div>
              <p className="text-base font-semibold text-ink">
                Bạn đã hoàn thành phiên học hiện tại!
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                Củng cố ngay các từ vừa học bằng Mini-Game tương tác hoặc xem
                lịch Thời điểm vàng trong Sổ tay.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                {learnedReviewPool.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setIsReviewGamesOpen(true)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-accent bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-95"
                  >
                    <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                    <span>Ôn ngay bằng Mini-Game</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border px-5 py-2.5 text-xs font-medium transition-colors duration-150 ${
                    learnedReviewPool.length > 0
                      ? 'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt'
                      : 'border-accent bg-accent text-accent-ink hover:opacity-95'
                  }`}
                >
                  Mở Sổ tay & Thời điểm vàng
                </button>
                <button
                  type="button"
                  onClick={handleStartFreePractice}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-bg px-5 py-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                >
                  Luyện tập tự do
                </button>
              </div>
            </section>
          )}
        </main>

        {/* Subtle Active Character Speaker Indicator */}
        <AnimatePresence>
          {activeSpeaker ? (
            <motion.div
              key={`${activeSpeaker.character.id}-${activeSpeaker.engine}`}
              data-testid="active-speaker-pill"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{
                opacity: 0,
                y: 8,
                transition: { duration: 0.14, ease: 'easeIn' },
              }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none fixed bottom-4 right-4 z-30 inline-flex items-center gap-2 rounded-full border border-line bg-surface/95 px-3 py-1.5 text-[11px] text-ink shadow-md backdrop-blur-sm"
            >
              {activeSpeaker.engine === 'kokoro' ? (
                <Sparkles
                  className={`h-3.5 w-3.5 text-accent ${activeSpeaker.speaking ? 'animate-pulse' : ''}`}
                  aria-hidden="true"
                />
              ) : (
                <Volume2
                  className={`h-3.5 w-3.5 text-accent ${activeSpeaker.speaking ? 'animate-speak-wave' : ''}`}
                  aria-hidden="true"
                />
              )}
              <span className="font-semibold">
                {activeSpeaker.character.name}
              </span>
              <span className="text-muted">
                · {activeSpeaker.character.regionLabelVi}
              </span>
              {activeSpeaker.engine === 'kokoro' ? (
                <span className="rounded-full bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                  AI Phim
                </span>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>

        <GmailSyncModal
          isOpen={isGmailModalOpen}
          config={gmailConfig}
          isSyncing={isSyncing}
          dueCount={goldenSummary.dueCardIds.length}
          learnedCount={goldenSummary.learnedCount}
          onClose={() => setIsGmailModalOpen(false)}
          onSaveConfig={handleSaveGmailConfig}
          onPushNow={handlePushToCloud}
          onPullNow={handlePullFromCloud}
          onSendTestEmail={handleSendTestEmail}
        />

        <FsrsSettingsModal
          isOpen={isFsrsModalOpen}
          settings={fsrsSettings}
          onClose={() => setIsFsrsModalOpen(false)}
          onUpdateSettings={updateFsrsSettings}
        />

        <LeechClinicModal
          isOpen={isLeechModalOpen}
          leechCards={leechCards}
          allVocab={allVocab}
          fsrsMap={fsrsMap}
          studyPrefs={studyPrefs}
          onClose={() => setIsLeechModalOpen(false)}
          onSplitCard={handleSplitLeechCard}
          onSetStageOverride={handleSetStageOverride}
          onSaveMnemonicNote={handleSaveMnemonicNote}
        />

        <DataSovereigntyModal
          isOpen={isDataModalOpen}
          totalCards={allVocab.length}
          learnedCount={goldenSummary.learnedCount}
          pendingOutboxCount={pendingOutboxCount}
          onClose={() => setIsDataModalOpen(false)}
          onExportJson={handleExportBackup}
          onExportCsv={handleExportCsv}
          onExportMarkdown={handleExportMarkdown}
          onImportFile={handleImportSovereignFile}
        />

        <LiteReader
          isOpen={isLiteReaderOpen}
          allVocab={allVocab}
          fsrsMap={fsrsMap}
          recognitionLexicon={recognitionLexicon}
          onClose={() => setIsLiteReaderOpen(false)}
          onSaveMinedWord={handleSaveMinedWord}
        />

        <AiPracticeModal
          isOpen={isAiPracticeOpen}
          targetWords={aiTargetWords}
          contextPool={contextPool}
          onClose={() => setIsAiPracticeOpen(false)}
        />

        <ReviewGamesModal
          isOpen={isReviewGamesOpen}
          learnedCards={learnedReviewPool}
          dueCards={dueReviewPool}
          allVocab={allVocab}
          onClose={() => setIsReviewGamesOpen(false)}
          onSpeakText={handleSpeakText}
          onRecordResult={handleRecordGameResult}
        />

        {isNoteModalOpen && activeCard ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Ghi chú cho từ ${activeCard.word}`}
            className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 backdrop-blur-sm"
            onClick={() => setIsNoteModalOpen(false)}
          >
            <div
              data-testid="quick-note-modal"
              onClick={(e) => e.stopPropagation()}
              className="animate-modal-panel surface-card w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-ink sm:p-6"
            >
              <h2 className="text-sm font-semibold text-ink">
                Ghi chú nhanh ·{' '}
                <span className="font-mono">{activeCard.word}</span>
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {activeCard.meaning_vi}
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveMnemonicNote(activeCard.id, noteDraft.trim());
                  setIsNoteModalOpen(false);
                }}
                className="mt-3 space-y-3"
              >
                <textarea
                  aria-label="Nội dung ghi chú thẻ"
                  rows={3}
                  autoFocus
                  placeholder="Nhập mẹo nhớ, ngữ cảnh hoặc lưu ý cá nhân..."
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  className="w-full rounded-xl border border-border-ui bg-bg p-3 text-xs text-ink placeholder:text-muted transition-colors focus:border-accent"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsNoteModalOpen(false)}
                    className="inline-flex h-9 cursor-pointer items-center rounded-xl border border-border-ui bg-bg px-3.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                  >
                    Hủy (Esc)
                  </button>
                  <button
                    type="submit"
                    className="inline-flex h-9 cursor-pointer items-center rounded-xl border border-accent bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-95"
                  >
                    Lưu ghi chú
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : null}

        {activeTab === 'study' && activeCard ? <ShortcutFooter /> : null}
      </div>
    </MotionConfig>
  );
}
