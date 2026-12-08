import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bgKey } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import type { BiomeThemeName, Theme } from '@/types';

export interface ParallaxBackdrop {
  update(camScrollX: number): void;
  destroy(): void;
}

/**
 * Multi-layer pixel-art parallax backdrop + ambient weather particles
 * (snowfall, glowing spores, crystal motes, rising embers, aurora dust).
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  _widthPx: number,
  overridePrefix?: BiomeThemeName | 'title',
): ParallaxBackdrop {
  const cam = scene.cameras.main;
  cam.setBackgroundColor(theme.sky);

  // Rich vertical gradient sky
  const skyGrad = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.background);
  skyGrad.fillGradientStyle(theme.sky, theme.sky, theme.skyBottom, theme.skyBottom, 1);
  skyGrad.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

  const prefix = overridePrefix ?? theme.bgPrefix;
  const layers: Array<{ sprite: Phaser.GameObjects.TileSprite; factor: number }> = [];

  // 4 layered parallax strips from Asset Pack A, scaled smoothly to eliminate horizontal seams
  const isWidePack = prefix === 'citadel' || prefix === 'title';
  const configs: Array<{
    layer: 0 | 1 | 2 | 3;
    factor: number;
    alpha: number;
    depth: number;
    bottomY: number;
    scaleY: number;
  }> = isWidePack
    ? [
        { layer: 0, factor: 0.06, alpha: 0.96, depth: DEPTH.hills - 12, bottomY: 205, scaleY: 1.9 },
        { layer: 1, factor: 0.16, alpha: 0.92, depth: DEPTH.hills - 8, bottomY: 395, scaleY: 1.85 },
        { layer: 2, factor: 0.32, alpha: 0.9, depth: DEPTH.hills - 4, bottomY: 486, scaleY: 1.45 },
        { layer: 3, factor: 0.52, alpha: 0.78, depth: DEPTH.hills, bottomY: GAME.HEIGHT, scaleY: 1.35 },
      ]
    : [
        { layer: 0, factor: 0.06, alpha: 0.96, depth: DEPTH.hills - 12, bottomY: 248, scaleY: 1.18 },
        { layer: 1, factor: 0.16, alpha: 0.92, depth: DEPTH.hills - 8, bottomY: 422, scaleY: 1.15 },
        { layer: 2, factor: 0.32, alpha: 0.9, depth: DEPTH.hills - 4, bottomY: 500, scaleY: 1.05 },
        { layer: 3, factor: 0.52, alpha: 0.72, depth: DEPTH.hills, bottomY: GAME.HEIGHT, scaleY: 1.0 },
      ];

  for (const cfg of configs) {
    const key = bgKey(prefix, cfg.layer);
    if (!scene.textures.exists(key)) continue;
    const frame = scene.textures.getFrame(key);
    const height = frame ? frame.height : 180;
    const y = cfg.layer === 0 ? 0 : Math.max(0, cfg.bottomY - height * cfg.scaleY);
    const ts = scene.add
      .tileSprite(0, y, GAME.WIDTH, height, key)
      .setOrigin(0, 0)
      .setScale(1, cfg.scaleY)
      .setScrollFactor(0)
      .setDepth(cfg.depth)
      .setAlpha(cfg.alpha);
    layers.push({ sprite: ts, factor: cfg.factor });
  }

  // Subtle dark atmospheric veil so foreground tiles and Kio's Ember Lantern pop
  const veil = scene.add
    .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, theme.sky, theme.ambientDarkness)
    .setOrigin(0)
    .setScrollFactor(0)
    .setDepth(DEPTH.clouds);

  // Ambient weather particles pinned to the viewport
  let emitter: Phaser.GameObjects.Particles.ParticleEmitter | undefined;
  if (scene.textures.exists(TEX.particle)) {
    const mode = theme.particleMode;
    const config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig =
      mode === 'embers'
        ? {
            x: { min: 0, max: GAME.WIDTH },
            y: GAME.HEIGHT + 10,
            lifespan: 4200,
            speedY: { min: -75, max: -28 },
            speedX: { min: -25, max: 35 },
            scale: { start: 0.65, end: 0.1 },
            alpha: { start: 0.85, end: 0 },
            tint: [0xffb347, 0xff6b35, 0xffe08a],
            frequency: 110,
          }
        : mode === 'spores'
          ? {
              x: { min: 0, max: GAME.WIDTH },
              y: { min: 40, max: GAME.HEIGHT - 20 },
              lifespan: 5000,
              speedY: { min: -16, max: 14 },
              speedX: { min: -18, max: 18 },
              scale: { start: 0.55, end: 0.1 },
              alpha: { start: 0.7, end: 0 },
              tint: [0x9effc8, 0x5ef0d6, 0xfff099],
              frequency: 160,
            }
          : mode === 'crystal'
            ? {
                x: { min: 0, max: GAME.WIDTH },
                y: { min: 20, max: GAME.HEIGHT - 40 },
                lifespan: 4600,
                speedY: { min: -22, max: 10 },
                speedX: { min: -12, max: 12 },
                scale: { start: 0.5, end: 0 },
                alpha: { start: 0.75, end: 0 },
                tint: [0x8ceeff, 0xc39bff, 0xffffff],
                frequency: 140,
              }
            : mode === 'aurora'
              ? {
                  x: { min: 0, max: GAME.WIDTH },
                  y: { min: 0, max: GAME.HEIGHT * 0.7 },
                  lifespan: 5200,
                  speedY: { min: 8, max: 26 },
                  speedX: { min: -22, max: 22 },
                  scale: { start: 0.55, end: 0 },
                  alpha: { start: 0.75, end: 0 },
                  tint: [0xd8f5ff, 0xffe89e, 0x99f6e4],
                  frequency: 130,
                }
              : {
                  // Frostfall snowfall
                  x: { min: -40, max: GAME.WIDTH + 40 },
                  y: -10,
                  lifespan: 5500,
                  speedY: { min: 35, max: 85 },
                  speedX: { min: -38, max: -8 },
                  scale: { start: 0.55, end: 0.2 },
                  alpha: { start: 0.85, end: 0.1 },
                  tint: [0xffffff, 0xc9ecff],
                  frequency: 65,
                };

    emitter = scene.add.particles(0, 0, TEX.particle, config);
    emitter.setScrollFactor(0).setDepth(DEPTH.effects + 2);
  }

  return {
    update(camScrollX: number): void {
      for (const l of layers) {
        l.sprite.tilePositionX = camScrollX * l.factor;
      }
    },
    destroy(): void {
      skyGrad.destroy();
      veil.destroy();
      layers.forEach((l) => l.sprite.destroy());
      emitter?.destroy();
    },
  };
}
