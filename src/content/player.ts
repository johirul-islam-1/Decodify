import { PACK } from '@/core/packAssets';
import { KioPlayer } from '@/entities/KioPlayer';
import type { Player } from '@/entities/Player';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Kio — The Last Ember Keeper.
 * 56 frames of 64x64 sliced from kio_s_ember_lantern_sprite_atlas.png:
 *   0..7   idle
 *   8..15  run
 *   16..21 jump
 *   22..25 fall
 *   26..29 land
 *   30..35 attack
 *   36..39 dash
 *   40..42 hurt
 *   43..48 death
 *   49..55 lantern
 */
export interface PlayerSpec {
  texture: string;
  body: { width: number; height: number; offsetX: number; offsetY: number };
  anims: {
    idle: number[];
    run: number[];
    jump: number[];
    fall: number[];
    land?: number[];
    attack?: number[];
    dash?: number[];
    hurt: number[];
    death?: number[];
    lantern?: number[];
  };
  runFrameRate: number;
}

export const PLAYER_SPEC: PlayerSpec = {
  texture: PACK.kio,
  body: { width: 20, height: 34, offsetX: 22, offsetY: 28 },
  anims: {
    idle: [0, 1, 2, 3, 4, 5, 6, 7],
    run: [8, 9, 10, 11, 12, 13, 14, 15],
    jump: [16, 17, 18, 19, 20, 21],
    fall: [22, 23, 24, 25],
    land: [26, 27, 28, 29],
    attack: [30, 31, 32, 33, 34, 35],
    dash: [36, 37, 38, 39],
    hurt: [40, 41, 42],
    death: [43, 44, 45, 46, 47, 48],
    lantern: [49, 50, 51, 52, 53, 54, 55],
  },
  runFrameRate: 13,
};

export function createPlayer(scene: GameScene, x: number, y: number): Player {
  return new KioPlayer(scene, x, y, PLAYER_SPEC);
}
