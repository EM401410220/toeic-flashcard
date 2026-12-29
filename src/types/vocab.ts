export type ToeicLevel = 450 | 600 | 750 | 900;

export const TOEIC_LEVELS: readonly ToeicLevel[] = [
  450, 600, 750, 900,
] as const;

export const TOEIC_TOPICS = [
  'Contracts & Legal',
  'Marketing & Sales',
  'Office & Administration',
  'Human Resources & Recruitment',
  'Finance, Banking & Accounting',
  'Business Meetings & Negotiations',
  'Corporate Travel & Hospitality',
  'Logistics, Shipping & Supply Chain',
  'Manufacturing & Operations',
  'Technology & IT Workplace',
  'Customer Service & Retail',
  'Real Estate & Facilities',
] as const;

export type ToeicTopic = (typeof TOEIC_TOPICS)[number];

export type VocabTier = 'recognition' | 'core' | 'extended_900';

export type VocabEntryType = 'word' | 'collocation' | 'phrasal_verb' | 'idiom';

export interface VocabItem {
  id: string;
  word: string;
  ipa: string;
  pos: string;
  meaning_en?: string;
  meaning_vi: string;
  topic: string;
  level: ToeicLevel;
  collocations: string[];
  example_en: string;
  example_vi: string;
  visual_query: string;
  image_path: string;
  image_fallback_text: string;
  source: string;
  tier?: VocabTier;
  entry_type?: VocabEntryType;
  word_forms?: string[];
  synonyms?: string[];
  confusing_pairs?: string[];
  register_note?: string;
}

export interface RecognitionLexiconItem {
  id: string;
  word: string;
  ipa: string;
  pos: string;
  meaning_en?: string;
  meaning_vi: string;
  tier: 'recognition';
  domain: string;
  core_ref_id?: string;
}

export type MemoryLevel = 1 | 2 | 3 | 4 | 5;
export type SrsRating = 1 | 2 | 3 | 4;

export interface SrsCardState {
  cardId: string;
  level: MemoryLevel;
  nextReview: number;
  lastReviewedAt: number | null;
  lapses: number;
}

export type VoiceAccent = 'en-US' | 'en-GB';
export type StudyMode = 'due' | 'shuffle';
export type ThemeMode = 'light' | 'dark';
export type AppTab = 'study' | 'dashboard' | 'writing';

export type WritingDifficulty = 'basic' | 'intermediate' | 'advanced';

export type WritingIssueCategory =
  'grammar' | 'vocabulary' | 'spelling' | 'structure' | 'style';

export type WritingIssueSeverity = 'error' | 'warning' | 'tip';

export interface WritingIssue {
  id: string;
  category: WritingIssueCategory;
  severity: WritingIssueSeverity;
  excerpt: string;
  suggestion: string;
  explanationVi: string;
  offset?: number;
  length?: number;
  autoFix?: string;
  source: 'local' | 'languagetool' | 'gemini';
}

export interface WritingRubricScores {
  vocabulary: number; // max 35
  grammar: number; // max 30
  structure: number; // max 20
  style: number; // max 15
}

export interface WritingWordUsage {
  card: VocabItem;
  used: boolean;
  matchedCollocation: string | null;
  nearMissWord: string | null;
  confusedWith: string | null;
}

export interface WritingEvaluation {
  score: number; // 0..100
  toeicEstimate: number; // 0..200
  band: 'A' | 'B' | 'C' | 'D';
  wordCount: number;
  rubric: WritingRubricScores;
  wordUsage: WritingWordUsage[];
  issues: WritingIssue[];
  suggestedRevision: string;
  overallFeedbackVi: string;
  engineUsed: 'local' | 'languagetool' | 'gemini';
}

export interface WritingPrompt {
  id: string;
  difficulty: WritingDifficulty;
  topic: string;
  titleVi: string;
  instructionVi: string;
  minWords: number;
  maxWords: number;
  targetCards: VocabItem[];
  usedFallbackPool: boolean;
}

export interface WritingHistoryEntry {
  id: string;
  createdAt: number;
  difficulty: WritingDifficulty;
  topic: string;
  score: number;
  band: 'A' | 'B' | 'C' | 'D';
  wordCount: number;
  targetWords: string[];
  usedWords: string[];
  textSnippet: string;
}

export interface AppSettings {
  theme: ThemeMode;
  accent: VoiceAccent;
  autoSpeak: boolean;
  showImage: boolean;
}

export type RatingMode = '2-button' | '4-button';
export type FsrsRatingValue = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy
export type FsrsCardStateKind = 0 | 1 | 2 | 3; // 0=New, 1=Learning, 2=Review, 3=Relearning
export type DeckGoal = 'receptive' | 'productive';
export type ActiveStage = 1 | 2 | 3 | 4;
export type PlaybackRate = 0.75 | 1 | 1.25;

export interface StudyPreferences {
  deckGoal: DeckGoal;
  stageOverrides: Record<string, ActiveStage>;
  customNotes: Record<string, string>;
  tier2Open?: boolean;
  dailyMicroFloorTarget?: number;
  bedtimeReminderEnabled?: boolean;
  bedtimeReminderTime?: string;
  lastBedtimeNotifiedDate?: string | null;
  audioFirst?: boolean;
  playbackRate?: PlaybackRate;
}

export interface NoteRecord {
  cardId: string;
  note: string;
  sentence?: string;
  updatedAt: number;
}

export interface AudioCacheEntry {
  hash: string;
  text: string;
  accent: VoiceAccent;
  rate: number;
  audioUrl?: string;
  updatedAt: number;
}

export interface SyncOutboxItem {
  id: string;
  action: 'push';
  config: GmailSyncConfig;
  payload: BackupPayload;
  createdAt: number;
  attempts: number;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export type ContextPool = Record<string, string[]>;

export interface FsrsCardRecord {
  cardId: string;
  due: number; // epoch ms
  stability: number; // days (S)
  difficulty: number; // [1..10] (D)
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: FsrsCardStateKind;
  lastReview: number | null; // epoch ms
  isLeech?: boolean;
  suspended?: boolean;
  tags?: string[];
  note?: string;
  siblingGroupId?: string;
}

export interface ReviewLogEntry {
  id: string;
  card_id: string;
  rating: FsrsRatingValue;
  review_time: number; // epoch ms
  response_latency_ms: number | null; // null if > 30,000ms
  elapsed_days: number;
  scheduled_days: number;
  state_before: FsrsCardStateKind;
  stability_after: number;
  difficulty_after: number;
}

export interface FsrsSettings {
  ratingMode: RatingMode;
  desiredRetention: number; // [0.70, 0.95], default 0.90
  enableFuzz: boolean; // default true
  easyDays: number[]; // JS weekday 0(Sun)..6(Sat)
  dailyNewCardLimit: number; // default 20
  backlogRescueActive: boolean; // default false
  backlogDailyLimit: number; // 60..80, default 70
  targetExamDate: string | null; // ISO YYYY-MM-DD or null
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  srs: Record<string, SrsCardState>;
  sentences: Record<string, string>;
  settings: AppSettings;
  customVocab?: VocabItem[];
  fsrs?: Record<string, FsrsCardRecord>;
  reviewLogs?: ReviewLogEntry[];
  fsrsSettings?: FsrsSettings;
}

export interface GmailSyncConfig {
  email: string;
  webappUrl: string;
  syncPasscode: string;
  autoSync: boolean;
  reminderEnabled: boolean;
  reminderTime: string;
  timezone: string;
  browserNotifyEnabled: boolean;
  lastSyncedAt: number | null;
  lastLocalNotifiedDate: string | null;
}
