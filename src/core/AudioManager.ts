import { eventBus, type AudioCueId } from './EventBus';
import { gameStore } from './GameStore';

/**
 * WebAudio procedural fallback synthesizer.
 * Never throws when audio files are absent or browser autoplay is blocked.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxVolume = 0.7;
  private bgmVolume = 0.35;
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
          this.tone(ctx, 410, 'triangle', now, 0.025, 0.07);
          break;
        case 'step_ok':
          this.tone(ctx, 523.25, 'triangle', now, 0.08, 0.16);
          this.tone(ctx, 659.25, 'triangle', now + 0.07, 0.11, 0.16);
          break;
        case 'xray_expose':
          this.tone(ctx, 880, 'sine', now, 0.16, 0.2);
          this.tone(ctx, 440, 'triangle', now + 0.05, 0.2, 0.14);
          break;
        case 'level_up':
          this.tone(ctx, 523.25, 'square', now, 0.09, 0.15);
          this.tone(ctx, 659.25, 'square', now + 0.09, 0.09, 0.15);
          this.tone(ctx, 783.99, 'square', now + 0.18, 0.12, 0.15);
          this.tone(ctx, 1046.5, 'square', now + 0.3, 0.22, 0.18);
          break;
        case 'coin':
          this.tone(ctx, 987.77, 'square', now, 0.06, 0.12);
          this.tone(ctx, 1318.51, 'square', now + 0.06, 0.14, 0.14);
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
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const vol = Math.max(0.0001, baseGain * this.sfxVolume);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const audioManager = new AudioManager();
