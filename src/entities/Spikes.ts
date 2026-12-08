import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { tileKey } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';
import type { BiomeThemeName } from '@/types';

/** Biome-themed hazard spikes (ice spikes, thorns, crystals, forge embers). Can be pogo-bounced! */
export class Spikes extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  constructor(scene: GameScene, x: number, y: number, biome: BiomeThemeName = 'frostfall') {
    const key = tileKey(biome, 'spike');
    super(scene, x, y, scene.textures.exists(key) ? key : TEX.spike);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.hazards);

    // Generous lower hitbox so standing next to spikes feels fair.
    this.body.setSize(24, 14);
    this.body.setOffset(4, 16);
    scene.groups.hazards.add(this);
  }
}
