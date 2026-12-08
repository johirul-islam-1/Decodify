/**
 * Seasonal Resonance signature mechanic controller for Decodify 2.0.
 *
 * Kio toggles the Ember Lantern between:
 *  - `kindle` (Warmth / Flame): melts ice barriers, reveals hidden inscriptions,
 *    activates frozen mechanisms, exposes frost/root weak points.
 *  - `preserve` (Frost / Stasis): freezes flowing water streams into solid
 *    traversable ice platforms (with safe occupancy check!), stabilizes forge
 *    vents/crushers, and interrupts glowing enemy heat charges.
 *
 * Pure TypeScript core — zero Phaser dependencies so all rules are unit-tested in Node.
 */
import { campaignState } from '@/campaign/CampaignState';
import { bus } from '@/core/EventBus';
import type { EnemyKind, SeasonMode } from '@/types';

export type SeasonMechanismKind =
  | 'ice_barrier'
  | 'stream_bridge'
  | 'molten_vent'
  | 'inscriptions'
  | 'frozen_mechanism';

export interface AABB {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResonanceEffect {
  mode: SeasonMode;
  kind: SeasonMechanismKind;
  /** True when the mechanism is currently activated by `mode`. */
  activated: boolean;
  /** True when the mechanism should have solid collision enabled. */
  solid: boolean;
  /** True when the mechanism currently deals hazard damage. */
  hazardous: boolean;
  /** True when a hidden inscription or secret cue is visible. */
  revealed: boolean;
  /** Deferred materialization flag when player overlaps a freezing solid. */
  blockedByOccupancy: boolean;
}

export interface SeasonToggleResult {
  changed: boolean;
  mode: SeasonMode;
  charge: number;
  reason?: 'cooldown' | 'low_charge' | 'same_mode';
}

export const RESONANCE_CONFIG = {
  maxCharge: 100,
  toggleCost: 10,
  regenPerSec: 32,
  cooldownMs: 220,
} as const;

/** Enemies whose weak point / disguise / charge is disrupted by each mode. */
export const SEASON_ENEMY_COUNTERS: Record<SeasonMode, readonly EnemyKind[]> = {
  kindle: ['snow_stalker', 'root_mimic', 'frostling'],
  preserve: ['ash_spark_drone', 'furnace_brute', 'gearbound_walker'],
};

/**
 * Axis-aligned bounding box overlap check with optional inner shrink padding
 * (positive padding makes the overlap check slightly more forgiving at edges).
 */
export function aabbIntersects(a: AABB, b: AABB, shrinkPx = 0): boolean {
  const ax1 = a.x + shrinkPx;
  const ay1 = a.y + shrinkPx;
  const ax2 = a.x + a.width - shrinkPx;
  const ay2 = a.y + a.height - shrinkPx;
  const bx1 = b.x;
  const by1 = b.y;
  const bx2 = b.x + b.width;
  const by2 = b.y + b.height;
  return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
}

/**
 * Safe occupancy guard required by MASTER_PRD Section 4:
 * Before materializing any solid tile (e.g. freezing a water stream into an
 * ice platform or refreezing an ice barrier), verify Kio's hitbox does not
 * overlap its interior so the player can never be trapped inside geometry.
 */
export function canSafelyMaterialize(actorBox: AABB | null | undefined, solidBox: AABB): boolean {
  if (!actorBox) return true;
  // Allow standing cleanly on top of the platform (feet resting within 4px of top edge)
  const actorBottom = actorBox.y + actorBox.height;
  if (actorBottom <= solidBox.y + 4) {
    return true;
  }
  return !aabbIntersects(actorBox, solidBox, 2);
}

/**
 * Evaluates the deterministic state of a Seasonal Resonance world mechanism
 * given the current lantern mode and optional player bounding box.
 */
export function evaluateMechanismState(
  kind: SeasonMechanismKind,
  mode: SeasonMode,
  actorBox?: AABB | null,
  solidBox?: AABB | null,
  alreadySolid = false,
): ResonanceEffect {
  switch (kind) {
    case 'ice_barrier': {
      // Kindle melts the barrier (non-solid); Preserve keeps/re-forms it solid safely
      const melted = mode === 'kindle';
      if (melted) {
        return {
          mode,
          kind,
          activated: true,
          solid: false,
          hazardous: false,
          revealed: false,
          blockedByOccupancy: false,
        };
      }
      const safe = alreadySolid || !solidBox || canSafelyMaterialize(actorBox, solidBox);
      return {
        mode,
        kind,
        activated: false,
        solid: safe,
        hazardous: false,
        revealed: false,
        blockedByOccupancy: !safe,
      };
    }

    case 'stream_bridge': {
      // Preserve freezes flowing water into a solid traversable ice bridge
      const frozenRequested = mode === 'preserve';
      if (!frozenRequested) {
        return {
          mode,
          kind,
          activated: false,
          solid: false,
          hazardous: false,
          revealed: false,
          blockedByOccupancy: false,
        };
      }
      const safe = alreadySolid || !solidBox || canSafelyMaterialize(actorBox, solidBox);
      return {
        mode,
        kind,
        activated: safe,
        solid: safe,
        hazardous: false,
        revealed: false,
        blockedByOccupancy: !safe,
      };
    }

    case 'molten_vent': {
      // Preserve stabilizes molten vents/crushers (disables hazard damage)
      const stabilized = mode === 'preserve';
      return {
        mode,
        kind,
        activated: stabilized,
        solid: stabilized,
        hazardous: !stabilized,
        revealed: false,
        blockedByOccupancy: false,
      };
    }

    case 'inscriptions': {
      // Kindle illuminates hidden lore inscriptions and glyph clues
      const visible = mode === 'kindle';
      return {
        mode,
        kind,
        activated: visible,
        solid: false,
        hazardous: false,
        revealed: visible,
        blockedByOccupancy: false,
      };
    }

    case 'frozen_mechanism': {
      // Kindle thaws and activates frozen gears, bell chimes, and switches
      const active = mode === 'kindle';
      return {
        mode,
        kind,
        activated: active,
        solid: false,
        hazardous: false,
        revealed: active,
        blockedByOccupancy: false,
      };
    }
  }
}

export function doesModeCounterEnemy(mode: SeasonMode, enemyKind: EnemyKind): boolean {
  return SEASON_ENEMY_COUNTERS[mode].includes(enemyKind);
}

export class SeasonResonanceController {
  private _mode: SeasonMode;
  private _charge: number;
  private _lastToggleAtMs = -Infinity;

  constructor(initialMode: SeasonMode = 'kindle') {
    this._mode = initialMode;
    this._charge = RESONANCE_CONFIG.maxCharge;
  }

  get mode(): SeasonMode {
    return this._mode;
  }

  get charge(): number {
    return this._charge;
  }

  get isKindle(): boolean {
    return this._mode === 'kindle';
  }

  get isPreserve(): boolean {
    return this._mode === 'preserve';
  }

  /** Advance local charge regeneration (call from scene update with deltaMs). */
  update(deltaMs: number): void {
    if (deltaMs <= 0 || this._charge >= RESONANCE_CONFIG.maxCharge) return;
    this._charge = Math.min(
      RESONANCE_CONFIG.maxCharge,
      this._charge + (RESONANCE_CONFIG.regenPerSec * deltaMs) / 1000,
    );
  }

  /** Toggles between Kindle and Preserve, respecting cooldown and local charge budget. */
  toggle(nowMs = Date.now(), options?: { force?: boolean; emit?: boolean }): SeasonToggleResult {
    const nextMode: SeasonMode = this._mode === 'kindle' ? 'preserve' : 'kindle';
    return this.setMode(nextMode, nowMs, options);
  }

  setMode(
    nextMode: SeasonMode,
    nowMs = Date.now(),
    options?: { force?: boolean; emit?: boolean },
  ): SeasonToggleResult {
    const force = Boolean(options?.force);
    const shouldEmit = options?.emit ?? true;

    if (!force && nextMode === this._mode) {
      return { changed: false, mode: this._mode, charge: this._charge, reason: 'same_mode' };
    }
    if (!force && nowMs - this._lastToggleAtMs < RESONANCE_CONFIG.cooldownMs) {
      return { changed: false, mode: this._mode, charge: this._charge, reason: 'cooldown' };
    }
    if (!force && this._charge < RESONANCE_CONFIG.toggleCost) {
      return { changed: false, mode: this._mode, charge: this._charge, reason: 'low_charge' };
    }

    this._mode = nextMode;
    if (!force) {
      this._lastToggleAtMs = nowMs;
      this._charge = Math.max(0, this._charge - RESONANCE_CONFIG.toggleCost);
    }

    campaignState.setSeasonMode(this._mode);
    if (shouldEmit) {
      bus.emit('season:changed', { mode: this._mode, charge: Math.round(this._charge) });
    }
    return { changed: true, mode: this._mode, charge: this._charge };
  }

  /** Safe reset at a Checkpoint Hearth or scene start. */
  reset(mode: SeasonMode = 'kindle'): void {
    this._mode = mode;
    this._charge = RESONANCE_CONFIG.maxCharge;
    this._lastToggleAtMs = -Infinity;
    campaignState.setSeasonMode(this._mode);
  }
}

export const seasonResonance = new SeasonResonanceController('kindle');
