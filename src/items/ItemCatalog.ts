/**
 * Complete item, key, consumable, map, blade upgrade, and Ember Seed catalog
 * for Decodify 2.0 (pure TypeScript — zero Phaser dependencies).
 */
import type {
  BiomeThemeName,
  ConsumableId,
  EmberSeedId,
  ItemCategory,
  KeyItemId,
} from '@/types';

export type { ConsumableId, EmberSeedId, ItemCategory, KeyItemId };

export type ConsumableItemId = ConsumableId;

export type UpgradeItemId = 'heart_fragment' | 'bell_fragment' | 'seed_pouch';

export type MapItemId =
  | 'map_frostfall'
  | 'map_whisperwood'
  | 'map_crystal'
  | 'map_forge'
  | 'map_citadel';

export type BladeUpgradeItemId =
  | 'blade_upgrade_1'
  | 'blade_upgrade_2'
  | 'blade_upgrade_3';

export type EchoRelicId =
  | 'echo_bell_fragment'
  | 'echo_frost_oath'
  | 'echo_living_root'
  | 'echo_fracture_record'
  | 'echo_forge_bypass'
  | 'echo_keeper_vow';

export type ItemId =
  | KeyItemId
  | ConsumableId
  | UpgradeItemId
  | MapItemId
  | EmberSeedId
  | BladeUpgradeItemId
  | EchoRelicId;

export type MerchantId = 'brann' | 'aerin' | 'tavi' | 'ivor';

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  description: string;
  /** Asset Pack icon key (matches PACK.icons). */
  icon: string;
  /** Maximum quantity held at once (1 for unique permanent items). */
  maxStack: number;
  /** Price in Ember Crowns (0 if not sold in shops). */
  price: number;
  /** True for items that are never consumed or lost on death. */
  persistent: boolean;
  /** Mandatory keys / progression items can never be sold or dropped. */
  sellable: boolean;
  droppable: boolean;
  /** Equip slot cost for Ember Seeds (0 for non-equipment). */
  slotCost?: number;
  /** Blade tier granted by blade upgrades (1..3). */
  bladeTier?: 1 | 2 | 3;
  /** Biome associated with a region map. */
  biome?: BiomeThemeName;
  /** Gate or landmark unlocked by a key. */
  gateHint?: string;
}

export const BLADE_DAMAGE_MULTIPLIERS = [1.0, 1.2, 1.4, 1.6] as const;
export const BLADE_UPGRADE_PRICES = [0, 100, 180, 260] as const;

export const PERMANENT_KEY_IDS: readonly KeyItemId[] = [
  'frost_sigil',
  'root_sigil',
  'crystal_memory_shard',
  'forge_key',
  'keeper_oath',
] as const;

export const CONSUMABLE_IDS: readonly ConsumableId[] = [
  'warmth_vial',
  'ember_tonic',
] as const;

export const EMBER_SEED_IDS: readonly EmberSeedId[] = [
  'warm_thread',
  'quick_wick',
  'winter_guard',
  'deep_lens',
  'root_grip',
  'coin_magnet',
] as const;

export const MAP_ITEM_IDS: readonly MapItemId[] = [
  'map_frostfall',
  'map_whisperwood',
  'map_crystal',
  'map_forge',
  'map_citadel',
] as const;

export const BLADE_UPGRADE_IDS: readonly BladeUpgradeItemId[] = [
  'blade_upgrade_1',
  'blade_upgrade_2',
  'blade_upgrade_3',
] as const;

export const ECHO_RELIC_IDS: readonly EchoRelicId[] = [
  'echo_bell_fragment',
  'echo_frost_oath',
  'echo_living_root',
  'echo_fracture_record',
  'echo_forge_bypass',
  'echo_keeper_vow',
] as const;

export const ITEM_CATALOG: Record<ItemId, ItemDef> = {
  // ---- Permanent Story Keys (NEVER sellable, droppable, or lost on death) ----
  frost_sigil: {
    id: 'frost_sigil',
    name: 'Frost Sigil',
    category: 'key',
    description: 'Seal of the Frostfall Bell Tower. Unlocks the northern gate to Whisperwood.',
    icon: 'sigilFrost',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
    gateHint: 'Frostfall Northern Gate -> Whisperwood',
  },
  root_sigil: {
    id: 'root_sigil',
    name: 'Root Sigil',
    category: 'key',
    description: 'Living crest bound in winter amber. Unlocks the Root Elevator into Crystal Depths.',
    icon: 'sigilRoot',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
    gateHint: 'Whisperwood Root Elevator -> Crystal Depths',
  },
  crystal_memory_shard: {
    id: 'crystal_memory_shard',
    name: 'Crystal Memory Shard',
    category: 'key',
    description: 'Resonant memory crystal reconstructing the Engine fracture. Opens the path to Ember Forge.',
    icon: 'sigilCrystal',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
    gateHint: 'Crystal Vault Memory Door -> Ember Forge',
  },
  forge_key: {
    id: 'forge_key',
    name: 'Forge Key',
    category: 'key',
    description: 'Heavy brass-and-ember key forged by Ivor. Powers the lift up to Sky Citadel.',
    icon: 'forgeKey',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
    gateHint: 'Ember Forge Conduit Lift -> Sky Citadel',
  },
  keeper_oath: {
    id: 'keeper_oath',
    name: 'Keeper Oath',
    category: 'key',
    description: 'The Pale Keeper’s final seal. Completes the five locks of the Season Engine.',
    icon: 'citadelSeal',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
    gateHint: 'Sky Citadel Season Engine Chamber',
  },

  // ---- Consumables ----
  warmth_vial: {
    id: 'warmth_vial',
    name: 'Warmth Vial',
    category: 'consumable',
    description: 'Restores +2 Warmth Masks instantly. Cannot be used at full Warmth.',
    icon: 'warmthVial',
    maxStack: 3,
    price: 20,
    persistent: false,
    sellable: false,
    droppable: false,
  },
  ember_tonic: {
    id: 'ember_tonic',
    name: 'Ember Tonic',
    category: 'consumable',
    description: 'Restores +30 Ember Energy instantly. Cannot be used at full Energy.',
    icon: 'lantern',
    maxStack: 2,
    price: 30,
    persistent: false,
    sellable: false,
    droppable: false,
  },

  // ---- Progression Fragments ----
  heart_fragment: {
    id: 'heart_fragment',
    name: 'Heart Fragment',
    category: 'upgrade',
    description: 'Every 3 fragments permanently increases max Warmth by +1 (up to 9).',
    icon: 'heartCrystal',
    maxStack: 12,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },
  bell_fragment: {
    id: 'bell_fragment',
    name: 'Bell Fragment',
    category: 'upgrade',
    description: 'Every 3 fragments permanently increases max Ember Energy by +20 (up to 160).',
    icon: 'bell',
    maxStack: 9,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },
  seed_pouch: {
    id: 'seed_pouch',
    name: 'Ember Seed Pouch',
    category: 'upgrade',
    description: 'Expands Kio’s Ember Seed equip capacity by +1 slot (up to 4).',
    icon: 'emberSeed',
    maxStack: 2,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },

  // ---- Blade Upgrades (Ivor's Workshop) ----
  blade_upgrade_1: {
    id: 'blade_upgrade_1',
    name: 'Blade Upgrade I — Tempered Edge',
    category: 'upgrade',
    description: 'Reforges Kio’s Resonance Blade for 1.2x melee damage.',
    icon: 'blade',
    maxStack: 1,
    price: 100,
    persistent: true,
    sellable: false,
    droppable: false,
    bladeTier: 1,
  },
  blade_upgrade_2: {
    id: 'blade_upgrade_2',
    name: 'Blade Upgrade II — Resonance Edge',
    category: 'upgrade',
    description: 'Channels lantern harmonics through the blade for 1.4x melee damage.',
    icon: 'blade',
    maxStack: 1,
    price: 180,
    persistent: true,
    sellable: false,
    droppable: false,
    bladeTier: 2,
  },
  blade_upgrade_3: {
    id: 'blade_upgrade_3',
    name: 'Blade Upgrade III — Sunforged Edge',
    category: 'upgrade',
    description: 'Ivor’s masterwork tempering: 1.6x melee damage.',
    icon: 'blade',
    maxStack: 1,
    price: 260,
    persistent: true,
    sellable: false,
    droppable: false,
    bladeTier: 3,
  },

  // ---- Region Maps (Tavi) ----
  map_frostfall: {
    id: 'map_frostfall',
    name: 'Frostfall Region Map',
    category: 'map',
    description: 'Reveals all rooms, doors, and secret passages in Frostfall Kingdom.',
    icon: 'map',
    maxStack: 1,
    price: 45,
    persistent: true,
    sellable: false,
    droppable: false,
    biome: 'frostfall',
  },
  map_whisperwood: {
    id: 'map_whisperwood',
    name: 'Whisperwood Region Map',
    category: 'map',
    description: 'Reveals all canopy paths, root shrines, and shortcuts in Whisperwood.',
    icon: 'map',
    maxStack: 1,
    price: 45,
    persistent: true,
    sellable: false,
    droppable: false,
    biome: 'whisperwood',
  },
  map_crystal: {
    id: 'map_crystal',
    name: 'Crystal Depths Region Map',
    category: 'map',
    description: 'Reveals prism shafts, archives, and Echo Sight paths in Crystal Depths.',
    icon: 'map',
    maxStack: 1,
    price: 45,
    persistent: true,
    sellable: false,
    droppable: false,
    biome: 'crystal',
  },
  map_forge: {
    id: 'map_forge',
    name: 'Ember Forge Region Map',
    category: 'map',
    description: 'Reveals workshops, valve rooms, and lifts in Ember Forge.',
    icon: 'map',
    maxStack: 1,
    price: 45,
    persistent: true,
    sellable: false,
    droppable: false,
    biome: 'forge',
  },
  map_citadel: {
    id: 'map_citadel',
    name: 'Sky Citadel Region Map',
    category: 'map',
    description: 'Reveals observatory decks and the Season Engine sanctum in Sky Citadel.',
    icon: 'map',
    maxStack: 1,
    price: 45,
    persistent: true,
    sellable: false,
    droppable: false,
    biome: 'citadel',
  },

  // ---- 6 Ember Seeds (Equipment, 55-90 Crowns) ----
  root_grip: {
    id: 'root_grip',
    name: 'Root Grip',
    category: 'equipment',
    description: 'Steadies wall-cling grip and widens Rootstep wall-jump timing.',
    icon: 'emberSeed',
    maxStack: 1,
    price: 55,
    persistent: true,
    sellable: false,
    droppable: false,
    slotCost: 1,
  },
  warm_thread: {
    id: 'warm_thread',
    name: 'Warm Thread',
    category: 'equipment',
    description: 'Grants +1 temporary Warmth Mask whenever resting at a Checkpoint Hearth.',
    icon: 'emberSeed',
    maxStack: 1,
    price: 60,
    persistent: true,
    sellable: false,
    droppable: false,
    slotCost: 1,
  },
  quick_wick: {
    id: 'quick_wick',
    name: 'Quick Wick',
    category: 'equipment',
    description: 'Reduces spell cast and melee recovery time by 15%.',
    icon: 'emberSeed',
    maxStack: 1,
    price: 75,
    persistent: true,
    sellable: false,
    droppable: false,
    slotCost: 1,
  },
  winter_guard: {
    id: 'winter_guard',
    name: 'Winter Guard',
    category: 'equipment',
    description: 'Extends Winter Parry window by +30ms and post-hit immunity by +150ms.',
    icon: 'emberSeed',
    maxStack: 1,
    price: 80,
    persistent: true,
    sellable: false,
    droppable: false,
    slotCost: 1,
  },
  deep_lens: {
    id: 'deep_lens',
    name: 'Deep Lens',
    category: 'equipment',
    description: 'Grants +2 bonus Ember Energy on every successful melee strike.',
    icon: 'emberSeed',
    maxStack: 1,
    price: 85,
    persistent: true,
    sellable: false,
    droppable: false,
    slotCost: 1,
  },
  coin_magnet: {
    id: 'coin_magnet',
    name: 'Coin Magnet',
    category: 'equipment',
    description: 'Draws nearby Ember Crowns toward Kio across a wider pickup radius.',
    icon: 'emberSeed',
    maxStack: 1,
    price: 90,
    persistent: true,
    sellable: false,
    droppable: false,
    slotCost: 1,
  },

  // ---- Echo Relics (Lore) ----
  echo_bell_fragment: {
    id: 'echo_bell_fragment',
    name: 'Echo Relic: Night of Bells',
    category: 'lore',
    description: 'A cracked chime carrying the final toll before Elarune froze.',
    icon: 'echoRelic',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },
  echo_frost_oath: {
    id: 'echo_frost_oath',
    name: 'Echo Relic: Warden’s Watch',
    category: 'lore',
    description: 'Testimony that the Frost Warden held the bridge so villagers could flee.',
    icon: 'echoRelic',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },
  echo_living_root: {
    id: 'echo_living_root',
    name: 'Echo Relic: Frozen Sap',
    category: 'lore',
    description: 'Aerin’s record of winter halting a dark blight inside the ancient roots.',
    icon: 'echoRelic',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },
  echo_fracture_record: {
    id: 'echo_fracture_record',
    name: 'Echo Relic: Apprentice’s Hand',
    category: 'lore',
    description: 'An archive prism catching a child’s hand clutching the Ember Lantern.',
    icon: 'echoRelic',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },
  echo_forge_bypass: {
    id: 'echo_forge_bypass',
    name: 'Echo Relic: Ivor’s Ledger',
    category: 'lore',
    description: 'Blueprints of the harvest bypass that cracked the Season Engine.',
    icon: 'echoRelic',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },
  echo_keeper_vow: {
    id: 'echo_keeper_vow',
    name: 'Echo Relic: Beyond the Seal',
    category: 'lore',
    description: 'The Pale Keeper’s last whisper: winter was never the enemy — it was the lock.',
    icon: 'echoRelic',
    maxStack: 1,
    price: 0,
    persistent: true,
    sellable: false,
    droppable: false,
  },
};

export function getItemDef(id: string): ItemDef | undefined {
  return (ITEM_CATALOG as Record<string, ItemDef | undefined>)[id];
}

export function isPermanentKey(id: string): id is KeyItemId {
  return (PERMANENT_KEY_IDS as readonly string[]).includes(id);
}

export function isEmberSeed(id: string): id is EmberSeedId {
  return (EMBER_SEED_IDS as readonly string[]).includes(id);
}

export function isConsumable(id: string): id is ConsumableId {
  return (CONSUMABLE_IDS as readonly string[]).includes(id);
}

export function isRegionMap(id: string): id is MapItemId {
  return (MAP_ITEM_IDS as readonly string[]).includes(id);
}

export function isBladeUpgrade(id: string): id is BladeUpgradeItemId {
  return (BLADE_UPGRADE_IDS as readonly string[]).includes(id);
}

export function listItemsByCategory(category: ItemCategory): ItemDef[] {
  return Object.values(ITEM_CATALOG).filter((item) => item.category === category);
}
