import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearMemoryAudioCacheForTests,
  createCommuteController,
  hashAudioKey,
  hydrateAudioCache,
  playCardAudio,
  setupMediaSession,
  subscribeActiveSpeaker,
} from './audioEngine';
import { resetFlashcardDbForTests } from '../db/flashcardDb';

describe('audioEngine (Sync-First Audio Cache & Commute Mode)', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    clearMemoryAudioCacheForTests();
    await resetFlashcardDbForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'speechSynthesis');
    Reflect.deleteProperty(window, 'SpeechSynthesisUtterance');
  });

  it('produces deterministic hashes per (text, accent, rate)', () => {
    const k1 = hashAudioKey('Reimburse', 'en-US', 1);
    const k2 = hashAudioKey('reimburse', 'en-US', 1);
    const k3 = hashAudioKey('reimburse', 'en-GB', 1);
    const k4 = hashAudioKey('reimburse', 'en-US', 1.25);

    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1).not.toBe(k4);
  });

  it('calls speechSynthesis synchronously on cache miss without awaiting IndexedDB', () => {
    const cancel = vi.fn();
    const speak = vi.fn();
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: FakeUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel, speak, getVoices: () => [] },
    });

    const ok = playCardAudio('reimburse', 'en-US', 0.75);
    expect(ok).toBe(true);
    // Must be called synchronously in the exact same tick!
    expect(speak).toHaveBeenCalledTimes(1);
    const uttered = speak.mock.calls[0]?.[0] as FakeUtterance;
    expect(uttered.rate).toBe(0.75);
  });

  it('caches optional Cloud TTS URLs without duplicate network calls', async () => {
    const cancel = vi.fn();
    const speak = vi.fn();
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: FakeUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel, speak, getVoices: () => [] },
    });

    const resolver = vi
      .fn()
      .mockResolvedValue('https://cdn.example.com/reimburse.mp3');

    playCardAudio('reimburse', 'en-US', 1, { cloudTtsResolver: resolver });
    playCardAudio('reimburse', 'en-US', 1, { cloudTtsResolver: resolver });

    await vi.runAllTimersAsync();
    expect(resolver).toHaveBeenCalledTimes(1);

    // Clear in-memory cache and re-hydrate from Dexie -> still cached, no extra fetch
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    clearMemoryAudioCacheForTests();
    await hydrateAudioCache();
    playCardAudio('reimburse', 'en-US', 1, { cloudTtsResolver: resolver });
    await vi.runAllTimersAsync();
    expect(resolver).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it('runs Commute Mode state machine (question -> 4s countdown -> answer -> next) with pause/resume/stop', () => {
    const events: string[] = [];
    const states: Array<{ phase: string; countdown: number }> = [];

    const controller = createCommuteController({
      countdownSeconds: 4,
      answerDurationMs: 1500,
      onStateChange: (s) =>
        states.push({ phase: s.phase, countdown: s.countdownSeconds }),
      onSpeakQuestion: () => events.push('speakQ'),
      onRevealAndSpeakAnswer: () => events.push('speakA'),
      onNextCard: () => events.push('next'),
    });

    controller.start();
    expect(events).toEqual(['speakQ']);
    expect(states.at(-1)).toEqual({ phase: 'countdown', countdown: 4 });

    // Advance 2s -> countdown = 2
    vi.advanceTimersByTime(2000);
    expect(states.at(-1)).toEqual({ phase: 'countdown', countdown: 2 });

    // Pause -> freezes countdown
    controller.pause();
    vi.advanceTimersByTime(3000);
    expect(events).toEqual(['speakQ']);

    // Resume -> finishes remaining 2s countdown and triggers answer
    controller.resume();
    vi.advanceTimersByTime(2000);
    expect(events).toEqual(['speakQ', 'speakA']);

    // Advance answerDurationMs -> triggers next card and speaks next question
    vi.advanceTimersByTime(1500);
    expect(events).toEqual(['speakQ', 'speakA', 'next', 'speakQ']);

    // Stop -> cleans up all timers
    controller.stop();
    vi.advanceTimersByTime(10000);
    expect(events).toEqual(['speakQ', 'speakA', 'next', 'speakQ']);
  });

  it('waits until long answer speech finishes without cutting off mid-sentence and stops audio on pause/stop', () => {
    const events: string[] = [];
    let speaking = false;
    let finishSpeech: (() => void) | null = null;
    const onStopAudio = vi.fn(() => {
      speaking = false;
    });

    const controller = createCommuteController({
      countdownSeconds: 2,
      answerDurationMs: 1500,
      postSpeechDelayMs: 600,
      onStateChange: vi.fn(),
      onSpeakQuestion: () => events.push('speakQ'),
      onRevealAndSpeakAnswer: (onDone) => {
        events.push('speakA');
        speaking = true;
        finishSpeech = () => {
          speaking = false;
          onDone();
        };
      },
      onNextCard: () => events.push('next'),
      onStopAudio,
      isSpeaking: () => speaking,
    });

    controller.start();
    vi.advanceTimersByTime(2000);
    expect(events).toEqual(['speakQ', 'speakA']);

    // Even after 5000ms (> answerDurationMs), audio is STILL speaking -> must NOT cut off!
    vi.advanceTimersByTime(5000);
    expect(events).toEqual(['speakQ', 'speakA']);

    // Once speech naturally finishes, waits postSpeechDelayMs (600ms) then advances
    finishSpeech!();
    vi.advanceTimersByTime(599);
    expect(events).toEqual(['speakQ', 'speakA']);
    vi.advanceTimersByTime(1);
    expect(events).toEqual(['speakQ', 'speakA', 'next', 'speakQ']);

    // Pause and stop must immediately silence audio
    controller.pause();
    expect(onStopAudio).toHaveBeenCalledTimes(1);
    controller.stop();
    expect(onStopAudio).toHaveBeenCalledTimes(2);
  });

  it('registers navigator.mediaSession handlers safely when supported', () => {
    const setActionHandler = vi.fn();
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: { setActionHandler },
    });

    const cleanup = setupMediaSession({
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onNext: vi.fn(),
      onPrev: vi.fn(),
    });

    expect(setActionHandler).toHaveBeenCalledWith('play', expect.any(Function));
    expect(setActionHandler).toHaveBeenCalledWith(
      'pause',
      expect.any(Function),
    );
    expect(setActionHandler).toHaveBeenCalledWith(
      'nexttrack',
      expect.any(Function),
    );
    expect(setActionHandler).toHaveBeenCalledWith(
      'previoustrack',
      expect.any(Function),
    );

    cleanup();
    expect(setActionHandler).toHaveBeenCalledWith('play', null);
    Reflect.deleteProperty(navigator, 'mediaSession');
  });

  it('rotates randomly across distinct expressive character voices without consecutive repeats and emits active speaker info', () => {
    const cancel = vi.fn();
    const speak = vi.fn();
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: FakeUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel, speak, getVoices: () => [] },
    });

    const heardIds: string[] = [];
    const unsubscribe = subscribeActiveSpeaker((info) => {
      if (info?.speaking) {
        heardIds.push(info.character.id);
      }
    });

    for (let i = 0; i < 6; i += 1) {
      playCardAudio('reimburse', 'en-US', 1, { scope: 'mix' });
    }
    unsubscribe();

    expect(heardIds).toHaveLength(6);
    for (let i = 1; i < heardIds.length; i += 1) {
      expect(heardIds[i]).not.toBe(heardIds[i - 1]);
    }
  });
});
