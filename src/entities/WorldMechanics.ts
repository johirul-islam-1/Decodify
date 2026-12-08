import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { audio } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/** 1. Checkpoint Hearth — restores Warmth Masks and saves respawn position in-level. */
export class CheckpointHearth extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  activated = false;
  readonly label: string;

  constructor(scene: GameScene, x: number, y: number, label = 'Ancient Hearth') {
    const tex = scene.textures.exists(PACK.vfx.checkpoint) ? PACK.vfx.checkpoint : TEX.goal;
    super(scene, x, y + GAME.TILE_SIZE / 2, tex, 0);
    this.label = label;
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(40, 48);
    this.body.setOffset(8, 8);
    scene.groups.checkpoints.add(this);
  }

  activate(levelId: string): boolean {
    if (this.activated) return false;
    this.activated = true;
    gameState.setCheckpoint(levelId, this.x, this.y - 34);
    audio.playCheckpoint();

    if (this.scene.anims.exists('vfx-checkpoint-ignite')) {
      this.play('vfx-checkpoint-ignite');
      this.once('animationcomplete', () => {
        if (this.active && this.scene.anims.exists('vfx-checkpoint-lit')) {
          this.play('vfx-checkpoint-lit');
        }
      });
    }

    bus.emit('checkpoint:activated', { label: this.label });
    bus.emit('toast', { text: `${this.label} kindled — Warmth restored.` });
    return true;
  }
}

/** 2. Breakable Ice Wall — shattered by Kio's Resonance Blade or Ember Flare. */
export class BreakableIceWall extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  hp = 2;
  broken = false;

  constructor(scene: GameScene, x: number, y: number) {
    const tex = scene.textures.exists(PACK.props.iceWall) ? PACK.props.iceWall : TEX.tileDirt;
    super(scene, x, y + GAME.TILE_SIZE / 2, tex);
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.tiles + 2);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(this.width * 0.85, this.height * 0.92);
    this.body.updateFromGameObject();
    scene.groups.breakables.add(this);
  }

  hit(damage = 1): boolean {
    if (this.broken) return false;
    this.hp -= damage;
    audio.playHit();
    this.scene.cameras.main.shake(70, 0.004);
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(90, () => {
      if (this.active && !this.broken) this.clearTint();
    });

    if (this.hp <= 0) {
      this.broken = true;
      this.body.enable = false;
      audio.playGate();
      if (this.scene.textures.exists(TEX.particle)) {
        const em = this.scene.add.particles(this.x, this.y - 24, TEX.particle, {
          speed: { min: 70, max: 210 },
          angle: { min: 190, max: 350 },
          lifespan: 450,
          gravityY: 500,
          scale: { start: 0.9, end: 0 },
          tint: [0x9be8ff, 0xffffff, 0x5bc8ff],
          emitting: false,
        });
        em.setDepth(DEPTH.effects);
        em.explode(14);
        this.scene.time.delayedCall(600, () => em.destroy());
      }
      this.destroy();
      return true;
    }
    return false;
  }
}

/** 3. Sealed Gate — blocks progress until unlocked by a Lever, Boss defeat, or Sigil. */
export class SealedGate extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly gateId: string;
  opened = false;

  constructor(scene: GameScene, x: number, y: number, gateId: string, style = 'frost') {
    const map: Record<string, string> = {
      frost: PACK.props.gateFrost,
      wood: PACK.props.gateWood,
      crystal: PACK.props.gateCrystal,
      forge: PACK.props.gateForge,
      citadel: PACK.props.gateCitadel,
    };
    const key = map[style] ?? PACK.props.gateFrost;
    super(scene, x, y + GAME.TILE_SIZE / 2, scene.textures.exists(key) ? key : TEX.tileDirt);
    this.gateId = gateId;
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.tiles + 3);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(Math.min(48, this.width * 0.6), this.height);
    this.body.updateFromGameObject();
    scene.groups.gates.add(this);
  }

  open(): void {
    if (this.opened) return;
    this.opened = true;
    this.body.enable = false;
    audio.playGate();
    this.scene.cameras.main.shake(110, 0.005);
    this.scene.tweens.add({
      targets: this,
      y: this.y - this.height - 8,
      alpha: 0.15,
      duration: 600,
      ease: 'Cubic.easeInOut',
      onComplete: () => this.destroy(),
    });
  }
}

/** 4. Ancient Lever — struck by Kio's blade or toggled with E to open Sealed Gates. */
export class AncientLever extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly gateId: string;
  pulled = false;

  constructor(scene: GameScene, x: number, y: number, gateId: string) {
    const tex = scene.textures.exists(PACK.props.leverOff) ? PACK.props.leverOff : TEX.spring;
    super(scene, x, y + GAME.TILE_SIZE / 2, tex);
    this.gateId = gateId;
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(34, 34);
    this.body.updateFromGameObject();
    scene.groups.levers.add(this);
  }

  pull(gs: GameScene): boolean {
    if (this.pulled) return false;
    this.pulled = true;
    if (gs.textures.exists(PACK.props.leverOn)) this.setTexture(PACK.props.leverOn);
    audio.playLever();
    gs.openGatesById(this.gateId);
    bus.emit('toast', { text: 'Ancient mechanism triggered — a sealed gate rises.' });
    return true;
  }
}

/** 5. Crystal Beam Hazard — periodic telegraphed laser in Crystal Depths. */
export class CrystalBeamHazard extends Phaser.GameObjects.Container {
  private beamRect: Phaser.GameObjects.Rectangle;
  private warningRect: Phaser.GameObjects.Rectangle;
  private beamLength: number;
  private cycleMs: number;
  private phaseOffset: number;
  activeDamage = false;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    lengthTiles = 4,
    cycleMs = 2800,
    phaseOffset = 0,
  ) {
    super(scene, x, y);
    this.beamLength = lengthTiles * GAME.TILE_SIZE;
    this.cycleMs = cycleMs;
    this.phaseOffset = phaseOffset;

    const emitterSprite = scene.add.image(
      0,
      0,
      scene.textures.exists(PACK.props.laserEmitter) ? PACK.props.laserEmitter : TEX.spike,
    );
    this.warningRect = scene.add
      .rectangle(16 + this.beamLength / 2, 0, this.beamLength, 4, 0xd8b4fe, 0)
      .setOrigin(0.5);
    this.beamRect = scene.add
      .rectangle(16 + this.beamLength / 2, 0, this.beamLength, 14, 0x73e8ff, 0)
      .setStrokeStyle(2, 0xffffff, 0.9)
      .setOrigin(0.5);

    this.add([this.warningRect, this.beamRect, emitterSprite]);
    this.setDepth(DEPTH.hazards + 2);
    scene.add.existing(this);
    scene.dynamicHazards.push(this);
  }

  updateHazard(time: number): void {
    const t = (time + this.phaseOffset) % this.cycleMs;
    const warnStart = this.cycleMs * 0.45;
    const fireStart = this.cycleMs * 0.65;

    if (t >= fireStart) {
      this.activeDamage = true;
      this.warningRect.setAlpha(0);
      this.beamRect.setAlpha(0.92);
    } else if (t >= warnStart) {
      this.activeDamage = false;
      this.warningRect.setAlpha(0.35 + 0.35 * Math.sin(time / 45));
      this.beamRect.setAlpha(0);
    } else {
      this.activeDamage = false;
      this.warningRect.setAlpha(0);
      this.beamRect.setAlpha(0);
    }
  }

  getHitBounds(): Phaser.Geom.Rectangle | null {
    if (!this.activeDamage) return null;
    return new Phaser.Geom.Rectangle(this.x + 12, this.y - 7, this.beamLength, 14);
  }
}

/** 6. Furnace Flame Vent — periodic molten fire jet in Ember Forge. */
export class EmberVentHazard extends Phaser.GameObjects.Container {
  private flameRect: Phaser.GameObjects.Rectangle;
  private heightPx: number;
  private cycleMs: number;
  private phaseOffset: number;
  activeDamage = false;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    heightTiles = 3,
    cycleMs = 2600,
    phaseOffset = 0,
  ) {
    super(scene, x, y + GAME.TILE_SIZE / 2);
    this.heightPx = heightTiles * GAME.TILE_SIZE;
    this.cycleMs = cycleMs;
    this.phaseOffset = phaseOffset;

    const vent = scene.add
      .image(0, 0, scene.textures.exists(PACK.props.fireVent) ? PACK.props.fireVent : TEX.spike)
      .setOrigin(0.5, 1);
    this.flameRect = scene.add
      .rectangle(0, -16 - this.heightPx / 2, 22, this.heightPx, 0xff6b2b, 0)
      .setStrokeStyle(2, 0xffe08a, 0.9)
      .setOrigin(0.5);

    this.add([this.flameRect, vent]);
    this.setDepth(DEPTH.hazards + 2);
    scene.add.existing(this);
    scene.dynamicHazards.push(this);
  }

  updateHazard(time: number): void {
    const t = (time + this.phaseOffset) % this.cycleMs;
    const warn = this.cycleMs * 0.5;
    const fire = this.cycleMs * 0.65;
    if (t >= fire) {
      this.activeDamage = true;
      this.flameRect.setAlpha(0.88);
      this.flameRect.setScale(0.95 + 0.1 * Math.sin(time / 40), 1);
    } else if (t >= warn) {
      this.activeDamage = false;
      this.flameRect.setAlpha(0.25);
      this.flameRect.setScale(0.5, 0.25);
    } else {
      this.activeDamage = false;
      this.flameRect.setAlpha(0);
    }
  }

  getHitBounds(): Phaser.Geom.Rectangle | null {
    if (!this.activeDamage) return null;
    return new Phaser.Geom.Rectangle(this.x - 10, this.y - 16 - this.heightPx, 20, this.heightPx);
  }
}

/** 7. Aurora Wind Updraft — lifts Kio smoothly in Sky Citadel. */
export class WindUpdraft extends Phaser.GameObjects.Rectangle {
  readonly liftBounds: Phaser.Geom.Rectangle;
  readonly liftAccel: number;

  constructor(scene: GameScene, x: number, y: number, widthTiles = 2, heightTiles = 6) {
    const w = widthTiles * GAME.TILE_SIZE;
    const h = heightTiles * GAME.TILE_SIZE;
    super(scene, x, y - h / 2 + GAME.TILE_SIZE / 2, w, h, 0xa8ecff, 0.12);
    this.setStrokeStyle(1, 0xd8f5ff, 0.22);
    this.setDepth(DEPTH.items - 2);
    this.liftBounds = new Phaser.Geom.Rectangle(x - w / 2, y - h + GAME.TILE_SIZE / 2, w, h);
    this.liftAccel = 340;
    scene.add.existing(this);
    scene.windZones.push(this);

    if (scene.textures.exists(TEX.particle)) {
      const em = scene.add.particles(x, y + GAME.TILE_SIZE / 2, TEX.particle, {
        x: { min: -w / 2 + 4, max: w / 2 - 4 },
        speedY: { min: -180, max: -95 },
        lifespan: Math.round((h / 130) * 1000),
        scale: { start: 0.45, end: 0 },
        alpha: { start: 0.65, end: 0 },
        tint: [0xd8f5ff, 0x99f6e4],
        frequency: 90,
      });
      em.setDepth(DEPTH.effects - 1);
      this.once('destroy', () => em.destroy());
    }
  }
}

/** 8. Story Artifact / Relic Pickup — Warmth Vials, Echo Relics, Ember Seeds, Biome Sigils. */
export interface RelicOptions {
  id: string;
  name: string;
  kind: 'vial' | 'echo' | 'seed' | 'sigil';
  icon?: keyof typeof PACK.icons;
  lore?: string;
  gateId?: string;
}

export class RelicPickup extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  readonly options: RelicOptions;
  collected = false;

  constructor(scene: GameScene, x: number, y: number, options: RelicOptions) {
    const iconKey = options.icon ? PACK.icons[options.icon] : PACK.icons.echoRelic;
    super(scene, x, y, scene.textures.exists(iconKey) ? iconKey : TEX.coin);
    this.options = options;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.items + 1);
    scene.groups.relics.add(this);

    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(28, 28);

    scene.tweens.add({
      targets: this,
      y: y - 6,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  collect(gs: GameScene): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    audio.playRelic();

    if (this.options.kind === 'vial') {
      gameState.heal(2);
      gameState.addScore(150);
    } else if (this.options.kind === 'seed') {
      gameState.addEmber(2);
      gameState.addScore(200);
    } else {
      gameState.addRelic(this.options.id);
      gameState.addScore(300);
    }

    if (this.options.gateId) {
      gs.openGatesById(this.options.gateId);
    }

    const lore = this.options.lore ?? 'An ancient remnant of Elarune.';
    bus.emit('relic:collected', {
      id: this.options.id,
      name: this.options.name,
      lore,
      icon: this.options.icon ?? 'echoRelic',
    });
    bus.emit('toast', { text: `${this.options.name} — ${lore}` });

    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 26,
      scale: 1.6,
      alpha: 0,
      duration: 320,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}

/** 9. Atmospheric Biome Prop (non-colliding landmark for environmental storytelling). */
export function spawnBiomeProp(
  scene: GameScene,
  x: number,
  y: number,
  propKey: keyof typeof PACK.props,
): Phaser.GameObjects.Image {
  const key = PACK.props[propKey];
  const img = scene.add
    .image(x, y + GAME.TILE_SIZE / 2, scene.textures.exists(key) ? key : TEX.npc)
    .setOrigin(0.5, 1)
    .setDepth(DEPTH.tiles - 1);
  return img;
}
