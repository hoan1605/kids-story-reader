export type ThemeColor = 'amber' | 'emerald' | 'sky' | 'rose';
export type StoryCategory = 'poem' | 'story';
export type TtsVoice = 'Aoede' | 'Kore' | 'Leda' | 'Zephyr';
export type SpeechRate = 0.85 | 1 | 1.15;
export type FamilyRole = 'mom' | 'dad' | 'grandma' | 'grandpa';
export type ReadingStyle = 'warm' | 'lullaby' | 'cheerful';

export interface FamilyProfileMeta {
  role: FamilyRole;
  label: string;
  shortLabel: string;
  emoji: string;
}

export const FAMILY_PROFILES: FamilyProfileMeta[] = [
  { role: 'mom', label: 'Giọng Mẹ', shortLabel: 'Mẹ', emoji: '👩' },
  { role: 'dad', label: 'Giọng Bố', shortLabel: 'Bố', emoji: '👨' },
  { role: 'grandma', label: 'Giọng Bà', shortLabel: 'Bà', emoji: '👵' },
  { role: 'grandpa', label: 'Giọng Ông', shortLabel: 'Ông', emoji: '👴' },
];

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
  id: string; // e.g. `${bookId}:poem`, `${bookId}:story`, `${bookId}:prompt-0`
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
  readingStyle: 'warm',
  speechRate: 1,
  bgMusicEnabled: true,
  preferOfflineSpeech: false,
};
