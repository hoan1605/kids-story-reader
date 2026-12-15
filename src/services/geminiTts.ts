import { GoogleGenAI } from '@google/genai';
import {
  getPersonaConfig,
  type ReadingStyle,
  type TtsVoice,
  type VoicePersona,
} from '../types/story';
import { base64PcmToWavBlob } from '../utils/wavEncoder';
import { getCachedAudio, putCachedAudio } from './db';

function buildRoleStyleDescription(persona: VoicePersona, readingStyle: ReadingStyle): string {
  if (persona === 'mom') {
    return 'giọng người MẸ Việt Nam thật dịu dàng, âu yếm, ngọt ngào, ấm áp như mẹ đang ôm bé vào lòng đọc thơ kể chuyện';
  }
  if (persona === 'dad') {
    return 'giọng người BỐ Việt Nam trầm ấm, tình cảm, hiền hậu, rõ ràng và gần gũi đang đọc cho con nhỏ nghe';
  }
  if (persona === 'grandma') {
    return 'giọng BÀ Việt Nam hiền từ, chậm rãi, khoan thai, ngân nga ấm áp như bà đang kể chuyện ngày xưa cho cháu nghe';
  }
  if (persona === 'grandpa') {
    return 'giọng ÔNG Việt Nam trầm ấm, khoan thai, chậm rãi, hiền hậu và đầy yêu thương đang đọc cho cháu nhỏ nghe';
  }

  // persona === 'teacher'
  if (readingStyle === 'lullaby') {
    return 'giọng thật êm dịu, thủ thỉ, chậm rãi, nhẹ nhàng như đang ru bé chuẩn bị đi ngủ, hạ giọng mềm mại ở cuối câu';
  }
  if (readingStyle === 'cheerful') {
    return 'giọng trong trẻo, vui tươi, sinh động, rộn ràng như cô giáo mầm non đang chơi và đọc cùng bé';
  }
  return 'giọng nữ tiếng Việt thật ấm áp, dịu dàng, truyền cảm, giàu yêu thương như cô giáo mầm non đang đọc cho bé 3–5 tuổi nghe';
}

function buildTtsPrompt(
  kind: string,
  readingStyle: ReadingStyle,
  persona: VoicePersona,
  text: string
): string {
  const styleDesc = buildRoleStyleDescription(persona, readingStyle);

  if (kind === 'poem') {
    return (
      `Hãy diễn cảm ĐỌC THƠ thiếu nhi sau đây bằng ${styleDesc}.\n` +
      `Yêu cầu đọc thơ thật tự nhiên như người Việt đọc cho trẻ nhỏ:\n` +
      `- Đọc tiêu đề trước rồi nghỉ nhẹ một nhịp.\n` +
      `- Ngắt nhịp thơ rõ ràng, nhịp nhàng theo vần điệu (không đọc liến thoắng hay khô cứng như đọc bản tin).\n` +
      `- Nghỉ nhẹ ở cuối mỗi dòng thơ để bé kịp lắng nghe và đọc nhẩm theo.\n` +
      `- Hạ giọng êm ái, ấm áp ở câu thơ cuối cùng.\n\n` +
      text
    );
  }

  if (kind === 'story') {
    return (
      `Hãy KỂ CHUYỆN thiếu nhi sau đây bằng ${styleDesc}.\n` +
      `Yêu cầu kể chuyện:\n` +
      `- Giọng kể tự nhiên, có cảm xúc lên xuống nhẹ nhàng theo tình tiết và lời nhân vật.\n` +
      `- Ngắt nghỉ khoan thai giữa các câu, tạo cảm giác gần gũi, dễ thương cho bé.\n\n` +
      text
    );
  }

  return (
    `Hãy nói câu tương tác khen ngợi bé sau đây bằng ${styleDesc}, thật khích lệ và ngọt ngào:\n\n` +
    text
  );
}

export interface TtsResult {
  blob: Blob;
  duration: number;
  fromCache: boolean;
}

/**
 * Generates or retrieves cached WAV audio from Gemini TTS (Free Tier friendly:
 * caches permanently in IndexedDB per book + mode + voice + style + persona).
 */
export async function getOrGenerateGeminiTts(params: {
  apiKey: string;
  bookId: string;
  kind: string; // e.g. 'poem', 'story', 'prompt-0'
  text: string;
  voice: TtsVoice;
  persona?: VoicePersona;
  readingStyle?: ReadingStyle;
  model?: string;
}): Promise<TtsResult> {
  const {
    apiKey,
    bookId,
    kind,
    text,
    voice,
    persona = 'teacher',
    readingStyle = 'warm',
    model = 'gemini-2.5-flash-preview-tts',
  } = params;

  const personaCfg = getPersonaConfig(persona);
  const effectiveVoice: TtsVoice = persona === 'teacher' ? voice : personaCfg.geminiVoice;

  const cacheKeyKind = `${kind}:${effectiveVoice}:${readingStyle}:${persona}`;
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
  const promptText = buildTtsPrompt(kind, readingStyle, persona, text);

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [{ text: promptText }],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: effectiveVoice,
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
