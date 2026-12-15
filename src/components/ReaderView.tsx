import { useState, useEffect, useRef, useCallback, useMemo, memo, lazy, Suspense } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  Download,
  Music,
  Volume2,
  Loader2,
  BookOpen,
  MoonStar,
  SkipForward,
  CheckCircle2,
  WifiOff,
  Mic,
  Heart,
  Sparkles,
} from 'lucide-react';
import {
  VOICE_PERSONAS,
  getPersonaConfig,
  type AppSettings,
  type BookRecord,
  type FamilyRecordingRecord,
  type FamilyRole,
  type SpeechRate,
  type VoicePersona,
} from '../types/story';
import { getPalette } from '../utils/theme';
import { getFamilyRecordings } from '../services/db';
import { getBundledDemoVoiceUrl, hasBundledDemoVoice } from '../services/demoVoices';
import { getOrGenerateGeminiTts } from '../services/geminiTts';
import {
  speakLinesSequentially,
  speakSingleText,
  stopWebSpeech,
} from '../services/webSpeechFallback';
import { soundEngine } from '../services/soundEngine';
import { sanitizeFilename, triggerBlobDownload } from '../utils/wavEncoder';

const PracticeCorner = lazy(() =>
  import('./PracticeCorner').then((m) => ({ default: m.PracticeCorner }))
);
const FamilyVoicePanel = lazy(() =>
  import('./FamilyVoicePanel').then((m) => ({ default: m.FamilyVoicePanel }))
);

interface PoemLineButtonProps {
  index: number;
  icon: string;
  text: string;
  isHighlighted: boolean;
  highlightBg: string;
  highlightBorder: string;
  onTap: (text: string, index: number) => void;
  setButtonRef: (index: number, el: HTMLButtonElement | null) => void;
}

const PoemLineButton = memo(function PoemLineButton({
  index,
  icon,
  text,
  isHighlighted,
  highlightBg,
  highlightBorder,
  onTap,
  setButtonRef,
}: PoemLineButtonProps) {
  return (
    <button
      ref={(el) => setButtonRef(index, el)}
      type="button"
      onClick={() => onTap(text, index)}
      className={`flex min-h-[58px] w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3 text-left transition-colors duration-150 active:opacity-85 ${
        isHighlighted
          ? `${highlightBg} ${highlightBorder}`
          : 'border-transparent bg-slate-50/80'
      }`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-2xs">
        {icon}
      </span>
      <span
        className={`text-lg leading-snug sm:text-xl ${
          isHighlighted
            ? 'font-black text-slate-900'
            : 'font-bold text-slate-700'
        }`}
      >
        {text}
      </span>
    </button>
  );
});

interface ReaderViewProps {
  book: BookRecord;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onBack: () => void;
  playlistMode?: boolean;
  onTrackEnded?: () => void;
}

type ContentMode = 'poem' | 'story';

const SPEED_OPTIONS: { value: SpeechRate; label: string }[] = [
  { value: 0.85, label: 'Chậm 0.85x' },
  { value: 1, label: 'Vừa 1.0x' },
  { value: 1.15, label: 'Nhanh 1.15x' },
];

export function ReaderView({
  book,
  settings,
  onUpdateSettings,
  onBack,
  playlistMode = false,
  onTrackEnded,
}: ReaderViewProps) {
  const palette = getPalette(book.themeColor);

  const [mode, setMode] = useState<ContentMode>('poem');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState<number>(-1);
  const [statusLabel, setStatusLabel] = useState<string>(
    'Chọn Cô giáo, Mẹ, Bố, Bà, Ông để nghe ngay'
  );
  const [audioSourceKind, setAudioSourceKind] = useState<
    'ai' | 'offline' | 'family' | 'demo' | null
  >(null);
  const [cachedWavBlob, setCachedWavBlob] = useState<Blob | null>(null);
  const [familyRecordings, setFamilyRecordings] = useState<FamilyRecordingRecord[]>([]);
  const [showRecorder, setShowRecorder] = useState(false);

  const selectedPersona: VoicePersona = settings.voicePersona || 'teacher';
  const activePersonaCfg = getPersonaConfig(selectedPersona);
  const hasDemoForBook = hasBundledDemoVoice(book.id);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const stopWebSpeechRef = useRef<(() => void) | null>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastActiveLineRef = useRef<number>(-1);

  const setLineButtonRef = useCallback((idx: number, el: HTMLButtonElement | null) => {
    lineRefs.current[idx] = el;
  }, []);

  // Proportional character weights for smooth line highlighting during full-poem audio playback
  const lineTimings = useMemo(() => {
    const weights = book.lines.map((l) => Math.max(6, l.text.length + 5));
    const total = weights.reduce((acc, w) => acc + w, 0);
    let acc = 0;
    return weights.map((w) => {
      const start = acc / total;
      acc += w;
      const end = acc / total;
      return { start, end };
    });
  }, [book.lines]);

  const stopAllPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    stopWebSpeechRef.current?.();
    stopWebSpeechRef.current = null;
    stopWebSpeech();
    soundEngine.stopLullaby();
    lastActiveLineRef.current = -1;
    setIsPlaying(false);
    setActiveLineIdx(-1);
  }, []);

  // Cleanup when switching book or unmounting
  useEffect(() => {
    return () => {
      stopAllPlayback();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, [book.id, stopAllPlayback]);

  // Load family voice recordings for current book & mode
  const refreshFamilyRecordings = useCallback(
    async (preferRole?: FamilyRole) => {
      const list = await getFamilyRecordings(book.id, mode);
      setFamilyRecordings(list);
      if (preferRole) {
        onUpdateSettings({ voicePersona: preferRole });
      }
    },
    [book.id, mode, onUpdateSettings]
  );

  useEffect(() => {
    let active = true;
    void getFamilyRecordings(book.id, mode).then((list) => {
      if (!active) return;
      setFamilyRecordings(list);
    });
    return () => {
      active = false;
    };
  }, [book.id, mode]);

  // Keep playbackRate updated live
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = settings.speechRate;
    }
  }, [settings.speechRate]);

  // Toggle background music live while playing
  useEffect(() => {
    if (isPlaying && settings.bgMusicEnabled) {
      soundEngine.startLullaby();
    } else {
      soundEngine.stopLullaby();
    }
  }, [isPlaying, settings.bgMusicEnabled]);

  // Auto-scroll highlighted line only when it goes outside visible viewport (avoids jank on low-end GPUs)
  useEffect(() => {
    if (activeLineIdx < 0) return;
    const el = lineRefs.current[activeLineIdx];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const topSafe = 76;
    const bottomSafe = window.innerHeight - 96;
    if (rect.top < topSafe || rect.bottom > bottomSafe) {
      el.scrollIntoView({
        behavior: 'auto',
        block: 'center',
      });
    }
  }, [activeLineIdx]);

  const playWithWebSpeechFallback = useCallback(
    (targetMode: ContentMode, persona: VoicePersona, reasonNote?: string) => {
      const cfg = getPersonaConfig(persona);
      setAudioSourceKind('offline');
      setStatusLabel(
        reasonNote || `Đang đọc bằng ${cfg.label} (Giọng thiết bị – thu lại sau nếu muốn)`
      );
      setIsPlaying(true);

      let hadError = false;
      const handleSpeechError = (errMsg: string) => {
        hadError = true;
        setStatusLabel(errMsg);
      };

      if (targetMode === 'poem') {
        const texts = book.lines.map((l) => l.text);
        stopWebSpeechRef.current = speakLinesSequentially(
          texts,
          settings.speechRate,
          (idx) => setActiveLineIdx(idx),
          () => {
            setIsPlaying(false);
            setActiveLineIdx(-1);
            soundEngine.stopLullaby();
            if (!hadError) {
              setStatusLabel(`Đã đọc xong bài thơ (${cfg.label})`);
            }
            onTrackEnded?.();
          },
          handleSpeechError,
          persona
        );
      } else {
        speakSingleText(
          book.storyAdaptation,
          settings.speechRate,
          () => {
            setIsPlaying(false);
            soundEngine.stopLullaby();
            if (!hadError) {
              setStatusLabel(`Đã kể xong câu chuyện (${cfg.label})`);
            }
            onTrackEnded?.();
          },
          handleSpeechError,
          persona
        );
      }
    },
    [book.lines, book.storyAdaptation, settings.speechRate, onTrackEnded]
  );

  const playAudioUrlOrBlob = useCallback(
    async (
      source: Blob | string,
      targetMode: ContentMode,
      sourceKind: 'ai' | 'family' | 'demo',
      playingText: string,
      endedText: string
    ) => {
      setAudioSourceKind(sourceKind);

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }

      let url: string;
      if (typeof source === 'string') {
        url = source;
      } else {
        url = URL.createObjectURL(source);
        audioUrlRef.current = url;
      }

      const audio = new Audio(url);
      audio.playbackRate = settings.speechRate;
      audioRef.current = audio;

      audio.ontimeupdate = () => {
        if (targetMode !== 'poem' || !audio.duration || !Number.isFinite(audio.duration)) return;
        const titleFraction = sourceKind === 'family' ? 0.02 : 0.12;
        const progress = audio.currentTime / audio.duration;
        let nextIdx = -1;
        if (progress < titleFraction) {
          nextIdx = 0;
        } else {
          const adjusted = (progress - titleFraction) / (1 - titleFraction);
          nextIdx = lineTimings.findIndex((t) => adjusted >= t.start && adjusted < t.end);
        }
        if (nextIdx >= 0 && nextIdx !== lastActiveLineRef.current) {
          lastActiveLineRef.current = nextIdx;
          setActiveLineIdx(nextIdx);
        }
      };

      audio.onended = () => {
        lastActiveLineRef.current = -1;
        setIsPlaying(false);
        setActiveLineIdx(-1);
        soundEngine.stopLullaby();
        setStatusLabel(endedText);
        onTrackEnded?.();
      };

      setIsLoadingAudio(false);
      setIsPlaying(true);
      setStatusLabel(playingText);

      await audio.play();
    },
    [settings.speechRate, lineTimings, onTrackEnded]
  );

  const startPlayback = useCallback(
    async (targetMode: ContentMode, overridePersona?: VoicePersona) => {
      stopAllPlayback();

      const persona = overridePersona ?? selectedPersona;
      const personaCfg = getPersonaConfig(persona);

      // 1. User's real recorded family voice (highest priority when recorded)
      if (persona !== 'teacher') {
        const rec = familyRecordings.find(
          (r) => r.role === persona && r.mode === targetMode
        );
        if (rec) {
          try {
            await playAudioUrlOrBlob(
              rec.blob,
              targetMode,
              'family',
              `Đang phát ${personaCfg.label} (Giọng thật đã thu ❤️)`,
              `Đã nghe xong ${personaCfg.label} ❤️`
            );
            return;
          } catch {
            setStatusLabel('Không phát được bản thu – chuyển sang giọng mẫu');
          }
        }
      }

      // 2. Gemini AI TTS (if API Key configured & online & not preferring offline)
      const useGemini =
        Boolean(settings.apiKey.trim()) &&
        !settings.preferOfflineSpeech &&
        navigator.onLine;

      if (useGemini) {
        const fullText =
          targetMode === 'poem'
            ? `${book.title}.\n\n${book.lines.map((l) => l.text).join('\n')}`
            : `${book.title}.\n\n${book.storyAdaptation}`;

        setIsLoadingAudio(true);
        setStatusLabel(`${personaCfg.emoji} ${personaCfg.label} AI đang chuẩn bị giọng đọc...`);

        try {
          const res = await getOrGenerateGeminiTts({
            apiKey: settings.apiKey,
            bookId: book.id,
            kind: targetMode,
            text: fullText,
            voice: settings.ttsVoice,
            persona,
            readingStyle: settings.readingStyle,
            model: settings.ttsModel,
          });

          setCachedWavBlob(res.blob);
          await playAudioUrlOrBlob(
            res.blob,
            targetMode,
            'ai',
            res.fromCache
              ? `Đang phát ${personaCfg.label} AI (đã lưu offline ✓)`
              : `Đang phát ${personaCfg.label} AI tiếng Việt`,
            `Đã đọc xong (${personaCfg.label} AI) ✓`
          );
          return;
        } catch {
          setIsLoadingAudio(false);
          // Fall through smoothly to bundled demo voice or multi-persona native TTS
        }
      }

      // 3. Pre-bundled distinct Vietnamese Demo Voices on sample books (instant, offline, 5 distinct voices!)
      const demoUrl = getBundledDemoVoiceUrl(book.id, targetMode, persona);
      if (demoUrl) {
        try {
          await playAudioUrlOrBlob(
            demoUrl,
            targetMode,
            'demo',
            `Đang phát ${personaCfg.label} (Giọng mẫu thử – bấm Thu giọng thật để đổi sau)`,
            `Đã đọc xong bằng ${personaCfg.label} (Giọng mẫu)`
          );
          return;
        } catch {
          // Fall through to native TTS if asset failed
        }
      }

      // 4. Native Android Google TTS / Web Speech multi-persona fallback (works for any newly scanned book!)
      playWithWebSpeechFallback(
        targetMode,
        persona,
        `Đang đọc bằng ${personaCfg.label} (${!navigator.onLine ? 'Offline' : 'Giọng máy đa vai'})`
      );
    },
    [
      stopAllPlayback,
      selectedPersona,
      familyRecordings,
      playAudioUrlOrBlob,
      settings,
      book,
      playWithWebSpeechFallback,
    ]
  );

  // Auto-start when playlist advances to a new book
  useEffect(() => {
    if (playlistMode) {
      void startPlayback('poem');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, playlistMode]);

  const handleTogglePlay = () => {
    if (isLoadingAudio) return;
    if (isPlaying) {
      stopAllPlayback();
      setStatusLabel('Đã tạm dừng');
    } else {
      void startPlayback(mode);
    }
  };

  const handleSelectPersona = (persona: VoicePersona) => {
    onUpdateSettings({ voicePersona: persona });
    setCachedWavBlob(null);
    void startPlayback(mode, persona);
  };

  const handleSwitchMode = (nextMode: ContentMode) => {
    if (nextMode === mode) return;
    stopAllPlayback();
    setCachedWavBlob(null);
    setMode(nextMode);
    setStatusLabel(
      nextMode === 'poem' ? 'Chế độ đọc nguyên văn' : 'Chế độ kể thành chuyện'
    );
  };

  const handleLineTap = useCallback(
    (lineText: string, index: number) => {
      stopAllPlayback();
      soundEngine.playTapPop();
      lastActiveLineRef.current = index;
      setActiveLineIdx(index);
      setStatusLabel(
        `${activePersonaCfg.emoji} ${activePersonaCfg.shortLabel} đọc câu ${index + 1}...`
      );
      speakSingleText(
        lineText,
        settings.speechRate,
        () => {
          lastActiveLineRef.current = -1;
          setActiveLineIdx(-1);
          setStatusLabel('Chạm vào câu bất kỳ để nghe lại');
        },
        undefined,
        selectedPersona
      );
    },
    [stopAllPlayback, activePersonaCfg.emoji, activePersonaCfg.shortLabel, settings.speechRate, selectedPersona]
  );

  const handleDownloadWav = async () => {
    if (cachedWavBlob) {
      triggerBlobDownload(
        cachedWavBlob,
        `${sanitizeFilename(book.title)}-${mode}-${selectedPersona}.wav`
      );
      return;
    }

    const demoUrl = getBundledDemoVoiceUrl(book.id, mode, selectedPersona);
    if (!settings.apiKey.trim() && demoUrl) {
      try {
        const resp = await fetch(demoUrl);
        const blob = await resp.blob();
        triggerBlobDownload(
          blob,
          `${sanitizeFilename(book.title)}-${mode}-${selectedPersona}.mp3`
        );
        setStatusLabel(`Đã tải file giọng mẫu ${activePersonaCfg.label} ✓`);
        return;
      } catch {
        // Ignore and show message below
      }
    }

    if (!settings.apiKey.trim()) {
      setStatusLabel('Cần nhập Gemini API Key để tạo & tải file .wav cho sách mới');
      return;
    }

    setIsLoadingAudio(true);
    setStatusLabel('Đang tạo file .wav để tải về...');
    try {
      const fullText =
        mode === 'poem'
          ? `${book.title}. ${book.lines.map((l) => l.text).join('.\n')}`
          : `${book.title}. ${book.storyAdaptation}`;

      const res = await getOrGenerateGeminiTts({
        apiKey: settings.apiKey,
        bookId: book.id,
        kind: mode,
        text: fullText,
        voice: settings.ttsVoice,
        persona: selectedPersona,
        readingStyle: settings.readingStyle,
        model: settings.ttsModel,
      });
      setCachedWavBlob(res.blob);
      triggerBlobDownload(
        res.blob,
        `${sanitizeFilename(book.title)}-${mode}-${selectedPersona}.wav`
      );
      setStatusLabel('Đã tải file âm thanh .wav ✓');
    } catch {
      setStatusLabel('Chưa tải được file .wav – kiểm tra mạng hoặc API Key');
    } finally {
      setIsLoadingAudio(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopAllPlayback();
            onBack();
          }}
          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-extrabold text-slate-700 shadow-2xs active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
          Thư viện
        </button>

        {playlistMode && onTrackEnded && (
          <button
            type="button"
            onClick={() => {
              stopAllPlayback();
              onTrackEnded();
            }}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-indigo-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm active:scale-95"
          >
            <SkipForward className="h-4 w-4" />
            Bài tiếp theo
          </button>
        )}
      </div>

      {/* Book Header Card */}
      <div
        className={`rounded-3xl border-2 ${palette.cardBorder} bg-gradient-to-br ${palette.gradientHeader} p-5 shadow-sm`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              className={`inline-flex items-center gap-1 rounded-full ${palette.badgeBg} px-3 py-1 text-xs font-extrabold ${palette.badgeText}`}
            >
              {book.category === 'poem' ? '🎵 Thơ thiếu nhi' : '📖 Truyện kể'}
            </span>
            <h1 className="mt-2 text-2xl font-black text-slate-800 sm:text-3xl">
              {book.title}
            </h1>
            <p className="mt-0.5 text-sm font-bold text-slate-600">
              Tác giả: {book.author}
            </p>
          </div>
          {book.coverDataUrl && (
            <img
              src={book.coverDataUrl}
              alt={book.title}
              className="h-20 w-16 shrink-0 rounded-2xl border-2 border-white object-cover shadow-md"
            />
          )}
        </div>

        {/* Mode Switcher (no backdrop-blur for 60 FPS WebView) */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-white/95 p-1.5">
          <button
            type="button"
            onClick={() => handleSwitchMode('poem')}
            className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition active:scale-95 ${
              mode === 'poem'
                ? `${palette.accentBg} text-white shadow-sm`
                : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Đọc nguyên văn
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('story')}
            className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition active:scale-95 ${
              mode === 'story'
                ? `${palette.accentBg} text-white shadow-sm`
                : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <MoonStar className="h-4 w-4" />
            Kể thành chuyện
          </button>
        </div>
      </div>

      {/* Audio Player Control Card */}
      <div
        className={`rounded-3xl border-2 ${palette.cardBorder} bg-white p-4 shadow-sm`}
      >
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={isLoadingAudio}
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl ${palette.accentBg} ${palette.accentHover} text-white shadow-md transition active:scale-95 disabled:opacity-60`}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát giọng đọc'}
          >
            {isLoadingAudio ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-7 w-7 fill-current" />
            ) : (
              <Play className="ml-1 h-7 w-7 fill-current" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {isPlaying && (
                <div className="soundwave-wrap flex h-4 items-end gap-0.5" aria-hidden="true">
                  <span className={`w-1 h-full rounded-full ${palette.accentBg} animate-wave-1`} />
                  <span className={`w-1 h-full rounded-full ${palette.accentBg} animate-wave-2`} />
                  <span className={`w-1 h-full rounded-full ${palette.accentBg} animate-wave-3`} />
                  <span className={`w-1 h-full rounded-full ${palette.accentBg} animate-wave-4`} />
                </div>
              )}
              <span className="truncate text-sm font-extrabold text-slate-800">
                {isPlaying
                  ? `${activePersonaCfg.emoji} ${activePersonaCfg.label} đang ${mode === 'poem' ? 'đọc thơ' : 'kể chuyện'}...`
                  : `Đang chọn: ${activePersonaCfg.emoji} ${activePersonaCfg.label} (${activePersonaCfg.desc})`}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              {audioSourceKind === 'family' ? (
                <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500" />
              ) : audioSourceKind === 'demo' ? (
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              ) : audioSourceKind === 'ai' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : audioSourceKind === 'offline' ? (
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              )}
              <span className="truncate">{statusLabel}</span>
            </div>
          </div>
        </div>

        {/* Always-Visible 5-Persona Voice Picker: Cô giáo + Mẹ + Bố + Bà + Ông */}
        <div className="mt-3.5 border-t border-slate-100 pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-700">
              🎙️ Chọn giọng người đọc (chạm để đổi giọng ngay):
            </span>
            <button
              type="button"
              onClick={() => setShowRecorder((s) => !s)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold transition active:scale-95 ${
                showRecorder
                  ? 'border-rose-500 bg-rose-500 text-white'
                  : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              <Mic className="h-3 w-3" />
              Thu giọng thật
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {VOICE_PERSONAS.map((p) => {
              const isSelected = selectedPersona === p.persona;
              const hasRealRecording =
                p.persona !== 'teacher' &&
                familyRecordings.some((r) => r.role === p.persona);

              let badgeLabel = settings.apiKey.trim()
                ? 'AI'
                : hasDemoForBook
                  ? 'Mẫu'
                  : 'Máy';
              if (hasRealRecording) {
                badgeLabel = 'Thật';
              }

              return (
                <button
                  key={p.persona}
                  type="button"
                  onClick={() => handleSelectPersona(p.persona)}
                  className={`relative flex min-h-[68px] flex-col items-center justify-center rounded-2xl border-2 px-1 py-2 text-center transition active:scale-95 ${
                    isSelected
                      ? 'border-amber-400 bg-amber-50 text-amber-950 shadow-xs ring-2 ring-amber-200/70'
                      : 'border-slate-100 bg-slate-50/80 text-slate-700 hover:border-amber-200 hover:bg-white'
                  }`}
                >
                  {hasRealRecording && (
                    <span
                      className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-white"
                      title="Đã thu giọng thật"
                    >
                      <Heart className="h-2.5 w-2.5 fill-current" />
                    </span>
                  )}
                  <span className="text-xl leading-none">{p.emoji}</span>
                  <span className="mt-1 text-[11px] leading-tight font-extrabold">
                    {p.shortLabel}
                  </span>
                  <span
                    className={`mt-0.5 rounded-full px-1.5 py-0.2 text-[9px] font-bold ${
                      hasRealRecording
                        ? 'bg-rose-100 text-rose-700'
                        : isSelected
                          ? 'bg-amber-200/80 text-amber-900'
                          : 'bg-white text-slate-400'
                    }`}
                  >
                    {badgeLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Speed + Music Box + Download WAV */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateSettings({ speechRate: opt.value })}
                className={`min-h-[38px] rounded-xl px-2.5 text-xs font-bold transition active:scale-95 ${
                  settings.speechRate === opt.value
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ bgMusicEnabled: !settings.bgMusicEnabled })
              }
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border-2 px-3 py-1.5 text-xs font-extrabold transition active:scale-95 ${
                settings.bgMusicEnabled
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              <Music className="h-4 w-4" />
              Hộp nhạc {settings.bgMusicEnabled ? 'Bật' : 'Tắt'}
            </button>

            <button
              type="button"
              onClick={handleDownloadWav}
              disabled={isLoadingAudio}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50 active:scale-95 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Tải file
            </button>
          </div>
        </div>
      </div>

      {/* Family Voice Recorder Drawer (lazy-loaded only when opened) */}
      {showRecorder && (
        <Suspense fallback={null}>
          <FamilyVoicePanel
            bookId={book.id}
            mode={mode}
            initialRole={selectedPersona !== 'teacher' ? selectedPersona : 'mom'}
            recordings={familyRecordings}
            onRecordingsChanged={refreshFamilyRecordings}
            onSelectRoleToPlay={(role) => {
              onUpdateSettings({ voicePersona: role });
              void startPlayback(mode, role);
            }}
            onPauseMainAudio={stopAllPlayback}
            onClose={() => setShowRecorder(false)}
          />
        </Suspense>
      )}

      {/* Main Content Area: Poem Lines OR Story Adaptation */}
      {mode === 'poem' ? (
        <div
          className={`rounded-3xl border-2 ${palette.cardBorder} bg-white p-4 sm:p-6 shadow-sm`}
        >
          <p className="mb-3 text-center text-xs font-bold text-slate-400">
            💡 Bé chạm vào bất kỳ dòng nào để nghe đọc riêng câu đó nhé!
          </p>
          <div className="space-y-2.5">
            {book.lines.map((line, idx) => (
              <PoemLineButton
                key={`${idx}-${line.text}`}
                index={idx}
                icon={line.icon}
                text={line.text}
                isHighlighted={activeLineIdx === idx}
                highlightBg={palette.highlightBg}
                highlightBorder={palette.highlightBorder}
                onTap={handleLineTap}
                setButtonRef={setLineButtonRef}
              />
            ))}
          </div>
        </div>
      ) : (
        <div
          className={`rounded-3xl border-2 ${palette.cardBorder} bg-white p-6 shadow-sm`}
        >
          <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-amber-700">
            <MoonStar className="h-5 w-5" />
            Chuyện kể cho bé nghe
          </div>
          <p className="text-lg leading-relaxed font-semibold text-slate-700 sm:text-xl sm:leading-loose">
            {book.storyAdaptation}
          </p>
        </div>
      )}

      {/* Interactive Practice Corner */}
      <Suspense fallback={null}>
        <PracticeCorner
          bookId={book.id}
          prompts={book.interactivePrompts}
          themeColor={book.themeColor}
          settings={settings}
          onPauseMainAudio={stopAllPlayback}
        />
      </Suspense>
    </div>
  );
}
