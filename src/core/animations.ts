import Phaser from 'phaser';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import type { PlayerSpec } from '@/content/player';

/**
 * Registers all Kio, NPC, Enemy, Boss, and VFX animations once PreloadScene
 * finishes loading the sliced Asset Pack A sheets.
 */
export function registerAnimations(scene: Phaser.Scene, spec: PlayerSpec): void {
  const kioTex = scene.textures.exists(spec.texture) ? spec.texture : TEX.hero;
  const frames = (indices: number[]) => indices.map((frame) => ({ key: kioTex, frame }));

  create(scene, 'player-idle', frames(spec.anims.idle), 7, -1);
  create(scene, 'player-run', frames(spec.anims.run), spec.runFrameRate, -1);
  create(scene, 'player-jump', frames(spec.anims.jump), 12, 0);
  create(scene, 'player-fall', frames(spec.anims.fall), 10, -1);
  create(scene, 'player-hurt', frames(spec.anims.hurt), 10, 0);

  if (spec.anims.land) create(scene, 'player-land', frames(spec.anims.land), 16, 0);
  if (spec.anims.attack) create(scene, 'player-attack', frames(spec.anims.attack), 24, 0);
  if (spec.anims.dash) create(scene, 'player-dash', frames(spec.anims.dash), 18, 0);
  if (spec.anims.death) create(scene, 'player-death', frames(spec.anims.death), 10, 0);
  if (spec.anims.lantern) create(scene, 'player-lantern', frames(spec.anims.lantern), 10, 0);

  // Classic fallback walker
  create(
    scene,
    'walker-walk',
    [
      { key: TEX.walker, frame: 0 },
      { key: TEX.walker, frame: 1 },
    ],
    6,
    -1,
  );

  // NPC idle loops
  for (const [name, key] of Object.entries(PACK.npcs)) {
    if (!scene.textures.exists(key)) continue;
    create(
      scene,
      `npc-${name}-idle`,
      [0, 1, 2, 3].map((f) => ({ key, frame: f })),
      4,
      -1,
    );
  }

  // 6 Enemy families
  for (const [name, key] of Object.entries(PACK.enemies)) {
    if (!scene.textures.exists(key)) continue;
    create(
      scene,
      `enemy-${name}-walk`,
      [0, 1, 2].map((f) => ({ key, frame: f })),
      7,
      -1,
    );
    create(
      scene,
      `enemy-${name}-attack`,
      [3, 4].map((f) => ({ key, frame: f })),
      10,
      0,
    );
    create(scene, `enemy-${name}-hurt`, [{ key, frame: 5 }], 8, 0);
  }

  // VFX animations
  if (scene.textures.exists(PACK.vfx.slash)) {
    create(
      scene,
      'vfx-slash',
      [0, 1, 2, 3, 4, 5].map((f) => ({ key: PACK.vfx.slash, frame: f })),
      28,
      0,
    );
  }
  if (scene.textures.exists(PACK.vfx.dash)) {
    create(
      scene,
      'vfx-dash',
      [0, 1, 2, 3, 4, 5].map((f) => ({ key: PACK.vfx.dash, frame: f })),
      24,
      0,
    );
  }
  if (scene.textures.exists(PACK.vfx.portal)) {
    create(
      scene,
      'vfx-portal',
      [0, 1, 2, 3, 4, 5].map((f) => ({ key: PACK.vfx.portal, frame: f })),
      10,
      -1,
    );
  }
  if (scene.textures.exists(PACK.vfx.checkpoint)) {
    create(
      scene,
      'vfx-checkpoint-ignite',
      [0, 1, 2, 3, 4].map((f) => ({ key: PACK.vfx.checkpoint, frame: f })),
      12,
      0,
    );
    create(
      scene,
      'vfx-checkpoint-lit',
      [3, 4].map((f) => ({ key: PACK.vfx.checkpoint, frame: f })),
      5,
      -1,
    );
  }
}

function create(
  scene: Phaser.Scene,
  key: string,
  frames: Phaser.Types.Animations.AnimationFrame[],
  frameRate: number,
  repeat: number,
): void {
  if (scene.anims.exists(key)) return;
  scene.anims.create({ key, frames, frameRate, repeat });
}
