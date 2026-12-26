import type { VoiceAccent } from '../types/vocab';

export function isTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function speakWord(
  text: string,
  accent: VoiceAccent,
  rate = 0.95,
): boolean {
  const trimmed = text.trim();
  if (!trimmed || !isTtsSupported()) {
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new window.SpeechSynthesisUtterance(trimmed);
    utterance.lang = accent;
    utterance.rate = Number.isFinite(rate)
      ? Math.min(2, Math.max(0.5, rate))
      : 0.95;

    const voices = synth.getVoices?.() ?? [];
    const normalizedTarget = accent.toLowerCase();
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

    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
