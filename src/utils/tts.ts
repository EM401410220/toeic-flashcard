import type { VoiceAccent } from '../types/vocab';
import {
  pickExpressiveSystemVoice,
  type CharacterVoiceProfile,
} from '../lib/audio/voiceCast';

export interface SpeakWordOptions {
  langOverride?: string;
  onEnd?: () => void;
  character?: CharacterVoiceProfile;
}

// Hold strong reference to active utterance to avoid Chrome GC bug cutting off onend
let activeUtteranceRef: SpeechSynthesisUtterance | null = null;
let lastSystemVoiceName: string | null = null;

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

    const character = options?.character;
    const targetLang = options?.langOverride ?? character?.accent ?? accent;
    const utterance = new window.SpeechSynthesisUtterance(trimmed);
    utterance.lang = targetLang;

    const baseRate = Number.isFinite(rate) ? rate : 0.95;
    utterance.rate = Math.min(2, Math.max(0.5, baseRate));

    if (character && !options?.langOverride) {
      utterance.pitch = Math.min(1.3, Math.max(0.75, character.pitch));
    }

    const voices = synth.getVoices?.() ?? [];
    const chosenVoice = pickExpressiveSystemVoice(voices, targetLang, {
      character: options?.langOverride ? undefined : character,
      lastVoiceName: options?.langOverride ? null : lastSystemVoiceName,
    });

    if (chosenVoice) {
      utterance.voice = chosenVoice;
      if (!options?.langOverride) {
        lastSystemVoiceName = chosenVoice.name;
      }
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
