import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
} from 'lucide-react';
import {
  FAMILY_PROFILES,
  type AppSettings,
  type BookRecord,
  type FamilyRecordingRecord,
  type FamilyRole,
  type SpeechRate,
} from '../types/story';
import { getPalette } from '../utils/theme';
import { getFamilyRecordings } from '../services/db';
import { getOrGenerateGeminiTts } from '../services/geminiTts';
import {
  speakLinesSequentially,
  speakSingleText,
  stopWebSpeech,
} from '../services/webSpeechFallback';
import { soundEngine } from '../services/soundEngine';
import { sanitizeFilename, triggerBlobDownload } from '../utils/wavEncoder';
import { PracticeCorner } from './PracticeCorner';
import { FamilyVoicePanel } from './FamilyVoicePanel';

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
  const [statusLabel, setStatusLabel] = useState<string>('Chạm nút Phát để nghe');
  const [audioSourceKind, setAudioSourceKind] = useState<'ai' | 'offline' | 'family' | null>(null);
  const [cachedWavBlob, setCachedWavBlob] = useState<Blob | null>(null);
  const [familyRecordings, setFamilyRecordings] = useState<FamilyRecordingRecord[]>([]);
  const [selectedVoiceSource, setSelectedVoiceSource] = useState<'auto' | FamilyRole>('auto');
  const [showRecorder, setShowRecorder] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const stopWebSpeechRef = useRef<(() => void) | null>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Proportional character weights for smooth line highlighting during full-poem WAV playback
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
      if (preferRole && list.some((r) => r.role === preferRole)) {
        setSelectedVoiceSource(preferRole);
      } else if (
        selectedVoiceSource !== 'auto' &&
        !list.some((r) => r.role === selectedVoiceSource)
      ) {
        setSelectedVoiceSource('auto');
      }
    },
    [book.id, mode, selectedVoiceSource]
  );

  useEffect(() => {
    let active = true;
    void getFamilyRecordings(book.id, mode).then((list) => {
      if (!active) return;
      setFamilyRecordings(list);
      setSelectedVoiceSource((prev) =>
        prev !== 'auto' && !list.some((r) => r.role === prev) ? 'auto' : prev
      );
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

  // Auto-scroll highlighted line smoothly into view
  useEffect(() => {
    if (activeLineIdx >= 0 && lineRefs.current[activeLineIdx]) {
      lineRefs.current[activeLineIdx]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [activeLineIdx]);

  const playWithWebSpeechFallback = useCallback(
    (targetMode: ContentMode, reasonNote?: string) => {
      setAudioSourceKind('offline');
      setStatusLabel(reasonNote || 'Đang đọc bằng giọng thiết bị (Offline)');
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
              setStatusLabel('Đã đọc xong bài thơ');
            }
            onTrackEnded?.();
          },
          handleSpeechError
        );
      } else {
        speakSingleText(
          book.storyAdaptation,
          settings.speechRate,
          () => {
            setIsPlaying(false);
            soundEngine.stopLullaby();
            if (!hadError) {
              setStatusLabel('Đã kể xong câu chuyện');
            }
            onTrackEnded?.();
          },
          handleSpeechError
        );
      }
    },
    [book.lines, book.storyAdaptation, settings.speechRate, onTrackEnded]
  );

  const playAudioBlob = useCallback(
    async (
      blob: Blob,
      targetMode: ContentMode,
      sourceKind: 'ai' | 'family',
      playingText: string,
      endedText: string
    ) => {
      setAudioSourceKind(sourceKind);

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;

      const audio = new Audio(url);
      audio.playbackRate = settings.speechRate;
      audioRef.current = audio;

      audio.ontimeupdate = () => {
        if (targetMode !== 'poem' || !audio.duration || !Number.isFinite(audio.duration)) return;
        const titleFraction = sourceKind === 'ai' ? 0.08 : 0.02;
        const progress = audio.currentTime / audio.duration;
        if (progress < titleFraction) {
          setActiveLineIdx(0);
          return;
        }
        const adjusted = (progress - titleFraction) / (1 - titleFraction);
        const idx = lineTimings.findIndex((t) => adjusted >= t.start && adjusted < t.end);
        if (idx >= 0) {
          setActiveLineIdx(idx);
        }
      };

      audio.onended = () => {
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
    async (targetMode: ContentMode, overrideVoice?: 'auto' | FamilyRole) => {
      stopAllPlayback();

      const voiceChoice = overrideVoice ?? selectedVoiceSource;
      if (voiceChoice !== 'auto') {
        const rec = familyRecordings.find(
          (r) => r.role === voiceChoice && r.mode === targetMode
        );
        if (rec) {
          const profile = FAMILY_PROFILES.find((p) => p.role === voiceChoice);
          try {
            await playAudioBlob(
              rec.blob,
              targetMode,
              'family',
              `Đang phát ${profile?.label ?? 'giọng người thân'} ❤️`,
              `Đã nghe xong ${profile?.label ?? 'bản thu'} ❤️`
            );
            return;
          } catch {
            setStatusLabel('Không phát được bản thu – chuyển sang giọng đọc mặc định');
          }
        }
      }

      const fullText =
        targetMode === 'poem'
          ? `${book.title}.\n\n${book.lines.map((l) => l.text).join('\n')}`
          : `${book.title}.\n\n${book.storyAdaptation}`;

      const useGemini =
        Boolean(settings.apiKey.trim()) &&
        !settings.preferOfflineSpeech &&
        navigator.onLine;

      if (!useGemini) {
        playWithWebSpeechFallback(
          targetMode,
          !navigator.onLine
            ? 'Mất mạng – đang dùng giọng offline'
            : !settings.apiKey.trim()
              ? 'Đang dùng giọng thiết bị (thêm API Key hoặc thu âm để hay hơn)'
              : 'Đang đọc bằng giọng thiết bị'
        );
        return;
      }

      setIsLoadingAudio(true);
      setStatusLabel('Cô giáo AI đang chuẩn bị giọng đọc...');

      try {
        const res = await getOrGenerateGeminiTts({
          apiKey: settings.apiKey,
          bookId: book.id,
          kind: targetMode,
          text: fullText,
          voice: settings.ttsVoice,
          readingStyle: settings.readingStyle,
          model: settings.ttsModel,
        });

        setCachedWavBlob(res.blob);
        await playAudioBlob(
          res.blob,
          targetMode,
          'ai',
          res.fromCache
            ? 'Đang phát giọng AI (đã lưu offline ✓)'
            : 'Đang phát giọng đọc AI tiếng Việt',
          res.fromCache ? 'Đã lưu offline ✓' : 'Đọc xong rồi! Bé ngoan quá!'
        );
      } catch (err) {
        setIsLoadingAudio(false);
        const msg = err instanceof Error ? err.message : '';
        const note = msg.includes('429')
          ? 'Tạm hết lượt Free Tier TTS – chuyển sang giọng máy'
          : 'Không gọi được giọng AI – chuyển sang giọng máy';
        playWithWebSpeechFallback(targetMode, note);
      }
    },
    [
      stopAllPlayback,
      selectedVoiceSource,
      familyRecordings,
      playAudioBlob,
      book,
      settings,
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

  const handleSwitchMode = (nextMode: ContentMode) => {
    if (nextMode === mode) return;
    stopAllPlayback();
    setCachedWavBlob(null);
    setMode(nextMode);
    setStatusLabel(
      nextMode === 'poem' ? 'Chế độ đọc nguyên văn' : 'Chế độ kể thành chuyện'
    );
  };

  const handleLineTap = (lineText: string, index: number) => {
    stopAllPlayback();
    soundEngine.playTapPop();
    setActiveLineIdx(index);
    setStatusLabel(`Đang đọc câu ${index + 1}...`);
    speakSingleText(lineText, settings.speechRate, () => {
      setActiveLineIdx(-1);
      setStatusLabel('Chạm vào câu bất kỳ để nghe lại');
    });
  };

  const handleDownloadWav = async () => {
    if (cachedWavBlob) {
      triggerBlobDownload(
        cachedWavBlob,
        `${sanitizeFilename(book.title)}-${mode}.wav`
      );
      return;
    }

    if (!settings.apiKey.trim()) {
      setStatusLabel('Cần nhập Gemini API Key để tạo & tải file .wav');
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
        readingStyle: settings.readingStyle,
        model: settings.ttsModel,
      });
      setCachedWavBlob(res.blob);
      triggerBlobDownload(res.blob, `${sanitizeFilename(book.title)}-${mode}.wav`);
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

        {/* Mode Switcher */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-white/75 p-1.5 backdrop-blur-xs">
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
                <div className="flex h-4 items-end gap-0.5" aria-hidden="true">
                  <span className={`w-1 h-full rounded-full ${palette.accentBg} animate-wave-1`} />
                  <span className={`w-1 h-full rounded-full ${palette.accentBg} animate-wave-2`} />
                  <span className={`w-1 h-full rounded-full ${palette.accentBg} animate-wave-3`} />
                  <span className={`w-1 h-full rounded-full ${palette.accentBg} animate-wave-4`} />
                </div>
              )}
              <span className="truncate text-sm font-extrabold text-slate-800">
                {isPlaying ? 'Cô giáo đang đọc cho bé nghe...' : 'Bấm nút to để nghe đọc'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              {audioSourceKind === 'family' ? (
                <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500" />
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

        {/* Voice Source Pills: AI/System + Recorded Family Voices + Record button */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => {
              stopAllPlayback();
              setSelectedVoiceSource('auto');
              setStatusLabel('Đã chọn giọng AI / Thiết bị');
            }}
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-2xl border-2 px-3 py-1 text-xs font-extrabold transition active:scale-95 ${
              selectedVoiceSource === 'auto'
                ? 'border-amber-400 bg-amber-50 text-amber-900'
                : 'border-slate-100 bg-slate-50 text-slate-600'
            }`}
          >
            ✨ {settings.apiKey.trim() ? 'Cô giáo AI' : 'Giọng máy'}
          </button>

          {familyRecordings.map((rec) => {
            const profile = FAMILY_PROFILES.find((p) => p.role === rec.role);
            if (!profile) return null;
            const active = selectedVoiceSource === rec.role;
            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => {
                  setSelectedVoiceSource(rec.role);
                  void startPlayback(mode, rec.role);
                }}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-2xl border-2 px-3 py-1 text-xs font-extrabold transition active:scale-95 ${
                  active
                    ? 'border-rose-400 bg-rose-50 text-rose-800'
                    : 'border-rose-100 bg-white text-slate-700 hover:border-rose-200'
                }`}
              >
                <span>{profile.emoji}</span>
                {profile.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowRecorder((s) => !s)}
            className={`ml-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-extrabold transition active:scale-95 ${
              showRecorder
                ? 'border-rose-400 bg-rose-500 text-white'
                : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            Thu giọng nhà
          </button>
        </div>

        {/* Speed + Music Box + Download WAV */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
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
              Tải .wav
            </button>
          </div>
        </div>
      </div>

      {/* Family Voice Recorder Drawer (above poem lines so parents can read while recording) */}
      {showRecorder && (
        <FamilyVoicePanel
          bookId={book.id}
          mode={mode}
          recordings={familyRecordings}
          onRecordingsChanged={refreshFamilyRecordings}
          onSelectRoleToPlay={(role) => {
            setSelectedVoiceSource(role);
            void startPlayback(mode, role);
          }}
          onPauseMainAudio={stopAllPlayback}
          onClose={() => setShowRecorder(false)}
        />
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
            {book.lines.map((line, idx) => {
              const isHighlighted = activeLineIdx === idx;
              return (
                <button
                  key={`${idx}-${line.text}`}
                  ref={(el) => {
                    lineRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => handleLineTap(line.text, idx)}
                  className={`flex min-h-[58px] w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3 text-left transition-all duration-200 active:scale-98 ${
                    isHighlighted
                      ? `${palette.highlightBg} ${palette.highlightBorder} scale-[1.03] shadow-md ring-4 ${palette.highlightRing}`
                      : 'border-transparent bg-slate-50/70 hover:border-amber-200 hover:bg-amber-50/40'
                  }`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-2xs">
                    {line.icon}
                  </span>
                  <span
                    className={`text-lg leading-snug sm:text-xl ${
                      isHighlighted
                        ? 'font-black text-slate-900'
                        : 'font-bold text-slate-700'
                    }`}
                  >
                    {line.text}
                  </span>
                </button>
              );
            })}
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
      <PracticeCorner
        bookId={book.id}
        prompts={book.interactivePrompts}
        themeColor={book.themeColor}
        settings={settings}
        onPauseMainAudio={stopAllPlayback}
      />
    </div>
  );
}
