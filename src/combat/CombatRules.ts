/**
 * Combat 2.0 — Pure Combat Rules & Resolution Engine.
 *
 * Framework-free calculations for move damage, blade upgrade scaling (+0/+4/+8/+14),
 * Ember Seed bonuses, energy gain/spend, parry windows, shield/armor breaks,
 * stagger accumulation, and once-per-attack hit deduplication.
 */

import {
  COMBAT_CONSTANTS,
  CROSSCUT_COMBO_DAMAGES,
  MOVE_CATALOG,
  getBladeBonus,
  type BladeLevel,
  type MoveId,
  type SeasonMode,
} from '@/combat/MoveCatalog';

export interface CombatModifiers {
  bladeLevel: BladeLevel;
  seeds: readonly string[];
  seasonMode: SeasonMode;
  assistMode?: boolean;
}

export interface AttackHitContext {
  attackId: number;
  moveId: MoveId;
  comboStep?: 1 | 2 | 3;
  attackerX: number;
  damage: number;
  poiseDamage: number;
  pierceShield: boolean;
  armorBreaking: boolean;
  seasonMode: SeasonMode;
  hitTargetIds: Set<string>;
}

export interface CombatTargetSnapshot {
  id: string;
  x: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  stagger: number;
  maxStagger: number;
  staggered: boolean;
  staggerImmune?: boolean;
  shielded: boolean;
  directionalShield?: boolean;
  armored?: boolean;
  weakToSeason?: SeasonMode;
  isBoss?: boolean;
  alive: boolean;
}

export interface HitResolution {
  outcome: 'hit' | 'killed' | 'blocked' | 'ignored';
  damage: number;
  poiseDamage: number;
  remainingHp: number;
  newStagger: number;
  triggeredStagger: boolean;
  shieldBroken: boolean;
  seasonBonus: boolean;
  hitstopMs: number;
  knockbackX: number;
  knockbackY: number;
  energyGain: number;
}

export interface IncomingAttackSpec {
  attackerId?: string;
  fromX: number;
  damage: number;
  isProjectile?: boolean;
  unblockable?: boolean;
}

export interface ParryResolution {
  parried: boolean;
  counterDamage: number;
  counterPoise: number;
  energyGain: number;
  reflectProjectile: boolean;
  hitstopMs: number;
}

export function hasSeed(seeds: readonly string[] | undefined, seedId: string): boolean {
  if (!seeds || seeds.length === 0) return false;
  return seeds.includes(seedId);
}

/**
 * Compute final move damage taking into account Crosscut combo step (12/14/20),
 * Blade Upgrade tier (+0/+4/+8/+14), seasonal weakness, and staggered vulnerability.
 */
export function computeMoveDamage(
  moveId: MoveId,
  opts: {
    bladeLevel?: BladeLevel | number;
    comboStep?: 1 | 2 | 3;
    seeds?: readonly string[];
    seasonMode?: SeasonMode;
    targetWeakToSeason?: SeasonMode;
    targetStaggered?: boolean;
  } = {},
): number {
  const def = MOVE_CATALOG[moveId];
  if (def.baseDamage <= 0) return 0;

  let base = def.baseDamage;
  if (moveId === 'resonance_slash' && opts.comboStep) {
    const idx = Math.max(0, Math.min(2, opts.comboStep - 1));
    base = CROSSCUT_COMBO_DAMAGES[idx];
  }

  const bladeBonus = getBladeBonus(opts.bladeLevel ?? 0);
  let total = base + bladeBonus;

  if (opts.seasonMode && opts.targetWeakToSeason && opts.seasonMode === opts.targetWeakToSeason) {
    total = Math.round(total * COMBAT_CONSTANTS.seasonWeaknessMultiplier);
  }
  if (opts.targetStaggered) {
    total = Math.round(total * COMBAT_CONSTANTS.staggerDamageMultiplier);
  }

  return Math.max(1, total);
}

/**
 * Compute Ember Energy gained on a combat event.
 * Melee hit: +8 (+12 with Deep Lens).
 * Rift Cleave: +12 (+16 with Deep Lens).
 * Successful Winter Parry: +20 (+24 with Deep Lens).
 */
export function computeEnergyGain(
  source: 'melee' | 'rift_cleave' | 'parry',
  seeds?: readonly string[],
): number {
  const deepLens = hasSeed(seeds, 'deep_lens');
  if (source === 'parry') {
    return deepLens ? COMBAT_CONSTANTS.deepLensParryEnergyGain : COMBAT_CONSTANTS.parryEnergyGain;
  }
  if (source === 'rift_cleave') {
    return deepLens ? 16 : 12;
  }
  return deepLens ? COMBAT_CONSTANTS.deepLensMeleeEnergyGain : COMBAT_CONSTANTS.meleeEnergyGain;
}

/** Compute Winter Parry active window in ms (150ms base, 180ms with Winter Guard). */
export function computeParryWindowMs(seeds?: readonly string[]): number {
  return (
    COMBAT_CONSTANTS.baseParryWindowMs +
    (hasSeed(seeds, 'winter_guard') ? COMBAT_CONSTANTS.winterGuardParryBonusMs : 0)
  );
}

/** Compute recovery or channel time adjusted by Quick Wick (-15%). */
export function computeAdjustedDurationMs(baseMs: number, seeds?: readonly string[]): number {
  if (!hasSeed(seeds, 'quick_wick')) return baseMs;
  return Math.max(40, Math.round(baseMs * COMBAT_CONSTANTS.quickWickSpeedFactor));
}

/** Compute effective max Warmth including Warm Thread (+1) and Assist Mode (+2), capped at 9. */
export function computeEffectiveMaxWarmth(
  baseMaxWarmth: number,
  seeds?: readonly string[],
  assistMode = false,
): number {
  const clampedBase = Math.max(
    COMBAT_CONSTANTS.baseWarmth,
    Math.min(COMBAT_CONSTANTS.maxWarmthCap, baseMaxWarmth),
  );
  const seedBonus = hasSeed(seeds, 'warm_thread') ? 1 : 0;
  const assistBonus = assistMode ? 2 : 0;
  return Math.min(COMBAT_CONSTANTS.maxWarmthCap, clampedBase + seedBonus + assistBonus);
}

/**
 * Resolve one player attack hitting a target with:
 *  - Once-per-attack deduplication (`attack.hitTargetIds`)
 *  - Directional shield blocking & armor/shield break
 *  - Seasonal weakness bonus (Kindle vs Ice/Mimic, Preserve vs Forge/Heat)
 *  - Stagger buildup & vulnerability multiplier
 */
export function resolveAttackHit(
  attack: AttackHitContext,
  target: CombatTargetSnapshot,
  seeds?: readonly string[],
): HitResolution {
  const empty: HitResolution = {
    outcome: 'ignored',
    damage: 0,
    poiseDamage: 0,
    remainingHp: target.hp,
    newStagger: target.stagger,
    triggeredStagger: false,
    shieldBroken: false,
    seasonBonus: false,
    hitstopMs: 0,
    knockbackX: 0,
    knockbackY: 0,
    energyGain: 0,
  };

  if (!target.alive || attack.hitTargetIds.has(target.id)) {
    return empty;
  }
  attack.hitTargetIds.add(target.id);

  const def = MOVE_CATALOG[attack.moveId];
  const fromFront =
    target.directionalShield === false
      ? true
      : target.facing > 0
        ? attack.attackerX >= target.x
        : attack.attackerX <= target.x;

  if (target.shielded && fromFront && !attack.pierceShield && !attack.armorBreaking) {
    return {
      ...empty,
      outcome: 'blocked',
      hitstopMs: 28,
    };
  }

  const shieldBroken = target.shielded && attack.armorBreaking;
  const seasonBonus = Boolean(target.weakToSeason && target.weakToSeason === attack.seasonMode);

  let finalDamage = attack.damage;
  if (target.armored && !attack.armorBreaking && !target.staggered) {
    finalDamage = Math.max(1, Math.round(finalDamage * 0.65));
  }
  if (seasonBonus) {
    finalDamage = Math.round(finalDamage * COMBAT_CONSTANTS.seasonWeaknessMultiplier);
  }
  if (target.staggered) {
    finalDamage = Math.round(finalDamage * COMBAT_CONSTANTS.staggerDamageMultiplier);
  }

  const remainingHp = Math.max(0, target.hp - finalDamage);
  const poiseDelta = attack.poiseDamage + (shieldBroken ? 25 : 0) + (seasonBonus ? 10 : 0);

  let newStagger = target.stagger;
  let triggeredStagger = false;
  if (remainingHp > 0 && !target.staggered && !target.staggerImmune && target.maxStagger > 0) {
    newStagger = target.stagger + poiseDelta;
    if (newStagger >= target.maxStagger) {
      newStagger = target.maxStagger;
      triggeredStagger = true;
    }
  }

  const away = target.x < attack.attackerX ? -1 : 1;
  const knockScale = target.isBoss ? 0.15 : 1;
  const isEnergyMove =
    attack.moveId === 'resonance_slash' ||
    attack.moveId === 'crosscut_2' ||
    attack.moveId === 'crosscut_3' ||
    attack.moveId === 'rising_arc' ||
    attack.moveId === 'falling_strike' ||
    attack.moveId === 'rift_cleave';

  const energyGain = isEnergyMove
    ? computeEnergyGain(attack.moveId === 'rift_cleave' ? 'rift_cleave' : 'melee', seeds)
    : 0;

  return {
    outcome: remainingHp <= 0 ? 'killed' : 'hit',
    damage: finalDamage,
    poiseDamage: poiseDelta,
    remainingHp,
    newStagger,
    triggeredStagger,
    shieldBroken,
    seasonBonus,
    hitstopMs: remainingHp <= 0 ? Math.max(def.hitstopMs, 52) : def.hitstopMs,
    knockbackX: away * def.knockbackX * knockScale,
    knockbackY: def.knockbackY * knockScale,
    energyGain,
  };
}

/**
 * Evaluate whether an incoming enemy hit/projectile is deflected by an active Winter Parry.
 */
export function resolveParryCheck(
  parryActive: boolean,
  parryStartedAt: number,
  nowMs: number,
  incoming: IncomingAttackSpec,
  bladeLevel: BladeLevel | number = 0,
  seeds?: readonly string[],
): ParryResolution {
  const windowMs = computeParryWindowMs(seeds);
  const withinWindow = parryActive && nowMs >= parryStartedAt && nowMs <= parryStartedAt + windowMs;
  if (!withinWindow || incoming.unblockable) {
    return {
      parried: false,
      counterDamage: 0,
      counterPoise: 0,
      energyGain: 0,
      reflectProjectile: false,
      hitstopMs: 0,
    };
  }

  const counterDamage = computeMoveDamage('winter_parry', { bladeLevel, seeds });
  const energyGain = computeEnergyGain('parry', seeds);
  return {
    parried: true,
    counterDamage,
    counterPoise: MOVE_CATALOG.winter_parry.poiseDamage,
    energyGain,
    reflectProjectile: Boolean(incoming.isProjectile),
    hitstopMs: MOVE_CATALOG.winter_parry.hitstopMs,
  };
}
