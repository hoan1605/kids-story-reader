import type { VoicePersona } from '../types/story';

const BUNDLED_DEMO_BOOK_IDS = new Set([
  'sample-loi-chao',
  'sample-meo-con-di-hoc',
]);

/**
 * Returns the static asset URL for pre-bundled Vietnamese demo voices on sample books,
 * allowing immediate voice-switching tests (Cô giáo, Mẹ, Bố, Bà, Ông) out of the box
 * before the user records their own family voices.
 */
export function getBundledDemoVoiceUrl(
  bookId: string,
  mode: 'poem' | 'story',
  persona: VoicePersona
): string | null {
  if (!BUNDLED_DEMO_BOOK_IDS.has(bookId)) {
    return null;
  }
  return `/demo-voices/${bookId}_${mode}_${persona}.mp3`;
}

export function hasBundledDemoVoice(bookId: string): boolean {
  return BUNDLED_DEMO_BOOK_IDS.has(bookId);
}
