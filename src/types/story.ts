export type ThemeColor = 'amber' | 'emerald' | 'sky' | 'rose';
export type StoryCategory = 'poem' | 'story';
export type TtsVoice = 'Aoede' | 'Kore' | 'Leda' | 'Zephyr' | 'Orus' | 'Charon' | 'Puck';
export type SpeechRate = 0.85 | 1 | 1.15;
export type FamilyRole = 'mom' | 'dad' | 'grandma' | 'grandpa';
export type VoicePersona = 'teacher' | FamilyRole;
export type ReadingStyle = 'warm' | 'lullaby' | 'cheerful';

export interface FamilyProfileMeta {
  role: FamilyRole;
  label: string;
  shortLabel: string;
  emoji: string;
  gender: 'female' | 'male';
  desc: string;
}

export interface PersonaVoiceConfig {
  persona: VoicePersona;
  label: string;
  shortLabel: string;
  emoji: string;
  gender: 'female' | 'male';
  geminiVoice: TtsVoice;
  /** Pitch used when a matching gender TTS voice is found */
  nativeGenderMatchedPitch: number;
  /** Pitch used when only a single default (usually female) TTS voice exists */
  fallbackSingleVoicePitch: number;
  rateMultiplier: number;
  desc: string;
}

export const VOICE_PERSONAS: PersonaVoiceConfig[] = [
  {
    persona: 'teacher',
    label: 'Cô giáo',
    shortLabel: 'Cô giáo',
    emoji: '👩‍🏫',
    gender: 'female',
    geminiVoice: 'Aoede',
    nativeGenderMatchedPitch: 1.08,
    fallbackSingleVoicePitch: 1.08,
    rateMultiplier: 1.0,
    desc: 'Trong trẻo, vui tươi',
  },
  {
    persona: 'mom',
    label: 'Giọng Mẹ',
    shortLabel: 'Mẹ',
    emoji: '👩',
    gender: 'female',
    geminiVoice: 'Leda',
    nativeGenderMatchedPitch: 0.96,
    fallbackSingleVoicePitch: 0.96,
    rateMultiplier: 0.93,
    desc: 'Dịu dàng, ấm áp',
  },
  {
    persona: 'dad',
    label: 'Giọng Bố',
    shortLabel: 'Bố',
    emoji: '👨',
    gender: 'male',
    geminiVoice: 'Orus',
    nativeGenderMatchedPitch: 0.98,
    fallbackSingleVoicePitch: 0.72,
    rateMultiplier: 0.95,
    desc: 'Trầm ấm, tình cảm',
  },
  {
    persona: 'grandma',
    label: 'Giọng Bà',
    shortLabel: 'Bà',
    emoji: '👵',
    gender: 'female',
    geminiVoice: 'Kore',
    nativeGenderMatchedPitch: 0.84,
    fallbackSingleVoicePitch: 0.84,
    rateMultiplier: 0.83,
    desc: 'Hiền từ, khoan thai',
  },
  {
    persona: 'grandpa',
    label: 'Giọng Ông',
    shortLabel: 'Ông',
    emoji: '👴',
    gender: 'male',
    geminiVoice: 'Charon',
    nativeGenderMatchedPitch: 0.86,
    fallbackSingleVoicePitch: 0.64,
    rateMultiplier: 0.82,
    desc: 'Trầm chậm, hiền hậu',
  },
];

export const FAMILY_PROFILES: FamilyProfileMeta[] = [
  { role: 'mom', label: 'Giọng Mẹ', shortLabel: 'Mẹ', emoji: '👩', gender: 'female', desc: 'Dịu dàng, ấm áp' },
  { role: 'dad', label: 'Giọng Bố', shortLabel: 'Bố', emoji: '👨', gender: 'male', desc: 'Trầm ấm, tình cảm' },
  { role: 'grandma', label: 'Giọng Bà', shortLabel: 'Bà', emoji: '👵', gender: 'female', desc: 'Hiền từ, khoan thai' },
  { role: 'grandpa', label: 'Giọng Ông', shortLabel: 'Ông', emoji: '👴', gender: 'male', desc: 'Trầm chậm, hiền hậu' },
];

export function getPersonaConfig(persona: VoicePersona = 'teacher'): PersonaVoiceConfig {
  return VOICE_PERSONAS.find((p) => p.persona === persona) ?? VOICE_PERSONAS[0];
}

export interface PoemLine {
  text: string;
  icon: string;
}

export interface InteractivePrompt {
  label: string;
  phraseToSpeak: string;
  emoji: string;
  subtext: string;
  praiseMessage: string;
}

export interface StoryData {
  title: string;
  author: string;
  category: StoryCategory;
  themeColor: ThemeColor;
  storyAdaptation: string;
  lines: PoemLine[];
  interactivePrompts: InteractivePrompt[];
}

export interface BookRecord extends StoryData {
  id: string;
  coverDataUrl?: string;
  createdAt: number;
  updatedAt: number;
  isSample?: boolean;
}

export interface AudioCacheRecord {
  id: string;
  bookId: string;
  kind: string;
  blob: Blob;
  duration: number;
  createdAt: number;
}

export interface FamilyRecordingRecord {
  id: string; // `${bookId}:${mode}:${role}`
  bookId: string;
  mode: 'poem' | 'story';
  role: FamilyRole;
  blob: Blob;
  mimeType: string;
  duration: number;
  createdAt: number;
}

export interface AppSettings {
  apiKey: string;
  visionModel: string;
  ttsModel: string;
  ttsVoice: TtsVoice;
  voicePersona: VoicePersona;
  readingStyle: ReadingStyle;
  speechRate: SpeechRate;
  bgMusicEnabled: boolean;
  preferOfflineSpeech: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  apiKey: import.meta.env.VITE_GEMINI_API_KEY || '',
  visionModel: 'gemini-2.5-flash',
  ttsModel: 'gemini-2.5-flash-preview-tts',
  ttsVoice: 'Aoede',
  voicePersona: 'teacher',
  readingStyle: 'warm',
  speechRate: 1,
  bgMusicEnabled: true,
  preferOfflineSpeech: false,
};
