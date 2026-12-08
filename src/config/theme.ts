import type { BiomeThemeName, Theme, ThemeName } from '@/types';

/**
 * Visual biome themes for the five regions of Elarune.
 * Legacy starter names (`meadow`, `cave`, `dusk`) map cleanly to Elarune biomes
 * so AI-generated levels and tests always look cohesive.
 */
const BIOME_THEMES: Record<BiomeThemeName, Theme> = {
  frostfall: {
    id: 'frostfall',
    sky: 0x0b1628,
    skyBottom: 0x1a3152,
    hillFar: 0x26446b,
    hillNear: 0x182b47,
    cloud: 0x8cc8f2,
    accent: 0x73d2ff,
    particleColor: 0xe6f6ff,
    particleMode: 'snow',
    ambientDarkness: 0.24,
    tilePrefix: 'frostfall',
    bgPrefix: 'frostfall',
    titleColor: '#c9ecff',
  },
  whisperwood: {
    id: 'whisperwood',
    sky: 0x09191b,
    skyBottom: 0x153437,
    hillFar: 0x1d4a45,
    hillNear: 0x112b2a,
    cloud: 0x62b8a8,
    accent: 0x6ef0b4,
    particleColor: 0x9effc8,
    particleMode: 'spores',
    ambientDarkness: 0.28,
    tilePrefix: 'whisperwood',
    bgPrefix: 'whisperwood',
    titleColor: '#bafce0',
  },
  crystal: {
    id: 'crystal',
    sky: 0x0e0a21,
    skyBottom: 0x1d1642,
    hillFar: 0x35256b,
    hillNear: 0x1f1745,
    cloud: 0x8f7bf0,
    accent: 0x9b87ff,
    particleColor: 0x8ceeff,
    particleMode: 'crystal',
    ambientDarkness: 0.34,
    tilePrefix: 'crystal',
    bgPrefix: 'crystal',
    titleColor: '#d9ccff',
  },
  forge: {
    id: 'forge',
    sky: 0x1a0e10,
    skyBottom: 0x381915,
    hillFar: 0x5c271c,
    hillNear: 0x2e1513,
    cloud: 0xd97343,
    accent: 0xff8c42,
    particleColor: 0xffb347,
    particleMode: 'embers',
    ambientDarkness: 0.28,
    tilePrefix: 'forge',
    bgPrefix: 'forge',
    titleColor: '#ffd4a3',
  },
  citadel: {
    id: 'citadel',
    sky: 0x0c1329,
    skyBottom: 0x23335e,
    hillFar: 0x3f5385,
    hillNear: 0x243154,
    cloud: 0xcfe7ff,
    accent: 0xffe08a,
    particleColor: 0xd8f5ff,
    particleMode: 'aurora',
    ambientDarkness: 0.16,
    tilePrefix: 'citadel',
    bgPrefix: 'citadel',
    titleColor: '#fff0c4',
  },
};

export const THEMES: Record<ThemeName, Theme> = {
  ...BIOME_THEMES,
  meadow: BIOME_THEMES.frostfall,
  cave: BIOME_THEMES.crystal,
  dusk: BIOME_THEMES.forge,
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return BIOME_THEMES.frostfall;
}
