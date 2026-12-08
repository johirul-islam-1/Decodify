import type { SeasonMode } from '@/types';

/**
 * Procedural Web Audio synthesizer for Decodify: The Last Ember (V2).
 *
 * Ships with zero external audio files so the repo stays lightweight, fast,
 * and license-clean, while delivering crisp Hollow Knight-inspired combat
 * feedback, Seasonal Resonance cues, footsteps, lantern pulses, and cutscenes.
 */
class AudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 1;
  private lastStepAt = 0;
  private muteListeners = new Set<(muted: boolean) => void>();

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      try {
        this.ctx = new Ctx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  /** Shared Web Audio context accessor for MusicDirector. */
  getContext(): AudioContext | null {
    return this.ensureContext();
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get sfxVolume(): number {
    return this.volume;
  }

  setSfxVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
  }

  onMuteChange(listener: (muted: boolean) => void): () => void {
    this.muteListeners.add(listener);
    return () => this.muteListeners.delete(listener);
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
    for (const fn of this.muteListeners) {
      fn(this.muted);
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.12,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const scaledPeak = Math.max(0.0002, gainPeak * this.volume);
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(scaledPeak, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, gainPeak = 0.08, highpass = 600, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const scaledPeak = Math.max(0.0002, gainPeak * this.volume);
    const now = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpass, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(scaledPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  /* --------------------------------------------------------- V1 SFX (all preserved) */

  playStep(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - this.lastStepAt < 210) return;
    this.lastStepAt = now;
    this.noise(0.04, 0.025, 1400);
  }

  playJump(): void {
    this.tone(240, 520, 0.12, 'triangle', 0.11);
  }

  playDoubleJump(): void {
    this.tone(360, 740, 0.14, 'sine', 0.12);
    this.tone(540, 920, 0.12, 'triangle', 0.06, 0.03);
  }

  playLand(): void {
    this.tone(130, 55, 0.07, 'sine', 0.09);
    this.noise(0.05, 0.035, 900);
  }

  playDash(): void {
    this.noise(0.14, 0.12, 1200);
    this.tone(520, 180, 0.14, 'sawtooth', 0.07);
  }

  playSlash(combo = 0): void {
    const base = combo % 3 === 2 ? 960 : combo % 2 === 0 ? 720 : 840;
    this.noise(0.08, 0.11, 1800);
    this.tone(base, 210, 0.09, 'sawtooth', 0.08);
  }

  playHit(): void {
    this.tone(190, 68, 0.1, 'square', 0.14);
    this.noise(0.07, 0.1, 700);
  }

  playPogo(): void {
    this.tone(620, 980, 0.11, 'triangle', 0.13);
    this.tone(310, 520, 0.09, 'square', 0.07);
  }

  playEnemyDeath(): void {
    this.tone(320, 90, 0.22, 'sawtooth', 0.11);
    this.noise(0.16, 0.08, 900, 0.03);
  }

  playHurt(): void {
    this.tone(220, 75, 0.2, 'sawtooth', 0.16);
    this.tone(150, 55, 0.22, 'square', 0.1, 0.04);
  }

  playDeath(): void {
    this.tone(260, 52, 0.45, 'sawtooth', 0.15);
    this.tone(196, 44, 0.5, 'triangle', 0.12, 0.12);
  }

  playShard(): void {
    this.tone(784, 1174, 0.11, 'sine', 0.1);
    this.tone(1046, 1568, 0.12, 'triangle', 0.06, 0.04);
  }

  playRelic(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, n * 1.02, 0.24, 'triangle', 0.11, i * 0.075);
    });
  }

  playHeal(): void {
    this.tone(392, 587.3, 0.22, 'sine', 0.12);
    this.tone(587.3, 880, 0.28, 'sine', 0.1, 0.1);
  }

  playFlare(): void {
    this.tone(320, 960, 0.25, 'sine', 0.13);
    this.noise(0.22, 0.09, 1100);
  }

  playCheckpoint(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => this.tone(n, n, 0.28, 'sine', 0.1, i * 0.06));
  }

  playLever(): void {
    this.tone(160, 260, 0.1, 'square', 0.1);
    this.tone(260, 190, 0.12, 'triangle', 0.08, 0.08);
  }

  playGate(): void {
    this.tone(120, 72, 0.35, 'sawtooth', 0.1);
    this.noise(0.28, 0.08, 300);
  }

  playSpring(): void {
    this.tone(240, 820, 0.18, 'sine', 0.13);
  }

  playBossTelegraph(): void {
    this.tone(140, 220, 0.24, 'sawtooth', 0.11);
    this.tone(98, 128, 0.28, 'triangle', 0.1, 0.05);
  }

  playBossDefeat(): void {
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
    chord.forEach((n, i) => {
      this.tone(n, n * 1.01, 0.55, 'triangle', 0.11, i * 0.09);
    });
  }

  playVictory(): void {
    const notes = [440, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, n, 0.32, 'sine', 0.1, i * 0.085);
    });
  }

  /* --------------------------------------------------------- V2 Combat & Narrative SFX */

  /** Winter Parry metallic clang + crystalline counter ring. */
  playParry(): void {
    this.tone(1320, 1980, 0.18, 'triangle', 0.16);
    this.tone(880, 1480, 0.24, 'sine', 0.13, 0.02);
    this.noise(0.09, 0.12, 2400);
  }

  /** Rift Cleave (Hold J) heavy resonant charged blade arc. */
  playChargedCleave(): void {
    this.tone(220, 640, 0.12, 'sawtooth', 0.11);
    this.tone(640, 140, 0.22, 'sawtooth', 0.14, 0.06);
    this.noise(0.18, 0.14, 1200, 0.05);
  }

  /** Ember Bolt (Q) warm crackling fire projectile launch. */
  playEmberBolt(): void {
    this.tone(420, 880, 0.14, 'triangle', 0.12);
    this.tone(280, 520, 0.16, 'sine', 0.09, 0.02);
    this.noise(0.13, 0.09, 1500);
  }

  /** Season Burst (F) dual-harmonic fire+frost AoE detonation. */
  playSeasonBurst(): void {
    this.tone(180, 56, 0.38, 'sawtooth', 0.16);
    this.tone(523.25, 1046.5, 0.26, 'sine', 0.12, 0.03);
    this.tone(392, 784, 0.32, 'triangle', 0.1, 0.06);
    this.noise(0.28, 0.14, 900);
  }

  /**
   * Seasonal Resonance toggle (T):
   * - `kindle`: warm crackling fire triad
   * - `preserve`: crystalline frost bell chime
   */
  playResonanceToggle(mode: SeasonMode): void {
    if (mode === 'kindle') {
      this.noise(0.1, 0.07, 1300);
      this.tone(293.66, 440, 0.16, 'triangle', 0.11);
      this.tone(440, 587.33, 0.18, 'sine', 0.09, 0.045);
    } else {
      this.tone(987.77, 1174.66, 0.24, 'sine', 0.1);
      this.tone(1479.98, 1567.98, 0.28, 'triangle', 0.07, 0.05);
    }
  }

  /** Poetic bell/harp chime for cutscenes & flashbacks. */
  playCutsceneChime(mood: 'warm' | 'frost' | 'memory' | 'ominous' | 'hopeful' = 'memory'): void {
    switch (mood) {
      case 'warm':
      case 'hopeful':
        this.tone(392, 394, 0.42, 'sine', 0.1);
        this.tone(587.33, 590, 0.46, 'triangle', 0.08, 0.09);
        this.tone(783.99, 788, 0.52, 'sine', 0.07, 0.18);
        break;
      case 'frost':
        this.tone(880, 882, 0.5, 'sine', 0.09);
        this.tone(1318.5, 1315, 0.55, 'sine', 0.06, 0.08);
        break;
      case 'ominous':
        this.tone(146.83, 138.59, 0.65, 'triangle', 0.12);
        this.tone(220, 207.65, 0.6, 'sine', 0.08, 0.1);
        break;
      case 'memory':
      default:
        this.tone(440, 440, 0.45, 'sine', 0.09);
        this.tone(523.25, 523.25, 0.48, 'sine', 0.08, 0.11);
        this.tone(659.25, 659.25, 0.55, 'triangle', 0.07, 0.22);
        break;
    }
  }

  /** Subtle dialogue typewriter blip. */
  playDialogueBlip(pitch = 1): void {
    const f = 520 * Math.max(0.6, Math.min(1.6, pitch));
    this.tone(f, f * 1.04, 0.035, 'sine', 0.035);
  }

  /** Shop purchase / upgrade confirmation chime. */
  playShopBuy(): void {
    this.tone(659.25, 880, 0.11, 'triangle', 0.11);
    this.tone(987.77, 1318.5, 0.16, 'sine', 0.1, 0.06);
  }

  /** Quest started/updated discovery arpeggio. */
  playQuestUpdate(): void {
    const notes = [392.0, 493.88, 587.33];
    notes.forEach((n, i) => this.tone(n, n, 0.22, 'triangle', 0.09, i * 0.07));
  }

  /** Soft airy swoosh for two-way RoomDoor transitions. */
  playDoorTransition(): void {
    this.noise(0.16, 0.06, 800);
    this.tone(320, 220, 0.16, 'sine', 0.07);
  }
}

export const audio = new AudioManager();
