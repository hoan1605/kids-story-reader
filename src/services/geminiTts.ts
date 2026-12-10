import { GoogleGenAI } from '@google/genai';
import type { TtsVoice } from '../types/story';
import { base64PcmToWavBlob } from '../utils/wavEncoder';
import { getCachedAudio, putCachedAudio } from './db';

const TTS_PROMPT_PREFIX =
  'Hãy đọc nội dung thiếu nhi sau đây bằng giọng nữ tiếng Việt thật ấm áp, dịu dàng, truyền cảm, ngắt nghỉ nhịp nhàng, vui tươi như cô giáo mầm non đang kể chuyện cho trẻ em nghe:\n\n';

export interface TtsResult {
  blob: Blob;
  duration: number;
  fromCache: boolean;
}

/**
 * Generates or retrieves cached WAV audio from Gemini TTS (Free Tier friendly:
 * caches permanently in IndexedDB so each book/mode is only generated once).
 */
export async function getOrGenerateGeminiTts(params: {
  apiKey: string;
  bookId: string;
  kind: string; // e.g. 'poem', 'story', 'prompt-0'
  text: string;
  voice: TtsVoice;
  model?: string;
}): Promise<TtsResult> {
  const { apiKey, bookId, kind, text, voice, model = 'gemini-2.5-flash-preview-tts' } = params;

  const cacheKeyKind = `${kind}:${voice}`;
  const cached = await getCachedAudio(bookId, cacheKeyKind);
  if (cached) {
    return {
      blob: cached.blob,
      duration: cached.duration,
      fromCache: true,
    };
  }

  if (!apiKey.trim()) {
    throw new Error('NO_API_KEY');
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [{ text: `${TTS_PROMPT_PREFIX}${text}` }],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: voice,
          },
        },
      },
    },
  });

  const candidates = response.candidates;
  const parts = candidates?.[0]?.content?.parts ?? [];
  const audioPart = parts.find((p) => p.inlineData?.data);
  const base64Audio = audioPart?.inlineData?.data;

  if (!base64Audio) {
    throw new Error('Gemini TTS không trả về dữ liệu âm thanh.');
  }

  const { blob, duration } = base64PcmToWavBlob(base64Audio, 24000, 1, 16);

  await putCachedAudio({
    id: `${bookId}:${cacheKeyKind}`,
    bookId,
    kind: cacheKeyKind,
    blob,
    duration,
    createdAt: Date.now(),
  });

  return {
    blob,
    duration,
    fromCache: false,
  };
}
