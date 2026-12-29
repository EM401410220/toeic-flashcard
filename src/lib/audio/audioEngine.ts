import type {
  AudioCacheEntry,
  PlaybackRate,
  VoiceAccent,
} from '../../types/vocab';
import {
  hasVoiceForLang,
  isSpeechSpeaking,
  speakWord,
  stopSpeech,
} from '../../utils/tts';
import {
  loadAllAudioCacheFromDb,
  persistAudioCacheToDb,
} from '../db/flashcardDb';

export const PLAYBACK_RATES: readonly PlaybackRate[] = [0.75, 1, 1.25] as const;

const memoryAudioCache = new Map<string, AudioCacheEntry>();
const inflightCloudFetches = new Map<string, Promise<string | null>>();
let activeAudioEl: HTMLAudioElement | null = null;
let sequenceGeneration = 0;

export function clearMemoryAudioCacheForTests(): void {
  memoryAudioCache.clear();
  inflightCloudFetches.clear();
  stopCardAudio();
}

export function stopCardAudio(): void {
  sequenceGeneration += 1;
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore media pause errors
    }
    activeAudioEl = null;
  }
  stopSpeech();
}

export function isCardAudioPlaying(): boolean {
  if (activeAudioEl && !activeAudioEl.paused && !activeAudioEl.ended) {
    return true;
  }
  return isSpeechSpeaking();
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
  onEnd?: () => void;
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

  // Cancel any prior HTMLAudioElement before starting new playback
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
    } catch {
      // Ignore media pause errors
    }
    activeAudioEl = null;
  }

  const key = hashAudioKey(trimmed, accent, rate);
  const cached = memoryAudioCache.get(key);

  if (cached?.audioUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(cached.audioUrl);
      audio.playbackRate = rate;
      activeAudioEl = audio;
      const onFinish = () => {
        if (activeAudioEl === audio) {
          activeAudioEl = null;
        }
        options?.onEnd?.();
      };
      audio.onended = onFinish;
      audio.onerror = onFinish;
      const playPromise = audio.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (activeAudioEl === audio) {
            activeAudioEl = null;
          }
          speakWord(trimmed, accent, rate, { onEnd: options?.onEnd });
        });
      }
      return true;
    } catch {
      activeAudioEl = null;
      return speakWord(trimmed, accent, rate, { onEnd: options?.onEnd });
    }
  }

  // Synchronous-first TTS call on cache miss (never await IndexedDB before speaking)
  const spoken = speakWord(trimmed, accent, rate, { onEnd: options?.onEnd });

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

/**
 * Reads Vietnamese meaning (only when a Vietnamese system voice is available)
 * followed seamlessly by the English example sentence.
 */
export function playCommuteAnswerAudio(
  meaningVi: string,
  exampleEn: string,
  accent: VoiceAccent,
  rate: PlaybackRate | number = 1,
  onAllFinished?: () => void,
): boolean {
  const gen = ++sequenceGeneration;
  const trimmedVi = meaningVi.trim();
  const trimmedEn = exampleEn.trim();

  const playExample = () => {
    if (gen !== sequenceGeneration) {
      return false;
    }
    if (!trimmedEn) {
      onAllFinished?.();
      return false;
    }
    return playCardAudio(trimmedEn, accent, rate, {
      onEnd: () => {
        if (gen === sequenceGeneration) {
          onAllFinished?.();
        }
      },
    });
  };

  if (trimmedVi && hasVoiceForLang('vi')) {
    const started = speakWord(trimmedVi, accent, rate, {
      langOverride: 'vi-VN',
      onEnd: () => {
        if (gen !== sequenceGeneration) {
          return;
        }
        playExample();
      },
    });
    if (started) {
      return true;
    }
  }

  return playExample();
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
  maxAnswerWaitMs?: number;
  postSpeechDelayMs?: number;
  onStateChange: (state: CommuteState) => void;
  onSpeakQuestion: () => void;
  onRevealAndSpeakAnswer: (onSpeechDone: () => void) => void;
  onNextCard: () => void;
  onStopAudio?: () => void;
  isSpeaking?: () => boolean;
}

export interface CommuteController {
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  next: () => void;
  restartCycle: () => void;
}

export function createCommuteController(
  options: CommuteControllerOptions,
): CommuteController {
  const initialCountdown = Math.max(1, options.countdownSeconds ?? 4);
  const answerDurationMs = Math.max(400, options.answerDurationMs ?? 3000);
  const maxAnswerWaitMs = Math.max(
    answerDurationMs,
    options.maxAnswerWaitMs ?? 15000,
  );
  const postSpeechDelayMs = Math.max(200, options.postSpeechDelayMs ?? 900);

  let active = false;
  let phase: CommutePhase = 'idle';
  let remainingSeconds = initialCountdown;
  let phaseBeforePause: CommutePhase = 'countdown';
  let intervalId: number | null = null;
  let timeoutId: number | null = null;
  let answerEpoch = 0;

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

  const advanceToNextCard = (expectedEpoch: number) => {
    if (!active || phase !== 'answer' || expectedEpoch !== answerEpoch) {
      return;
    }
    clearTimers();
    options.onNextCard();
    beginQuestionCycle();
  };

  const scheduleAnswerAdvanceCheck = (
    expectedEpoch: number,
    startedAt: number,
  ) => {
    clearTimers();
    const check = () => {
      if (!active || phase !== 'answer' || expectedEpoch !== answerEpoch) {
        return;
      }
      const elapsed = Date.now() - startedAt;
      const stillSpeaking = Boolean(options.isSpeaking?.());
      if (!stillSpeaking || elapsed >= maxAnswerWaitMs) {
        advanceToNextCard(expectedEpoch);
        return;
      }
      // Speech is still playing — poll gently instead of cutting voice off mid-sentence
      timeoutId = window.setTimeout(check, 400);
    };
    timeoutId = window.setTimeout(check, answerDurationMs);
  };

  const enterAnswerPhase = () => {
    clearTimers();
    if (!active) {
      return;
    }
    answerEpoch += 1;
    const myEpoch = answerEpoch;
    const startedAt = Date.now();
    phase = 'answer';
    remainingSeconds = 0;
    emit();

    const onSpeechDone = () => {
      if (!active || phase !== 'answer' || myEpoch !== answerEpoch) {
        return;
      }
      clearTimers();
      timeoutId = window.setTimeout(() => {
        advanceToNextCard(myEpoch);
      }, postSpeechDelayMs);
    };

    options.onRevealAndSpeakAnswer(onSpeechDone);
    scheduleAnswerAdvanceCheck(myEpoch, startedAt);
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
    answerEpoch += 1;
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
      answerEpoch += 1;
      phaseBeforePause = phase;
      phase = 'paused';
      clearTimers();
      options.onStopAudio?.();
      emit();
    },
    resume() {
      if (!active || phase !== 'paused') {
        return;
      }
      if (phaseBeforePause === 'countdown') {
        phase = 'countdown';
        emit();
        startCountdownTimer();
      } else if (phaseBeforePause === 'answer') {
        enterAnswerPhase();
      }
    },
    stop() {
      answerEpoch += 1;
      active = false;
      phase = 'idle';
      remainingSeconds = initialCountdown;
      clearTimers();
      options.onStopAudio?.();
      emit();
    },
    next() {
      if (!active) {
        return;
      }
      options.onStopAudio?.();
      options.onNextCard();
      beginQuestionCycle();
    },
    restartCycle() {
      if (!active || phase === 'paused') {
        return;
      }
      options.onStopAudio?.();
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
