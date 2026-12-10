/**
 * Offline / Free-Tier Fallback using browser's built-in Web Speech API (vi-VN).
 */

export function isWebSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function pickVietnameseVoice(): SpeechSynthesisVoice | null {
  if (!isWebSpeechSupported()) return null;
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
  if (isWebSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakSingleText(
  text: string,
  rate = 1,
  onEnd?: () => void
): void {
  if (!isWebSpeechSupported()) {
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
  onComplete: () => void
): () => void {
  if (!isWebSpeechSupported() || lines.length === 0) {
    onComplete();
    return () => {};
  }

  let cancelled = false;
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
