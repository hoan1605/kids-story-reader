import { useState, useRef, useEffect } from 'react';
import {
  Camera,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Sparkles,
  Loader2,
  Check,
  FileJson,
  Edit3,
  KeyRound,
  AlertCircle,
} from 'lucide-react';
import type { AppSettings, BookRecord, StoryData, ThemeColor } from '../types/story';
import { processBookImage } from '../utils/imageProcessor';
import { analyzeBookImage, parseManualStoryJson } from '../services/geminiVision';

interface ScannerViewProps {
  settings: AppSettings;
  onOpenSettings: () => void;
  onBookCreated: (book: BookRecord) => void;
}

const THEME_OPTIONS: { value: ThemeColor; label: string; dot: string }[] = [
  { value: 'amber', label: 'Vàng ấm', dot: 'bg-amber-400' },
  { value: 'emerald', label: 'Xanh lá', dot: 'bg-emerald-400' },
  { value: 'sky', label: 'Xanh trời', dot: 'bg-sky-400' },
  { value: 'rose', label: 'Hồng phấn', dot: 'bg-rose-400' },
];

export function ScannerView({
  settings,
  onOpenSettings,
  onBookCreated,
}: ScannerViewProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [rawImageUrl, setRawImageUrl] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | undefined>(undefined);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Review / Edit draft after OCR or manual JSON
  const [draft, setDraft] = useState<StoryData | null>(null);
  const [linesText, setLinesText] = useState('');

  // Manual JSON / Paste from Gem tab
  const [showJsonPaste, setShowJsonPaste] = useState(false);
  const [jsonInput, setJsonInput] = useState('');

  const objectUrlRef = useRef<string | null>(null);

  const revokeRawObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokeRawObjectUrl();
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setDraft(null);
    setRotation(0);
    revokeRawObjectUrl();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setRawImageUrl(url);
    e.target.value = '';
  };

  const handleAnalyze = async () => {
    if (!rawImageUrl) return;
    if (!settings.apiKey.trim()) {
      setErrorMsg('Bạn chưa nhập Gemini API Key (Free Tier). Bấm "Cài đặt" để thêm key miễn phí nhé!');
      return;
    }

    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const processed = await processBookImage(rawImageUrl, rotation, 1500);
      setThumbnailUrl(processed.thumbnailDataUrl);

      const story = await analyzeBookImage(
        settings.apiKey,
        processed.base64,
        processed.mimeType,
        settings.visionModel
      );
      setDraft(story);
      setLinesText(story.lines.map((l) => `${l.icon} ${l.text}`).join('\n'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra khi phân tích ảnh.';
      if (msg.includes('429') || msg.toLowerCase().includes('quota')) {
        setErrorMsg('Đã chạm giới hạn lượt gọi Free Tier trong phút này. Ba mẹ đợi khoảng 1 phút rồi thử lại nhé!');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleParseManualJson = () => {
    setErrorMsg(null);
    try {
      const story = parseManualStoryJson(jsonInput);
      setDraft(story);
      setLinesText(story.lines.map((l) => `${l.icon} ${l.text}`).join('\n'));
      setShowJsonPaste(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Lỗi đọc JSON: ${err.message}`
          : 'Đoạn JSON chưa đúng định dạng.'
      );
    }
  };

  const handleSaveBook = () => {
    if (!draft) return;

    const parsedLines = linesText
      .split('\n')
      .map((raw) => raw.trim())
      .filter(Boolean)
      .map((line, idx) => {
        // Keep leading emoji if present, otherwise reuse original icon or sparkle
        const match = line.match(/^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s+(.*)$/u);
        if (match) {
          return { icon: match[1], text: match[2].trim() };
        }
        return {
          icon: draft.lines[idx]?.icon || '✨',
          text: line,
        };
      });

    if (parsedLines.length === 0) {
      setErrorMsg('Nội dung bài thơ/truyện không được để trống.');
      return;
    }

    const now = Date.now();
    const newBook: BookRecord = {
      ...draft,
      id: `book-${now}`,
      lines: parsedLines,
      coverDataUrl: thumbnailUrl,
      createdAt: now,
      updatedAt: now,
    };

    onBookCreated(newBook);
  };

  // Step 2: Review & Quick Edit form
  if (draft) {
    return (
      <div className="space-y-4 pb-6">
        <div className="rounded-3xl border-2 border-emerald-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <Edit3 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-slate-800">
                Kiểm tra & Chỉnh sửa nhanh
              </h2>
              <p className="text-xs text-slate-500">
                Ba mẹ sửa lại nếu sách bị mờ hoặc thiếu chữ trước khi lưu cho bé nhé!
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Tiêu đề</label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-amber-400 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Tác giả</label>
                <input
                  type="text"
                  value={draft.author}
                  onChange={(e) => setDraft({ ...draft, author: e.target.value })}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-amber-400 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">Màu trang sách</label>
              <div className="flex flex-wrap gap-2">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setDraft({ ...draft, themeColor: t.value })}
                    className={`inline-flex items-center gap-2 rounded-2xl border-2 px-3.5 py-2 text-xs font-bold transition active:scale-95 ${
                      draft.themeColor === t.value
                        ? 'border-slate-800 bg-slate-800 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <span className={`h-3 w-3 rounded-full ${t.dot}`} />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Nội dung từng dòng (mỗi dòng 1 câu, có thể giữ biểu tượng ở đầu)
              </label>
              <textarea
                rows={7}
                value={linesText}
                onChange={(e) => setLinesText(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed font-semibold text-slate-800 outline-none focus:border-amber-400 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Chế độ "Kể thành chuyện" cho bé 3–5 tuổi
              </label>
              <textarea
                rows={3}
                value={draft.storyAdaptation}
                onChange={(e) => setDraft({ ...draft, storyAdaptation: e.target.value })}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700 outline-none focus:border-amber-400 focus:bg-white"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {errorMsg}
            </div>
          )}

          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="flex-1 rounded-2xl border-2 border-slate-200 py-3.5 text-sm font-bold text-slate-600 active:scale-95"
            >
              Quay lại
            </button>
            <button
              type="button"
              onClick={handleSaveBook}
              className="flex flex-[2] items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-base font-extrabold text-white shadow-md shadow-emerald-200 hover:bg-emerald-600 active:scale-95"
            >
              <Check className="h-5 w-5" />
              Lưu & Đọc cho bé nghe
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 1: Capture / Upload Image
  return (
    <div className="space-y-4 pb-6">
      {!settings.apiKey.trim() && (
        <div className="flex items-center justify-between gap-3 rounded-3xl border-2 border-amber-300 bg-amber-50 p-4">
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-xs text-amber-900">
              <strong className="block text-sm">Chưa có Gemini API Key (Miễn phí)</strong>
              Nhập key Free Tier để chụp ảnh đọc sách tự động, hoặc dùng mục <em>Dán JSON</em> bên dưới.
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 rounded-2xl bg-amber-500 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-xs active:scale-95"
          >
            Nhập Key
          </button>
        </div>
      )}

      <div className="rounded-3xl border-2 border-amber-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 text-center">
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-3xl bg-amber-100 text-3xl">
            📸
          </div>
          <h2 className="text-xl font-extrabold text-slate-800">
            Quét Trang Sách Của Bé
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Chụp 1 trang thơ hoặc truyện thiếu nhi, AI sẽ tự đọc chữ và tạo giọng kể ấm áp
          </p>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {!rawImageUrl ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50/70 p-5 text-amber-900 transition hover:bg-amber-100/70 active:scale-95"
            >
              <Camera className="h-9 w-9 text-amber-600" />
              <span className="text-base font-extrabold">Chụp ảnh trực tiếp</span>
              <span className="text-xs text-amber-700">Mở camera điện thoại</span>
            </button>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-sky-300 bg-sky-50/70 p-5 text-sky-900 transition hover:bg-sky-100/70 active:scale-95"
            >
              <ImagePlus className="h-9 w-9 text-sky-600" />
              <span className="text-base font-extrabold">Chọn từ thư viện</span>
              <span className="text-xs text-sky-700">Ảnh chụp sẵn trên máy</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative flex max-h-[360px] items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 p-3">
              <img
                src={rawImageUrl}
                alt="Trang sách đã chọn"
                style={{ transform: `rotate(${rotation}deg)` }}
                className="max-h-[320px] rounded-2xl object-contain transition-transform duration-200"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setRotation((r) => r - 90)}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
                Xoay trái
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => r + 90)}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 active:scale-95"
              >
                <RotateCw className="h-4 w-4" />
                Xoay phải
              </button>
              <button
                type="button"
                onClick={() => {
                  revokeRawObjectUrl();
                  setRawImageUrl(null);
                  setRotation(0);
                  setErrorMsg(null);
                }}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 active:scale-95"
              >
                Chọn ảnh khác
              </button>
            </div>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={handleAnalyze}
              className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-3xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-4 text-base font-extrabold text-white shadow-lg shadow-amber-200 transition hover:brightness-105 active:scale-95 disabled:opacity-60"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  AI đang đọc trang sách...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" />
                  Phân tích trang sách bằng AI
                </>
              )}
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-bold text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Manual JSON Paste option (for Gemini Pro Gem users) */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs">
        <button
          type="button"
          onClick={() => setShowJsonPaste((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-100 text-sky-600">
              <FileJson className="h-5 w-5" />
            </span>
            <div>
              <div className="text-sm font-extrabold text-slate-800">
                Dán JSON từ Gem (Gemini Pro)
              </div>
              <div className="text-xs text-slate-500">
                Không cần API Key — dán kết quả JSON bạn tạo trên web Gemini
              </div>
            </div>
          </div>
          <span className="text-xs font-bold text-sky-600">
            {showJsonPaste ? 'Thu gọn' : 'Mở'}
          </span>
        </button>

        {showJsonPaste && (
          <div className="mt-3 space-y-3">
            <textarea
              rows={5}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='Dán đoạn JSON dạng { "title": "...", "lines": [...] } vào đây...'
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 outline-none focus:border-sky-400 focus:bg-white"
            />
            <button
              type="button"
              onClick={handleParseManualJson}
              className="w-full rounded-2xl bg-sky-500 py-3 text-sm font-extrabold text-white active:scale-95"
            >
              Nhập bài từ JSON
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
