import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { audio } from '@/systems/AudioManager';
import { EnemyHealthBar } from '@/ui/EnemyHealthBar';
import {
  resolveAttackHit,
  type AttackHitContext,
  type CombatTargetSnapshot,
  type HitResolution,
} from '@/combat/CombatRules';
import type { GameScene } from '@/scenes/GameScene';
import type { SeasonMode } from '@/types';

let enemySeq = 0;

/**
 * Base class for all enemies and bosses in Decodify 2.0.
 *
 * Supports:
 *  - Combat 2.0 HP, Poise / Stagger buildup & vulnerability
 *  - Directional & full shields, armor & armor-breaking attacks
 *  - Seasonal Resonance weaknesses (Kindle / Preserve)
 *  - Overhead fading EnemyHealthBar for all standard enemies
 *  - Crisp damage numbers, hit flashes, knockback, and parry counters
 */
export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly enemyId: string;
  enemyName = 'Foe';
  alive = true;
  hp = 24;
  maxHp = 24;
  points = 100;
  crownsDrop = 6;
  speed = 64;
  canStomp = true;
  isBoss = false;
  contactDamage = 1;

  // Combat 2.0 stagger / shield / resonance properties
  stagger = 0;
  maxStagger = 36;
  staggered = false;
  protected staggerUntil = 0;
  protected staggerImmuneUntil = 0;
  protected hurtUntil = 0;
  protected shielded = false;
  protected directionalShield = false;
  protected armored = false;
  protected weakToSeason?: SeasonMode;
  protected facing: 1 | -1 = -1;
  protected baseTint = 0xffffff;
  protected inCombat = false;

  protected healthBar?: EnemyHealthBar;

  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, frame = 0) {
    super(scene, x, y, texture, frame);
    enemySeq += 1;
    this.enemyId = `enemy-${enemySeq}`;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies);
    this.body.setCollideWorldBounds(false);

    this.once('destroy', () => {
      this.healthBar?.destroy();
      this.healthBar = undefined;
    });
  }

  /** Lazily ensure an overhead health bar for non-boss enemies. */
  protected ensureHealthBar(): void {
    if (this.healthBar || !this.scene) return;
    this.healthBar = new EnemyHealthBar(this.scene, {
      width: this.isBoss ? 96 : this.maxHp >= 75 ? 50 : 40,
      height: 5,
      offsetY: Math.max(28, Math.round(this.displayHeight * 0.55)),
    });
  }

  get isShielded(): boolean {
    return this.shielded;
  }

  getFacing(): 1 | -1 {
    return this.facing;
  }

  toCombatSnapshot(): CombatTargetSnapshot {
    return {
      id: this.enemyId,
      x: this.x,
      facing: this.facing,
      hp: this.hp,
      maxHp: this.maxHp,
      stagger: this.stagger,
      maxStagger: this.maxStagger,
      staggered: this.staggered,
      staggerImmune: this.scene ? this.scene.time.now < this.staggerImmuneUntil : false,
      shielded: this.shielded,
      directionalShield: this.directionalShield,
      armored: this.armored,
      weakToSeason: this.weakToSeason,
      isBoss: this.isBoss,
      alive: this.alive,
    };
  }

  override preUpdate(time: number, delta: number): void {
    if ((this.scene as GameScene).worldFrozen) return;
    super.preUpdate(time, delta);
    if (!this.alive) return;

    // Recover from stagger when timer ends
    if (this.staggered && time >= this.staggerUntil) {
      this.staggered = false;
      this.stagger = 0;
      this.staggerImmuneUntil = time + 2600;
      this.restoreVisualTint();
      this.onStaggerEnd(time);
    }

    this.tick(time, delta);

    {
      this.ensureHealthBar();
      this.healthBar?.update(
        time,
        delta,
        this.x,
        this.y,
        this.hp,
        this.maxHp,
        this.stagger,
        this.maxStagger,
        {
          shielded: this.shielded,
          staggered: this.staggered,
          inCombat: this.inCombat,
          alwaysShow: Boolean((this.scene as GameScene).player && Phaser.Math.Distance.Between(this.x,this.y,(this.scene as GameScene).player.x,(this.scene as GameScene).player.y) < 340),
        },
      );
    }
  }

  protected abstract tick(time: number, delta: number): void;

  /**
   * Apply Combat 2.0 hit resolution using an AttackHitContext (with hit deduplication,
   * directional shield check, armor break, resonance bonus, and stagger buildup).
   */
  takeCombatHit(
    attack: AttackHitContext,
    time: number,
    seeds?: readonly string[],
  ): HitResolution {
    if (!this.alive || time < this.hurtUntil) {
      return {
        outcome: 'ignored',
        damage: 0,
        poiseDamage: 0,
        remainingHp: this.hp,
        newStagger: this.stagger,
        triggeredStagger: false,
        shieldBroken: false,
        seasonBonus: false,
        hitstopMs: 0,
        knockbackX: 0,
        knockbackY: 0,
        energyGain: 0,
      };
    }

    const res = resolveAttackHit(attack, this.toCombatSnapshot(), seeds);
    if (res.outcome === 'ignored') return res;

    this.inCombat = true;
    this.healthBar?.show(time, 2600);

    if (res.outcome === 'blocked') {
      audio.playPogo();
      this.setTint(0x9be8ff);
      this.spawnDamageText('GUARD', 0x9be8ff);
      this.scene.time.delayedCall(120, () => {
        if (this.active && this.alive) this.restoreVisualTint();
      });
      return res;
    }

    this.hp = res.remainingHp;
    this.stagger = res.newStagger;
    this.hurtUntil = time + (this.isBoss ? 110 : 95);

    if (res.shieldBroken) {
      this.shielded = false;
      this.onShieldBroken(time);
    }

    this.flashHit(res.seasonBonus ? 0xffd166 : 0xffffff);
    this.spawnDamageText(
      `${res.damage}`,
      res.seasonBonus || this.staggered ? 0xffd166 : 0xffffff,
      res.seasonBonus || this.staggered,
    );

    bus.emit('combat:damage', {
      x: this.x,
      y: this.y - 18,
      amount: res.damage,
      crit: res.seasonBonus || this.staggered || res.shieldBroken,
      isPlayer: false,
    });

    if (!this.isBoss && this.body.allowGravity && res.knockbackX !== 0) {
      this.body.setVelocity(res.knockbackX, Math.min(this.body.velocity.y, res.knockbackY));
    }

    if (res.outcome === 'killed') {
      this.kill();
      return res;
    }

    if (res.triggeredStagger) {
      this.triggerStagger(time, this.isBoss ? 2100 : 1200);
    }

    this.onDamaged(time, res);
    return res;
  }

  /**
   * Backwards-compatible damage entry point (also used by stomps, flares, and V1 callers).
   */
  takeDamage(
    amount: number,
    fromX: number,
    time: number,
    pierceShield = false,
    opts: {
      poiseDamage?: number;
      armorBreaking?: boolean;
      seasonMode?: SeasonMode;
    } = {},
  ): 'blocked' | 'hit' | 'killed' | 'ignored' {
    if (!this.alive || time < this.hurtUntil) return 'ignored';

    const fromFront = this.directionalShield
      ? this.facing > 0
        ? fromX >= this.x
        : fromX <= this.x
      : true;

    if (this.shielded && fromFront && !pierceShield && !opts.armorBreaking) {
      audio.playPogo();
      this.healthBar?.show(time, 2200);
      this.setTint(0x9be8ff);
      this.spawnDamageText('GUARD', 0x9be8ff);
      this.scene.time.delayedCall(120, () => {
        if (this.active && this.alive) this.restoreVisualTint();
      });
      return 'blocked';
    }

    const shieldBroken = this.shielded && Boolean(opts.armorBreaking);
    if (shieldBroken) {
      this.shielded = false;
      this.onShieldBroken(time);
    }

    const seasonBonus = Boolean(opts.seasonMode && this.weakToSeason === opts.seasonMode);
    let finalDamage = amount;
    if (this.armored && !opts.armorBreaking && !this.staggered) {
      finalDamage = Math.max(1, Math.round(finalDamage * 0.65));
    }
    if (seasonBonus) finalDamage = Math.round(finalDamage * 1.25);
    if (this.staggered) finalDamage = Math.round(finalDamage * 1.25);

    this.hp = Math.max(0, this.hp - finalDamage);
    this.hurtUntil = time + (this.isBoss ? 110 : 95);
    this.inCombat = true;
    this.healthBar?.show(time, 2600);

    this.flashHit(seasonBonus ? 0xffd166 : 0xffffff);
    this.spawnDamageText(
      `${finalDamage}`,
      seasonBonus || this.staggered ? 0xffd166 : 0xffffff,
      seasonBonus || this.staggered,
    );
    bus.emit('combat:damage', {
      x: this.x,
      y: this.y - 18,
      amount: finalDamage,
      crit: seasonBonus || this.staggered || shieldBroken,
      isPlayer: false,
    });

    if (!this.isBoss && this.body.allowGravity) {
      const away = this.x < fromX ? -1 : 1;
      this.body.setVelocity(away * 150, -125);
    }

    if (this.hp <= 0) {
      this.kill();
      return 'killed';
    }

    const poise = opts.poiseDamage ?? Math.max(10, Math.round(finalDamage * 0.9));
    if (!this.staggered && time >= this.staggerImmuneUntil && this.maxStagger > 0) {
      this.stagger += poise + (shieldBroken ? 25 : 0);
      if (this.stagger >= this.maxStagger) {
        this.triggerStagger(time, this.isBoss ? 2100 : 1200);
      }
    }

    this.onDamaged(time);
    return 'hit';
  }

  /** Counter-strike applied when Kio deflects this enemy's attack with Winter Parry. */
  onParried(
    counterDamage: number,
    counterPoise: number,
    fromX: number,
    time: number,
  ): 'hit' | 'killed' | 'ignored' {
    if (!this.alive) return 'ignored';
    this.hurtUntil = 0; // Parry counters always land immediately!
    this.shielded = false;
    const outcome = this.takeDamage(counterDamage, fromX, time, true, {
      poiseDamage: counterPoise,
      armorBreaking: true,
    });
    if (outcome === 'hit' && !this.staggered) {
      this.triggerStagger(time, this.isBoss ? 1800 : 1400);
    }
    return outcome === 'blocked' ? 'hit' : outcome;
  }

  /** Called when Seasonal Resonance mode pulse affects this enemy (Kindle reveal / Preserve interrupt). */
  onSeasonPulse(_mode: SeasonMode, _time: number): boolean {
    return false;
  }

  protected triggerStagger(time: number, durationMs: number): void {
    this.staggered = true;
    this.shielded = false;
    this.stagger = this.maxStagger;
    this.staggerUntil = time + durationMs;
    this.setTint(0xffdf85);
    this.spawnDamageText('STAGGER!', 0xffd166, true);
    bus.emit('combat:stagger', {
      targetName: this.enemyName,
      isBoss: this.isBoss,
      durationMs,
    });
    this.onStaggerStart(time, durationMs);
  }

  protected onStaggerStart(_time: number, _durationMs: number): void {
    // Subclasses can pause their AI brain during stagger.
  }

  protected onStaggerEnd(_time: number): void {
    // Subclasses can resume their AI brain after stagger.
  }

  protected onShieldBroken(_time: number): void {
    this.spawnDamageText('BREAK!', 0x8be6ff, true);
  }

  protected onDamaged(_time: number, _res?: HitResolution): void {
    // Subclasses can react to taking damage.
  }

  protected restoreVisualTint(): void {
    if (!this.active) return;
    if (this.staggered) {
      this.setTint(0xffdf85);
    } else if (this.baseTint !== 0xffffff) {
      this.setTint(this.baseTint);
    } else {
      this.clearTint();
    }
  }

  protected flashHit(color = 0xffffff): void {
    this.setTintFill(color);
    this.scene.time.delayedCall(90, () => {
      if (this.active && this.alive) this.restoreVisualTint();
    });
  }

  protected spawnDamageText(text: string, colorHex: number, large = false): void {
    if (!this.scene?.add) return;
    const css = `#${colorHex.toString(16).padStart(6, '0')}`;
    const label = this.scene.add
      .text(this.x + Phaser.Math.Between(-10, 10), this.y - 24, text, {
        fontFamily: 'Georgia, serif',
        fontSize: large ? '15px' : '12px',
        fontStyle: 'bold',
        color: css,
        stroke: '#070b14',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 6);

    this.scene.tweens.add({
      targets: label,
      y: label.y - (large ? 30 : 22),
      alpha: 0,
      duration: large ? 620 : 480,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  /** Defeated: award Ember Crowns event, play defeat tween, and clean up. */
  kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.staggered = false;
    this.healthBar?.destroy();
    this.healthBar = undefined;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    audio.playEnemyDeath();

    if (!this.isBoss && this.crownsDrop > 0) {
      bus.emit('crowns:changed', { crowns: this.crownsDrop, delta: this.crownsDrop });
    }

    this.scene.tweens.add({
      targets: this,
      scaleY: 0.2,
      alpha: 0,
      y: this.y + 8,
      duration: 200,
      onComplete: () => this.destroy(),
    });
  }
}
