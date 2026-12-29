import type { VoiceAccent } from '../types/vocab';

export interface SpeakWordOptions {
  langOverride?: string;
  onEnd?: () => void;
}

// Hold strong reference to active utterance to avoid Chrome GC bug cutting off onend
let activeUtteranceRef: SpeechSynthesisUtterance | null = null;

export function isTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function hasVoiceForLang(langPrefix: string): boolean {
  if (!isTtsSupported()) {
    return false;
  }
  try {
    const voices = window.speechSynthesis.getVoices?.() ?? [];
    const target = langPrefix.toLowerCase();
    return voices.some((v) =>
      v.lang.replace('_', '-').toLowerCase().startsWith(target),
    );
  } catch {
    return false;
  }
}

export function isSpeechSpeaking(): boolean {
  if (!isTtsSupported()) {
    return false;
  }
  try {
    const synth = window.speechSynthesis;
    return Boolean(synth.speaking || synth.pending);
  } catch {
    return false;
  }
}

export function stopSpeech(): void {
  activeUtteranceRef = null;
  if (!isTtsSupported()) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancellation errors in restricted browsers
  }
}

export function speakWord(
  text: string,
  accent: VoiceAccent,
  rate = 0.95,
  options?: SpeakWordOptions,
): boolean {
  const trimmed = text.trim();
  if (!trimmed || !isTtsSupported()) {
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (synth.paused && typeof synth.resume === 'function') {
      synth.resume();
    }

    const targetLang = options?.langOverride ?? accent;
    const utterance = new window.SpeechSynthesisUtterance(trimmed);
    utterance.lang = targetLang;
    utterance.rate = Number.isFinite(rate)
      ? Math.min(2, Math.max(0.5, rate))
      : 0.95;

    const voices = synth.getVoices?.() ?? [];
    const normalizedTarget = targetLang.toLowerCase();
    const exactVoice =
      voices.find(
        (v) => v.lang.replace('_', '-').toLowerCase() === normalizedTarget,
      ) ??
      voices.find((v) =>
        v.lang
          .replace('_', '-')
          .toLowerCase()
          .startsWith(normalizedTarget.slice(0, 2)),
      );

    if (exactVoice) {
      utterance.voice = exactVoice;
    }

    let settled = false;
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      if (activeUtteranceRef === utterance) {
        activeUtteranceRef = null;
      }
      options?.onEnd?.();
    };

    utterance.onend = finish;
    utterance.onerror = finish;
    activeUtteranceRef = utterance;

    synth.speak(utterance);
    return true;
  } catch {
    activeUtteranceRef = null;
    return false;
  }
}
