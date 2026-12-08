/**
 * Combat 2.0 — Stateful Player Combat Controller (Framework-Free).
 *
 * Manages Kio's complete 8-move kit, Warmth (5..9), Ember Energy (0..100+),
 * Crosscut 3-hit combo chain (resonance_slash -> crosscut_2 -> crosscut_3),
 * Rift Cleave charge/release, Ember Bolt ranged cast, Winter Parry timed deflect,
 * Season Burst AoE, Rekindle interruptible heal channel, and Seasonal Resonance mode.
 */

import {
  COMBAT_CONSTANTS,
  CROSSCUT_CHAIN_WINDOW_MS,
  CROSSCUT_COMBO_IDS,
  MOVE_CATALOG,
  type AbilityId,
  type AttackDirection,
  type BladeLevel,
  type MoveId,
  type SeasonMode,
} from '@/combat/MoveCatalog';
import {
  computeAdjustedDurationMs,
  computeEffectiveMaxWarmth,
  computeMoveDamage,
  computeParryWindowMs,
  resolveAttackHit,
  resolveParryCheck,
  type AttackHitContext,
  type CombatTargetSnapshot,
  type HitResolution,
  type IncomingAttackSpec,
  type ParryResolution,
} from '@/combat/CombatRules';

export type CombatFsmState =
  | 'idle'
  | 'windup'
  | 'active'
  | 'recovery'
  | 'charging'
  | 'parrying'
  | 'healing'
  | 'dashing'
  | 'hurt'
  | 'dead';

export interface ActiveAttackState extends AttackHitContext {
  direction: AttackDirection;
  startedAt: number;
  activeAt: number;
  activeUntil: number;
  recoveryUntil: number;
  aoeRadius?: number;
}

export interface ProjectileSpawnCommand {
  moveId: 'ember_bolt';
  damage: number;
  poiseDamage: number;
  speed: number;
  radius: number;
  lifespanMs: number;
  direction: 1 | -1;
  seasonMode: SeasonMode;
  attackId: number;
}

export interface CombatControllerConfig {
  maxWarmth?: number;
  warmth?: number;
  maxEnergy?: number;
  energy?: number;
  bladeLevel?: BladeLevel;
  seeds?: string[];
  seasonMode?: SeasonMode;
  assistMode?: boolean;
  /** When true, moves with `requiredAbility` check `unlockedAbilities`. Default false for smooth testing. */
  enforceUnlocks?: boolean;
  unlockedAbilities?: Iterable<AbilityId>;
}

export interface DamageTakenResult {
  applied: boolean;
  parried: boolean;
  parry?: ParryResolution;
  damageTaken: number;
  remainingWarmth: number;
  killed: boolean;
  cancelledHeal: boolean;
}

export class CombatController {
  state: CombatFsmState = 'idle';
  warmth: number;
  baseMaxWarmth: number;
  energy: number;
  maxEnergy: number;
  bladeLevel: BladeLevel;
  seeds: string[];
  seasonMode: SeasonMode;
  assistMode: boolean;
  enforceUnlocks: boolean;
  unlockedAbilities: Set<AbilityId>;

  comboStep: 0 | 1 | 2 | 3 = 0;
  private comboWindowUntil = 0;
  private attackSeq = 0;

  activeAttack: ActiveAttackState | null = null;
  private moveCooldownUntil = new Map<MoveId, number>();

  // Charge tracking for Rift Cleave (Hold J 600ms + release)
  private chargeStartedAt: number | null = null;
  private chargeReady = false;

  // Winter Parry tracking
  private parryStartedAt = -9999;
  private parryActiveUntil = -9999;
  private parryCooldownUntil = 0;

  // Rekindle Heal channel tracking
  private healStartedAt: number | null = null;
  private healCompletesAt = 0;

  // Player invulnerability frames
  private invulnUntil = 0;
  private stateUntil = 0;

  constructor(config: CombatControllerConfig = {}) {
    this.baseMaxWarmth = config.maxWarmth ?? COMBAT_CONSTANTS.baseWarmth;
    this.seeds = [...(config.seeds ?? [])];
    this.assistMode = config.assistMode ?? false;
    const effMax = this.maxWarmth;
    this.warmth = Math.min(effMax, config.warmth ?? effMax);
    this.maxEnergy = Math.min(
      COMBAT_CONSTANTS.maxEnergyCap,
      Math.max(COMBAT_CONSTANTS.baseMaxEnergy, config.maxEnergy ?? COMBAT_CONSTANTS.baseMaxEnergy),
    );
    this.energy = Math.min(this.maxEnergy, config.energy ?? COMBAT_CONSTANTS.startingEnergy);
    this.bladeLevel = config.bladeLevel ?? 0;
    this.seasonMode = config.seasonMode ?? 'kindle';
    this.enforceUnlocks = config.enforceUnlocks ?? false;
    this.unlockedAbilities = new Set<AbilityId>(
      config.unlockedAbilities ?? [
        'dashCore',
        'emberBolt',
        'wallJump',
        'winterParry',
        'echoSight',
        'doubleJump',
        'chargedBlade',
        'advancedLantern',
        'seasonBurst',
      ],
    );
  }

  get maxWarmth(): number {
    return computeEffectiveMaxWarmth(this.baseMaxWarmth, this.seeds, this.assistMode);
  }

  get isHealing(): boolean {
    return this.state === 'healing' && this.healStartedAt !== null;
  }

  get isCharging(): boolean {
    return this.chargeStartedAt !== null;
  }

  get isChargeReady(): boolean {
    return this.chargeReady;
  }

  isParryActive(nowMs: number): boolean {
    return this.state === 'parrying' && nowMs >= this.parryStartedAt && nowMs <= this.parryActiveUntil;
  }

  isInvulnerable(nowMs: number): boolean {
    return nowMs < this.invulnUntil;
  }

  canUseMove(moveId: MoveId): boolean {
    if (!this.enforceUnlocks) return true;
    const req = MOVE_CATALOG[moveId].requiredAbility;
    return !req || this.unlockedAbilities.has(req);
  }

  unlockAbility(abilityId: AbilityId): void {
    this.unlockedAbilities.add(abilityId);
  }

  setBladeLevel(level: BladeLevel): void {
    this.bladeLevel = Math.max(0, Math.min(3, level)) as BladeLevel;
  }

  setSeeds(seeds: readonly string[]): void {
    this.seeds = [...seeds];
    this.warmth = Math.min(this.warmth, this.maxWarmth);
  }

  setSeasonMode(mode: SeasonMode): SeasonMode {
    this.seasonMode = mode;
    return this.seasonMode;
  }

  toggleSeasonMode(): SeasonMode {
    this.seasonMode = this.seasonMode === 'kindle' ? 'preserve' : 'kindle';
    return this.seasonMode;
  }

  addEnergy(amount: number): number {
    if (amount <= 0) return 0;
    const before = this.energy;
    this.energy = Math.min(this.maxEnergy, this.energy + amount);
    return this.energy - before;
  }

  spendEnergy(cost: number): boolean {
    if (cost <= 0) return true;
    if (this.energy < cost) return false;
    this.energy -= cost;
    return true;
  }

  healWarmth(amount = 1): boolean {
    if (this.warmth >= this.maxWarmth || this.state === 'dead') return false;
    this.warmth = Math.min(this.maxWarmth, this.warmth + amount);
    return true;
  }

  /** Tick combat FSM, active attack phases, charge readiness, and Rekindle Heal completion. */
  update(nowMs: number): { healCompleted: boolean; chargeJustReady: boolean } {
    let healCompleted = false;
    let chargeJustReady = false;

    if (this.state === 'dead') {
      this.activeAttack = null;
      return { healCompleted, chargeJustReady };
    }

    // Combo chain expiry
    if (this.comboStep > 0 && nowMs > this.comboWindowUntil && !this.activeAttack) {
      this.comboStep = 0;
    }

    // Charge readiness check (Rift Cleave = 600ms hold)
    if (this.chargeStartedAt !== null && !this.chargeReady) {
      const chargeMs = MOVE_CATALOG.rift_cleave.chargeMs ?? COMBAT_CONSTANTS.riftCleaveChargeMs;
      if (nowMs - this.chargeStartedAt >= chargeMs) {
        this.chargeReady = true;
        chargeJustReady = true;
      }
    }

    // Rekindle Heal completion
    if (this.state === 'healing' && this.healStartedAt !== null) {
      if (nowMs >= this.healCompletesAt) {
        this.healStartedAt = null;
        this.state = 'idle';
        if (this.warmth < this.maxWarmth && this.spendEnergy(COMBAT_CONSTANTS.rekindleEnergyCost)) {
          this.warmth = Math.min(this.maxWarmth, this.warmth + COMBAT_CONSTANTS.rekindleHealAmount);
          healCompleted = true;
        }
      }
      return { healCompleted, chargeJustReady };
    }

    // Parry window lifecycle
    if (this.state === 'parrying' && nowMs > this.parryActiveUntil) {
      this.state = 'recovery';
      this.stateUntil = this.parryActiveUntil + computeAdjustedDurationMs(120, this.seeds);
    }

    // Active attack phase transitions
    if (this.activeAttack) {
      if (nowMs >= this.activeAttack.recoveryUntil) {
        this.activeAttack = null;
        if (this.state === 'windup' || this.state === 'active' || this.state === 'recovery') {
          this.state = 'idle';
        }
      } else if (nowMs >= this.activeAttack.activeUntil) {
        this.state = 'recovery';
      } else if (nowMs >= this.activeAttack.activeAt) {
        this.state = 'active';
      } else {
        this.state = 'windup';
      }
    } else if (
      (this.state === 'recovery' || this.state === 'hurt' || this.state === 'dashing') &&
      nowMs >= this.stateUntil
    ) {
      this.state = 'idle';
    }

    return { healCompleted, chargeJustReady };
  }

  /** Whether the currently active attack's hitbox is live at `nowMs`. */
  getLiveHitboxAttack(nowMs: number): ActiveAttackState | null {
    if (!this.activeAttack) return null;
    if (nowMs < this.activeAttack.activeAt || nowMs > this.activeAttack.activeUntil) {
      return null;
    }
    return this.activeAttack;
  }

  /**
   * Perform a directional melee strike:
   *  - Ground/air neutral -> Crosscut 3-hit Combo (resonance_slash 12 -> crosscut_2 14 -> crosscut_3 20)
   *  - Up + Attack -> Rising Arc (14)
   *  - Airborne Down + Attack -> Falling Strike / Pogo (16)
   */
  startMelee(
    nowMs: number,
    opts: {
      facing: 1 | -1;
      onGround: boolean;
      upHeld: boolean;
      downHeld: boolean;
      attackerX: number;
    },
  ): ActiveAttackState | null {
    if (this.state === 'dead' || this.state === 'healing') return null;

    let moveId: MoveId = 'resonance_slash';
    let direction: AttackDirection = opts.facing >= 0 ? 'right' : 'left';
    let comboStep: 1 | 2 | 3 | undefined;

    if (!opts.onGround && opts.downHeld) {
      moveId = 'falling_strike';
      direction = 'down';
    } else if (opts.upHeld) {
      moveId = 'rising_arc';
      direction = 'up';
    } else {
      const canChain = this.comboStep > 0 && this.comboStep < 3 && nowMs <= this.comboWindowUntil;
      const nextStep = (canChain ? this.comboStep + 1 : 1) as 1 | 2 | 3;
      comboStep = nextStep;
      moveId = CROSSCUT_COMBO_IDS[nextStep - 1];
    }

    // Shared melee cadence gate
    const cdUntil = this.moveCooldownUntil.get('resonance_slash') ?? 0;
    if (nowMs < cdUntil) return null;

    const def = MOVE_CATALOG[moveId];
    const recoveryMs = computeAdjustedDurationMs(def.recoveryMs, this.seeds);
    const damage = computeMoveDamage(moveId, {
      bladeLevel: this.bladeLevel,
      comboStep,
      seeds: this.seeds,
    });

    const activeAt = nowMs + def.windupMs;
    const activeUntil = activeAt + def.activeMs;
    const recoveryUntil = activeUntil + recoveryMs;

    this.attackSeq += 1;
    const attack: ActiveAttackState = {
      attackId: this.attackSeq,
      moveId,
      comboStep,
      direction,
      attackerX: opts.attackerX,
      damage,
      poiseDamage: def.poiseDamage,
      pierceShield: def.pierceShield,
      armorBreaking: def.armorBreaking,
      seasonMode: this.seasonMode,
      hitTargetIds: new Set<string>(),
      startedAt: nowMs,
      activeAt,
      activeUntil,
      recoveryUntil,
    };

    this.activeAttack = attack;
    this.state = def.windupMs > 0 ? 'windup' : 'active';
    this.moveCooldownUntil.set(
      'resonance_slash',
      nowMs + computeAdjustedDurationMs(def.cooldownMs, this.seeds),
    );

    if (comboStep) {
      this.comboStep = comboStep;
      this.comboWindowUntil = comboStep === 3 ? 0 : activeUntil + CROSSCUT_CHAIN_WINDOW_MS;
    } else {
      this.comboStep = 0;
      this.comboWindowUntil = 0;
    }

    return attack;
  }

  /** Begin holding attack to charge Rift Cleave. */
  beginCharge(nowMs: number): void {
    if (this.state === 'dead' || !this.canUseMove('rift_cleave')) return;
    if (this.chargeStartedAt === null) {
      this.chargeStartedAt = nowMs;
      this.chargeReady = false;
    }
  }

  /**
   * Release charged attack. If held >= 600ms, fires Rift Cleave (36 base dmg, armor-breaking).
   * Returns the ActiveAttackState if Rift Cleave fired, otherwise null.
   */
  releaseCharge(
    nowMs: number,
    facing: 1 | -1,
    attackerX: number,
  ): ActiveAttackState | null {
    if (this.chargeStartedAt === null) return null;
    const heldMs = nowMs - this.chargeStartedAt;
    const required = MOVE_CATALOG.rift_cleave.chargeMs ?? COMBAT_CONSTANTS.riftCleaveChargeMs;
    this.chargeStartedAt = null;
    this.chargeReady = false;

    if (heldMs < required || this.state === 'dead' || !this.canUseMove('rift_cleave')) {
      return null;
    }

    const def = MOVE_CATALOG.rift_cleave;
    const cdUntil = this.moveCooldownUntil.get('rift_cleave') ?? 0;
    if (nowMs < cdUntil) return null;

    const damage = computeMoveDamage('rift_cleave', {
      bladeLevel: this.bladeLevel,
      seeds: this.seeds,
    });
    const recoveryMs = computeAdjustedDurationMs(def.recoveryMs, this.seeds);
    const activeAt = nowMs + def.windupMs;
    const activeUntil = activeAt + def.activeMs;
    const recoveryUntil = activeUntil + recoveryMs;

    this.attackSeq += 1;
    const attack: ActiveAttackState = {
      attackId: this.attackSeq,
      moveId: 'rift_cleave',
      direction: facing >= 0 ? 'right' : 'left',
      attackerX,
      damage,
      poiseDamage: def.poiseDamage,
      pierceShield: true,
      armorBreaking: true,
      seasonMode: this.seasonMode,
      hitTargetIds: new Set<string>(),
      startedAt: nowMs,
      activeAt,
      activeUntil,
      recoveryUntil,
    };

    this.activeAttack = attack;
    this.comboStep = 0;
    this.state = 'windup';
    this.moveCooldownUntil.set('rift_cleave', nowMs + def.cooldownMs);
    return attack;
  }

  cancelCharge(): void {
    this.chargeStartedAt = null;
    this.chargeReady = false;
  }

  /** Cast Ember Bolt (Q, -25 Energy, 25 base dmg ranged projectile). */
  castEmberBolt(nowMs: number, facing: 1 | -1): ProjectileSpawnCommand | null {
    if (this.state === 'dead' || this.state === 'healing') return null;
    if (!this.canUseMove('ember_bolt')) return null;

    const def = MOVE_CATALOG.ember_bolt;
    const cdUntil = this.moveCooldownUntil.get('ember_bolt') ?? 0;
    if (nowMs < cdUntil) return null;
    if (!this.spendEnergy(def.energyCost)) return null;

    this.attackSeq += 1;
    const damage = computeMoveDamage('ember_bolt', {
      bladeLevel: this.bladeLevel,
      seeds: this.seeds,
    });
    this.moveCooldownUntil.set(
      'ember_bolt',
      nowMs + computeAdjustedDurationMs(def.cooldownMs, this.seeds),
    );
    this.state = 'recovery';
    this.stateUntil = nowMs + computeAdjustedDurationMs(def.recoveryMs, this.seeds);

    return {
      moveId: 'ember_bolt',
      damage,
      poiseDamage: def.poiseDamage,
      speed: def.projectile!.speed,
      radius: def.projectile!.radius,
      lifespanMs: def.projectile!.lifespanMs,
      direction: facing,
      seasonMode: this.seasonMode,
      attackId: this.attackSeq,
    };
  }

  /** Activate Winter Parry (L, 150ms window or 180ms with Winter Guard, 650ms cooldown). */
  startParry(nowMs: number): boolean {
    if (this.state === 'dead' || this.state === 'healing') return false;
    if (!this.canUseMove('winter_parry')) return false;
    if (nowMs < this.parryCooldownUntil) return false;

    const windowMs = computeParryWindowMs(this.seeds);
    this.parryStartedAt = nowMs;
    this.parryActiveUntil = nowMs + windowMs;
    this.parryCooldownUntil = nowMs + MOVE_CATALOG.winter_parry.cooldownMs;
    this.activeAttack = null;
    this.cancelCharge();
    this.state = 'parrying';
    return true;
  }

  /** Cast Season Burst (F, -50 Energy, 45 base dmg AoE, breaks shields & ice walls). */
  castSeasonBurst(nowMs: number, attackerX: number): ActiveAttackState | null {
    if (this.state === 'dead' || this.state === 'healing') return null;
    if (!this.canUseMove('season_burst')) return null;

    const def = MOVE_CATALOG.season_burst;
    const cdUntil = this.moveCooldownUntil.get('season_burst') ?? 0;
    if (nowMs < cdUntil) return null;
    if (!this.spendEnergy(def.energyCost)) return null;

    const damage = computeMoveDamage('season_burst', {
      bladeLevel: this.bladeLevel,
      seeds: this.seeds,
    });
    const recoveryMs = computeAdjustedDurationMs(def.recoveryMs, this.seeds);
    const activeAt = nowMs + def.windupMs;
    const activeUntil = activeAt + def.activeMs;
    const recoveryUntil = activeUntil + recoveryMs;

    this.attackSeq += 1;
    const attack: ActiveAttackState = {
      attackId: this.attackSeq,
      moveId: 'season_burst',
      direction: 'aoe',
      attackerX,
      damage,
      poiseDamage: def.poiseDamage,
      pierceShield: true,
      armorBreaking: true,
      seasonMode: this.seasonMode,
      hitTargetIds: new Set<string>(),
      startedAt: nowMs,
      activeAt,
      activeUntil,
      recoveryUntil,
      aoeRadius: def.aoeRadius ?? 155,
    };

    this.activeAttack = attack;
    this.cancelCharge();
    this.state = 'windup';
    this.moveCooldownUntil.set('season_burst', nowMs + def.cooldownMs);
    return attack;
  }

  /** Begin Rekindle Heal channel (V, costs 30 Energy upon completion, interruptible by damage). */
  startRekindleHeal(nowMs: number): boolean {
    if (this.state === 'dead' || this.state === 'healing') return false;
    if (this.warmth >= this.maxWarmth) return false;
    if (this.energy < COMBAT_CONSTANTS.rekindleEnergyCost) return false;

    const channelMs = computeAdjustedDurationMs(COMBAT_CONSTANTS.rekindleChannelMs, this.seeds);
    this.healStartedAt = nowMs;
    this.healCompletesAt = nowMs + channelMs;
    this.activeAttack = null;
    this.cancelCharge();
    this.state = 'healing';
    return true;
  }

  /** Cancel Rekindle Heal without spending Energy. */
  cancelRekindleHeal(): boolean {
    if (this.state !== 'healing' || this.healStartedAt === null) return false;
    this.healStartedAt = null;
    this.state = 'idle';
    return true;
  }

  /** Progress 0..1 of current Rekindle Heal channel. */
  getHealProgress(nowMs: number): number {
    if (!this.isHealing || this.healStartedAt === null) return 0;
    const total = Math.max(1, this.healCompletesAt - this.healStartedAt);
    return Math.max(0, Math.min(1, (nowMs - this.healStartedAt) / total));
  }

  /** Progress 0..1 of Rift Cleave charge hold. */
  getChargeProgress(nowMs: number): number {
    if (this.chargeStartedAt === null) return 0;
    const req = MOVE_CATALOG.rift_cleave.chargeMs ?? COMBAT_CONSTANTS.riftCleaveChargeMs;
    return Math.max(0, Math.min(1, (nowMs - this.chargeStartedAt) / req));
  }

  /** Apply an active player attack to a target snapshot, updating Ember Energy automatically. */
  applyAttackToTarget(attack: AttackHitContext, target: CombatTargetSnapshot): HitResolution {
    const res = resolveAttackHit(attack, target, this.seeds);
    if ((res.outcome === 'hit' || res.outcome === 'killed') && res.energyGain > 0) {
      this.addEnergy(res.energyGain);
    }
    return res;
  }

  /**
   * Process an incoming hit on Kio:
   *  - If Winter Parry is active (and attack is not unblockable), deflects it,
   *    grants Energy + shortens parry cooldown, and returns parry counter data!
   *  - Otherwise cancels any Rekindle Heal (0 energy lost), applies damage, and grants i-frames.
   */
  receiveIncomingAttack(nowMs: number, incoming: IncomingAttackSpec): DamageTakenResult {
    if (this.state === 'dead') {
      return {
        applied: false,
        parried: false,
        damageTaken: 0,
        remainingWarmth: this.warmth,
        killed: false,
        cancelledHeal: false,
      };
    }

    const parry = resolveParryCheck(
      this.state === 'parrying',
      this.parryStartedAt,
      nowMs,
      incoming,
      this.bladeLevel,
      this.seeds,
    );
    if (parry.parried) {
      this.addEnergy(parry.energyGain);
      this.parryActiveUntil = nowMs;
      this.parryCooldownUntil = nowMs + 220;
      this.invulnUntil = Math.max(this.invulnUntil, nowMs + 260);
      this.state = 'idle';
      return {
        applied: false,
        parried: true,
        parry,
        damageTaken: 0,
        remainingWarmth: this.warmth,
        killed: false,
        cancelledHeal: false,
      };
    }

    if (this.isInvulnerable(nowMs)) {
      return {
        applied: false,
        parried: false,
        damageTaken: 0,
        remainingWarmth: this.warmth,
        killed: false,
        cancelledHeal: false,
      };
    }

    const cancelledHeal = this.cancelRekindleHeal();
    this.cancelCharge();
    this.activeAttack = null;

    const dmg = Math.max(1, Math.round(incoming.damage));
    this.warmth = Math.max(0, this.warmth - dmg);
    this.invulnUntil = nowMs + COMBAT_CONSTANTS.playerInvulnMs;

    if (this.warmth <= 0) {
      this.state = 'dead';
      return {
        applied: true,
        parried: false,
        damageTaken: dmg,
        remainingWarmth: 0,
        killed: true,
        cancelledHeal,
      };
    }

    this.state = 'hurt';
    this.stateUntil = nowMs + 200;
    return {
      applied: true,
      parried: false,
      damageTaken: dmg,
      remainingWarmth: this.warmth,
      killed: false,
      cancelledHeal,
    };
  }

  /** Clear all transient combat hitboxes/timers on scene or room transition. */
  clearTransient(): void {
    this.activeAttack = null;
    this.chargeStartedAt = null;
    this.chargeReady = false;
    this.healStartedAt = null;
    this.comboStep = 0;
    this.comboWindowUntil = 0;
    this.parryActiveUntil = -9999;
    if (this.state !== 'dead') {
      this.state = 'idle';
    }
  }
}
