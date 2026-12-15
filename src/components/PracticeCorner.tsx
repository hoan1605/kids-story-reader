import { useState, useRef } from 'react';
import { Sparkles, Volume2, Loader2 } from 'lucide-react';
import type { AppSettings, InteractivePrompt, ThemeColor } from '../types/story';
import { getPalette } from '../utils/theme';
import { soundEngine } from '../services/soundEngine';
import { getOrGenerateGeminiTts } from '../services/geminiTts';
import { speakSingleText, stopWebSpeech } from '../services/webSpeechFallback';

interface PracticeCornerProps {
  bookId: string;
  prompts: InteractivePrompt[];
  themeColor: ThemeColor;
  settings: AppSettings;
  onPauseMainAudio: () => void;
}

export function PracticeCorner({
  bookId,
  prompts,
  themeColor,
  settings,
  onPauseMainAudio,
}: PracticeCornerProps) {
  const palette = getPalette(themeColor);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [loadingIdx, setLoadingIdx] = useState<number | null>(null);
  const [praiseText, setPraiseText] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handlePracticeClick = async (prompt: InteractivePrompt, index: number) => {
    onPauseMainAudio();
    stopWebSpeech();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    setActiveIdx(index);
    setPraiseText(prompt.praiseMessage);
    soundEngine.playPraiseChime();

    void import('canvas-confetti').then(({ default: confetti }) => {
      confetti({
        particleCount: 24,
        spread: 55,
        origin: { y: 0.75 },
        disableForReducedMotion: true,
        colors: ['#fbbf24', '#fb7185', '#34d399', '#38bdf8', '#a78bfa'],
      });
    });

    const fullSpeech = `${prompt.phraseToSpeak}. ${prompt.praiseMessage}`;

    if (settings.apiKey && !settings.preferOfflineSpeech && navigator.onLine) {
      try {
        setLoadingIdx(index);
        const res = await getOrGenerateGeminiTts({
          apiKey: settings.apiKey,
          bookId,
          kind: `prompt-${index}`,
          text: fullSpeech,
          voice: settings.ttsVoice,
          persona: settings.voicePersona,
          readingStyle: settings.readingStyle,
          model: settings.ttsModel,
        });
        setLoadingIdx(null);
        const url = URL.createObjectURL(res.blob);
        const audio = new Audio(url);
        audio.playbackRate = settings.speechRate;
        audioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setActiveIdx(null);
        };
        await audio.play();
        return;
      } catch {
        setLoadingIdx(null);
        // Fallback smoothly to Web Speech API
      }
    }

    speakSingleText(
      fullSpeech,
      settings.speechRate,
      () => {
        setActiveIdx(null);
      },
      undefined,
      settings.voicePersona
    );
  };

  return (
    <section
      className={`rounded-3xl border-2 ${palette.cardBorder} ${palette.cardBg} p-4 sm:p-5 shadow-sm`}
    >
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-xl">
          🌟
        </span>
        <div>
          <h3 className="text-lg font-extrabold text-slate-800">
            Góc Bé Thực Hành
          </h3>
          <p className="text-xs font-medium text-slate-500">
            Bé chạm vào từng thẻ để nói theo và nhận lời khen nhé!
          </p>
        </div>
      </div>

      {praiseText && (
        <div className="animate-float-in mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-rose-50 px-4 py-3 text-sm font-bold text-amber-900 shadow-xs">
          <Sparkles className="h-5 w-5 shrink-0 text-amber-500" />
          <span>{praiseText}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {prompts.map((prompt, idx) => {
          const isActive = activeIdx === idx;
          const isLoading = loadingIdx === idx;
          return (
            <button
              key={`${prompt.label}-${idx}`}
              type="button"
              onClick={() => handlePracticeClick(prompt, idx)}
              className={`group flex min-h-[104px] flex-col items-center justify-center rounded-3xl border-2 p-4 text-center transition-colors duration-150 active:opacity-85 ${
                isActive
                  ? `${palette.highlightBg} ${palette.highlightBorder}`
                  : `border-slate-100 ${palette.softBg}`
              }`}
            >
              <span className="mb-1.5 text-3xl transition-transform group-hover:scale-110">
                {prompt.emoji}
              </span>
              <span className="text-base font-extrabold text-slate-800">
                {prompt.label}
              </span>
              {prompt.subtext && (
                <span className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-500">
                  {prompt.subtext}
                </span>
              )}
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 shadow-2xs">
                {isLoading ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin text-amber-500" />
                    Đang tạo giọng...
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3 w-3 text-amber-500" />
                    {isActive ? 'Đang khen bé!' : 'Chạm để nghe'}
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
