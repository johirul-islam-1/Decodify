import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import { KioPlayer } from '@/entities/KioPlayer';
import { audio } from '@/systems/AudioManager';
import {
  ENEMY_ARCHETYPES,
  EnemyBrain,
  type EnemyActionIntent,
  type EnemySpriteBase,
} from '@/combat/EnemyBrain';
import type { GameScene } from '@/scenes/GameScene';
import type { EnemyKind, SeasonMode } from '@/types';

/**
 * Helper to spawn an enemy projectile that travels linearly and hurts Kio.
 * Marks `parryable` metadata on the sprite so Winter Parry can reflect it!
 */
export function spawnEnemyProjectile(
  scene: GameScene,
  x: number,
  y: number,
  vx: number,
  vy: number,
  tint: number,
  radius = 8,
  lifespanMs = 2600,
  opts: { damage?: number; parryable?: boolean } = {},
): Phaser.Physics.Arcade.Image {
  const proj = scene.physics.add.image(x, y, TEX.orb);
  proj.setDepth(DEPTH.effects);
  proj.setTint(tint);
  proj.setScale(radius / 8);
  proj.setData('damage', opts.damage ?? 1);
  proj.setData('parryable', opts.parryable ?? true);
  proj.setData('reflected', false);

  const body = proj.body as Phaser.Physics.Arcade.Body;
  body.setAllowGravity(false);
  body.setVelocity(vx, vy);
  body.setCircle(7, 5, 5);
  scene.groups.projectiles.add(proj);

  scene.time.delayedCall(lifespanMs, () => {
    if (proj.active) proj.destroy();
  });
  return proj;
}

const BASE_ANIM_PREFIX: Record<EnemySpriteBase, string> = {
  frostling: 'enemy-frostling',
  wisp: 'enemy-wisp',
  briarthorn: 'enemy-briarthorn',
  sentinel: 'enemy-sentinel',
  drone: 'enemy-drone',
  gearbound: 'enemy-gearbound',
};

/**
 * Shared Phaser adapter for all 15 Elarune standard enemies, driven by `EnemyBrain`.
 * Renders distinct tints, scales, directional shields, laser sightlines,
 * buried/disguised silhouettes, spore clouds, shockwaves, and echo afterimages.
 */
export class BrainDrivenEnemy extends Enemy {
  readonly kind: EnemyKind;
  readonly brain: EnemyBrain;

  private readonly animPrefix: string;
  private readonly fxGfx: Phaser.GameObjects.Graphics;
  private telegraphAim?: { x: number; y: number };
  private timers: Phaser.Time.TimerEvent[] = [];

  constructor(scene: GameScene, x: number, y: number, kind: EnemyKind) {
    const def = ENEMY_ARCHETYPES[kind];
    const packKey = PACK.enemies[def.visual.baseSprite];
    const tex = scene.textures.exists(packKey) ? packKey : TEX.walker;
    super(scene, x, y - (def.flying ? 0 : 6), tex, 0);

    this.kind = kind;
    this.brain = new EnemyBrain(kind);
    this.animPrefix = BASE_ANIM_PREFIX[def.visual.baseSprite];
    this.enemyName = def.name;
    this.hp = this.maxHp = def.maxHp;
    this.maxStagger = def.maxStagger;
    this.points = def.points;
    this.crownsDrop = def.crownsDrop;
    this.speed = def.moveSpeed;
    this.canStomp = def.canStomp;
    this.contactDamage = def.contactDamage;
    this.armored = Boolean(def.armored);
    this.directionalShield = Boolean(def.directionalShield);
    this.shielded = this.brain.shielded;
    this.weakToSeason = def.weakToSeason;
    this.baseTint = def.visual.tint;

    this.setScale(def.visual.scale);
    if (this.baseTint !== 0xffffff) {
      this.setTint(this.baseTint);
    }

    const bw = def.flying ? 28 : 32;
    const bh = def.flying ? 28 : 30;
    this.body.setSize(bw, bh);
    this.body.setOffset(Math.round((56 - bw) / 2), def.flying ? 14 : 24);

    scene.groups.enemies.add(this);
    if (def.flying) {
      this.body.setAllowGravity(false);
    }

    if (scene.anims.exists(`${this.animPrefix}-walk`)) {
      this.play(`${this.animPrefix}-walk`);
    }

    if (this.brain.disguised) {
      this.setAlpha(0.5);
      this.setScale(def.visual.scale, def.visual.scale * 0.68);
    }

    this.fxGfx = scene.add.graphics().setDepth(DEPTH.effects + 1);
    this.once('destroy', () => {
      this.clearTimers();
      this.fxGfx.destroy();
    });
  }

  protected override onDamaged(_time: number): void {
    this.brain.enterHurt(140);
    if (this.scene.anims.exists(`${this.animPrefix}-hurt`)) {
      this.play(`${this.animPrefix}-hurt`, true);
    }
  }

  protected override onStaggerStart(_time: number, durationMs: number): void {
    this.brain.enterStagger(durationMs);
    this.setVelocityX(0);
  }

  protected override onShieldBroken(_time: number): void {
    super.onShieldBroken(_time);
    this.brain.breakShield();
  }

  override onSeasonPulse(mode: SeasonMode, time: number): boolean {
    if (this.brain.onSeasonExposure(mode)) {
      this.triggerStagger(time, 950);
      this.revealAppearance();
      return true;
    }
    return false;
  }

  override kill(): void {
    this.brain.die();
    this.clearTimers();
    this.fxGfx?.clear();
    super.kill();
  }

  protected tick(time: number, delta: number): void {
    const gs = this.scene as GameScene;
    const player = gs.player;
    const playerSeason: SeasonMode | undefined =
      player instanceof KioPlayer ? player.seasonMode : undefined;

    let ledgeAhead = false;
    if (!this.brain.def.flying && gs.level) {
      const aheadX = this.x + this.brain.facing * (this.body.halfWidth + 8);
      const footY = this.body.bottom + 6;
      ledgeAhead = !gs.level.isSolidAt(aheadX, footY);
    }

    const result = this.brain.tick(delta, {
      nowMs: time,
      selfX: this.x,
      selfY: this.y,
      playerX: player ? player.x : this.x + 999,
      playerY: player ? player.y : this.y,
      playerAlive: Boolean(player && !player.dead),
      playerSeasonMode: playerSeason,
      blockedLeft: this.body.blocked.left,
      blockedRight: this.body.blocked.right,
      ledgeAhead,
      onGround: this.body.blocked.down,
    });

    this.facing = result.facing;
    this.shielded = result.shielded;
    this.setFlipX(this.facing < 0);
    this.inCombat =
      result.state === 'detect' ||
      result.state === 'telegraph' ||
      result.state === 'attack' ||
      result.state === 'recover' ||
      result.state === 'stagger';

    for (const intent of result.intents) {
      this.executeIntent(gs, intent, time);
    }

    this.updateEnemyVisuals(time, result.state);
  }

  private executeIntent(gs: GameScene, intent: EnemyActionIntent, time: number): void {
    const accent = this.brain.def.visual.accentColor;

    switch (intent.type) {
      case 'move':
        this.body.setVelocityX(intent.vx);
        if (intent.vy !== undefined && this.brain.def.flying) {
          this.body.setVelocityY(intent.vy);
        }
        break;

      case 'reveal':
        this.revealAppearance();
        audio.playDash();
        this.spawnBurst(this.x, this.y, accent, 10);
        break;

      case 'telegraph':
        this.telegraphAim =
          intent.targetX !== undefined && intent.targetY !== undefined
            ? { x: intent.targetX, y: intent.targetY }
            : undefined;
        if (gs.anims.exists(`${this.animPrefix}-attack`)) {
          this.play(`${this.animPrefix}-attack`, true);
        }
        break;

      case 'lunge':
        this.body.setVelocityX(intent.vx);
        if (intent.vy !== undefined) {
          this.body.setVelocityY(intent.vy);
        }
        break;

      case 'projectile':
        spawnEnemyProjectile(
          gs,
          this.x + Math.sign(intent.vx || this.facing) * 16,
          this.y,
          intent.vx,
          intent.vy,
          intent.tint,
          intent.radius ?? 8,
          intent.lifespanMs ?? 2400,
          { damage: this.brain.def.attackDamage },
        );
        break;

      case 'laser': {
        const vx = Math.cos(intent.angle) * intent.speed;
        const vy = Math.sin(intent.angle) * intent.speed;
        // Fire tight 3-bolt prismatic beam stream
        for (let i = 0; i < 3; i++) {
          const t = gs.time.delayedCall(i * 65, () => {
            if (!this.alive || !this.active) return;
            spawnEnemyProjectile(gs, this.x, this.y, vx, vy, intent.tint, 8, 1700, {
              damage: this.brain.def.attackDamage,
            });
          });
          this.timers.push(t);
        }
        break;
      }

      case 'shockwave': {
        const fy = this.body.bottom - 10;
        if (intent.dual) {
          gs.cameras.main.shake(100, 0.005);
          spawnEnemyProjectile(gs, this.x - 18, fy, -intent.speed, 0, intent.tint, 9, 1800, {
            damage: this.brain.def.attackDamage,
          });
          spawnEnemyProjectile(gs, this.x + 18, fy, intent.speed, 0, intent.tint, 9, 1800, {
            damage: this.brain.def.attackDamage,
          });
        } else {
          spawnEnemyProjectile(
            gs,
            this.x + this.facing * 20,
            fy,
            this.facing * intent.speed,
            0,
            intent.tint,
            9,
            1500,
            { damage: this.brain.def.attackDamage },
          );
        }
        break;
      }

      case 'spore_cloud': {
        // Lingering drifting spore trio
        for (const ox of [-20, 0, 20]) {
          spawnEnemyProjectile(gs, intent.x + ox, intent.y, ox * 0.6, 14, 0x8ef5a8, 9, 2100, {
            damage: 1,
          });
        }
        break;
      }

      case 'afterimage_strike': {
        // Spawn glowing spectral afterimage that executes a delayed imitation slash bolt!
        const ghost = gs.add
          .sprite(intent.x, intent.y, this.texture.key, this.frame.name)
          .setDepth(DEPTH.effects)
          .setScale(this.scaleX, this.scaleY)
          .setFlipX(intent.facing < 0)
          .setTint(0x73e8ff)
          .setAlpha(0.65);

        const t = gs.time.delayedCall(intent.delayMs, () => {
          if (ghost.active) {
            spawnEnemyProjectile(
              gs,
              ghost.x + intent.facing * 18,
              ghost.y,
              intent.facing * 270,
              0,
              0x73e8ff,
              9,
              900,
              { damage: 1 },
            );
            this.spawnBurst(ghost.x, ghost.y, 0x73e8ff, 8);
            ghost.destroy();
          }
        });
        this.timers.push(t);
        break;
      }
    }

    // Check if Gearbound Walker self-staggered on wall impact
    if (this.brain.state === 'stagger' && !this.staggered) {
      this.triggerStagger(time, this.brain.def.staggerMs);
    }
  }

  private revealAppearance(): void {
    const sc = this.brain.def.visual.scale;
    this.setAlpha(1);
    this.setScale(sc, sc);
  }

  private updateEnemyVisuals(time: number, state: string): void {
    this.fxGfx.clear();

    // Disguised snow/root tell shimmer
    if (this.brain.disguised) {
      const pulse = 0.3 + 0.2 * Math.sin(time / 240);
      this.fxGfx.lineStyle(2, this.brain.def.visual.accentColor, pulse);
      this.fxGfx.strokeCircle(this.x, this.body.bottom - 6, 14);
      return;
    }

    // Directional frontal shield bar indicator (Crystal Sentinel, Citadel Sentry, Oathbound Knight)
    if (this.shielded && state !== 'stagger') {
      const sx = this.x + this.facing * 20;
      this.fxGfx.lineStyle(4, 0x8be6ff, 0.9);
      this.fxGfx.beginPath();
      this.fxGfx.moveTo(sx, this.y - 18);
      this.fxGfx.lineTo(sx, this.y + 18);
      this.fxGfx.strokePath();
    }

    // Telegraph visual cues (fair & unmistakable!)
    if (state === 'telegraph') {
      const pulse = 0.5 + 0.5 * Math.sin(time / 45);
      const col = this.brain.def.visual.accentColor;

      if ((this.kind === 'prism_caster' || this.kind === 'shard_harrier') && this.telegraphAim) {
        this.fxGfx.lineStyle(2, col, 0.35 + pulse * 0.55);
        this.fxGfx.beginPath();
        this.fxGfx.moveTo(this.x, this.y);
        this.fxGfx.lineTo(this.telegraphAim.x, this.telegraphAim.y);
        this.fxGfx.strokePath();
      } else {
        this.fxGfx.lineStyle(2, col, 0.45 + pulse * 0.5);
        this.fxGfx.strokeCircle(this.x, this.y, 22 + pulse * 6);
      }
    } else if (state === 'patrol' || state === 'detect') {
      if (this.scene.anims.exists(`${this.animPrefix}-walk`)) {
        this.play(`${this.animPrefix}-walk`, true);
      }
    }
  }

  private spawnBurst(x: number, y: number, tint: number, count: number): void {
    if (!this.scene?.textures?.exists(TEX.particle)) return;
    const em = this.scene.add.particles(x, y, TEX.particle, {
      speed: { min: 40, max: 140 },
      angle: { min: 0, max: 360 },
      lifespan: 340,
      scale: { start: 0.75, end: 0 },
      tint,
      emitting: false,
    });
    em.setDepth(DEPTH.effects);
    em.explode(count);
    this.scene.time.delayedCall(420, () => em.destroy());
  }

  private clearTimers(): void {
    for (const t of this.timers) {
      t.remove(false);
    }
    this.timers = [];
  }
}

/* ------------------------------------------- All 15 Concrete Enemy Classes */

// Frostfall Kingdom (3)
export class Frostling extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'frostling');
  }
}

export class HushWisp extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'hush_wisp');
  }
}

export class SnowStalker extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'snow_stalker');
  }
}

// Whisperwood (3)
export class BriarthornCrawler extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'briarthorn');
  }
}

export class SporeMoth extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'spore_moth');
  }
}

export class RootMimic extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'root_mimic');
  }
}

// Crystal Depths (3)
export class CrystalSentinel extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'crystal_sentinel');
  }
}

export class PrismCaster extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'prism_caster');
  }
}

export class EchoPhantom extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'echo_phantom');
  }
}

// Ember Forge (3)
export class AshSparkDrone extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'ash_spark_drone');
  }
}

export class GearboundWalker extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'gearbound_walker');
  }
}

export class FurnaceBrute extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'furnace_brute');
  }
}

// Sky Citadel (3)
export class CitadelSentry extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'citadel_sentry');
  }
}

export class ShardHarrier extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'shard_harrier');
  }
}

export class OathboundKnight extends BrainDrivenEnemy {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'oathbound_knight');
  }
}

/** Factory to spawn any of the 15 enemies by canonical `EnemyKind`. */
export function createEnemyByKind(
  scene: GameScene,
  kind: EnemyKind,
  x: number,
  y: number,
): BrainDrivenEnemy {
  return new BrainDrivenEnemy(scene, x, y, kind);
}
