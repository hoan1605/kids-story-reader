import { useState } from 'react';
import {
  X,
  KeyRound,
  Eye,
  EyeOff,
  ExternalLink,
  Copy,
  Check,
  Smartphone,
  Volume2,
} from 'lucide-react';
import type { AppSettings, ReadingStyle, TtsVoice } from '../types/story';
import { GEM_PROMPT_FOR_COPY } from '../services/geminiVision';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => void;
}

const VOICES: { value: TtsVoice; label: string; desc: string }[] = [
  { value: 'Aoede', label: 'Aoede (Cô giáo ấm áp)', desc: 'Dịu dàng, truyền cảm – khuyên dùng cho bé' },
  { value: 'Kore', label: 'Kore (Vui tươi / Giọng Bà)', desc: 'Sáng rõ, hiền từ khi kể chuyện' },
  { value: 'Leda', label: 'Leda (Giọng Mẹ ru ngủ)', desc: 'Nhẹ nhàng, êm ái như mẹ đọc' },
  { value: 'Orus', label: 'Orus (Giọng Bố trầm ấm)', desc: 'Giọng nam ấm áp, rõ ràng' },
  { value: 'Charon', label: 'Charon (Giọng Ông hiền hậu)', desc: 'Giọng nam trầm, khoan thai' },
  { value: 'Zephyr', label: 'Zephyr (Tự nhiên)', desc: 'Nhịp điệu tự nhiên, dễ nghe' },
];

const READING_STYLES: { value: ReadingStyle; label: string; desc: string }[] = [
  { value: 'warm', label: '💛 Ấm áp mầm non', desc: 'Ngắt nhịp thơ rõ, dịu dàng' },
  { value: 'lullaby', label: '🌙 Êm dịu ru ngủ', desc: 'Chậm rãi, thủ thỉ trước giờ ngủ' },
  { value: 'cheerful', label: '🎈 Vui tươi rộn ràng', desc: 'Tươi vui, nhấn nhá sinh động' },
];

export function SettingsModal({ open, settings, onClose, onSave }: SettingsModalProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  if (!open) return null;

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  const handleCopyGemPrompt = async () => {
    try {
      await navigator.clipboard.writeText(GEM_PROMPT_FOR_COPY);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-slate-800">Cài đặt & Gemini API</h2>
              <p className="text-xs text-slate-500">Dùng gói Free Tier miễn phí từ Google AI Studio</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 active:scale-95"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5">
          {/* API Key */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-sm font-bold text-slate-800">
                Gemini API Key (Free Tier)
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 underline"
              >
                Lấy key miễn phí
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border border-amber-300 bg-white py-3 pr-11 pl-3.5 text-sm font-medium text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Hiện hoặc ẩn API key"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Key chỉ lưu cục bộ trên thiết bị của bạn. Toàn bộ giọng đọc `.wav` sau khi tạo sẽ được lưu offline vào máy để không tốn thêm lượt gọi API.
            </p>
          </div>

          {/* Voice Selection */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
              <Volume2 className="h-4 w-4 text-amber-500" />
              Giọng đọc AI tiếng Việt
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {VOICES.map((v) => {
                const selected = draft.ttsVoice === v.value;
                return (
                  <button
                    key={v.value}
                    type="button"
                    onClick={() => setDraft({ ...draft, ttsVoice: v.value })}
                    className={`rounded-2xl border-2 p-3 text-left transition active:scale-95 ${
                      selected
                        ? 'border-amber-400 bg-amber-50'
                        : 'border-slate-100 bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <div className="text-sm font-bold text-slate-800">{v.label}</div>
                    <div className="text-[11px] text-slate-500">{v.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reading Style Selection */}
          <div>
            <label className="mb-2 block text-sm font-bold text-slate-800">
              Phong cách đọc thơ & kể chuyện (AI)
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {READING_STYLES.map((st) => {
                const selected = (draft.readingStyle || 'warm') === st.value;
                return (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => setDraft({ ...draft, readingStyle: st.value })}
                    className={`rounded-2xl border-2 p-2.5 text-left transition active:scale-95 ${
                      selected
                        ? 'border-amber-400 bg-amber-50'
                        : 'border-slate-100 bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-800">{st.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{st.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Offline Speech preference */}
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <div className="text-sm font-bold text-slate-800">
                Ưu tiên giọng đọc có sẵn của máy (Offline)
              </div>
              <div className="text-xs text-slate-500">
                Bật nếu muốn tiết kiệm lượt gọi Gemini TTS Free Tier
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.preferOfflineSpeech}
              onChange={(e) => setDraft({ ...draft, preferOfflineSpeech: e.target.checked })}
              className="h-5 w-5 accent-amber-500"
            />
          </label>

          {/* Advanced model names */}
          <details className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <summary className="cursor-pointer text-xs font-bold text-slate-600">
              Tùy chỉnh tên Model Gemini (Nâng cao)
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Model đọc ảnh (Vision)</label>
                <input
                  type="text"
                  value={draft.visionModel}
                  onChange={(e) => setDraft({ ...draft, visionModel: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Model giọng đọc (TTS)</label>
                <input
                  type="text"
                  value={draft.ttsModel}
                  onChange={(e) => setDraft({ ...draft, ttsModel: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
                />
              </div>
            </div>
          </details>

          {/* Copy Gem prompt helper */}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-sky-900">
                  Mẹo: Dùng kèm Gem của gói Gemini Pro
                </div>
                <div className="text-[11px] text-sky-700">
                  Sao chép Prompt chuẩn để dán vào Gem, rồi dán JSON vào mục Quét sách.
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyGemPrompt}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-sky-700 shadow-2xs active:scale-95"
              >
                {copiedPrompt ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedPrompt ? 'Đã chép' : 'Chép Prompt'}
              </button>
            </div>
          </div>

          {/* Mobile PWA Hint */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              <strong>Cài như App điện thoại:</strong> Mở trang này bằng Safari (iPhone) chọn <em>Chia sẻ → Thêm vào màn hình chính</em>, hoặc Chrome (Android) chọn <em>Cài đặt ứng dụng</em>.
            </span>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl border border-slate-200 py-3.5 text-sm font-bold text-slate-600 active:scale-95"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 rounded-2xl bg-amber-500 py-3.5 text-sm font-extrabold text-white shadow-md shadow-amber-200 hover:bg-amber-600 active:scale-95"
          >
            Lưu cài đặt
          </button>
        </div>
      </div>
    </div>
  );
}
