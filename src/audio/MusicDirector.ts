import { audio } from '@/systems/AudioManager';
import type { BiomeThemeName } from '@/types';

export type MusicTrackId =
  | 'title'
  | 'frostfall'
  | 'whisperwood'
  | 'crystal'
  | 'forge'
  | 'citadel'
  | 'boss'
  | 'memory'
  | 'ending';

interface TrackRecipe {
  stepMs: number;
  bassHz: number;
  padHz: number[];
  melodyHz: Array<number | null>;
  wave: OscillatorType;
  bassWave: OscillatorType;
  gain: number;
  pulseBass?: boolean;
}

/**
 * Hand-crafted procedural Web Audio musical palettes for each Elarune biome,
 * boss phase tension, playable flashback memories, title, and epilogue.
 */
const TRACK_RECIPES: Record<MusicTrackId, TrackRecipe> = {
  title: {
    stepMs: 920,
    bassHz: 146.83, // D3
    padHz: [220, 293.66],
    melodyHz: [440, null, 523.25, 587.33, null, 440, 349.23, null],
    wave: 'sine',
    bassWave: 'triangle',
    gain: 0.042,
  },
  frostfall: {
    stepMs: 880,
    bassHz: 130.81, // C3
    padHz: [196, 261.63],
    melodyHz: [523.25, null, 659.25, null, 587.33, 493.88, null, 392.0],
    wave: 'sine',
    bassWave: 'sine',
    gain: 0.038,
  },
  whisperwood: {
    stepMs: 780,
    bassHz: 110.0, // A2
    padHz: [164.81, 220.0],
    melodyHz: [329.63, 392.0, null, 440.0, 523.25, null, 392.0, 329.63],
    wave: 'triangle',
    bassWave: 'sine',
    gain: 0.04,
  },
  crystal: {
    stepMs: 720,
    bassHz: 164.81, // E3
    padHz: [246.94, 329.63],
    melodyHz: [659.25, 987.77, null, 783.99, 659.25, null, 587.33, 739.99],
    wave: 'sine',
    bassWave: 'triangle',
    gain: 0.036,
  },
  forge: {
    stepMs: 560,
    bassHz: 98.0, // G2
    padHz: [146.83, 196.0],
    melodyHz: [293.66, null, 293.66, 349.23, 329.63, null, 246.94, null],
    wave: 'triangle',
    bassWave: 'sawtooth',
    gain: 0.036,
    pulseBass: true,
  },
  citadel: {
    stepMs: 960,
    bassHz: 123.47, // B2
    padHz: [185.0, 246.94, 369.99],
    melodyHz: [739.99, null, 659.25, null, 587.33, null, 493.88, null],
    wave: 'sine',
    bassWave: 'sine',
    gain: 0.038,
  },
  boss: {
    stepMs: 360,
    bassHz: 110.0, // A2 urgent ostinato
    padHz: [164.81, 233.08],
    melodyHz: [220, 261.63, 233.08, 329.63, 293.66, 233.08, 220, 196],
    wave: 'sawtooth',
    bassWave: 'triangle',
    gain: 0.045,
    pulseBass: true,
  },
  memory: {
    // Intimate piano-like felt arpeggio for flashbacks & CS00/CS02/CS04/CS06/CS08/CS12
    stepMs: 640,
    bassHz: 146.83,
    padHz: [220.0],
    melodyHz: [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 293.66],
    wave: 'triangle',
    bassWave: 'sine',
    gain: 0.045,
  },
  ending: {
    stepMs: 1050,
    bassHz: 130.81, // C major 9th warm thaw
    padHz: [196.0, 246.94, 293.66],
    melodyHz: [523.25, 587.33, 659.25, null, 783.99, null, 587.33, null],
    wave: 'sine',
    bassWave: 'sine',
    gain: 0.04,
  },
};

/**
 * Procedural Web Audio MusicDirector for Decodify 2.0.
 *
 * - Zero external audio assets (pure Web Audio synthesis).
 * - Distinct atmospheric loops for all 5 biomes, boss tension (with phase intensity),
 *   melancholic memory piano-like arpeggio, title, and epilogue.
 * - Cleanly stoppable, mutable, and automatically synchronized with `audio.isMuted`.
 */
export class MusicDirector {
  private currentTrack: MusicTrackId | null = null;
  private intensity = 1;
  private step = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private muted = false;
  private volume = 0.75;
  private activeNodes = new Set<AudioScheduledSourceNode>();

  constructor() {
    this.muted = audio.isMuted;
    audio.onMuteChange((m) => {
      this.setMuted(m);
    });
  }

  get track(): MusicTrackId | null {
    return this.currentTrack;
  }

  get isPlaying(): boolean {
    return this.currentTrack !== null && this.timer !== null;
  }

  get isMuted(): boolean {
    return this.muted || audio.isMuted;
  }

  get musicVolume(): number {
    return this.volume;
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.silenceActiveNodes();
    }
  }

  playBiome(biome: BiomeThemeName): void {
    this.playTrack(biome, { intensity: 1 });
  }

  playBoss(phase = 1): void {
    this.playTrack('boss', { intensity: Math.max(1, Math.min(3, phase)) });
  }

  playMemory(): void {
    this.playTrack('memory', { intensity: 1 });
  }

  playTrack(track: MusicTrackId, options?: { intensity?: number }): void {
    const nextIntensity = Math.max(1, Math.min(3, options?.intensity ?? 1));
    if (this.currentTrack === track && this.intensity === nextIntensity && this.timer !== null) {
      return;
    }

    this.stop();
    this.currentTrack = track;
    this.intensity = nextIntensity;
    this.step = 0;

    const recipe = TRACK_RECIPES[track];
    if (!recipe) return;

    const effectiveStepMs =
      track === 'boss'
        ? Math.max(240, Math.round(recipe.stepMs - (nextIntensity - 1) * 45))
        : recipe.stepMs;

    // Trigger initial beat immediately, then schedule steady loop
    this.playStep(recipe);
    if (typeof setInterval !== 'undefined') {
      this.timer = setInterval(() => {
        if (this.currentTrack === track) {
          this.playStep(recipe);
        }
      }, effectiveStepMs);
    }
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.silenceActiveNodes();
    this.currentTrack = null;
    this.step = 0;
  }

  private silenceActiveNodes(): void {
    for (const node of [...this.activeNodes]) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
      this.activeNodes.delete(node);
    }
  }

  private playStep(recipe: TrackRecipe): void {
    if (this.isMuted || this.volume <= 0) return;
    const ctx = audio.getContext();
    if (!ctx) return;

    const idx = this.step;
    this.step = (this.step + 1) % recipe.melodyHz.length;
    const stepSec = recipe.stepMs / 1000;
    const baseGain = recipe.gain * this.volume;

    // Soft drone / pad on phrase downbeat
    if (idx === 0 || (recipe.pulseBass && idx % 2 === 0)) {
      this.scheduleTone(
        ctx,
        recipe.bassHz,
        recipe.pulseBass ? stepSec * 0.9 : stepSec * 3.2,
        recipe.bassWave,
        baseGain * (recipe.pulseBass ? 0.85 : 0.65),
        recipe.pulseBass ? 0.015 : 0.14,
      );
      if (idx === 0) {
        for (const hz of recipe.padHz) {
          this.scheduleTone(ctx, hz, stepSec * 3.6, 'sine', baseGain * 0.35, 0.25);
        }
      }
    }

    // Melody / arpeggio voice
    const note = recipe.melodyHz[idx];
    if (note) {
      const pitchShift = this.currentTrack === 'boss' && this.intensity >= 3 ? 1.05946 : 1;
      const dur = this.currentTrack === 'memory' ? stepSec * 1.4 : stepSec * 1.1;
      this.scheduleTone(
        ctx,
        note * pitchShift,
        dur,
        recipe.wave,
        baseGain * (this.currentTrack === 'memory' ? 1.05 : 0.9),
        this.currentTrack === 'memory' ? 0.01 : 0.04,
      );
    }
  }

  private scheduleTone(
    ctx: AudioContext,
    freq: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
    attackSec: number,
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freq), now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'sawtooth' ? 950 : 2200, now);

    const safePeak = Math.max(0.0002, peakGain);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(safePeak, now + Math.min(attackSec, durationSec * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    this.activeNodes.add(osc);
    osc.onended = () => {
      this.activeNodes.delete(osc);
    };

    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }
}

export const musicDirector = new MusicDirector();
