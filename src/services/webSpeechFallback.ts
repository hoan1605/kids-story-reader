import { Capacitor, registerPlugin } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { getPersonaConfig, type VoicePersona } from '../types/story';

interface VietnameseTtsPlugin {
  speak(options: {
    text: string;
    rate?: number;
    pitch?: number;
    fallbackPitch?: number;
    persona?: string;
    gender?: 'female' | 'male';
  }): Promise<{ engine?: string; interrupted?: boolean }>;
  stop(): Promise<void>;
  getVoices(): Promise<{
    engine: string;
    voices: { name: string; network: boolean }[];
    maleCount: number;
    femaleCount: number;
  }>;
}

const VietnameseTts = registerPlugin<VietnameseTtsPlugin>('VietnameseTts');

/**
 * Offline / Free-Tier Fallback TTS with Multi-Persona Support:
 * - On Android (Capacitor native): uses custom VietnameseTtsPlugin bound to Google TTS
 *   (com.google.android.tts) with automatic male/female Vietnamese voice selection + persona pitch/rate.
 * - On iOS (Capacitor native): uses @capacitor-community/text-to-speech with persona pitch/rate.
 * - On Web / PWA: uses Web Speech API (vi-VN) with gender-aware voice matching + persona pitch/rate.
 */

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function isAndroidNative(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isWebSpeechSupported(): boolean {
  if (isNativePlatform()) return true;
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function pickVietnameseVoice(persona: VoicePersona): {
  voice: SpeechSynthesisVoice | null;
  matchedGender: boolean;
} {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, matchedGender: false };
  }
  const voices = window.speechSynthesis.getVoices();
  const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
  if (viVoices.length === 0) return { voice: null, matchedGender: false };

  const cfg = getPersonaConfig(persona);

  if (cfg.gender === 'male') {
    const maleVoice = viVoices.find((v) =>
      /namminh|nam\b|\ban\b|male|vid|vif/i.test(v.name)
    );
    if (maleVoice) {
      return { voice: maleVoice, matchedGender: true };
    }
    // If multiple vi voices exist, try picking a different one from index 0
    if (viVoices.length > 1) {
      return { voice: viVoices[viVoices.length - 1], matchedGender: false };
    }
    return { voice: viVoices[0], matchedGender: false };
  }

  const femaleVoice = viVoices.find((v) =>
    /hoaimy|linh|female|nu|gft|vic|vie|google/i.test(v.name)
  );
  if (femaleVoice) {
    if (persona === 'mom' && viVoices.length > 1) {
      const altFemale = viVoices.find(
        (v) => v !== femaleVoice && !/namminh|male|vid|vif/i.test(v.name)
      );
      if (altFemale) return { voice: altFemale, matchedGender: true };
    }
    return { voice: femaleVoice, matchedGender: true };
  }

  return { voice: viVoices[0], matchedGender: true };
}

export function stopWebSpeech(): void {
  if (isAndroidNative()) {
    void VietnameseTts.stop().catch(() => {});
  }
  if (isNativePlatform()) {
    void TextToSpeech.stop().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

async function speakNativeUtterance(
  text: string,
  baseRate: number,
  persona: VoicePersona
): Promise<void> {
  const cfg = getPersonaConfig(persona);
  const effectiveRate = Math.max(0.65, Math.min(1.35, baseRate * cfg.rateMultiplier));

  if (isAndroidNative()) {
    try {
      await VietnameseTts.speak({
        text,
        rate: effectiveRate,
        pitch: cfg.nativeGenderMatchedPitch,
        fallbackPitch: cfg.fallbackSingleVoicePitch,
        persona: cfg.persona,
        gender: cfg.gender,
      });
      return;
    } catch {
      // Fallback to generic Capacitor TTS plugin if custom plugin isn't ready
    }
  }

  try {
    await TextToSpeech.speak({
      text,
      lang: 'vi-VN',
      rate: effectiveRate,
      pitch: cfg.fallbackSingleVoicePitch,
      volume: 1.0,
      category: 'playback',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/language|locale|not supported/i.test(msg)) {
      await TextToSpeech.speak({
        text,
        rate: effectiveRate,
        pitch: cfg.fallbackSingleVoicePitch,
        volume: 1.0,
        category: 'playback',
      });
      return;
    }
    throw err;
  }
}

export function speakSingleText(
  text: string,
  rate = 1,
  onEnd?: () => void,
  onError?: (message: string) => void,
  persona: VoicePersona = 'teacher'
): void {
  if (isNativePlatform()) {
    void (async () => {
      try {
        stopWebSpeech();
        await speakNativeUtterance(text, rate, persona);
        onEnd?.();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        onError?.(`Không phát được giọng đọc (${msg}).`);
        onEnd?.();
      }
    })();
    return;
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onError?.('Trình duyệt này không hỗ trợ đọc giọng offline.');
    onEnd?.();
    return;
  }

  const cfg = getPersonaConfig(persona);
  const { voice, matchedGender } = pickVietnameseVoice(persona);

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'vi-VN';
  utterance.rate = Math.max(0.65, Math.min(1.35, rate * cfg.rateMultiplier));
  utterance.pitch = matchedGender
    ? cfg.nativeGenderMatchedPitch
    : cfg.fallbackSingleVoicePitch;

  if (voice) utterance.voice = voice;

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
}

/**
 * Speaks an array of lines sequentially with exact per-line highlight callbacks.
 */
export function speakLinesSequentially(
  lines: string[],
  rate: number,
  onLineStart: (index: number) => void,
  onComplete: () => void,
  onError?: (message: string) => void,
  persona: VoicePersona = 'teacher'
): () => void {
  if (lines.length === 0) {
    onComplete();
    return () => {};
  }

  let cancelled = false;
  const cfg = getPersonaConfig(persona);
  const pauseBetweenLinesMs =
    persona === 'grandma' || persona === 'grandpa' ? 320 : 220;

  if (isNativePlatform()) {
    void (async () => {
      try {
        stopWebSpeech();
        for (let idx = 0; idx < lines.length; idx++) {
          if (cancelled) return;
          onLineStart(idx);
          await speakNativeUtterance(lines[idx], rate, persona);
          if (cancelled) return;
          if (idx < lines.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, pauseBetweenLinesMs));
          }
        }
        if (!cancelled) {
          onComplete();
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          onError?.(`Lỗi giọng đọc Android: ${msg}`);
          onComplete();
        }
      }
    })();

    return () => {
      cancelled = true;
      stopWebSpeech();
    };
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onError?.('Thiết bị không hỗ trợ Web Speech API.');
    onComplete();
    return () => {};
  }

  window.speechSynthesis.cancel();

  const speakAt = (idx: number) => {
    if (cancelled) return;
    if (idx >= lines.length) {
      onComplete();
      return;
    }

    onLineStart(idx);
    const { voice, matchedGender } = pickVietnameseVoice(persona);
    const utterance = new SpeechSynthesisUtterance(lines[idx]);
    utterance.lang = 'vi-VN';
    utterance.rate = Math.max(0.65, Math.min(1.35, rate * cfg.rateMultiplier));
    utterance.pitch = matchedGender
      ? cfg.nativeGenderMatchedPitch
      : cfg.fallbackSingleVoicePitch;

    if (voice) utterance.voice = voice;

    utterance.onend = () => {
      if (!cancelled) {
        setTimeout(() => speakAt(idx + 1), pauseBetweenLinesMs);
      }
    };
    utterance.onerror = () => {
      if (!cancelled) {
        onComplete();
      }
    };

    window.speechSynthesis.speak(utterance);
  };

  speakAt(0);

  return () => {
    cancelled = true;
    window.speechSynthesis.cancel();
  };
}
