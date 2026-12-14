import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

/**
 * Offline / Free-Tier Fallback TTS:
 * - On Android / iOS (Capacitor native): uses native OS TextToSpeech engine
 *   via @capacitor-community/text-to-speech (because Android WebView does NOT
 *   implement window.speechSynthesis).
 * - On Web / PWA: uses browser's built-in Web Speech API (vi-VN).
 */

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isWebSpeechSupported(): boolean {
  if (isNativePlatform()) return true;
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function pickVietnameseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
  if (viVoices.length === 0) return null;

  // Prefer natural/female Vietnamese voices when available
  const preferred = viVoices.find((v) =>
    /hoaimy|linh|google|natural|female|an/i.test(v.name)
  );
  return preferred || viVoices[0];
}

export function stopWebSpeech(): void {
  if (isNativePlatform()) {
    void TextToSpeech.stop().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

async function speakNativeUtterance(text: string, rate: number): Promise<void> {
  try {
    await TextToSpeech.speak({
      text,
      lang: 'vi-VN',
      rate,
      pitch: 1.05,
      volume: 1.0,
      category: 'playback',
    });
  } catch (err) {
    // If vi-VN language pack is missing on the device, retry with device default language
    const msg = err instanceof Error ? err.message : String(err);
    if (/language|locale|not supported/i.test(msg)) {
      await TextToSpeech.speak({
        text,
        rate,
        pitch: 1.05,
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
  onError?: (message: string) => void
): void {
  if (isNativePlatform()) {
    void (async () => {
      try {
        await TextToSpeech.stop().catch(() => {});
        await speakNativeUtterance(text, rate);
        onEnd?.();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        onError?.(`Không phát được giọng máy Android (${msg}). Hãy kiểm tra Google Speech Services.`);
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

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'vi-VN';
  utterance.rate = rate;
  utterance.pitch = 1.05;

  const voice = pickVietnameseVoice();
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
  onError?: (message: string) => void
): () => void {
  if (lines.length === 0) {
    onComplete();
    return () => {};
  }

  let cancelled = false;

  if (isNativePlatform()) {
    void (async () => {
      try {
        await TextToSpeech.stop().catch(() => {});
        for (let idx = 0; idx < lines.length; idx++) {
          if (cancelled) return;
          onLineStart(idx);
          await speakNativeUtterance(lines[idx], rate);
          if (cancelled) return;
          if (idx < lines.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 220));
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
      void TextToSpeech.stop().catch(() => {});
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
    const utterance = new SpeechSynthesisUtterance(lines[idx]);
    utterance.lang = 'vi-VN';
    utterance.rate = rate;
    utterance.pitch = 1.06;

    const voice = pickVietnameseVoice();
    if (voice) utterance.voice = voice;

    utterance.onend = () => {
      if (!cancelled) {
        setTimeout(() => speakAt(idx + 1), 220);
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
