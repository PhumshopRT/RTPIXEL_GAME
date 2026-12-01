import { eventBus, type AudioCueId } from './EventBus';
import { gameStore } from './GameStore';

/** Quadratic perceptual volume curve (audio-design best practice: spreads audible control smoothly). */
export function sliderToLinearGain(slider01: number): number {
  const clamped = Math.max(0, Math.min(1, slider01));
  return clamped * clamped;
}

/**
 * WebAudio procedural synthesizer with perceptual bus gain, SFX pitch variation,
 * and automatic background ducking on major combat/boss cues.
 * Never throws when audio files are absent or browser autoplay is blocked.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxVolume = 0.7;
  private bgmVolume = 0.35;
  private duckMultiplier = 1;
  private duckUntilMs = 0;
  private unsub: (() => void) | null = null;
  private storeUnsub: (() => void) | null = null;

  bind(): () => void {
    if (this.unsub) return this.unsub;
    this.unsub = eventBus.on('audio:play', ({ cue }) => this.playCue(cue));
    this.storeUnsub = eventBus.on('store:changed', () => {
      const s = gameStore.getProfile().settings;
      this.setVolumes(s.sfxVolume, s.bgmVolume);
    });
    return () => {
      this.unsub?.();
      this.storeUnsub?.();
      this.unsub = null;
      this.storeUnsub = null;
    };
  }

  setVolumes(sfxVolume: number, bgmVolume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.bgmVolume = Math.max(0, Math.min(1, bgmVolume));
  }

  getVolumes(): { sfxVolume: number; bgmVolume: number } {
    return { sfxVolume: this.sfxVolume, bgmVolume: this.bgmVolume };
  }

  /** Effective music bus gain including temporary ducking (used by BGM/ambient layers). */
  getEffectiveBgmGain(nowMs = Date.now()): number {
    const base = sliderToLinearGain(this.bgmVolume);
    return nowMs < this.duckUntilMs ? base * this.duckMultiplier : base;
  }

  /** Trigger short non-pumping ducking dip (-8 dB ~= 0.40) under major cues. */
  triggerDucking(durationMs = 450, mult = 0.4): void {
    this.duckMultiplier = Math.max(0.15, Math.min(1, mult));
    this.duckUntilMs = Math.max(this.duckUntilMs, Date.now() + Math.max(120, durationMs));
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  /** Returns subtle +/- variance factor to avoid fatiguing identical SFX loops. */
  private vary(pitchPct = 0.06): number {
    return 1 + (Math.random() * 2 - 1) * pitchPct;
  }

  playCue(cue: AudioCueId): void {
    if (this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    try {
      switch (cue) {
        case 'ui_click':
          this.tone(ctx, 520, 'square', now, 0.05, 0.14);
          break;
        case 'dialogue_tick':
          this.tone(ctx, 410 * this.vary(0.04), 'triangle', now, 0.025, 0.07);
          break;
        case 'step_ok':
          this.tone(ctx, 523.25, 'triangle', now, 0.08, 0.16);
          this.tone(ctx, 659.25, 'triangle', now + 0.07, 0.11, 0.16);
          break;
        case 'xray_expose':
          this.triggerDucking(350, 0.45);
          this.tone(ctx, 880 * this.vary(0.03), 'sine', now, 0.16, 0.18);
          this.tone(ctx, 440, 'triangle', now + 0.05, 0.2, 0.13);
          break;
        case 'attack_hit':
          this.tone(ctx, 680 * this.vary(0.07), 'triangle', now, 0.045, 0.11 * this.vary(0.08), 310);
          break;
        case 'attack_crit':
          this.triggerDucking(260, 0.55);
          this.tone(ctx, 940 * this.vary(0.05), 'square', now, 0.06, 0.13, 420);
          this.tone(ctx, 1280 * this.vary(0.04), 'triangle', now + 0.03, 0.09, 0.12);
          break;
        case 'skill_cast':
          this.triggerDucking(320, 0.5);
          this.tone(ctx, 580 * this.vary(0.04), 'sine', now, 0.09, 0.13, 860);
          this.tone(ctx, 780, 'triangle', now + 0.04, 0.11, 0.1);
          break;
        case 'boss_warning':
          this.triggerDucking(650, 0.35);
          this.tone(ctx, 220, 'sawtooth', now, 0.16, 0.14, 180);
          this.tone(ctx, 196, 'sawtooth', now + 0.17, 0.22, 0.14, 150);
          break;
        case 'loot_pickup':
          this.tone(ctx, 880 * this.vary(0.04), 'triangle', now, 0.05, 0.11);
          this.tone(ctx, 1174.66 * this.vary(0.04), 'triangle', now + 0.045, 0.09, 0.11);
          break;
        case 'level_up':
          this.triggerDucking(600, 0.35);
          this.tone(ctx, 523.25, 'square', now, 0.09, 0.15);
          this.tone(ctx, 659.25, 'square', now + 0.09, 0.09, 0.15);
          this.tone(ctx, 783.99, 'square', now + 0.18, 0.12, 0.15);
          this.tone(ctx, 1046.5, 'square', now + 0.3, 0.22, 0.18);
          break;
        case 'coin':
          this.tone(ctx, 987.77 * this.vary(0.03), 'square', now, 0.06, 0.12);
          this.tone(ctx, 1318.51 * this.vary(0.03), 'square', now + 0.06, 0.14, 0.14);
          break;
        case 'error':
          this.tone(ctx, 210, 'sawtooth', now, 0.14, 0.15);
          this.tone(ctx, 165, 'sawtooth', now + 0.12, 0.16, 0.14);
          break;
      }
    } catch {
      // Never throw on WebAudio timing failure
    }
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    baseGain: number,
    endFreq?: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const sfxCurve = sliderToLinearGain(this.sfxVolume);
    const vol = Math.max(0.0001, baseGain * (0.35 + 0.65 * sfxCurve));
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined && endFreq > 20) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
    }
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const audioManager = new AudioManager();
