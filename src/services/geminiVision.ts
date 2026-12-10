import { GoogleGenAI, Type } from '@google/genai';
import type { StoryData, ThemeColor } from '../types/story';

const SYSTEM_PROMPT = `Bạn là trợ lý giáo dục mầm non chuyên chuyển thể sách giấy thành nội dung tương tác cho trẻ em Việt Nam.
Hãy đọc kỹ nội dung trong ảnh chụp trang sách (tự xử lý nếu ảnh bị xoay ngang/ngược).
Trích xuất chính xác tiêu đề, tác giả (ghi "Khuyết danh" nếu không có), toàn bộ các câu thơ/đoạn văn theo đúng thứ tự.
Sau đó trả về duy nhất một đối tượng JSON hợp lệ theo cấu trúc:
- title: tiêu đề bài thơ hoặc truyện
- author: tên tác giả hoặc "Khuyết danh"
- category: "poem" hoặc "story"
- themeColor: một trong 4 giá trị "amber" | "emerald" | "sky" | "rose" phù hợp không khí bài học
- storyAdaptation: chuyển thể thành lời kể chuyện ngắn gọn, ấm áp, dễ hiểu cho bé 3-5 tuổi (khoảng 3-5 câu)
- lines: mảng từng dòng thơ/đoạn văn gồm text và icon (1 emoji phù hợp)
- interactivePrompts: đúng 3 bài tập tương tác thực hành cho bé gồm label, phraseToSpeak, emoji, subtext, praiseMessage.`;

export const GEM_PROMPT_FOR_COPY = `${SYSTEM_PROMPT}

Mẫu JSON chuẩn:
{
  "title": "Lời chào",
  "author": "Phạm Cúc",
  "category": "poem",
  "themeColor": "amber",
  "storyAdaptation": "Câu chuyện kể về một bạn nhỏ rất ngoan ngoãn và lễ phép...",
  "lines": [
    { "text": "Đi về con chào mẹ", "icon": "👩" }
  ],
  "interactivePrompts": [
    {
      "label": "Chào mẹ ạ!",
      "phraseToSpeak": "Con chào mẹ ạ!",
      "emoji": "👩",
      "subtext": "Đi về con chào mẹ",
      "praiseMessage": "Mẹ yêu con! Con ngoan lắm!"
    }
  ]
}`;

const VALID_THEMES: ThemeColor[] = ['amber', 'emerald', 'sky', 'rose'];

export function normalizeStoryData(raw: unknown): StoryData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Dữ liệu JSON không hợp lệ.');
  }
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Bài học của bé';
  const author = typeof obj.author === 'string' && obj.author.trim() ? obj.author.trim() : 'Khuyết danh';
  const category = obj.category === 'story' ? 'story' : 'poem';
  const themeColor: ThemeColor = VALID_THEMES.includes(obj.themeColor as ThemeColor)
    ? (obj.themeColor as ThemeColor)
    : 'amber';

  const rawLines = Array.isArray(obj.lines) ? obj.lines : [];
  const lines = rawLines
    .map((item) => {
      if (typeof item === 'string') {
        return { text: item.trim(), icon: '✨' };
      }
      if (item && typeof item === 'object') {
        const lineObj = item as Record<string, unknown>;
        return {
          text: String(lineObj.text ?? '').trim(),
          icon: String(lineObj.icon ?? '✨').trim() || '✨',
        };
      }
      return { text: '', icon: '✨' };
    })
    .filter((l) => l.text.length > 0);

  if (lines.length === 0) {
    throw new Error('Không tìm thấy nội dung thơ hoặc truyện trong ảnh.');
  }

  const storyAdaptation =
    typeof obj.storyAdaptation === 'string' && obj.storyAdaptation.trim()
      ? obj.storyAdaptation.trim()
      : `Hôm nay chúng ta cùng nghe bài "${title}" thật hay nhé bé ơi! ${lines.map((l) => l.text).join('. ')}.`;

  const rawPrompts = Array.isArray(obj.interactivePrompts) ? obj.interactivePrompts : [];
  const interactivePrompts = rawPrompts
    .slice(0, 3)
    .map((item) => {
      const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        label: String(p.label ?? 'Bé thực hành').trim() || 'Bé thực hành',
        phraseToSpeak: String(p.phraseToSpeak ?? p.label ?? 'Con làm tốt lắm!').trim(),
        emoji: String(p.emoji ?? '🌟').trim() || '🌟',
        subtext: String(p.subtext ?? '').trim(),
        praiseMessage: String(p.praiseMessage ?? 'Hoan hô! Bé giỏi quá!').trim(),
      };
    });

  while (interactivePrompts.length < 3) {
    const idx = interactivePrompts.length;
    const fallbacks = [
      {
        label: 'Đọc cùng cô!',
        phraseToSpeak: lines[0]?.text || 'Con thích đọc thơ lắm!',
        emoji: '🎤',
        subtext: 'Bé nhắc lại câu đầu tiên nhé',
        praiseMessage: 'Giọng bé trong trẻo và đáng yêu quá!',
      },
      {
        label: 'Ôm ba mẹ thật chặt',
        phraseToSpeak: 'Con yêu ba mẹ nhiều lắm ạ!',
        emoji: '💛',
        subtext: 'Nói lời yêu thương',
        praiseMessage: 'Ba mẹ cũng yêu con thật nhiều!',
      },
      {
        label: 'Vỗ tay khen bé',
        phraseToSpeak: 'Hoan hô! Hôm nay bé ngoan quá!',
        emoji: '👏',
        subtext: 'Bé hoàn thành bài học',
        praiseMessage: 'Tuyệt vời! Tặng bé một ngôi sao lấp lánh!',
      },
    ];
    interactivePrompts.push(fallbacks[idx]);
  }

  return {
    title,
    author,
    category,
    themeColor,
    storyAdaptation,
    lines,
    interactivePrompts,
  };
}

export function parseManualStoryJson(text: string): StoryData {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as unknown;
  return normalizeStoryData(parsed);
}

export async function analyzeBookImage(
  apiKey: string,
  base64Image: string,
  mimeType: string,
  model = 'gemini-2.5-flash'
): Promise<StoryData> {
  if (!apiKey.trim()) {
    throw new Error('Vui lòng nhập Gemini API Key (miễn phí) trong phần Cài đặt.');
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Image,
            },
          },
          {
            text: 'Hãy đọc trang sách trong ảnh này và trích xuất JSON chuẩn cho ứng dụng đọc thơ & kể chuyện thiếu nhi.',
          },
        ],
      },
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          author: { type: Type.STRING },
          category: { type: Type.STRING, enum: ['poem', 'story'] },
          themeColor: { type: Type.STRING, enum: ['amber', 'emerald', 'sky', 'rose'] },
          storyAdaptation: { type: Type.STRING },
          lines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                icon: { type: Type.STRING },
              },
              required: ['text', 'icon'],
            },
          },
          interactivePrompts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                phraseToSpeak: { type: Type.STRING },
                emoji: { type: Type.STRING },
                subtext: { type: Type.STRING },
                praiseMessage: { type: Type.STRING },
              },
              required: ['label', 'phraseToSpeak', 'emoji', 'subtext', 'praiseMessage'],
            },
          },
        },
        required: [
          'title',
          'author',
          'category',
          'themeColor',
          'storyAdaptation',
          'lines',
          'interactivePrompts',
        ],
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini không trả về kết quả. Vui lòng thử chụp ảnh rõ hơn.');
  }

  return parseManualStoryJson(text);
}
