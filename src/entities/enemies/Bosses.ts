import Phaser from 'phaser';
import { bossApproach } from '@/campaign/releaseRules';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import { spawnEnemyProjectile } from '@/entities/enemies/ElaruneEnemies';
import { audio } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import {
  BOSS_BLUEPRINTS,
  BossBrain,
  type BossEvent,
  type BossPatternDef,
} from '@/combat/BossBrain';
import type { HitResolution } from '@/combat/CombatRules';
import type { GameScene } from '@/scenes/GameScene';
import type { AbilityId, BossId, SeasonMode } from '@/types';

const ABILITY_META: Record<AbilityId, { name: string; description: string }> = {
  dashCore: { name: 'Dash Core', description: 'Ember Dash (Shift/K/C) with invulnerability frames.' },
  emberBolt: { name: 'Ember Bolt', description: 'Launch seasonal projectiles (Q, -25 Energy).' },
  wallJump: { name: 'Rootstep', description: 'Wall-cling and Wall-Jump off vertical cliffs.' },
  winterParry: { name: 'Winter Parry', description: 'Timed deflect guard (L) for counter damage & Energy.' },
  echoSight: { name: 'Echo Sight', description: 'Reveals hidden memory paths and crystal inscriptions.' },
  doubleJump: { name: 'Echo Leap', description: 'Double Jump in mid-air to reach high ledges.' },
  chargedBlade: { name: 'Rift Cleave', description: 'Hold Attack (0.6s) to unleash an armor-breaking cleave.' },
  advancedLantern: { name: 'Advanced Lantern', description: 'Enhanced Seasonal Resonance stability.' },
  seasonBurst: { name: 'Season Burst', description: 'Unleash radial seasonal shockwave (F, -50 Energy).' },
};

/**
 * Multi-Phase Story Boss Base Class (Combat 2.0).
 *
 * Driven by deterministic `BossBrain` with:
 *  - Percentage-based 2-phase / 3-phase transitions
 *  - Fair floor/beam/ring telegraphs & recovery punish windows
 *  - Poise / Stagger meter & BossHealthBar event sync
 *  - Ember Crowns & unique Key / Ability rewards on victory
 *  - Complete timer/VFX cleanup on death or scene shutdown
 *
 * Frame layout in 5-frame 128x128 boss strips:
 *   0 = idle | 1 = telegraph/windup | 2 = attack/slam/shield | 3 = hurt/stagger | 4 = defeated kneel
 */
export abstract class Boss extends Enemy {
  readonly bossId: BossId;
  readonly bossName: string;
  readonly bossTitle: string;
  readonly gateId?: string;
  readonly brain: BossBrain;

  protected homeX: number;
  protected fxGfx: Phaser.GameObjects.Graphics;
  protected timers: Phaser.Time.TimerEvent[] = [];
  protected warningObjects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    bossId: BossId,
    textureKey: string,
    gateId?: string,
  ) {
    const bp = BOSS_BLUEPRINTS[bossId];
    const tex = scene.textures.exists(textureKey) ? textureKey : TEX.walker;
    super(scene, x, y - 34, tex, 0);

    this.bossId = bossId;
    this.bossName = bp.name;
    this.bossTitle = bp.title;
    this.enemyName = bp.name;
    this.gateId = gateId;
    this.brain = new BossBrain(bossId);

    this.homeX = x;
    this.isBoss = true;
    this.canStomp = false;
    this.hp = this.maxHp = bp.maxHp;
    this.maxStagger = bp.maxStagger;
    this.points = bp.points;
    this.crownsDrop = bp.crownsReward;

    this.setDepth(DEPTH.enemies + 2);
    this.body.setSize(68, 86);
    this.body.setOffset(30, 38);
    scene.groups.enemies.add(this);

    this.fxGfx = scene.add.graphics().setDepth(DEPTH.effects + 2);
    this.once('destroy', () => this.cleanupBossEffects());
  }

  protected schedule(delayMs: number, fn: () => void): void {
    const ev = this.scene.time.delayedCall(delayMs, () => {
      if (this.alive && this.active) fn();
    });
    this.timers.push(ev);
  }

  protected trackWarning<T extends Phaser.GameObjects.GameObject>(obj: T, ttlMs: number): T {
    this.warningObjects.push(obj);
    this.schedule(ttlMs, () => {
      if (obj.active) obj.destroy();
    });
    return obj;
  }

  protected cleanupBossEffects(): void {
    for (const t of this.timers) t.remove(false);
    this.timers = [];
    for (const w of this.warningObjects) {
      if (w.active) w.destroy();
    }
    this.warningObjects = [];
    this.fxGfx?.destroy();
  }

  protected override tick(time: number, delta: number): void {
    const gs = this.scene as GameScene;
    if (!gs.player || gs.player.dead) return;

    const dx = gs.player.x - this.x;
    const dist = Math.abs(dx);

    if (this.brain.state === 'dormant') {
      if (dist < 430) {
        const events = this.brain.engage();
        this.processBrainEvents(events, time, gs);
      }
      return;
    }

    if (this.brain.state !== 'attack' && this.brain.state !== 'stagger') {
      this.facing = dx < 0 ? -1 : 1;
      this.setFlipX(this.facing < 0);
    }

    // Neutral pursuit gives every guardian a moving combat silhouette. Telegraphs and recovery remain punishable.
    if (this.brain.state === 'idle') {
      this.setVelocityX(bossApproach(this.x, gs.player.x, this.homeX, this.bossId === 'crystal_sentinel_prime' ? 130 : 86, this.brain.phase));
    }
    // Keep a charging guardian inside its authored encounter region.
    if (Math.abs(this.x - this.homeX) > 248 && Math.sign(this.body.velocity.x) === Math.sign(this.x - this.homeX)) this.setVelocityX(0);
    const events = this.brain.tick(delta);
    this.processBrainEvents(events, time, gs);
    this.shielded = this.brain.shielded;
    this.stagger = this.brain.stagger;
    this.staggered = this.brain.isStaggered;

    this.drawBossAura(time);
  }

  private processBrainEvents(events: BossEvent[], time: number, gs: GameScene): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'engaged':
          audio.playBossTelegraph();
          bus.emit('boss:spawn', {
            name: this.bossName,
            title: this.bossTitle,
            hp: this.hp,
            maxHp: this.maxHp,
            bossId: this.bossId,
            phases: this.brain.blueprint.maxPhases,
          });
          break;

        case 'phase_changed':
          this.setVelocity(0, 0);
          this.setFrame(1);
          audio.playBossTelegraph();
          gs.cameras.main.shake(210, 0.008);
          gs.cameras.main.flash(200, 215, 240, 255);
          if (ev.line) bus.emit('toast', { text: ev.line });
          this.emitBossHealth();
          break;

        case 'pattern_telegraph':
          this.setVelocityX(0);
          this.setFrame(1);
          audio.playBossTelegraph();
          if (ev.pattern) this.onPatternTelegraph(ev.pattern, time, gs);
          break;

        case 'pattern_execute':
          this.setFrame(2);
          if (ev.pattern) this.executePattern(ev.pattern, time, gs);
          break;

        case 'pattern_recover':
          this.setVelocityX(0);
          this.setFrame(0);
          break;

        case 'staggered':
          this.setVelocityX(0);
          this.setFrame(3);
          this.setTint(0xffdf85);
          this.spawnDamageText('STAGGER!', 0xffd166, true);
          bus.emit('combat:stagger', {
            targetName: this.bossName,
            isBoss: true,
            durationMs: this.brain.blueprint.staggerMs,
          });
          this.emitBossHealth();
          break;

        case 'stagger_recovered':
          this.restoreVisualTint();
          this.setFrame(0);
          this.emitBossHealth();
          break;

        case 'defeated':
          this.kill();
          break;
      }
    }
  }

  protected onPatternTelegraph(pattern: BossPatternDef, _time: number, gs: GameScene): void {
    // Visual flash cue on boss body
    const tint = this.brain.blueprint.tintAttack;
    const pulse = gs.add
      .circle(this.x, this.y, 34, tint, 0.22)
      .setStrokeStyle(3, tint, 0.9)
      .setDepth(DEPTH.effects);
    gs.tweens.add({
      targets: pulse,
      scale: 2.1,
      alpha: 0,
      duration: Math.min(480, pattern.telegraphMs),
      onComplete: () => pulse.destroy(),
    });
  }

  protected abstract executePattern(pattern: BossPatternDef, time: number, gs: GameScene): void;

  /** Override takeDamage to sync HP, poise, stagger, and phase thresholds through BossBrain! */
  override takeDamage(
    amount: number,
    fromX: number,
    time: number,
    pierceShield = false,
    opts: { poiseDamage?: number; armorBreaking?: boolean; seasonMode?: SeasonMode } = {},
  ): 'blocked' | 'hit' | 'killed' | 'ignored' {
    if (!this.alive || time < this.hurtUntil) return 'ignored';

    if (this.brain.shielded && !pierceShield && !opts.armorBreaking) {
      audio.playPogo();
      this.setTint(0x9be8ff);
      this.spawnDamageText('SHIELD', 0x9be8ff);
      this.schedule(130, () => this.restoreVisualTint());
      return 'blocked';
    }

    const poise = opts.poiseDamage ?? Math.max(12, Math.round(amount * 0.9));
    const { events, actualDamage, shieldBroken, defeated } = this.brain.applyDamage(
      amount,
      poise,
      Boolean(opts.armorBreaking),
    );

    this.hp = this.brain.hp;
    this.stagger = this.brain.stagger;
    this.staggered = this.brain.isStaggered;
    this.shielded = this.brain.shielded;
    this.hurtUntil = time + 95;

    if (shieldBroken) {
      this.spawnDamageText('BREAK!', 0x8be6ff, true);
    }

    this.flashHit(this.staggered ? 0xffd166 : 0xffffff);
    this.spawnDamageText(`${actualDamage}`, this.staggered ? 0xffd166 : 0xffffff, this.staggered);
    bus.emit('combat:damage', {
      x: this.x,
      y: this.y - 34,
      amount: actualDamage,
      crit: this.staggered || shieldBroken,
      isPlayer: false,
    });

    if (!defeated) {
      this.setFrame(3);
      this.schedule(140, () => {
        if (!this.brain.isStaggered && !this.brain.shielded && this.brain.state !== 'attack') {
          this.setFrame(0);
        }
      });
    }

    this.emitBossHealth();
    this.processBrainEvents(events, time, this.scene as GameScene);
    return defeated ? 'killed' : 'hit';
  }

  protected override onDamaged(_time: number, _res?: HitResolution): void {
    this.emitBossHealth();
  }

  protected emitBossHealth(): void {
    bus.emit('boss:health', {
      name: this.bossName,
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.brain.phase,
      stagger: Math.round(this.brain.stagger),
      maxStagger: this.brain.maxStagger,
    });
  }

  protected drawBossAura(time: number): void {
    this.fxGfx.clear();
    if (this.brain.shielded) {
      const pulse = 0.6 + 0.3 * Math.sin(time / 90);
      this.fxGfx.lineStyle(4, 0xb78cff, pulse);
      this.fxGfx.strokeCircle(this.x, this.y, 56);
    } else if (this.brain.isStaggered) {
      const a = time / 180;
      for (let i = 0; i < 3; i++) {
        const ang = a + (i * Math.PI * 2) / 3;
        this.fxGfx.fillStyle(0xffd166, 0.95);
        this.fxGfx.fillCircle(this.x + Math.cos(ang) * 32, this.y - 46 + Math.sin(ang) * 8, 4);
      }
    }
  }

  /** Helper: show glowing vertical floor-to-sky warning lane before dropping shards/icicles. */
  protected spawnWarningColumn(gs: GameScene, x: number, yBottom: number, color: number, durationMs: number): void {
    const col = gs.add
      .rectangle(x, yBottom - 130, 26, 260, color, 0.16)
      .setStrokeStyle(1, color, 0.65)
      .setDepth(DEPTH.effects - 1);
    this.trackWarning(col, durationMs);
  }

  /** Helper: show glowing ground warning marker before upward root/magma eruptions. */
  protected spawnFloorWarning(gs: GameScene, x: number, yFloor: number, color: number, durationMs: number): void {
    const pad = gs.add
      .rectangle(x, yFloor - 4, 44, 10, color, 0.45)
      .setStrokeStyle(2, 0xffffff, 0.8)
      .setDepth(DEPTH.effects - 1);
    this.trackWarning(pad, durationMs);
  }

  override kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.healthBar?.destroy();
    this.healthBar = undefined;
    this.shielded = false;
    this.staggered = false;
    this.cleanupBossEffects();
    this.clearTint();
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    this.setFrame(4); // Dramatic kneeling frame

    const gs = this.scene as GameScene;
    const bp = this.brain.blueprint;
    gameState.recordBossDefeat(this.bossName);
    gameState.addScore(this.points);
    audio.playBossDefeat();
    gs.cameras.main.shake(260, 0.01);
    gs.cameras.main.flash(240, 255, 245, 225);

    bus.emit('boss:defeated', { name: this.bossName, bossId: this.bossId });
    // GameScene is the authoritative wallet; no duplicate balance event.

    if (bp.rewardAbility) {
      const meta = ABILITY_META[bp.rewardAbility];
      bus.emit('ability:unlocked', {
        ability: bp.rewardAbility,
        name: meta.name,
        description: meta.description,
      });
    }
    if (bp.extraAbility) {
      const meta = ABILITY_META[bp.extraAbility];
      bus.emit('ability:unlocked', {
        ability: bp.extraAbility,
        name: meta.name,
        description: meta.description,
      });
    }

    if (bp.defeatLine) {
      bus.emit('toast', { text: `${this.bossName}: "${bp.defeatLine}"` });
    }
    if (this.gateId) {
      gs.openGatesById(this.gateId);
    }

    if (gs.textures.exists(TEX.particle)) {
      const em = gs.add.particles(this.x, this.y, TEX.particle, {
        speed: { min: 60, max: 230 },
        angle: { min: 0, max: 360 },
        lifespan: 720,
        scale: { start: 1.05, end: 0 },
        tint: [0x9be8ff, 0xffe49e, 0xffffff],
        emitting: false,
      });
      em.setDepth(DEPTH.effects);
      em.explode(30);
      gs.time.delayedCall(920, () => em.destroy());
    }
  }
}

/* ------------------------------------------- Boss 1: The Frost Warden */

export class FrostWarden extends Boss {
  constructor(scene: GameScene, x: number, y: number, gateId?: string) {
    super(scene, x, y, 'frost_warden', PACK.bosses.frost, gateId);
  }

  protected executePattern(pattern: BossPatternDef, _time: number, gs: GameScene): void {
    const dir = gs.player.x < this.x ? -1 : 1;

    switch (pattern.id) {
      case 'frost_lunge':
        this.setVelocityX(dir * 290);
        this.schedule(390, () => this.setVelocityX(0));
        break;

      case 'twin_ice_wave':
        gs.cameras.main.shake(120, 0.006);
        spawnEnemyProjectile(gs, this.x - 26, this.body.bottom - 10, -235, 0, 0x73e8ff, 10, 2400);
        spawnEnemyProjectile(gs, this.x + 26, this.body.bottom - 10, 235, 0, 0x73e8ff, 10, 2400);
        break;

      case 'overhead_icicles': {
        const offsets = this.brain.phase >= 2 ? [-130, -45, 45, 130] : [-90, 0, 90];
        for (const ox of offsets) {
          const tx = gs.player.x + ox;
          this.spawnWarningColumn(gs, tx, this.body.bottom, 0x9be8ff, 440);
          this.schedule(420, () => {
            spawnEnemyProjectile(gs, tx, this.y - 190, 0, 275, 0xc9f2ff, 9, 2200);
          });
        }
        break;
      }

      case 'frost_slam_combo':
        // Phase-2 signature: Lunge -> Reverse slam with dual shockwaves!
        this.setVelocityX(dir * 310);
        this.schedule(340, () => {
          this.setVelocityX(0);
          gs.cameras.main.shake(150, 0.007);
          spawnEnemyProjectile(gs, this.x - 24, this.body.bottom - 10, -260, 0, 0x73e8ff, 10, 2400, { damage: 2 });
          spawnEnemyProjectile(gs, this.x + 24, this.body.bottom - 10, 260, 0, 0x73e8ff, 10, 2400, { damage: 2 });
        });
        break;
    }
  }
}

/* ------------------------------------------- Boss 2: Rootbound Beast */

export class RootboundBeast extends Boss {
  constructor(scene: GameScene, x: number, y: number, gateId?: string) {
    super(scene, x, y, 'rootbound_beast', PACK.bosses.root, gateId);
  }

  protected executePattern(pattern: BossPatternDef, _time: number, gs: GameScene): void {
    const dir = gs.player.x < this.x ? -1 : 1;

    switch (pattern.id) {
      case 'vine_sweep':
        this.setVelocityX(dir * 185);
        spawnEnemyProjectile(gs, this.x + dir * 32, this.y + 4, dir * 255, -20, 0x7ef2a6, 9, 1700);
        spawnEnemyProjectile(gs, this.x + dir * 32, this.y - 18, dir * 235, 35, 0x52d478, 8, 1700);
        this.schedule(340, () => this.setVelocityX(0));
        break;

      case 'root_spike_eruption': {
        const spots = [-120, 0, 120];
        for (const ox of spots) {
          const tx = gs.player.x + ox;
          this.spawnFloorWarning(gs, tx, this.body.bottom, 0x6ef0b4, 420);
          this.schedule(400, () => {
            gs.cameras.main.shake(100, 0.005);
            spawnEnemyProjectile(gs, tx, this.body.bottom - 8, 0, -270, 0x9eff8a, 10, 1150);
          });
        }
        break;
      }

      case 'leap_slam':
        this.setVelocity(dir * 260, -390);
        this.schedule(520, () => {
          this.setVelocityX(0);
          gs.cameras.main.shake(130, 0.006);
          spawnEnemyProjectile(gs, this.x - 24, this.body.bottom - 10, -200, 0, 0x6ef0b4, 8, 1500);
          spawnEnemyProjectile(gs, this.x + 24, this.body.bottom - 10, 200, 0, 0x6ef0b4, 8, 1500);
        });
        break;

      case 'spore_burst': {
        const count = this.brain.phase >= 2 ? 7 : 5;
        for (let i = 0; i < count; i++) {
          const ang = -Math.PI * 0.9 + (i / (count - 1)) * Math.PI * 0.8;
          spawnEnemyProjectile(
            gs,
            this.x,
            this.y - 12,
            Math.cos(ang) * 165,
            Math.sin(ang) * 165,
            0xa4ff78,
            8,
            2300,
          );
        }
        break;
      }

      case 'thorny_charge':
        this.setVelocityX(dir * 330);
        for (let i = 0; i < 3; i++) {
          this.schedule(140 * (i + 1), () => {
            spawnEnemyProjectile(gs, this.x, this.y, -dir * 90, -140, 0x6ef0b4, 7, 1300);
          });
        }
        this.schedule(600, () => this.setVelocityX(0));
        break;
    }
  }
}

/* ------------------------------------------- Boss 3: Crystal Sentinel Prime */

export class CrystalSentinelPrime extends Boss {
  constructor(scene: GameScene, x: number, y: number, gateId?: string) {
    super(scene, x, y, 'crystal_sentinel_prime', PACK.bosses.crystal, gateId);
  }

  protected executePattern(pattern: BossPatternDef, _time: number, gs: GameScene): void {
    const dir = gs.player.x < this.x ? -1 : 1;

    switch (pattern.id) {
      case 'prism_beam_volley':
        for (let i = 0; i < 3; i++) {
          this.schedule(i * 170, () => {
            spawnEnemyProjectile(
              gs,
              this.x + dir * 36,
              this.y - 6,
              dir * 305,
              (i - 1) * 40,
              0xb994ff,
              9,
              2100,
            );
          });
        }
        break;

      case 'reflective_shield_stance':
        // Brain sets shielded=true during activeMs; Rift Cleave / Season Burst shatters it!
        this.setVelocityX(0);
        break;

      case 'radial_shard_scatter': {
        const count = this.brain.phase >= 2 ? 7 : 5;
        for (let i = 0; i < count; i++) {
          const angle = -Math.PI + (i / (count - 1)) * Math.PI;
          spawnEnemyProjectile(
            gs,
            this.x,
            this.y - 12,
            Math.cos(angle) * 210,
            Math.sin(angle) * 210,
            0x8ceeff,
            8,
            2200,
          );
        }
        break;
      }

      case 'mirror_dash': {
        // Leave glowing mirror echo behind while dashing through
        const echoX = this.x;
        const echoY = this.y;
        this.setVelocityX(dir * 340);
        this.schedule(380, () => {
          this.setVelocityX(0);
          spawnEnemyProjectile(gs, echoX, echoY, dir * 260, 0, 0xd9a8ff, 9, 1500);
        });
        break;
      }

      case 'shatter_nova': {
        gs.cameras.main.shake(150, 0.007);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          spawnEnemyProjectile(gs, this.x, this.y, Math.cos(ang) * 210, Math.sin(ang) * 210, 0xc59bff, 8, 2000, {
            damage: 2,
          });
        }
        for (const ox of [-100, 100]) {
          const tx = gs.player.x + ox;
          this.spawnWarningColumn(gs, tx, this.body.bottom, 0xb78cff, 460);
          this.schedule(440, () => {
            spawnEnemyProjectile(gs, tx, this.y - 190, 0, 270, 0x8ceeff, 9, 2000);
          });
        }
        break;
      }
    }
  }
}

/* ------------------------------------------- Boss 4: Forge Warden (3 Phases) */

export class ForgeWarden extends Boss {
  constructor(scene: GameScene, x: number, y: number, gateId?: string) {
    super(scene, x, y, 'forge_warden', PACK.bosses.forge, gateId);
    this.weakToSeason = 'preserve';
  }

  protected executePattern(pattern: BossPatternDef, _time: number, gs: GameScene): void {
    const dir = gs.player.x < this.x ? -1 : 1;

    switch (pattern.id) {
      case 'molten_hammer_slam':
        gs.cameras.main.shake(160, 0.008);
        spawnEnemyProjectile(gs, this.x - 26, this.body.bottom - 12, -255, -20, 0xff7b29, 10, 2300);
        spawnEnemyProjectile(gs, this.x + 26, this.body.bottom - 12, 255, -20, 0xff7b29, 10, 2300);
        break;

      case 'sweeping_flame_arc':
        this.setVelocityX(dir * 175);
        for (let i = 0; i < 4; i++) {
          spawnEnemyProjectile(
            gs,
            this.x + dir * 28,
            this.y,
            dir * (210 + i * 35),
            -120 + i * 48,
            0xffb347,
            8,
            1900,
          );
        }
        this.schedule(420, () => this.setVelocityX(0));
        break;

      case 'piston_quake': {
        gs.cameras.main.shake(140, 0.006);
        const lanes = [-160, -55, 55, 160];
        for (const ox of lanes) {
          const tx = this.homeX + ox;
          this.spawnFloorWarning(gs, tx, this.body.bottom, 0xff7b29, 440);
          this.schedule(420, () => {
            spawnEnemyProjectile(gs, tx, this.body.bottom - 6, 0, -290, 0xff5a1f, 10, 1100);
          });
        }
        break;
      }

      case 'cinder_barrage':
        for (let i = 0; i < 5; i++) {
          this.schedule(i * 95, () => {
            const dx = gs.player.x - this.x;
            const dy = gs.player.y - this.y;
            const d = Math.max(1, Math.hypot(dx, dy));
            spawnEnemyProjectile(
              gs,
              this.x,
              this.y - 16,
              (dx / d) * 235 + Phaser.Math.Between(-35, 35),
              (dy / d) * 235 - 30,
              0xff9e38,
              8,
              2100,
            );
          });
        }
        break;

      case 'overheat_charge':
        this.setVelocityX(dir * 350);
        for (let i = 0; i < 3; i++) {
          this.schedule(160 * (i + 1), () => {
            spawnEnemyProjectile(gs, this.x, this.body.bottom - 10, -dir * 120, -90, 0xff6b2b, 8, 1400, {
              damage: 2,
            });
          });
        }
        this.schedule(620, () => this.setVelocityX(0));
        break;

      case 'crucible_ring': {
        gs.cameras.main.shake(190, 0.008);
        const count = 10;
        for (let i = 0; i < count; i++) {
          // Leave a fair jumpable gap straight down/up
          const ang = (i / count) * Math.PI * 2;
          spawnEnemyProjectile(
            gs,
            this.x,
            this.y,
            Math.cos(ang) * 215,
            Math.sin(ang) * 215,
            0xff7b29,
            9,
            2200,
            { damage: 2 },
          );
        }
        break;
      }
    }
  }
}

/* ------------------------------------------- Boss 5: The Pale Keeper (3 Phases, 7 Patterns) */

export class PaleKeeper extends Boss {
  constructor(scene: GameScene, x: number, y: number, gateId?: string) {
    super(scene, x, y, 'pale_keeper', PACK.bosses.pale, gateId);
  }

  protected executePattern(pattern: BossPatternDef, _time: number, gs: GameScene): void {
    const dir = gs.player.x < this.x ? -1 : 1;

    switch (pattern.id) {
      case 'frost_lance':
        this.setVelocityX(dir * 310);
        spawnEnemyProjectile(gs, this.x + dir * 36, this.y + 4, dir * 300, 0, 0x9be8ff, 10, 1800);
        this.schedule(350, () => this.setVelocityX(0));
        break;

      case 'ice_wave':
        gs.cameras.main.shake(130, 0.006);
        spawnEnemyProjectile(gs, this.x - 24, this.body.bottom - 12, -260, 0, 0xcfe7ff, 10, 2400);
        spawnEnemyProjectile(gs, this.x + 24, this.body.bottom - 12, 260, 0, 0xcfe7ff, 10, 2400);
        if (this.brain.phase >= 2) {
          spawnEnemyProjectile(gs, this.x + dir * 30, this.y - 24, dir * 240, 20, 0xffffff, 8, 2000);
        }
        break;

      case 'teleport_lunge': {
        this.setAlpha(0.2);
        this.schedule(190, () => {
          const targetX = Phaser.Math.Clamp(
            gs.player.x + (gs.player.x > this.homeX ? -125 : 125),
            this.homeX - 240,
            this.homeX + 240,
          );
          this.x = targetX;
          this.setAlpha(1);
          const lungeDir = gs.player.x < this.x ? -1 : 1;
          this.facing = lungeDir;
          this.setFlipX(lungeDir < 0);
          this.setVelocityX(lungeDir * 290);
          spawnEnemyProjectile(gs, this.x + lungeDir * 24, this.y, lungeDir * 270, 0, 0xd8f5ff, 9, 1600);
          this.schedule(240, () => this.setVelocityX(0));
        });
        break;
      }

      case 'falling_shards': {
        const count = this.brain.phase >= 2 ? 5 : 4;
        for (let i = 0; i < count; i++) {
          const tx = gs.player.x + (i - Math.floor(count / 2)) * 76;
          this.spawnWarningColumn(gs, tx, this.body.bottom, 0xb4ecff, 480);
          this.schedule(460, () => {
            spawnEnemyProjectile(gs, tx, this.y - 200, 0, 285, 0xd8f5ff, 9, 2200);
          });
        }
        break;
      }

      case 'frost_ring': {
        gs.cameras.main.shake(150, 0.006);
        const count = this.brain.phase >= 2 ? 10 : 7;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          spawnEnemyProjectile(
            gs,
            this.x,
            this.y,
            Math.cos(ang) * 205,
            Math.sin(ang) * 205,
            0xb4ecff,
            8,
            2300,
          );
        }
        break;
      }

      case 'memory_echoes': {
        // Phase 2+ signature: 3 delayed spectral Keeper afterimages strike toward player!
        const offsets = [-150, 0, 150];
        for (const ox of offsets) {
          const ex = Phaser.Math.Clamp(gs.player.x + ox, this.homeX - 240, this.homeX + 240);
          const ey = this.y - 36;
          const echo = gs.add
            .sprite(ex, ey, this.texture.key, 1)
            .setDepth(DEPTH.effects)
            .setTint(0x9be8ff)
            .setAlpha(0.55);
          this.trackWarning(echo, 720);

          this.schedule(620, () => {
            if (!gs.player || gs.player.dead) return;
            const dx = gs.player.x - ex;
            const dy = gs.player.y - ey;
            const d = Math.max(1, Math.hypot(dx, dy));
            spawnEnemyProjectile(gs, ex, ey, (dx / d) * 265, (dy / d) * 265, 0x9be8ff, 9, 1800, {
              damage: 2,
            });
          });
        }
        break;
      }

      case 'eternal_winter': {
        // Phase 3 signature: arena frost storm with 2 clearly lit golden-amber safe zones!
        const safeZones = [this.homeX - 135, this.homeX + 135];
        for (const sx of safeZones) {
          const pillar = gs.add
            .rectangle(sx, this.body.bottom - 110, 68, 220, 0xffc857, 0.24)
            .setStrokeStyle(3, 0xffe49e, 0.95)
            .setDepth(DEPTH.effects - 1);
          this.trackWarning(pillar, 1350);
        }
        bus.emit('toast', { text: 'Eternal Winter! Stand inside the golden Ember Sanctuaries!' });

        // Rain frost shards everywhere EXCEPT inside the two lit safe zones!
        const stormXs = [-240, -190, -70, -20, 20, 70, 190, 240];
        for (const ox of stormXs) {
          const tx = this.homeX + ox;
          const inSafe = safeZones.some((sx) => Math.abs(tx - sx) < 42);
          if (inSafe) continue;
          this.spawnWarningColumn(gs, tx, this.body.bottom, 0x8be6ff, 560);
          this.schedule(550, () => {
            spawnEnemyProjectile(gs, tx, this.y - 210, 0, 310, 0xd8f5ff, 10, 1900, { damage: 2 });
          });
        }
        break;
      }
    }
  }
}
