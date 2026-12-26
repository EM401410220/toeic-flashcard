import { afterEach, describe, expect, it, vi } from 'vitest';
import { speakWord } from './tts';

describe('Web Speech API TTS (tts.ts)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'speechSynthesis');
    Reflect.deleteProperty(window, 'SpeechSynthesisUtterance');
  });

  it('returns false gracefully when speechSynthesis is unavailable', () => {
    expect(speakWord('reimburse', 'en-US')).toBe(false);
  });

  it('cancels ongoing speech and selects matching en-GB or en-US voice', () => {
    const cancel = vi.fn();
    const speak = vi.fn();
    const gbVoice = {
      lang: 'en-GB',
      name: 'UK English',
    } as SpeechSynthesisVoice;
    const usVoice = {
      lang: 'en-US',
      name: 'US English',
    } as SpeechSynthesisVoice;

    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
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
      value: {
        cancel,
        speak,
        getVoices: () => [usVoice, gbVoice],
      },
    });

    const ok = speakWord('reimburse', 'en-GB');
    expect(ok).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledTimes(1);
    const uttered = speak.mock.calls[0]?.[0] as FakeUtterance;
    expect(uttered.text).toBe('reimburse');
    expect(uttered.lang).toBe('en-GB');
    expect(uttered.voice).toBe(gbVoice);
  });
});
