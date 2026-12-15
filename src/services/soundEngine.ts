/**
 * Web Audio API synthesizer for:
 * 1. Gentle Music Box lullaby background loop (low volume so it never drowns out narration).
 * 2. Cheerful praise chime SFX when kids tap "Bé Thực Hành" buttons.
 */

// Gentle lullaby melody (Hz): Twinkle / Pentatonic Music Box
const LULLABY_NOTES = [
  523.25, 523.25, 783.99, 783.99, 880.0, 880.0, 783.99, 0,
  698.46, 698.46, 659.25, 659.25, 587.33, 587.33, 523.25, 0,
  783.99, 783.99, 698.46, 698.46, 659.25, 659.25, 587.33, 0,
  783.99, 783.99, 698.46, 698.46, 659.25, 659.25, 587.33, 0,
];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private noteIndex = 0;
  private isMusicPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playMusicBoxNote(freq: number, volume = 0.055, duration = 1.15): void {
    const ctx = this.ensureContext();
    if (!ctx || freq <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.15, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(ctx.destination);

    osc.onended = () => {
      try {
        osc.disconnect();
        overtone.disconnect();
        overtoneGain.disconnect();
        gain.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration + 0.05);
    overtone.stop(now + duration + 0.05);
  }

  startLullaby(): void {
    if (this.isMusicPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.isMusicPlaying = true;
    const step = () => {
      if (!this.isMusicPlaying) return;
      const freq = LULLABY_NOTES[this.noteIndex % LULLABY_NOTES.length];
      if (freq > 0) {
        this.playMusicBoxNote(freq, 0.045, 1.1);
      }
      this.noteIndex = (this.noteIndex + 1) % LULLABY_NOTES.length;
    };

    step();
    this.musicTimer = window.setInterval(step, 620);
  }

  stopLullaby(): void {
    this.isMusicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  /**
   * Cheerful rising chime played when a child taps a practice card.
   */
  playPraiseChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    notes.forEach((freq, idx) => {
      window.setTimeout(() => {
        this.playMusicBoxNote(freq, 0.14, 0.65);
      }, idx * 85);
    });
  }

  /**
   * Soft pop sound for kid-friendly button taps.
   */
  playTapPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playMusicBoxNote(660, 0.08, 0.18);
  }
}

export const soundEngine = new SoundEngine();
