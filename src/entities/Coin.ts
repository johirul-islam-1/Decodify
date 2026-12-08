import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { audio } from '@/systems/AudioManager';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Resonance Shard (collectible currency / energy fragment).
 * Uses the sliced crystal shard sprite from Asset Pack A.
 */
export class Coin extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    const tex = scene.textures.exists(PACK.hud.shard) ? PACK.hud.shard : TEX.coin;
    super(scene, x, y, tex);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items);
    scene.groups.coins.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(20, 22);

    scene.tweens.add({
      targets: this,
      y: y - 5,
      duration: 780,
      delay: Math.random() * 400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    audio.playShard();
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 20,
      alpha: 0,
      scale: 1.6,
      duration: 220,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
