import Phaser from 'phaser';
import type { BiomeThemeName } from '@/types';

/**
 * Asset keys and preloader for Decodify Asset Pack A (sliced into public/assets/pack/).
 * Every key is loaded in PreloadScene before TitleScene boots.
 */
export const PACK = {
  kio: 'pack-kio',
  npcs: {
    sella: 'pack-npc-sella',
    ivor: 'pack-npc-ivor',
    echo: 'pack-npc-echo',
    aerin: 'pack-npc-aerin',
  },
  enemies: {
    frostling: 'pack-enemy-frostling',
    wisp: 'pack-enemy-wisp',
    briarthorn: 'pack-enemy-briarthorn',
    sentinel: 'pack-enemy-sentinel',
    drone: 'pack-enemy-drone',
    gearbound: 'pack-enemy-gearbound',
  },
  bosses: {
    frost: 'pack-boss-frost',
    root: 'pack-boss-root',
    crystal: 'pack-boss-crystal',
    forge: 'pack-boss-forge',
    pale: 'pack-boss-pale',
  },
  hud: {
    maskFull: 'pack-hud-mask-full',
    maskEmpty: 'pack-hud-mask-empty',
    flameFull: 'pack-hud-flame-full',
    flameEmpty: 'pack-hud-flame-empty',
    shard: 'pack-hud-shard',
    flag: 'pack-hud-flag',
    campfire: 'pack-hud-campfire',
    bossBar: 'pack-hud-boss-bar',
  },
  icons: {
    lantern: 'pack-icon-lantern',
    blade: 'pack-icon-blade',
    heartCrystal: 'pack-icon-heart-crystal',
    sigilFrost: 'pack-icon-sigil-frost',
    sigilRoot: 'pack-icon-sigil-root',
    sigilCrystal: 'pack-icon-sigil-crystal',
    forgeKey: 'pack-icon-forge-key',
    citadelSeal: 'pack-icon-citadel-seal',
    emberSeed: 'pack-icon-ember-seed',
    warmthVial: 'pack-icon-warmth-vial',
    map: 'pack-icon-map',
    echoRelic: 'pack-icon-echo-relic',
    bell: 'pack-icon-bell',
  },
  vfx: {
    slash: 'pack-vfx-slash',
    dash: 'pack-vfx-dash',
    portal: 'pack-vfx-portal',
    checkpoint: 'pack-vfx-checkpoint',
  },
  props: {
    gateFrost: 'pack-prop-gate-frost',
    iceWall: 'pack-prop-ice-wall',
    hearth: 'pack-prop-hearth',
    portalStone: 'pack-prop-portal-stone',
    snowPine: 'pack-prop-snow-pine',
    frostPillar: 'pack-prop-frost-pillar',
    lampSnow: 'pack-prop-lamp-snow',
    lampWood: 'pack-prop-lamp-wood',
    gateWood: 'pack-prop-gate-wood',
    treeArch: 'pack-prop-tree-arch',
    glowShroom: 'pack-prop-glow-shroom',
    gateCrystal: 'pack-prop-gate-crystal',
    shrineEcho: 'pack-prop-shrine-echo',
    laserEmitter: 'pack-prop-laser-emitter',
    gateForge: 'pack-prop-gate-forge',
    leverOff: 'pack-prop-lever-off',
    leverOn: 'pack-prop-lever-on',
    fireVent: 'pack-prop-fire-vent',
    gateCitadel: 'pack-prop-gate-citadel',
    engineRing: 'pack-prop-engine-ring',
    engineAltar: 'pack-prop-engine-altar',
  },
} as const;

const BIOMES: BiomeThemeName[] = ['frostfall', 'whisperwood', 'crystal', 'forge', 'citadel'];

export function tileKey(biome: BiomeThemeName, kind: 'top' | 'fill' | 'oneway' | 'spike'): string {
  return `pack-tile-${biome}-${kind}`;
}

export function bgKey(prefix: BiomeThemeName | 'title', layer: 0 | 1 | 2 | 3): string {
  return `pack-bg-${prefix}-${layer}`;
}

export function preloadPackAssets(scene: Phaser.Scene): void {
  const base = 'assets/pack';

  // Hero: Kio (56 frames of 64x64 on 8x7 grid)
  scene.load.spritesheet(PACK.kio, `${base}/kio.png`, { frameWidth: 64, frameHeight: 64 });

  // NPCs
  scene.load.spritesheet(PACK.npcs.sella, `${base}/npc-sella.png`, { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet(PACK.npcs.ivor, `${base}/npc-ivor.png`, { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet(PACK.npcs.echo, `${base}/npc-echo.png`, { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet(PACK.npcs.aerin, `${base}/npc-aerin.png`, { frameWidth: 72, frameHeight: 72 });

  // 6 Enemy families
  for (const [name, key] of Object.entries(PACK.enemies)) {
    scene.load.spritesheet(key, `${base}/enemy-${name}.png`, { frameWidth: 56, frameHeight: 56 });
  }

  // 5 Bosses
  for (const [name, key] of Object.entries(PACK.bosses)) {
    scene.load.spritesheet(key, `${base}/boss-${name}.png`, { frameWidth: 128, frameHeight: 128 });
  }

  // HUD
  scene.load.image(PACK.hud.maskFull, `${base}/hud-mask-full.png`);
  scene.load.image(PACK.hud.maskEmpty, `${base}/hud-mask-empty.png`);
  scene.load.image(PACK.hud.flameFull, `${base}/hud-flame-full.png`);
  scene.load.image(PACK.hud.flameEmpty, `${base}/hud-flame-empty.png`);
  scene.load.image(PACK.hud.shard, `${base}/hud-shard.png`);
  scene.load.image(PACK.hud.flag, `${base}/hud-flag.png`);
  scene.load.image(PACK.hud.campfire, `${base}/hud-campfire.png`);
  scene.load.image(PACK.hud.bossBar, `${base}/hud-boss-bar.png`);

  // Icons
  const iconFiles: Record<keyof typeof PACK.icons, string> = {
    lantern: 'icon-lantern.png',
    blade: 'icon-blade.png',
    heartCrystal: 'icon-heart-crystal.png',
    sigilFrost: 'icon-sigil-frost.png',
    sigilRoot: 'icon-sigil-root.png',
    sigilCrystal: 'icon-sigil-crystal.png',
    forgeKey: 'icon-forge-key.png',
    citadelSeal: 'icon-citadel-seal.png',
    emberSeed: 'icon-ember-seed.png',
    warmthVial: 'icon-warmth-vial.png',
    map: 'icon-map.png',
    echoRelic: 'icon-echo-relic.png',
    bell: 'icon-bell.png',
  };
  for (const [k, file] of Object.entries(iconFiles)) {
    scene.load.image(PACK.icons[k as keyof typeof PACK.icons], `${base}/${file}`);
  }

  // VFX strips
  scene.load.spritesheet(PACK.vfx.slash, `${base}/vfx-slash.png`, { frameWidth: 72, frameHeight: 56 });
  scene.load.spritesheet(PACK.vfx.dash, `${base}/vfx-dash.png`, { frameWidth: 64, frameHeight: 36 });
  scene.load.spritesheet(PACK.vfx.portal, `${base}/vfx-portal.png`, { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet(PACK.vfx.checkpoint, `${base}/vfx-checkpoint.png`, { frameWidth: 56, frameHeight: 56 });

  // Biome Tiles
  for (const biome of BIOMES) {
    for (const kind of ['top', 'fill', 'oneway', 'spike'] as const) {
      scene.load.image(tileKey(biome, kind), `${base}/tiles/${biome}-${kind}.png`);
    }
  }

  // Props
  const propFiles: Record<keyof typeof PACK.props, string> = {
    gateFrost: 'gate-frost.png',
    iceWall: 'ice-wall.png',
    hearth: 'hearth.png',
    portalStone: 'portal-stone.png',
    snowPine: 'snow-pine.png',
    frostPillar: 'frost-pillar.png',
    lampSnow: 'lamp-snow.png',
    lampWood: 'lamp-wood.png',
    gateWood: 'gate-wood.png',
    treeArch: 'tree-arch.png',
    glowShroom: 'glow-shroom.png',
    gateCrystal: 'gate-crystal.png',
    shrineEcho: 'shrine-echo.png',
    laserEmitter: 'laser-emitter.png',
    gateForge: 'gate-forge.png',
    leverOff: 'lever-off.png',
    leverOn: 'lever-on.png',
    fireVent: 'fire-vent.png',
    gateCitadel: 'gate-citadel.png',
    engineRing: 'engine-ring.png',
    engineAltar: 'engine-altar.png',
  };
  for (const [k, file] of Object.entries(propFiles)) {
    scene.load.image(PACK.props[k as keyof typeof PACK.props], `${base}/props/${file}`);
  }

  // Parallax layers for all 5 biomes + title
  for (const prefix of [...BIOMES, 'title'] as const) {
    for (const layer of [0, 1, 2, 3] as const) {
      scene.load.image(bgKey(prefix, layer), `${base}/bg/${prefix}-${layer}.png`);
    }
  }
}
