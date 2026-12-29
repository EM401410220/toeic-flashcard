import type { VoiceAccent } from '../../types/vocab';

export type KokoroVoiceId =
  | 'af_heart'
  | 'af_bella'
  | 'af_nicole'
  | 'af_aoede'
  | 'am_fenrir'
  | 'am_michael'
  | 'am_puck'
  | 'am_adam'
  | 'bf_emma'
  | 'bf_isabella'
  | 'bm_fable'
  | 'bm_george';

export type VoiceRegionScope = 'mix' | VoiceAccent;

export interface CharacterVoiceProfile {
  id: KokoroVoiceId;
  name: string;
  gender: 'female' | 'male';
  accent: VoiceAccent;
  regionLabelVi: string;
  personaVi: string;
  /** Subtle prosody modulation for Layer 1 Web Speech fallback */
  pitch: number;
  rateScale: number;
  /** Preferred OS voice name hints when matching Layer 1 system voices */
  osVoiceHints: readonly string[];
}

export const CINEMA_VOICE_CAST: readonly CharacterVoiceProfile[] = [
  {
    id: 'af_heart',
    name: 'Heart',
    gender: 'female',
    accent: 'en-US',
    regionLabelVi: 'Nữ Mỹ · Ấm áp',
    personaVi: 'Truyền cảm, giàu cảm xúc',
    pitch: 1.04,
    rateScale: 0.98,
    osVoiceHints: ['aria', 'jenny', 'ava', 'samantha', 'google us'],
  },
  {
    id: 'af_bella',
    name: 'Bella',
    gender: 'female',
    accent: 'en-US',
    regionLabelVi: 'Nữ Mỹ · Năng động',
    personaVi: 'Trẻ trung như phim hiện đại',
    pitch: 1.08,
    rateScale: 1.03,
    osVoiceHints: ['emma', 'ana', 'michelle', 'zira'],
  },
  {
    id: 'af_nicole',
    name: 'Nicole',
    gender: 'female',
    accent: 'en-US',
    regionLabelVi: 'Nữ Mỹ · Trầm ấm',
    personaVi: 'Dịu dàng kiểu thuyết minh phim',
    pitch: 0.96,
    rateScale: 0.95,
    osVoiceHints: ['jenny', 'aria', 'allison', 'samantha'],
  },
  {
    id: 'af_aoede',
    name: 'Aoede',
    gender: 'female',
    accent: 'en-US',
    regionLabelVi: 'Nữ Mỹ · Sắc sảo',
    personaVi: 'Tự tin, chuẩn công sở',
    pitch: 1.02,
    rateScale: 1.01,
    osVoiceHints: ['steffan', 'ava', 'emma', 'google us'],
  },
  {
    id: 'am_fenrir',
    name: 'Fenrir',
    gender: 'male',
    accent: 'en-US',
    regionLabelVi: 'Nam Mỹ · Mạnh mẽ',
    personaVi: 'Nội lực kiểu lồng tiếng nam chính',
    pitch: 0.9,
    rateScale: 0.97,
    osVoiceHints: ['andrew', 'guy', 'christopher', 'alex'],
  },
  {
    id: 'am_michael',
    name: 'Michael',
    gender: 'male',
    accent: 'en-US',
    regionLabelVi: 'Nam Mỹ · Chững chạc',
    personaVi: 'Trầm ấm, đáng tin cậy',
    pitch: 0.93,
    rateScale: 0.99,
    osVoiceHints: ['brian', 'eric', 'guy', 'mark'],
  },
  {
    id: 'am_puck',
    name: 'Puck',
    gender: 'male',
    accent: 'en-US',
    regionLabelVi: 'Nam Mỹ · Hoạt bát',
    personaVi: 'Trẻ trung, giàu ngữ điệu',
    pitch: 1.01,
    rateScale: 1.04,
    osVoiceHints: ['roger', 'steffan', 'andrew', 'alex'],
  },
  {
    id: 'am_adam',
    name: 'Adam',
    gender: 'male',
    accent: 'en-US',
    regionLabelVi: 'Nam Mỹ · Trầm sâu',
    personaVi: 'Kể chuyện điện ảnh',
    pitch: 0.88,
    rateScale: 0.95,
    osVoiceHints: ['christopher', 'davis', 'guy', 'david'],
  },
  {
    id: 'bf_emma',
    name: 'Emma',
    gender: 'female',
    accent: 'en-GB',
    regionLabelVi: 'Nữ Anh · Thanh lịch',
    personaVi: 'Chuẩn phát âm Anh-Anh truyền cảm',
    pitch: 1.05,
    rateScale: 0.98,
    osVoiceHints: ['sonia', 'libby', 'serena', 'google uk english female'],
  },
  {
    id: 'bf_isabella',
    name: 'Isabella',
    gender: 'female',
    accent: 'en-GB',
    regionLabelVi: 'Nữ Anh · Nhẹ nhàng',
    personaVi: 'Mềm mại, giàu cảm xúc',
    pitch: 1.01,
    rateScale: 0.96,
    osVoiceHints: ['maisie', 'sonia', 'kate', 'google uk english female'],
  },
  {
    id: 'bm_fable',
    name: 'Fable',
    gender: 'male',
    accent: 'en-GB',
    regionLabelVi: 'Nam Anh · Kể chuyện',
    personaVi: 'Giàu biểu cảm kiểu audiobook',
    pitch: 0.95,
    rateScale: 0.97,
    osVoiceHints: ['ryan', 'thomas', 'daniel', 'google uk english male'],
  },
  {
    id: 'bm_george',
    name: 'George',
    gender: 'male',
    accent: 'en-GB',
    regionLabelVi: 'Nam Anh · Lịch lãm',
    personaVi: 'Điềm đạm kiểu quý ông Anh',
    pitch: 0.91,
    rateScale: 0.95,
    osVoiceHints: ['thomas', 'ryan', 'oliver', 'daniel', 'george'],
  },
] as const;

export function getCharacterById(id: string): CharacterVoiceProfile {
  return CINEMA_VOICE_CAST.find((v) => v.id === id) ?? CINEMA_VOICE_CAST[0]!;
}

/**
 * Picks a random expressive character voice within the chosen scope ('mix' | 'en-US' | 'en-GB'),
 * guaranteeing we never repeat the exact same speaker twice in a row.
 */
export function pickRandomCharacterVoice(
  scope: VoiceRegionScope = 'mix',
  lastVoiceId?: KokoroVoiceId | null,
  rng: () => number = Math.random,
): CharacterVoiceProfile {
  const scoped =
    scope === 'mix'
      ? CINEMA_VOICE_CAST
      : CINEMA_VOICE_CAST.filter((v) => v.accent === scope);
  const pool = scoped.length > 0 ? scoped : CINEMA_VOICE_CAST;

  const nonRepeating = lastVoiceId
    ? pool.filter((v) => v.id !== lastVoiceId)
    : pool;
  const candidates = nonRepeating.length > 0 ? nonRepeating : pool;

  const index = Math.min(
    candidates.length - 1,
    Math.floor(Math.max(0, rng()) * candidates.length),
  );
  return candidates[index]!;
}

/**
 * Scores Web Speech API voices so natural/neural/online voices always outrank
 * legacy robotic OS voices (e.g. Microsoft David / Zira).
 */
export function scoreSystemVoice(
  voice: SpeechSynthesisVoice,
  targetLang: string,
  character?: CharacterVoiceProfile,
): number {
  const voiceLang = (voice.lang ?? '').replace('_', '-').toLowerCase();
  const normTarget = targetLang.replace('_', '-').toLowerCase();
  const prefix = normTarget.slice(0, 2);

  if (!voiceLang.startsWith(prefix)) {
    return -100;
  }

  let score = voiceLang === normTarget ? 40 : 18;
  const nameLower = (voice.name ?? '').toLowerCase();

  // Strongly prefer modern Neural / Natural / Online / Premium voices
  if (nameLower.includes('natural')) score += 60;
  if (nameLower.includes('neural')) score += 55;
  if (nameLower.includes('online')) score += 45;
  if (nameLower.includes('premium') || nameLower.includes('enhanced')) {
    score += 45;
  }
  if (nameLower.includes('google')) score += 38;
  if (
    nameLower.includes('samantha') ||
    nameLower.includes('daniel') ||
    nameLower.includes('serena') ||
    nameLower.includes('karen') ||
    nameLower.includes('moira') ||
    nameLower.includes('aria') ||
    nameLower.includes('jenny') ||
    nameLower.includes('guy') ||
    nameLower.includes('sonia') ||
    nameLower.includes('ryan') ||
    nameLower.includes('andrew') ||
    nameLower.includes('ava') ||
    nameLower.includes('brian') ||
    nameLower.includes('emma')
  ) {
    score += 28;
  }

  // Slight demotion for legacy flat SAPI voices when better voices exist
  if (
    (nameLower.includes('david') ||
      nameLower.includes('mark') ||
      nameLower.includes('zira') ||
      nameLower.includes('hazel')) &&
    !nameLower.includes('natural') &&
    !nameLower.includes('online')
  ) {
    score -= 12;
  }

  // Character hint alignment for multi-voice variety
  if (character) {
    if (character.osVoiceHints.some((hint) => nameLower.includes(hint))) {
      score += 22;
    }
  }

  return score;
}

/**
 * Returns system voices for a target language sorted from most natural to least natural.
 */
export function rankSystemVoices(
  voices: readonly SpeechSynthesisVoice[],
  targetLang: string,
  character?: CharacterVoiceProfile,
): SpeechSynthesisVoice[] {
  return voices
    .map((voice) => ({
      voice,
      score: scoreSystemVoice(voice, targetLang, character),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.voice);
}

/**
 * Picks a natural system voice with variety across top-ranked voices, avoiding repeating
 * the exact same OS voice URI back-to-back whenever multiple good voices exist.
 */
export function pickExpressiveSystemVoice(
  voices: readonly SpeechSynthesisVoice[],
  targetLang: string,
  options?: {
    character?: CharacterVoiceProfile;
    lastVoiceName?: string | null;
    rng?: () => number;
  },
): SpeechSynthesisVoice | null {
  const ranked = rankSystemVoices(voices, targetLang, options?.character);
  if (ranked.length === 0) {
    return null;
  }
  if (ranked.length === 1) {
    return ranked[0]!;
  }

  const topScore = scoreSystemVoice(ranked[0]!, targetLang, options?.character);
  // Keep top natural tier (within 35 pts of best available) so we mix natural voices without dropping to robotic fallback
  const topTier = ranked.filter(
    (v) => scoreSystemVoice(v, targetLang, options?.character) >= topScore - 35,
  );
  const nonRepeat = options?.lastVoiceName
    ? topTier.filter((v) => v.name !== options.lastVoiceName)
    : topTier;
  const pool = nonRepeat.length > 0 ? nonRepeat : topTier;

  const rng = options?.rng ?? Math.random;
  const idx = Math.min(
    pool.length - 1,
    Math.floor(Math.max(0, rng()) * pool.length),
  );
  return pool[idx]!;
}
