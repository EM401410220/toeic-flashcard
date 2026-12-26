import type {
  AudioCacheEntry,
  PlaybackRate,
  VoiceAccent,
} from '../../types/vocab';
import { speakWord } from '../../utils/tts';
import {
  loadAllAudioCacheFromDb,
  persistAudioCacheToDb,
} from '../db/flashcardDb';

export const PLAYBACK_RATES: readonly PlaybackRate[] = [0.75, 1, 1.25] as const;

const memoryAudioCache = new Map<string, AudioCacheEntry>();
const inflightCloudFetches = new Map<string, Promise<string | null>>();

export function clearMemoryAudioCacheForTests(): void {
  memoryAudioCache.clear();
  inflightCloudFetches.clear();
}

export function hashAudioKey(
  text: string,
  accent: VoiceAccent,
  rate: number = 1,
): string {
  const normalized = `${accent}|${rate.toFixed(2)}|${text.trim().toLowerCase()}`;
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `aud_${(hash >>> 0).toString(36)}_${normalized.length}`;
}

export async function hydrateAudioCache(): Promise<number> {
  const entries = await loadAllAudioCacheFromDb();
  for (const entry of entries) {
    memoryAudioCache.set(entry.hash, entry);
  }
  return entries.length;
}

export interface PlayAudioOptions {
  cloudTtsResolver?: (
    text: string,
    accent: VoiceAccent,
    rate: number,
  ) => Promise<string | null>;
}

export function playCardAudio(
  text: string,
  accent: VoiceAccent,
  rate: PlaybackRate | number = 1,
  options?: PlayAudioOptions,
): boolean {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }

  const key = hashAudioKey(trimmed, accent, rate);
  const cached = memoryAudioCache.get(key);

  if (cached?.audioUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(cached.audioUrl);
      audio.playbackRate = rate;
      const playPromise = audio.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          speakWord(trimmed, accent, rate);
        });
      }
      return true;
    } catch {
      return speakWord(trimmed, accent, rate);
    }
  }

  // Synchronous-first TTS call on cache miss (never await IndexedDB before speaking)
  const spoken = speakWord(trimmed, accent, rate);

  if (!cached && options?.cloudTtsResolver && !inflightCloudFetches.has(key)) {
    const fetchTask = options
      .cloudTtsResolver(trimmed, accent, rate)
      .then((audioUrl) => {
        if (audioUrl) {
          const entry: AudioCacheEntry = {
            hash: key,
            text: trimmed,
            accent,
            rate,
            audioUrl,
            updatedAt: Date.now(),
          };
          memoryAudioCache.set(key, entry);
          void persistAudioCacheToDb(entry);
        }
        return audioUrl;
      })
      .catch(() => null)
      .finally(() => {
        inflightCloudFetches.delete(key);
      });
    inflightCloudFetches.set(key, fetchTask);
  }

  return spoken;
}

export type CommutePhase = 'idle' | 'countdown' | 'answer' | 'paused';

export interface CommuteState {
  active: boolean;
  phase: CommutePhase;
  countdownSeconds: number;
}

export interface CommuteControllerOptions {
  countdownSeconds?: number;
  answerDurationMs?: number;
  onStateChange: (state: CommuteState) => void;
  onSpeakQuestion: () => void;
  onRevealAndSpeakAnswer: () => void;
  onNextCard: () => void;
}

export interface CommuteController {
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  next: () => void;
}

export function createCommuteController(
  options: CommuteControllerOptions,
): CommuteController {
  const initialCountdown = Math.max(1, options.countdownSeconds ?? 4);
  const answerDurationMs = Math.max(400, options.answerDurationMs ?? 2500);

  let active = false;
  let phase: CommutePhase = 'idle';
  let remainingSeconds = initialCountdown;
  let phaseBeforePause: CommutePhase = 'countdown';
  let intervalId: number | null = null;
  let timeoutId: number | null = null;

  const clearTimers = () => {
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
      timeoutId = null;
    }
  };

  const emit = () => {
    options.onStateChange({
      active,
      phase,
      countdownSeconds: remainingSeconds,
    });
  };

  const enterAnswerPhase = () => {
    clearTimers();
    if (!active) {
      return;
    }
    phase = 'answer';
    remainingSeconds = 0;
    emit();
    options.onRevealAndSpeakAnswer();

    timeoutId = window.setTimeout(() => {
      if (!active || phase !== 'answer') {
        return;
      }
      options.onNextCard();
      beginQuestionCycle();
    }, answerDurationMs);
  };

  const startCountdownTimer = () => {
    clearTimers();
    intervalId = window.setInterval(() => {
      if (!active || phase !== 'countdown') {
        return;
      }
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        enterAnswerPhase();
      } else {
        emit();
      }
    }, 1000);
  };

  const beginQuestionCycle = () => {
    clearTimers();
    if (!active) {
      return;
    }
    remainingSeconds = initialCountdown;
    phase = 'countdown';
    options.onSpeakQuestion();
    emit();
    startCountdownTimer();
  };

  return {
    start() {
      active = true;
      beginQuestionCycle();
    },
    pause() {
      if (!active || phase === 'paused' || phase === 'idle') {
        return;
      }
      phaseBeforePause = phase;
      phase = 'paused';
      clearTimers();
      emit();
    },
    resume() {
      if (!active || phase !== 'paused') {
        return;
      }
      phase = phaseBeforePause;
      emit();
      if (phase === 'countdown') {
        startCountdownTimer();
      } else if (phase === 'answer') {
        timeoutId = window.setTimeout(() => {
          if (!active || phase !== 'answer') {
            return;
          }
          options.onNextCard();
          beginQuestionCycle();
        }, answerDurationMs);
      }
    },
    stop() {
      active = false;
      phase = 'idle';
      remainingSeconds = initialCountdown;
      clearTimers();
      emit();
    },
    next() {
      if (!active) {
        return;
      }
      options.onNextCard();
      beginQuestionCycle();
    },
  };
}

export interface MediaSessionHandlers {
  onPlay?: () => void;
  onPause?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
}

export function setupMediaSession(handlers: MediaSessionHandlers): () => void {
  if (
    typeof navigator === 'undefined' ||
    !('mediaSession' in navigator) ||
    !navigator.mediaSession
  ) {
    return () => {};
  }

  const session = navigator.mediaSession;
  const actions: Array<
    readonly [MediaSessionAction, (() => void) | undefined]
  > = [
    ['play', handlers.onPlay],
    ['pause', handlers.onPause],
    ['nexttrack', handlers.onNext],
    ['previoustrack', handlers.onPrev],
  ];

  for (const [action, fn] of actions) {
    if (!fn) {
      continue;
    }
    try {
      session.setActionHandler(action, fn);
    } catch {
      // Ignore unsupported MediaSession actions
    }
  }

  return () => {
    for (const [action, fn] of actions) {
      if (!fn) {
        continue;
      }
      try {
        session.setActionHandler(action, null);
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}
