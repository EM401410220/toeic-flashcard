import { describe, expect, it } from 'vitest';
import {
  CINEMA_VOICE_CAST,
  pickExpressiveSystemVoice,
  pickRandomCharacterVoice,
  rankSystemVoices,
} from './voiceCast';

describe('voiceCast (12-Character Cinematic Randomizer & Neural Voice Ranking)', () => {
  it('contains 12 distinct US & UK male/female expressive characters', () => {
    expect(CINEMA_VOICE_CAST).toHaveLength(12);
    const ids = new Set(CINEMA_VOICE_CAST.map((v) => v.id));
    expect(ids.size).toBe(12);
    expect(CINEMA_VOICE_CAST.some((v) => v.accent === 'en-US')).toBe(true);
    expect(CINEMA_VOICE_CAST.some((v) => v.accent === 'en-GB')).toBe(true);
    expect(CINEMA_VOICE_CAST.some((v) => v.gender === 'female')).toBe(true);
    expect(CINEMA_VOICE_CAST.some((v) => v.gender === 'male')).toBe(true);
  });

  it('never repeats the exact same character voice twice in a row', () => {
    let lastId = CINEMA_VOICE_CAST[0]!.id;
    for (let i = 0; i < 20; i += 1) {
      // Even with a constant RNG returning 0, non-repeat filter forces rotation
      const next = pickRandomCharacterVoice('mix', lastId, () => 0);
      expect(next.id).not.toBe(lastId);
      lastId = next.id;
    }
  });

  it('respects en-US and en-GB region scopes when locked', () => {
    const usVoice = pickRandomCharacterVoice('en-US', null, () => 0.3);
    expect(usVoice.accent).toBe('en-US');

    const ukVoice = pickRandomCharacterVoice('en-GB', null, () => 0.5);
    expect(ukVoice.accent).toBe('en-GB');
  });

  it('ranks modern Natural/Neural/Online voices above legacy robotic OS voices', () => {
    const voices = [
      { name: 'Microsoft David - English (United States)', lang: 'en-US' },
      {
        name: 'Microsoft Aria Online (Natural) - English (United States)',
        lang: 'en-US',
      },
      {
        name: 'Microsoft Guy Online (Natural) - English (United States)',
        lang: 'en-US',
      },
      { name: 'Google US English', lang: 'en-US' },
    ] as SpeechSynthesisVoice[];

    const ranked = rankSystemVoices(voices, 'en-US');
    expect(ranked[0]?.name).toMatch(/Natural/i);
    expect(ranked[ranked.length - 1]?.name).toMatch(/David/i);

    const picked = pickExpressiveSystemVoice(voices, 'en-US', {
      lastVoiceName: ranked[0]?.name,
      rng: () => 0,
    });
    expect(picked?.name).not.toBe(ranked[0]?.name);
    expect(picked?.name).toMatch(/Natural|Google/i);
  });
});
