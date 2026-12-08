/**
 * Combat 2.0 — Kio's Complete 8-Move Combat Kit + Mobility/Heal Catalog,
 * Blade Upgrade Scaling (+0/+4/+8/+14), and Ember Seed Modifiers.
 *
 * Pure framework-free TypeScript (no Phaser imports) aligned 100% to `src/types.ts`.
 */

import type { AbilityId, EmberSeedId, MoveId, SeasonMode } from '@/types';

export type { AbilityId, EmberSeedId, MoveId, SeasonMode };

export type AttackDirection = 'left' | 'right' | 'up' | 'down' | 'aoe';
export type BladeLevel = 0 | 1 | 2 | 3;

export interface HitboxSpec {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

export interface CombatMoveDef {
  id: MoveId;
  name: string;
  inputLabel: string;
  description: string;
  /** Required ability ID, or null if available from the start. */
  requiredAbility: AbilityId | null;
  /** Base damage before blade upgrade / resonance / stagger modifiers. */
  baseDamage: number;
  /** Ember Energy cost (0 for melee/dash moves). */
  energyCost: number;
  /** Base Ember Energy gained on a successful hit. */
  energyGain: number;
  /** Windup / active / recovery timings in milliseconds. */
  windupMs: number;
  activeMs: number;
  recoveryMs: number;
  /** Minimum delay between starts in milliseconds. */
  cooldownMs: number;
  /** Poise / stagger damage dealt on hit. */
  poiseDamage: number;
  /** Hitstop freeze duration on impact in milliseconds. */
  hitstopMs: number;
  /** Knockback applied to non-boss enemies. */
  knockbackX: number;
  knockbackY: number;
  /** Whether this move pierces directional shields. */
  pierceShield: boolean;
  /** Whether this move shatters enemy armor / guard stances / ice walls. */
  armorBreaking: boolean;
  /** Hold time required to charge (Rift Cleave = 600ms). */
  chargeMs?: number;
  /** Active parry window in ms (Winter Parry = 150ms). */
  parryWindowMs?: number;
  /** Projectile parameters for ranged moves (Ember Bolt). */
  projectile?: {
    speed: number;
    radius: number;
    lifespanMs: number;
  };
  /** AoE radius for radial moves (Season Burst). */
  aoeRadius?: number;
  /** Local hitbox relative to Kio's center (facing right; offsetX flips when left). */
  hitbox?: HitboxSpec;
}

/** Blade upgrade damage bonuses by blade level (0..3): +0 / +4 / +8 / +14. */
export const BLADE_UPGRADE_BONUS: readonly [number, number, number, number] = [0, 4, 8, 14] as const;

/** Crosscut 3-hit combo progression: Resonance Slash (12) -> Crosscut 2 (14) -> Crosscut 3 (20). */
export const CROSSCUT_COMBO_IDS: readonly [MoveId, MoveId, MoveId] = [
  'resonance_slash',
  'crosscut_2',
  'crosscut_3',
] as const;

export const CROSSCUT_COMBO_DAMAGES: readonly [number, number, number] = [12, 14, 20] as const;

/** Combo chain continuation window in ms after a swing's active frames end. */
export const CROSSCUT_CHAIN_WINDOW_MS = 380;

/** Combat constants for Warmth, Ember Energy, Rekindle Heal, and Mobility. */
export const COMBAT_CONSTANTS = {
  baseWarmth: 5,
  maxWarmthCap: 9,
  baseMaxEnergy: 100,
  maxEnergyCap: 160,
  startingEnergy: 50,
  meleeEnergyGain: 8,
  deepLensMeleeEnergyGain: 12,
  parryEnergyGain: 20,
  deepLensParryEnergyGain: 24,
  rekindleEnergyCost: 30,
  rekindleChannelMs: 750,
  rekindleHealAmount: 1,
  riftCleaveChargeMs: 600,
  baseParryWindowMs: 150,
  winterGuardParryBonusMs: 30,
  quickWickSpeedFactor: 0.85,
  dashDurationMs: 145,
  dashCooldownMs: 460,
  dashSpeed: 580,
  wallSlideMaxFall: 125,
  rootGripWallSlideMaxFall: 70,
  wallJumpVx: 360,
  wallJumpVy: 620,
  wallJumpLockMs: 130,
  playerInvulnMs: 780,
  pogoReboundVy: 550,
  staggerDamageMultiplier: 1.25,
  seasonWeaknessMultiplier: 1.25,
} as const;

/** Complete Combat 2.0 Move Catalog (all 8 combat moves + Crosscut stages + Dash + Rekindle). */
export const MOVE_CATALOG: Record<MoveId, CombatMoveDef> = {
  resonance_slash: {
    id: 'resonance_slash',
    name: 'Resonance Slash',
    inputLabel: 'J / X / Click',
    description: 'First strike of the Crosscut chain (12 dmg). Builds +8 Ember Energy per hit.',
    requiredAbility: null,
    baseDamage: 12,
    energyCost: 0,
    energyGain: 8,
    windupMs: 65,
    activeMs: 100,
    recoveryMs: 170,
    cooldownMs: 200,
    poiseDamage: 14,
    hitstopMs: 36,
    knockbackX: 145,
    knockbackY: -95,
    pierceShield: false,
    armorBreaking: false,
    hitbox: { width: 60, height: 44, offsetX: 30, offsetY: 6 },
  },
  crosscut_2: {
    id: 'crosscut_2',
    name: 'Crosscut II',
    inputLabel: 'J → J',
    description: 'Second flowing slash in the Crosscut combo (14 dmg) with wider reach.',
    requiredAbility: null,
    baseDamage: 14,
    energyCost: 0,
    energyGain: 8,
    windupMs: 60,
    activeMs: 105,
    recoveryMs: 175,
    cooldownMs: 200,
    poiseDamage: 16,
    hitstopMs: 40,
    knockbackX: 155,
    knockbackY: -100,
    pierceShield: false,
    armorBreaking: false,
    hitbox: { width: 64, height: 46, offsetX: 32, offsetY: 6 },
  },
  crosscut_3: {
    id: 'crosscut_3',
    name: 'Crosscut Finisher',
    inputLabel: 'J → J → J',
    description: 'Third committed Crosscut finisher (20 dmg) dealing heavy stagger and knockback.',
    requiredAbility: null,
    baseDamage: 20,
    energyCost: 0,
    energyGain: 8,
    windupMs: 75,
    activeMs: 120,
    recoveryMs: 225,
    cooldownMs: 240,
    poiseDamage: 28,
    hitstopMs: 54,
    knockbackX: 205,
    knockbackY: -120,
    pierceShield: false,
    armorBreaking: false,
    hitbox: { width: 72, height: 50, offsetX: 36, offsetY: 4 },
  },
  rising_arc: {
    id: 'rising_arc',
    name: 'Rising Arc',
    inputLabel: 'Up + J / X',
    description: 'Upward anti-air crescent slash (14 dmg) ideal against wisps and harriers.',
    requiredAbility: null,
    baseDamage: 14,
    energyCost: 0,
    energyGain: 8,
    windupMs: 75,
    activeMs: 105,
    recoveryMs: 190,
    cooldownMs: 220,
    poiseDamage: 16,
    hitstopMs: 38,
    knockbackX: 70,
    knockbackY: -220,
    pierceShield: false,
    armorBreaking: false,
    hitbox: { width: 60, height: 58, offsetX: 0, offsetY: -34 },
  },
  falling_strike: {
    id: 'falling_strike',
    name: 'Falling Strike (Pogo)',
    inputLabel: 'Airborne Down + J / X',
    description: 'Downward plunge slash (16 dmg) that rebounds Kio off enemies, spikes, and ice walls.',
    requiredAbility: null,
    baseDamage: 16,
    energyCost: 0,
    energyGain: 8,
    windupMs: 75,
    activeMs: 120,
    recoveryMs: 200,
    cooldownMs: 230,
    poiseDamage: 18,
    hitstopMs: 42,
    knockbackX: 60,
    knockbackY: 80,
    pierceShield: true,
    armorBreaking: false,
    hitbox: { width: 58, height: 58, offsetX: 0, offsetY: 32 },
  },
  ember_bolt: {
    id: 'ember_bolt',
    name: 'Ember Bolt',
    inputLabel: 'Q',
    description: 'Ranged seasonal projectile (25 dmg, -25 Energy) scaling with blade tier.',
    requiredAbility: 'emberBolt',
    baseDamage: 25,
    energyCost: 25,
    energyGain: 0,
    windupMs: 70,
    activeMs: 90,
    recoveryMs: 185,
    cooldownMs: 360,
    poiseDamage: 22,
    hitstopMs: 30,
    knockbackX: 160,
    knockbackY: -70,
    pierceShield: false,
    armorBreaking: false,
    projectile: {
      speed: 540,
      radius: 10,
      lifespanMs: 1600,
    },
  },
  rift_cleave: {
    id: 'rift_cleave',
    name: 'Rift Cleave',
    inputLabel: 'Hold J / X (0.6s) + Release',
    description: 'Charged armor-breaking cleave (36 dmg) that shatters shields and staggers heavy foes.',
    requiredAbility: 'chargedBlade',
    baseDamage: 36,
    energyCost: 0,
    energyGain: 12,
    windupMs: 70,
    activeMs: 145,
    recoveryMs: 280,
    cooldownMs: 380,
    chargeMs: 600,
    poiseDamage: 44,
    hitstopMs: 66,
    knockbackX: 240,
    knockbackY: -130,
    pierceShield: true,
    armorBreaking: true,
    hitbox: { width: 92, height: 58, offsetX: 44, offsetY: 4 },
  },
  winter_parry: {
    id: 'winter_parry',
    name: 'Winter Parry',
    inputLabel: 'L',
    description: 'Timed deflect guard that counters melee & projectiles for 24 dmg, high stagger & Energy.',
    requiredAbility: 'winterParry',
    baseDamage: 24,
    energyCost: 0,
    energyGain: 20,
    windupMs: 0,
    activeMs: 150,
    recoveryMs: 200,
    cooldownMs: 650,
    parryWindowMs: 150,
    poiseDamage: 48,
    hitstopMs: 68,
    knockbackX: 220,
    knockbackY: -120,
    pierceShield: true,
    armorBreaking: true,
    hitbox: { width: 72, height: 64, offsetX: 26, offsetY: 4 },
  },
  season_burst: {
    id: 'season_burst',
    name: 'Season Burst',
    inputLabel: 'F',
    description: 'Massive seasonal AoE shockwave (45 dmg, -50 Energy) shattering shields & ice walls.',
    requiredAbility: 'seasonBurst',
    baseDamage: 45,
    energyCost: 50,
    energyGain: 0,
    windupMs: 100,
    activeMs: 260,
    recoveryMs: 320,
    cooldownMs: 600,
    poiseDamage: 56,
    hitstopMs: 64,
    knockbackX: 260,
    knockbackY: -150,
    pierceShield: true,
    armorBreaking: true,
    aoeRadius: 155,
  },
  ember_dash: {
    id: 'ember_dash',
    name: 'Ember Dash',
    inputLabel: 'Shift / K / C',
    description: 'Invulnerable horizontal burst through hazards and enemy attacks.',
    requiredAbility: 'dashCore',
    baseDamage: 0,
    energyCost: 0,
    energyGain: 0,
    windupMs: 0,
    activeMs: 145,
    recoveryMs: 60,
    cooldownMs: 460,
    poiseDamage: 0,
    hitstopMs: 0,
    knockbackX: 0,
    knockbackY: 0,
    pierceShield: false,
    armorBreaking: false,
  },
  rekindle: {
    id: 'rekindle',
    name: 'Rekindle Heal',
    inputLabel: 'V (Channel)',
    description: 'Channel Ember Lantern (-30 Energy) to restore +1 Warmth. Cancelled safely if hit.',
    requiredAbility: null,
    baseDamage: 0,
    energyCost: 30,
    energyGain: 0,
    windupMs: 750,
    activeMs: 0,
    recoveryMs: 100,
    cooldownMs: 400,
    poiseDamage: 0,
    hitstopMs: 0,
    knockbackX: 0,
    knockbackY: 0,
    pierceShield: false,
    armorBreaking: false,
  },
};

export const MOVE_LIST: readonly CombatMoveDef[] = Object.values(MOVE_CATALOG);

/** The 8 core offensive/defensive combat moves surfaced in UI & tests. */
export const CORE_EIGHT_MOVES: readonly MoveId[] = [
  'resonance_slash',
  'crosscut_2',
  'crosscut_3',
  'rising_arc',
  'falling_strike',
  'ember_bolt',
  'rift_cleave',
  'winter_parry',
  'season_burst',
] as const;

export function getMoveDef(id: MoveId): CombatMoveDef {
  return MOVE_CATALOG[id];
}

export function getBladeBonus(bladeLevel: number): number {
  const clamped = Math.max(0, Math.min(3, Math.floor(bladeLevel)));
  return BLADE_UPGRADE_BONUS[clamped];
}
