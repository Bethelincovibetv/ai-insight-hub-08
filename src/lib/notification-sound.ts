/**
 * High quality, zero-dependency Web Audio API notification chime generator.
 * Produces a crisp, modern, friendly dual-tone chime with harmonic decay.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private soundEnabled: boolean = true;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("tracksales_notification_sound");
        if (saved !== null) {
          this.soundEnabled = saved === "true";
        }
      } catch {
        this.soundEnabled = true;
      }
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  public isEnabled(): boolean {
    return this.soundEnabled;
  }

  public setEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("tracksales_notification_sound", enabled ? "true" : "false");
      } catch {}
    }
  }

  /**
   * Plays a crisp, professional two-tone notification chime:
   * Tone 1: E5 (659.25 Hz) -> Tone 2: A5 (880.00 Hz) with gentle harmonic overtone
   */
  public playChime() {
    if (!this.soundEnabled) return;

    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const now = ctx.currentTime;

      // Master output node
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.22, now);
      masterGain.connect(ctx.destination);

      // Note 1 (E5 - 659.25Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(659.25, now);
      
      gain1.gain.setValueAtTime(0, now);
      gain1.gain.linearRampToValueAtTime(0.8, now + 0.02);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc1.connect(gain1);
      gain1.connect(masterGain);
      osc1.start(now);
      osc1.stop(now + 0.36);

      // Note 2 (A5 - 880Hz, starts 0.08s later)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(880.0, now + 0.08);

      gain2.gain.setValueAtTime(0, now + 0.08);
      gain2.gain.linearRampToValueAtTime(1.0, now + 0.10);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

      osc2.connect(gain2);
      gain2.connect(masterGain);
      osc2.start(now + 0.08);
      osc2.stop(now + 0.66);

      // Harmonic chime shimmer (C#6 - 1108.73Hz very soft)
      const oscHarmonic = ctx.createOscillator();
      const gainHarmonic = ctx.createGain();
      oscHarmonic.type = "triangle";
      oscHarmonic.frequency.setValueAtTime(1108.73, now + 0.09);

      gainHarmonic.gain.setValueAtTime(0, now + 0.09);
      gainHarmonic.gain.linearRampToValueAtTime(0.18, now + 0.12);
      gainHarmonic.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

      oscHarmonic.connect(gainHarmonic);
      gainHarmonic.connect(masterGain);
      oscHarmonic.start(now + 0.09);
      oscHarmonic.stop(now + 0.56);
    } catch (err) {
      // Graceful fallback if AudioContext is blocked
      console.debug("[Audio] Notification chime skipped:", err);
    }
  }
}

export const notificationSound = new SoundEngine();

export function playNotificationSound() {
  notificationSound.playChime();
}
