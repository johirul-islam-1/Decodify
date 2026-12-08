import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { PLAYER_ANIM, Player } from '@/entities/Player';
import { audio } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import {
  CombatController,
  type ActiveAttackState,
  type DamageTakenResult,
} from '@/combat/CombatController';
import {
  COMBAT_CONSTANTS,
  MOVE_CATALOG,
  type AbilityId,
  type BladeLevel,
  type MoveId,
  type SeasonMode,
} from '@/combat/MoveCatalog';
import { hasSeed, type IncomingAttackSpec } from '@/combat/CombatRules';
import type { PlayerSpec } from '@/content/player';

export type SlashDirection = 'left' | 'right' | 'up' | 'down';

export interface ActiveSlash {
  bounds: Phaser.Geom.Rectangle;
  dir: SlashDirection;
  damage: number;
  poiseDamage: number;
  moveId: MoveId;
  comboStep?: 1 | 2 | 3;
  armorBreaking: boolean;
  pierceShield: boolean;
  seasonMode: SeasonMode;
  id: number;
  hitIds: Set<object>;
  attackContext: ActiveAttackState;
}

export interface ActiveFlare {
  x: number;
  y: number;
  radius: number;
  damage: number;
  poiseDamage: number;
  armorBreaking: boolean;
  seasonMode: SeasonMode;
  hitIds: Set<object>;
  attackContext: ActiveAttackState;
}

export interface PlayerBoltProjectile {
  sprite: Phaser.Physics.Arcade.Image;
  damage: number;
  poiseDamage: number;
  seasonMode: SeasonMode;
  attackId: number;
  hitIds: Set<object>;
  expiresAt: number;
}

const KINDLE_GLOW_TINT = 0xffa83e;
const PRESERVE_GLOW_TINT = 0x5be8ff;

/**
 * Kio — The Last Ember Keeper (Combat 2.0).
 *
 * Full Metroidvania mobility + 8-move Combat 2.0 kit:
 *  - Double Jump (Ember Lift) & Wall-Cling / Wall-Jump (Rootstep)
 *  - Ember Dash (Shift / K / C) with dash i-frames & air refresh on pogo
 *  - Crosscut 3-hit Combo (J / X / Click: 12 -> 14 -> 20)
 *  - Rising Arc (Up + J/X: 14) & Falling Strike / Pogo (Airborne Down + J/X: 16)
 *  - Rift Cleave (Hold J/X/Click 0.6s + release: 36 armor-breaking)
 *  - Ember Bolt (Q: 25 dmg ranged projectile, -25 Energy)
 *  - Winter Parry (L: 150ms/180ms deflect window, 24 counter dmg, stagger & Energy)
 *  - Season Burst (F: 45 dmg AoE, -50 Energy, breaks shields & ice walls)
 *  - Rekindle Heal (V: -30 Energy over interruptible 750ms channel, +1 Warmth)
 *  - Seasonal Resonance Toggle (T: smooth lantern glow Kindle orange <-> Preserve cyan)
 */
export class KioPlayer extends Player {
  readonly combat: CombatController;

  private airJumpsLeft = 1;
  private airDashReady = true;

  // Wall-cling & wall-jump state
  private wallSlidingDir: -1 | 0 | 1 = 0;
  private lastWallDir: -1 | 0 | 1 = 0;
  private wallCoyoteUntil = 0;
  private wallJumpLockUntil = 0;

  private dashUntil = 0;
  private dashCooldownUntil = 0;
  private dashDir = 1;

  private attackUntil = 0;
  private landAnimUntil = 0;
  private lanternAnimUntil = 0;
  private parryAnimUntil = 0;

  activeSlash: ActiveSlash | null = null;
  activeFlare: ActiveFlare | null = null;
  activeBolts: PlayerBoltProjectile[] = [];

  private lanternGlow!: Phaser.GameObjects.Image;
  private statusGfx!: Phaser.GameObjects.Graphics;
  private currentGlowColor = Phaser.Display.Color.IntegerToColor(KINDLE_GLOW_TINT);

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec);

    this.combat = new CombatController({
      maxWarmth: Math.max(COMBAT_CONSTANTS.baseWarmth, gameState.maxLives),
      warmth: Math.max(1, gameState.lives),
      maxEnergy: COMBAT_CONSTANTS.baseMaxEnergy,
      energy: COMBAT_CONSTANTS.startingEnergy,
      assistMode: gameState.assistMode,
    });

    this.createLanternGlow();
    this.statusGfx = scene.add.graphics().setDepth(DEPTH.effects + 3);

    this.once('destroy', () => {
      this.cleanupTransients();
      this.lanternGlow?.destroy();
      this.statusGfx?.destroy();
    });
  }

  /** Keep the glow and attack lifecycle attached while the scene owns rope movement. */
  syncRopeVisuals(time: number, hanging: boolean): void {
    if (this.activeSlash && time >= this.attackUntil) this.activeSlash = null;
    if (this.activeFlare && time >= this.lanternAnimUntil) this.activeFlare = null;
    this.pruneBolts(time);
    if (this.activeSlash) this.positionSlashBounds(this.activeSlash);
    this.updateLanternGlow(time, 16);
    this.drawStatusIndicators(time);
    if (hanging) this.play(PLAYER_ANIM.idle, true);
  }

  private createLanternGlow(): void {
    this.lanternGlow = this.scene.add
      .image(this.x, this.y, TEX.glow)
      .setDepth(DEPTH.player - 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(KINDLE_GLOW_TINT)
      .setAlpha(0.92);
  }

  get seasonMode(): SeasonMode {
    return this.combat.seasonMode;
  }

  get isDashing(): boolean {
    return this.scene.time.now < this.dashUntil;
  }

  get isWallSliding(): boolean {
    return this.wallSlidingDir !== 0;
  }

  get isParrying(): boolean {
    return this.combat.isParryActive(this.scene.time.now);
  }

  get isHealing(): boolean {
    return this.combat.isHealing;
  }

  /** Configure Blade Tier, Ember Seeds, Abilities, and Resonance from CampaignState. */
  syncCombatLoadout(opts: {
    bladeLevel?: BladeLevel;
    seeds?: readonly string[];
    seasonMode?: SeasonMode;
    maxWarmth?: number;
    maxEnergy?: number;
    abilities?: Iterable<AbilityId>;
    enforceUnlocks?: boolean;
  }): void {
    if (opts.bladeLevel !== undefined) this.combat.setBladeLevel(opts.bladeLevel);
    if (opts.seeds !== undefined) this.combat.setSeeds(opts.seeds);
    if (opts.seasonMode !== undefined) this.combat.setSeasonMode(opts.seasonMode);
    if (opts.maxWarmth !== undefined) this.combat.baseMaxWarmth = opts.maxWarmth;
    if (opts.maxEnergy !== undefined) this.combat.maxEnergy = opts.maxEnergy;
    if (opts.abilities !== undefined) {
      this.combat.unlockedAbilities = new Set(opts.abilities);
    }
    if (opts.enforceUnlocks !== undefined) {
      this.combat.enforceUnlocks = opts.enforceUnlocks;
    }
  }

  setSeasonMode(mode: SeasonMode): void {
    if (this.combat.seasonMode === mode) return;
    this.combat.setSeasonMode(mode);
    this.onSeasonModeChanged();
  }

  toggleSeasonMode(): SeasonMode {
    const mode = this.combat.toggleSeasonMode();
    this.onSeasonModeChanged();
    return mode;
  }

  private onSeasonModeChanged(): void {
    const mode = this.combat.seasonMode;
    bus.emit('season:changed', { mode });
    audio.playResonanceToggle(mode);
    const tint = mode === 'kindle' ? KINDLE_GLOW_TINT : PRESERVE_GLOW_TINT;
    this.spawnSparks(this.x, this.y + 4, tint, 10);
  }

  override isInvulnerable(time: number): boolean {
    return (
      super.isInvulnerable(time) ||
      this.combat.isInvulnerable(time) ||
      time < this.dashUntil + 45
    );
  }

  override update(time: number, delta: number): void {
    if (this.dead) {
      this.cleanupTransients();
      this.lanternGlow?.setAlpha(0.2);
      return;
    }

    // Keep CombatController warmth synced with GameState
    this.combat.warmth = Math.min(this.combat.maxWarmth, Math.max(0, gameState.lives));

    const { healCompleted, chargeJustReady } = this.combat.update(time);
    if (healCompleted) {
      gameState.heal(COMBAT_CONSTANTS.rekindleHealAmount);
      this.emitEnergy();
      audio.playHeal();
      this.lanternAnimUntil = time + 320;
      this.spawnSparks(this.x, this.y + 4, 0xffc857, 16);
    }
    if (chargeJustReady) {
      audio.playShard();
      this.spawnSparks(this.x + this.facing * 12, this.y + 6, 0xffe49e, 9);
    }

    const onGround = this.body.blocked.down;
    if (onGround) {
      this.airJumpsLeft = this.hasDoubleJump() ? 1 : 0;
      this.airDashReady = true;
      this.wallSlidingDir = 0;
    }

    // Clear expired combat hitboxes
    if (this.activeSlash && time >= this.attackUntil) {
      this.activeSlash = null;
    }
    if (this.activeFlare && time >= this.lanternAnimUntil) {
      this.activeFlare = null;
    }
    this.pruneBolts(time);

    // Toggle Seasonal Resonance (T)
    if (input.consumeResonanceToggle()) {
      this.toggleSeasonMode();
    }

    // Rekindle Heal (V) — interruptible channel
    if (input.consumeHeal()) {
      if (this.combat.isHealing) {
        this.combat.cancelRekindleHeal();
      } else if (this.combat.startRekindleHeal(time)) {
        audio.playCheckpoint();
        if (this.scene.anims.exists(PLAYER_ANIM.lantern)) {
          this.play(PLAYER_ANIM.lantern, true);
        }
      }
    }
    // Moving deliberately or dashing cancels Rekindle safely without losing energy
    if (this.combat.isHealing && (Math.abs(this.body.velocity.x) > 95 || !onGround)) {
      this.combat.cancelRekindleHeal();
    }

    // Winter Parry (L)
    if (input.consumeParry()) {
      if (this.combat.startParry(time)) {
        this.parryAnimUntil = time + 220;
        audio.playPogo();
        this.spawnParryArc();
      }
    }

    // Ember Dash (Shift / K / C)
    if (
      input.consumeDash() &&
      time >= this.dashCooldownUntil &&
      (onGround || this.airDashReady) &&
      this.combat.canUseMove('ember_dash')
    ) {
      this.combat.cancelRekindleHeal();
      this.startDash(time, onGround);
    }

    // Ember Bolt (Q, -25 Energy)
    if (input.consumeBolt()) {
      this.tryCastEmberBolt(time);
    }

    // Season Burst (F, -50 Energy)
    if (input.consumeBurst() && time >= this.lanternAnimUntil) {
      this.trySeasonBurst(time);
    }

    // Melee Attack / 3-hit Combo / Directional Slash + Rift Cleave Hold-Charge
    if (input.consumeAttack()) {
      this.combat.beginCharge(time);
      this.startMeleeSlash(time, onGround);
    }
    if (input.consumeAttackRelease()) {
      const cleave = this.combat.releaseCharge(time, this.facing >= 0 ? 1 : -1, this.x);
      if (cleave) {
        this.activateRiftCleave(time, cleave);
      }
    } else if (!input.attackHeld && this.combat.isCharging) {
      this.combat.cancelCharge();
    }

    // Dash physics vs standard + wall-slide/wall-jump physics
    if (time < this.dashUntil) {
      this.body.setAllowGravity(false);
      this.body.setVelocity(this.dashDir * COMBAT_CONSTANTS.dashSpeed, 0);
      if (this.scene.anims.exists(PLAYER_ANIM.dash)) {
        this.play(PLAYER_ANIM.dash, true);
      }
      this.setAlpha(0.92);
    } else {
      if (!this.body.allowGravity) {
        this.body.setAllowGravity(true);
        this.body.setVelocityX(this.dashDir * TUNING.maxRun * 0.75);
      }

      if (this.combat.isHealing) {
        this.body.setVelocityX(0);
      }

      this.updateWallCling(time, onGround);

      if (time < this.wallJumpLockUntil) {
        // Brief horizontal lock after kicking off a wall for crisp Metroidvania arc
        this.updateAnimation(time, onGround, Math.abs(this.body.velocity.x));
      } else {
        super.update(time, delta);
      }

      // Clamp downward velocity while wall-sliding
      if (this.wallSlidingDir !== 0 && this.body.velocity.y > 0) {
        const maxSlide = hasSeed(this.combat.seeds, 'root_grip')
          ? COMBAT_CONSTANTS.rootGripWallSlideMaxFall
          : COMBAT_CONSTANTS.wallSlideMaxFall;
        if (this.body.velocity.y > maxSlide) {
          this.body.setVelocityY(maxSlide);
        }
        if (Math.random() < 0.25) {
          this.spawnSparks(
            this.x + this.wallSlidingDir * 12,
            this.y + 4,
            this.seasonMode === 'kindle' ? 0xffc857 : 0x9be8ff,
            1,
          );
        }
      }
    }

    // Keep active slash anchored to Kio's moving body
    if (this.activeSlash) {
      this.positionSlashBounds(this.activeSlash);
    }

    this.updateLanternGlow(time, delta);
    this.drawStatusIndicators(time);
  }

  private hasDoubleJump(): boolean {
    if (!this.combat.enforceUnlocks) return true;
    return this.combat.unlockedAbilities.has('doubleJump');
  }

  private hasWallJump(): boolean {
    if (!this.combat.enforceUnlocks) return true;
    return this.combat.unlockedAbilities.has('wallJump');
  }

  private updateWallCling(time: number, onGround: boolean): void {
    if (onGround || !this.hasWallJump()) {
      this.wallSlidingDir = 0;
      return;
    }

    const touchingLeft = this.body.blocked.left;
    const touchingRight = this.body.blocked.right;

    if (touchingLeft && (input.left || this.body.velocity.y > 20)) {
      this.wallSlidingDir = -1;
      this.lastWallDir = -1;
      this.wallCoyoteUntil = time + 110;
      this.airDashReady = true;
    } else if (touchingRight && (input.right || this.body.velocity.y > 20)) {
      this.wallSlidingDir = 1;
      this.lastWallDir = 1;
      this.wallCoyoteUntil = time + 110;
      this.airDashReady = true;
    } else {
      this.wallSlidingDir = 0;
    }
  }

  protected override onLanded(time: number): void {
    super.onLanded(time);
    this.airJumpsLeft = this.hasDoubleJump() ? 1 : 0;
    this.airDashReady = true;
    this.wallSlidingDir = 0;
    this.landAnimUntil = time + 110;
    this.spawnSparks(this.x, this.body.bottom, 0xd8f0ff, 4);
  }

  protected override tryAirJump(): boolean {
    const now = this.scene.time.now;
    // 1. Prioritize crisp Wall-Jump when clinging to a wall (or within wall-coyote grace)
    if (this.hasWallJump() && (this.wallSlidingDir !== 0 || now < this.wallCoyoteUntil)) {
      const wallDir = this.wallSlidingDir !== 0 ? this.wallSlidingDir : this.lastWallDir;
      if (wallDir !== 0) {
        const kickDir = -wallDir;
        this.body.setVelocity(kickDir * COMBAT_CONSTANTS.wallJumpVx, -COMBAT_CONSTANTS.wallJumpVy);
        this.facing = kickDir;
        this.setFlipX(kickDir < 0);
        this.wallSlidingDir = 0;
        this.wallCoyoteUntil = 0;
        this.wallJumpLockUntil = now + COMBAT_CONSTANTS.wallJumpLockMs;
        this.airJumpsLeft = this.hasDoubleJump() ? 1 : 0;
        this.airDashReady = true;
        audio.playJump();
        this.spawnSparks(this.x + wallDir * 12, this.y + 8, 0x9be8ff, 7);
        return true;
      }
    }

    // 2. Otherwise perform Double Jump (Ember Lift)
    if (this.airJumpsLeft <= 0) return false;
    this.airJumpsLeft -= 1;
    this.body.setVelocityY(-TUNING.jumpVelocity * 0.9);
    audio.playDoubleJump();
    this.spawnSparks(
      this.x,
      this.body.bottom,
      this.seasonMode === 'kindle' ? 0xffb347 : 0x73e8ff,
      7,
    );
    return true;
  }

  override bounce(strength = TUNING.stompBounce): void {
    super.bounce(strength);
    this.airJumpsLeft = this.hasDoubleJump() ? 1 : 0;
    this.airDashReady = true;
  }

  pogoBounce(): void {
    this.bounce(COMBAT_CONSTANTS.pogoReboundVy);
    audio.playPogo();
    this.spawnSparks(this.x, this.body.bottom + 6, 0x73e8ff, 8);
  }

  /**
   * Register melee hit energy gain (+8 base, +12 with Deep Lens) and notify HUD.
   */
  registerCombatHit(killed = false, energyOverride?: number): void {
    const gain =
      energyOverride ??
      (hasSeed(this.combat.seeds, 'deep_lens')
        ? COMBAT_CONSTANTS.deepLensMeleeEnergyGain
        : COMBAT_CONSTANTS.meleeEnergyGain) +
        (killed ? 4 : 0);

    this.combat.addEnergy(gain);
    // Keep V1 gameState ember gauge synced proportionally if GameState is still V1 (maxEmber <= 10)
    if (gameState.maxEmber >= 50) {
      gameState.addEmber(gain);
    } else if (killed || gain >= 8) {
      gameState.addEmber(1);
    }
    this.emitEnergy();
  }

  /**
   * Attempt to receive an incoming enemy hit/projectile through Winter Parry first!
   * Returns parry outcome if deflected; otherwise applies hurt & cancels Rekindle Heal safely.
   */
  tryReceiveHit(incoming: IncomingAttackSpec, time: number): DamageTakenResult {
    const res = this.combat.receiveIncomingAttack(time, incoming);

    if (res.parried && res.parry) {
      audio.playParry();
      this.emitEnergy();
      this.scene.cameras.main.shake(95, 0.006);
      this.spawnParryDeflectBurst();
      bus.emit('combat:parry', {
        x: this.x,
        y: this.y,
        counterDamage: res.parry.counterDamage,
      });
      return res;
    }

    if (res.cancelledHeal) {
      bus.emit('toast', { text: 'Rekindle interrupted — Energy preserved.' });
    }

    if (res.applied) {
      // Delegate visual hurt flash & knockback to base Player.hurt
      super.hurt(incoming.fromX, time);
      bus.emit('combat:damage', {
        x: this.x,
        y: this.y - 20,
        amount: res.damageTaken,
        isPlayer: true,
      });
    }

    return res;
  }

  override hurt(fromX: number, time: number): boolean {
    // Allow Winter Parry to intercept direct calls to player.hurt(...) too!
    if (this.combat.isParryActive(time)) {
      const res = this.tryReceiveHit({ fromX, damage: 1 }, time);
      if (res.parried) return false;
    }

    if (this.combat.isHealing) {
      this.combat.cancelRekindleHeal();
      bus.emit('toast', { text: 'Rekindle interrupted — Energy preserved.' });
    }
    this.combat.cancelCharge();
    return super.hurt(fromX, time);
  }

  /* ------------------------------------------------------------- moves */

  private startDash(time: number, onGround: boolean): void {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.dashDir = dir !== 0 ? dir : this.facing;
    this.facing = this.dashDir;
    this.setFlipX(this.dashDir < 0);

    if (!onGround) this.airDashReady = false;
    this.dashUntil = time + COMBAT_CONSTANTS.dashDurationMs;
    this.dashCooldownUntil = time + COMBAT_CONSTANTS.dashCooldownMs;
    audio.playDash();

    if (this.scene.textures.exists(PACK.vfx.dash) && this.scene.anims.exists('vfx-dash')) {
      const fx = this.scene.add
        .sprite(this.x - this.dashDir * 14, this.y + 8, PACK.vfx.dash, 0)
        .setDepth(DEPTH.effects)
        .setFlipX(this.dashDir < 0)
        .setAlpha(0.9);
      fx.play('vfx-dash');
      fx.once('animationcomplete', () => fx.destroy());
    }
    this.spawnSparks(
      this.x,
      this.y + 10,
      this.seasonMode === 'kindle' ? 0xffb347 : 0x73e8ff,
      8,
    );
  }

  private startMeleeSlash(time: number, onGround: boolean): void {
    const attack = this.combat.startMelee(time, {
      facing: this.facing >= 0 ? 1 : -1,
      onGround,
      upHeld: input.up,
      downHeld: input.down,
      attackerX: this.x,
    });
    if (!attack) return;

    const dir: SlashDirection =
      attack.direction === 'aoe' ? (this.facing >= 0 ? 'right' : 'left') : attack.direction;
    const isFinisher = attack.comboStep === 3;
    this.attackUntil = attack.activeUntil;

    const bounds = new Phaser.Geom.Rectangle(0, 0, isFinisher ? 72 : 60, isFinisher ? 50 : 44);
    this.activeSlash = {
      bounds,
      dir,
      damage: attack.damage,
      poiseDamage: attack.poiseDamage,
      moveId: attack.moveId,
      comboStep: attack.comboStep,
      armorBreaking: attack.armorBreaking,
      pierceShield: attack.pierceShield,
      seasonMode: attack.seasonMode,
      id: attack.attackId,
      hitIds: new Set<object>(),
      attackContext: attack,
    };
    this.positionSlashBounds(this.activeSlash);

    if (this.scene.anims.exists(PLAYER_ANIM.attack)) {
      this.play(PLAYER_ANIM.attack, true);
    }
    audio.playSlash((attack.comboStep ?? 1) - 1);
    this.spawnSlashVfx(dir, isFinisher ? 1.25 : 1.05, (attack.comboStep ?? 1) === 2, false);
  }

  private activateRiftCleave(time: number, attack: ActiveAttackState): void {
    const dir: SlashDirection = this.facing >= 0 ? 'right' : 'left';
    this.attackUntil = attack.activeUntil;

    const bounds = new Phaser.Geom.Rectangle(0, 0, 92, 58);
    this.activeSlash = {
      bounds,
      dir,
      damage: attack.damage,
      poiseDamage: attack.poiseDamage,
      moveId: 'rift_cleave',
      armorBreaking: true,
      pierceShield: true,
      seasonMode: attack.seasonMode,
      id: attack.attackId,
      hitIds: new Set<object>(),
      attackContext: attack,
    };
    this.positionSlashBounds(this.activeSlash);

    if (this.scene.anims.exists(PLAYER_ANIM.attack)) {
      this.play(PLAYER_ANIM.attack, true);
    }
    audio.playChargedCleave();
    this.scene.cameras.main.shake(95, 0.005);
    this.spawnSlashVfx(dir, 1.48, false, true);
    this.spawnSparks(this.x + this.facing * 32, this.y + 4, 0xffe49e, 14);
  }

  private tryCastEmberBolt(time: number): void {
    const cmd = this.combat.castEmberBolt(time, this.facing >= 0 ? 1 : -1);
    if (!cmd) return;

    this.emitEnergy();
    this.lanternAnimUntil = time + 220;
    if (this.scene.anims.exists(PLAYER_ANIM.lantern)) {
      this.play(PLAYER_ANIM.lantern, true);
    }
    audio.playEmberBolt();

    const tint = cmd.seasonMode === 'kindle' ? 0xff9e38 : 0x73e8ff;
    const proj = this.scene.physics.add.image(
      this.x + cmd.direction * 22,
      this.y + 4,
      TEX.orb,
    );
    proj.setDepth(DEPTH.effects + 1);
    proj.setTint(tint);
    proj.setScale(1.35);

    const body = proj.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setVelocity(cmd.direction * cmd.speed, 0);
    body.setCircle(9, 4, 4);

    this.activeBolts.push({
      sprite: proj,
      damage: cmd.damage,
      poiseDamage: cmd.poiseDamage,
      seasonMode: cmd.seasonMode,
      attackId: cmd.attackId,
      hitIds: new Set<object>(),
      expiresAt: time + cmd.lifespanMs,
    });
    this.spawnSparks(proj.x, proj.y, tint, 8);
  }

  private trySeasonBurst(time: number): void {
    const attack = this.combat.castSeasonBurst(time, this.x);
    if (!attack) return;

    this.emitEnergy();
    this.lanternAnimUntil = attack.activeUntil;
    this.activeFlare = {
      x: this.x,
      y: this.y + 6,
      radius: attack.aoeRadius ?? MOVE_CATALOG.season_burst.aoeRadius ?? 155,
      damage: attack.damage,
      poiseDamage: attack.poiseDamage,
      armorBreaking: true,
      seasonMode: attack.seasonMode,
      hitIds: new Set<object>(),
      attackContext: attack,
    };

    if (this.scene.anims.exists(PLAYER_ANIM.lantern)) {
      this.play(PLAYER_ANIM.lantern, true);
    }
    audio.playSeasonBurst();
    this.scene.cameras.main.shake(125, 0.006);

    const primary = attack.seasonMode === 'kindle' ? 0xffa438 : 0x5be8ff;
    const rim = attack.seasonMode === 'kindle' ? 0xffe49e : 0xd8f8ff;

    const ring = this.scene.add
      .circle(this.x, this.y + 6, 18, primary, 0.28)
      .setStrokeStyle(4, rim, 0.95)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: ring,
      scale: 8.8,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    this.spawnSparks(this.x, this.y + 6, primary, 20);
  }

  private positionSlashBounds(slash: ActiveSlash): void {
    const cx = this.x;
    const cy = this.y + 8;
    const isCleave = slash.moveId === 'rift_cleave';
    const w = isCleave ? 92 : slash.comboStep === 3 ? 72 : 60;
    const h = isCleave ? 58 : slash.comboStep === 3 ? 50 : 44;

    if (slash.dir === 'right') {
      slash.bounds.setTo(cx + 2, cy - h / 2, w, h);
    } else if (slash.dir === 'left') {
      slash.bounds.setTo(cx - w - 2, cy - h / 2, w, h);
    } else if (slash.dir === 'up') {
      slash.bounds.setTo(cx - 30, cy - 62, 60, 58);
    } else {
      slash.bounds.setTo(cx - 29, cy + 4, 58, 58);
    }
  }

  private spawnSlashVfx(
    dir: SlashDirection,
    scale: number,
    flipY: boolean,
    isCleave: boolean,
  ): void {
    if (!this.scene.textures.exists(PACK.vfx.slash) || !this.scene.anims.exists('vfx-slash')) {
      return;
    }
    const offsetX = dir === 'right' ? (isCleave ? 42 : 30) : dir === 'left' ? (isCleave ? -42 : -30) : 0;
    const offsetY = dir === 'up' ? -26 : dir === 'down' ? 28 : 6;
    const slashSprite = this.scene.add
      .sprite(this.x + offsetX, this.y + offsetY, PACK.vfx.slash, 0)
      .setDepth(DEPTH.effects)
      .setScale(scale);

    if (isCleave) {
      slashSprite.setTint(this.seasonMode === 'kindle' ? 0xffd166 : 0x9be8ff);
    } else if (this.seasonMode === 'preserve') {
      slashSprite.setTint(0xb5f0ff);
    }

    if (dir === 'left') slashSprite.setFlipX(true);
    else if (dir === 'up') slashSprite.setAngle(-90);
    else if (dir === 'down') slashSprite.setAngle(90);
    if (flipY && (dir === 'left' || dir === 'right')) slashSprite.setFlipY(true);

    slashSprite.play('vfx-slash');
    slashSprite.once('animationcomplete', () => slashSprite.destroy());
  }

  private spawnParryArc(): void {
    const arc = this.scene.add
      .circle(this.x + this.facing * 14, this.y + 4, 26, 0x8be6ff, 0.22)
      .setStrokeStyle(3, 0xdff8ff, 0.95)
      .setDepth(DEPTH.effects + 2);
    this.scene.tweens.add({
      targets: arc,
      scale: 1.35,
      alpha: 0,
      duration: 190,
      ease: 'Cubic.easeOut',
      onComplete: () => arc.destroy(),
    });
  }

  private spawnParryDeflectBurst(): void {
    const ring = this.scene.add
      .circle(this.x, this.y + 4, 18, 0xffffff, 0.45)
      .setStrokeStyle(4, 0x8be6ff, 1)
      .setDepth(DEPTH.effects + 3);
    this.scene.tweens.add({
      targets: ring,
      scale: 3.8,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    this.spawnSparks(this.x, this.y + 4, 0xdff8ff, 18);
  }

  private updateLanternGlow(time: number, delta: number): void {
    if (!this.lanternGlow) return;

    const targetInt = this.seasonMode === 'kindle' ? KINDLE_GLOW_TINT : PRESERVE_GLOW_TINT;
    const target = Phaser.Display.Color.IntegerToColor(targetInt);
    const t = Math.min(1, (delta / 1000) * 7);
    const r = Math.round(Phaser.Math.Linear(this.currentGlowColor.red, target.red, t));
    const g = Math.round(Phaser.Math.Linear(this.currentGlowColor.green, target.green, t));
    const b = Math.round(Phaser.Math.Linear(this.currentGlowColor.blue, target.blue, t));
    this.currentGlowColor.setTo(r, g, b);

    const pulse = 0.94 + 0.08 * Math.sin(time / 230);
    const boost =
      time < this.lanternAnimUntil
        ? 1.6
        : this.combat.isChargeReady
          ? 1.32
          : this.combat.isHealing
            ? 1.38
            : 1;

    this.lanternGlow.setTint(Phaser.Display.Color.GetColor(r, g, b));
    this.lanternGlow.setPosition(this.x + this.facing * 4, this.y + 8);
    this.lanternGlow.setScale(pulse * boost);
  }

  private drawStatusIndicators(time: number): void {
    this.statusGfx.clear();

    // Rift Cleave charge indicator ring
    if (this.combat.isCharging) {
      const pct = this.combat.getChargeProgress(time);
      if (pct > 0.15) {
        const col = this.combat.isChargeReady ? 0xffe49e : 0x8be6ff;
        this.statusGfx.lineStyle(3, col, 0.92);
        this.statusGfx.beginPath();
        this.statusGfx.arc(
          this.x,
          this.y + 4,
          24,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * pct,
        );
        this.statusGfx.strokePath();
      }
    }

    // Rekindle Heal progress ring
    if (this.combat.isHealing) {
      const pct = this.combat.getHealProgress(time);
      this.statusGfx.lineStyle(3, 0xffc857, 0.95);
      this.statusGfx.beginPath();
      this.statusGfx.arc(
        this.x,
        this.y - 4,
        28,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * pct,
      );
      this.statusGfx.strokePath();
    }
  }

  private pruneBolts(time: number): void {
    for (let i = this.activeBolts.length - 1; i >= 0; i--) {
      const bolt = this.activeBolts[i];
      if (!bolt.sprite.active || time >= bolt.expiresAt) {
        if (bolt.sprite.active) bolt.sprite.destroy();
        this.activeBolts.splice(i, 1);
      }
    }
  }

  private emitEnergy(): void {
    bus.emit('energy:changed', {
      energy: Math.round(this.combat.energy),
      maxEnergy: this.combat.maxEnergy,
    });
  }

  protected override updateAnimation(time: number, onGround: boolean, vx: number): void {
    if (time < this.attackUntil && this.scene.anims.exists(PLAYER_ANIM.attack)) {
      this.play(PLAYER_ANIM.attack, true);
      return;
    }
    if (
      (time < this.lanternAnimUntil || time < this.parryAnimUntil || this.combat.isHealing) &&
      this.scene.anims.exists(PLAYER_ANIM.lantern)
    ) {
      this.play(PLAYER_ANIM.lantern, true);
      return;
    }
    if (onGround && time < this.landAnimUntil && vx < 40 && this.scene.anims.exists(PLAYER_ANIM.land)) {
      this.play(PLAYER_ANIM.land, true);
      return;
    }
    super.updateAnimation(time, onGround, vx);
  }

  cleanupTransients(): void {
    this.activeSlash = null;
    this.activeFlare = null;
    this.combat.clearTransient();
    for (const bolt of this.activeBolts) {
      if (bolt.sprite.active) bolt.sprite.destroy();
    }
    this.activeBolts = [];
  }

  private spawnSparks(x: number, y: number, tint: number, count: number): void {
    if (!this.scene?.textures?.exists(TEX.particle)) return;
    const emitter = this.scene.add.particles(x, y, TEX.particle, {
      speed: { min: 40, max: 155 },
      angle: { min: 0, max: 360 },
      lifespan: 340,
      scale: { start: 0.78, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(count);
    this.scene.time.delayedCall(450, () => emitter.destroy());
  }
}
