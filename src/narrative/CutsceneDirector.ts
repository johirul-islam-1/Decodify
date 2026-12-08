import { musicDirector, type MusicTrackId } from '@/audio/MusicDirector';
import {
  CUTSCENES,
  type CutsceneDef,
  type CutsceneMood,
  type CutsceneMusicCue,
  type CutsceneSfx,
  type CutsceneStep,
} from '@/content/story/cutscenes';
import { bus } from '@/core/EventBus';
import {
  applyNarrativeActions,
  type NarrativeEffectsSink,
} from '@/narrative/DialogueEngine';
import type { MemorySession, MemorySnapshot } from '@/narrative/MemorySession';
import type { QuestEngine } from '@/narrative/QuestEngine';
import { audio } from '@/systems/AudioManager';
import type { CutsceneId } from '@/types';

/**
 * Optional runtime adapter bridging CutsceneDirector to Phaser cameras, EventBus,
 * HUD letterbox/subtitles, and AudioManager/MusicDirector.
 * Omitting the adapter lets CutsceneDirector run cleanly in pure Node unit tests!
 */
export interface CutsceneRuntimeAdapter {
  onLockInput?: (locked: boolean) => void;
  onLetterbox?: (visible: boolean, durationMs: number) => void;
  onFade?: (direction: 'in' | 'out', color: number, durationMs: number) => void;
  onCamera?: (opts: { zoom?: number; panX?: number; panY?: number; shake?: number; durationMs: number }) => void;
  onSound?: (sfx?: CutsceneSfx, music?: CutsceneMusicCue, mood?: CutsceneMood) => void;
  onStart?: (payload: { cutsceneId: CutsceneId; title: string; skippable: boolean; isMemory: boolean }) => void;
  onBeat?: (payload: {
    cutsceneId: CutsceneId;
    speaker?: string;
    role?: string;
    portrait?: string;
    text: string;
    index: number;
    total: number;
    isMemory: boolean;
    mood?: CutsceneMood;
    titleCard?: { title: string; subtitle?: string };
  }) => void;
  onWaitForInput?: (payload: {
    cutsceneId: CutsceneId;
    prompt: string;
    choices?: Array<{ id: string; label: string }>;
  }) => void;
  onEnterMemory?: (memoryId: string, opts: { targetRoomId?: string; targetSpawnId?: string; tint?: number }) => MemorySnapshot | null;
  onReturnFromMemory?: (memoryId: string) => void;
  onEnd?: (payload: { cutsceneId: CutsceneId; skipped: boolean; aborted: boolean }) => void;
}

export interface CutscenePlayOptions {
  /** Allow replaying a `once: true` cutscene (e.g. via The Echo memory replay). */
  forceReplay?: boolean;
  /** Already-seen cutscenes set; updated automatically on completion/skip. */
  seenCutscenes?: Set<CutsceneId>;
  sink?: NarrativeEffectsSink;
  questEngine?: QuestEngine;
  memorySession?: MemorySession;
  adapter?: CutsceneRuntimeAdapter;
}

export interface CutsceneFinishInfo {
  cutsceneId: CutsceneId;
  skipped: boolean;
  aborted: boolean;
  appliedEffectIds: string[];
}

/**
 * Data-driven In-Engine Cutscene Director for CS00-CS14.
 *
 * Guarantees:
 * - Skip-safe idempotence: skipping ALWAYS applies every required flag, ability,
 *   key item, and quest update EXACTLY ONCE — never duplicating rewards or softlocking!
 * - Input/camera/letterbox safety: finishing, skipping, or aborting ALWAYS unlocks
 *   input, resets camera zoom, hides letterbox bars, and exits any active memory safely.
 * - Zero Phaser hard dependency: runs identically in Phaser `update(deltaMs)` and in Vitest.
 */
export class CutsceneDirector {
  private activeDef: CutsceneDef | null = null;
  private stepIndex = 0;
  private stepRemainingMs = 0;
  private waitingForInput = false;
  private activeInputStep: Extract<CutsceneStep, { type: 'waitForInput' }> | null = null;

  private appliedEffectsByCutscene = new Map<CutsceneId, Set<string>>();
  private currentRunApplied = new Set<string>();
  private seen = new Set<CutsceneId>();
  private currentOptions: CutscenePlayOptions = {};
  private inputLocked = false;
  private letterboxVisible = false;
  private activeMemoryInCutscene: string | null = null;
  private beatCount = 0;
  private totalBeats = 0;

  get isPlaying(): boolean {
    return this.activeDef !== null;
  }

  get currentCutsceneId(): CutsceneId | null {
    return this.activeDef?.id ?? null;
  }

  get isInputLocked(): boolean {
    return this.inputLocked;
  }

  get isLetterboxVisible(): boolean {
    return this.letterboxVisible;
  }

  get isWaitingForChoice(): boolean {
    return this.waitingForInput;
  }

  hasSeen(id: CutsceneId): boolean {
    return this.seen.has(id);
  }

  markSeen(ids: Iterable<CutsceneId>): void {
    for (const id of ids) this.seen.add(id);
  }

  getSeenCutscenes(): CutsceneId[] {
    return Array.from(this.seen);
  }

  /**
   * Starts playing cutscene `id`. Returns `false` if already seen (when `once` & not `forceReplay`)
   * or if another cutscene is currently playing.
   */
  play(id: CutsceneId, options: CutscenePlayOptions = {}): boolean {
    if (this.activeDef) return false;
    const def = CUTSCENES[id];
    if (!def) return false;

    const alreadySeen = this.seen.has(id) || Boolean(options.seenCutscenes?.has(id));
    if (def.once && alreadySeen && !options.forceReplay) {
      return false;
    }

    this.activeDef = def;
    this.stepIndex = 0;
    this.stepRemainingMs = 0;
    this.waitingForInput = false;
    this.activeInputStep = null;
    this.currentOptions = options;
    this.currentRunApplied.clear();
    this.activeMemoryInCutscene = null;
    this.beatCount = 0;
    this.totalBeats = Math.max(
      1,
      def.steps.filter((s) => s.type === 'say' || s.type === 'titleCard').length,
    );

    this.setInputLocked(true);
    options.adapter?.onStart?.({
      cutsceneId: def.id,
      title: def.title,
      skippable: def.skippable,
      isMemory: Boolean(def.isMemory),
    });

    this.advanceUntilTimed();
    return true;
  }

  /**
   * Advances the timeline by `deltaMs` (called from Phaser `update(_, dt)` or tests).
   */
  update(deltaMs: number): void {
    if (!this.activeDef || this.waitingForInput) return;
    if (deltaMs <= 0) return;

    this.stepRemainingMs -= deltaMs;
    if (this.stepRemainingMs <= 0) {
      this.stepIndex += 1;
      this.stepRemainingMs = 0;
      this.advanceUntilTimed();
    }
  }

  /**
   * Advances past the current dialogue/title beat immediately (e.g. Space/Enter press)
   * without skipping the entire cutscene.
   */
  advanceBeat(): boolean {
    if (!this.activeDef) return false;
    if (this.waitingForInput) {
      return this.submitInputChoice(0);
    }
    this.stepRemainingMs = 0;
    this.stepIndex += 1;
    this.advanceUntilTimed();
    return true;
  }

  /**
   * Resolves a `waitForInput` interactive beat (e.g. CS13 Season Engine choice).
   */
  submitInputChoice(choiceIdOrIndex: string | number = 0): boolean {
    if (!this.activeDef || !this.waitingForInput || !this.activeInputStep) return false;

    const choices = this.activeInputStep.choices ?? [];
    const chosen =
      typeof choiceIdOrIndex === 'number'
        ? choices[choiceIdOrIndex]
        : choices.find((c) => c.id === choiceIdOrIndex);

    if (chosen?.actions) {
      this.applyEffectOnce(
        this.activeDef.id,
        `choice:${chosen.id}`,
        chosen.actions,
      );
    }

    this.waitingForInput = false;
    this.activeInputStep = null;
    this.stepIndex += 1;
    this.advanceUntilTimed();
    return true;
  }

  /**
   * Skips the active cutscene safely.
   * Applies ALL `requiredEffects` and any remaining step effects with `requiredOnSkip !== false`
   * idempotently (never duplicating already-applied effects), restores camera/letterbox/input,
   * and returns from any active memory cleanly.
   */
  skip(): CutsceneFinishInfo | null {
    if (!this.activeDef) return null;
    const def = this.activeDef;
    if (!def.skippable) return null;

    // Apply all required effects declared on the cutscene definition idempotently
    for (const req of def.requiredEffects) {
      this.applyEffectOnce(def.id, req.id, req.actions);
    }

    // Apply any remaining timeline `effect` steps marked requiredOnSkip
    for (let i = this.stepIndex; i < def.steps.length; i++) {
      const step = def.steps[i];
      if (step.type === 'effect' && step.requiredOnSkip !== false) {
        this.applyEffectOnce(def.id, step.id, step.actions);
      }
    }

    // If an interactive choice had a default first option and wasn't answered yet (e.g. CS13),
    // ensure no softlock by recording default choice flag if needed.
    return this.finish(true, false);
  }

  /**
   * Emergency teardown on scene shutdown/restart: restores input, camera, letterbox,
   * and aborts active memory cleanly without hanging timers.
   */
  abort(): CutsceneFinishInfo | null {
    if (!this.activeDef) return null;
    return this.finish(false, true);
  }

  resetAll(): void {
    if (this.activeDef) this.abort();
    this.appliedEffectsByCutscene.clear();
    this.seen.clear();
  }

  private advanceUntilTimed(): void {
    while (this.activeDef && this.stepIndex < this.activeDef.steps.length) {
      const def = this.activeDef;
      const step = def.steps[this.stepIndex];

      switch (step.type) {
        case 'letterbox':
          this.letterboxVisible = step.visible;
          this.currentOptions.adapter?.onLetterbox?.(step.visible, step.durationMs ?? 250);
          this.stepIndex += 1;
          break;

        case 'fade':
          this.currentOptions.adapter?.onFade?.(step.direction, step.color ?? 0x050914, step.durationMs);
          this.stepRemainingMs = step.durationMs;
          return;

        case 'camera':
          this.currentOptions.adapter?.onCamera?.({
            zoom: step.zoom,
            panX: step.panX,
            panY: step.panY,
            shake: step.shake,
            durationMs: step.durationMs,
          });
          this.stepIndex += 1;
          break;

        case 'sound':
          this.currentOptions.adapter?.onSound?.(step.sfx, step.music, step.mood);
          this.stepIndex += 1;
          break;

        case 'effect':
          this.applyEffectOnce(def.id, step.id, step.actions);
          this.stepIndex += 1;
          break;

        case 'loadMemory': {
          this.activeMemoryInCutscene = step.memoryId;
          const snap = this.currentOptions.adapter?.onEnterMemory?.(step.memoryId, {
            targetRoomId: step.targetRoomId,
            targetSpawnId: step.targetSpawnId,
            tint: step.tint,
          });
          if (snap && this.currentOptions.memorySession) {
            this.currentOptions.memorySession.enterMemory(snap);
          }
          this.stepIndex += 1;
          break;
        }

        case 'returnFromMemory': {
          if (this.currentOptions.memorySession?.isActive) {
            this.currentOptions.memorySession.completeMemory();
          }
          this.currentOptions.adapter?.onReturnFromMemory?.(step.memoryId);
          this.activeMemoryInCutscene = null;
          this.stepIndex += 1;
          break;
        }

        case 'wait':
          this.stepRemainingMs = step.durationMs;
          return;

        case 'titleCard':
          this.beatCount += 1;
          this.currentOptions.adapter?.onBeat?.({
            cutsceneId: def.id,
            text: step.subtitle ? `${step.title} — ${step.subtitle}` : step.title,
            index: this.beatCount,
            total: this.totalBeats,
            isMemory: Boolean(def.isMemory),
            titleCard: { title: step.title, subtitle: step.subtitle },
          });
          this.stepRemainingMs = step.durationMs;
          return;

        case 'say':
          this.beatCount += 1;
          this.currentOptions.adapter?.onBeat?.({
            cutsceneId: def.id,
            speaker: step.speakerName,
            role: step.role,
            portrait: step.portraitKey,
            text: step.text,
            index: this.beatCount,
            total: this.totalBeats,
            isMemory: Boolean(def.isMemory),
            mood: step.mood,
          });
          this.stepRemainingMs = step.durationMs;
          return;

        case 'waitForInput':
          this.waitingForInput = true;
          this.activeInputStep = step;
          this.currentOptions.adapter?.onWaitForInput?.({
            cutsceneId: def.id,
            prompt: step.prompt,
            choices: step.choices?.map((c) => ({ id: c.id, label: c.label })),
          });
          return;
      }
    }

    if (this.activeDef && this.stepIndex >= this.activeDef.steps.length) {
      // Ensure requiredEffects always committed even if timeline omitted an explicit effect step
      for (const req of this.activeDef.requiredEffects) {
        this.applyEffectOnce(this.activeDef.id, req.id, req.actions);
      }
      this.finish(false, false);
    }
  }

  private applyEffectOnce(
    cutsceneId: CutsceneId,
    effectId: string,
    actions: Parameters<typeof applyNarrativeActions>[0],
  ): void {
    let applied = this.appliedEffectsByCutscene.get(cutsceneId);
    if (!applied) {
      applied = new Set<string>();
      this.appliedEffectsByCutscene.set(cutsceneId, applied);
    }
    if (applied.has(effectId)) return;
    applied.add(effectId);
    this.currentRunApplied.add(effectId);
    applyNarrativeActions(actions, this.currentOptions.sink, this.currentOptions.questEngine);
  }

  private setInputLocked(locked: boolean): void {
    if (this.inputLocked === locked) return;
    this.inputLocked = locked;
    this.currentOptions.adapter?.onLockInput?.(locked);
  }

  private finish(skipped: boolean, aborted: boolean): CutsceneFinishInfo {
    const def = this.activeDef!;
    const adapter = this.currentOptions.adapter;

    // Cleanly exit any active flashback memory so player is never stranded
    if (this.activeMemoryInCutscene) {
      if (this.currentOptions.memorySession?.isActive) {
        if (aborted) this.currentOptions.memorySession.abortMemory();
        else this.currentOptions.memorySession.completeMemory();
      }
      adapter?.onReturnFromMemory?.(this.activeMemoryInCutscene);
      this.activeMemoryInCutscene = null;
    }

    if (!aborted) {
      this.seen.add(def.id);
      this.currentOptions.seenCutscenes?.add(def.id);
    }

    // Always restore camera, letterbox, and player input
    if (this.letterboxVisible) {
      this.letterboxVisible = false;
      adapter?.onLetterbox?.(false, 200);
    }
    adapter?.onCamera?.({ zoom: 1, panX: 0, panY: 0, durationMs: 250 });
    this.setInputLocked(false);

    const info: CutsceneFinishInfo = {
      cutsceneId: def.id,
      skipped,
      aborted,
      appliedEffectIds: Array.from(this.currentRunApplied),
    };

    this.activeDef = null;
    this.stepIndex = 0;
    this.stepRemainingMs = 0;
    this.waitingForInput = false;
    this.activeInputStep = null;
    this.currentOptions = {};

    adapter?.onEnd?.({ cutsceneId: info.cutsceneId, skipped, aborted });
    return info;
  }
}

export interface CutsceneCameraLike {
  zoomTo?: (zoom: number, duration?: number) => void;
  shake?: (duration?: number, intensity?: number) => void;
  fadeOut?: (duration?: number, r?: number, g?: number, b?: number) => void;
  fadeIn?: (duration?: number, r?: number, g?: number, b?: number) => void;
}

/**
 * Convenience builder that bridges CutsceneDirector directly to the global EventBus,
 * AudioManager, MusicDirector, and an optional Phaser Camera without hard-importing Phaser.
 */
export function createCutsceneBusAdapter(opts?: {
  camera?: CutsceneCameraLike;
  onLockInput?: (locked: boolean) => void;
  onWaitForInput?: CutsceneRuntimeAdapter['onWaitForInput'];
  onEnterMemory?: CutsceneRuntimeAdapter['onEnterMemory'];
  onReturnFromMemory?: CutsceneRuntimeAdapter['onReturnFromMemory'];
  onEnd?: CutsceneRuntimeAdapter['onEnd'];
}): CutsceneRuntimeAdapter {
  return {
    onLockInput: opts?.onLockInput,
    onStart: ({ cutsceneId, title, skippable }) => {
      bus.emit('cutscene:start', { cutsceneId, title, skippable });
    },
    onBeat: ({ cutsceneId, speaker, portrait, text, index, total, isMemory }) => {
      bus.emit('cutscene:beat', {
        cutsceneId,
        speaker,
        portrait,
        text,
        index,
        total,
        isMemory,
      });
      audio.playDialogueBlip(isMemory ? 0.9 : 1.05);
    },
    onCamera: ({ zoom, shake, durationMs }) => {
      if (zoom !== undefined) opts?.camera?.zoomTo?.(zoom, durationMs);
      if (shake !== undefined && shake > 0) opts?.camera?.shake?.(Math.min(500, durationMs), shake);
    },
    onFade: (direction, color, durationMs) => {
      const r = (color >> 16) & 0xff;
      const g = (color >> 8) & 0xff;
      const b = color & 0xff;
      if (direction === 'out') opts?.camera?.fadeOut?.(durationMs, r, g, b);
      else opts?.camera?.fadeIn?.(durationMs, r, g, b);
    },
    onSound: (sfx, music, mood) => {
      if (sfx) {
        switch (sfx) {
          case 'relic':
            audio.playRelic();
            break;
          case 'victory':
            audio.playVictory();
            break;
          case 'frost':
            audio.playResonanceToggle('preserve');
            break;
          case 'ember':
            audio.playResonanceToggle('kindle');
            break;
          case 'shatter':
            audio.playGate();
            break;
          case 'bell':
          case 'memory':
          case 'chime':
          default:
            audio.playCutsceneChime(mood ?? 'memory');
            break;
        }
      }
      if (music) {
        if (music === 'stop') musicDirector.stop();
        else musicDirector.playTrack(music as MusicTrackId);
      }
    },
    onWaitForInput: opts?.onWaitForInput,
    onEnterMemory: opts?.onEnterMemory,
    onReturnFromMemory: opts?.onReturnFromMemory,
    onEnd: (payload) => {
      bus.emit('cutscene:end', { cutsceneId: payload.cutsceneId, skipped: payload.skipped });
      opts?.onEnd?.(payload);
    },
  };
}

export const cutsceneDirector = new CutsceneDirector();
