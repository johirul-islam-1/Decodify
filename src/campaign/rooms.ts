/**
 * Interconnected 15-room Metroidvania world manifest for Decodify 2.0.
 * Aligned 1:1 with the 5 main chapters (`1-1`..`1-5`) and 10 sub-rooms in
 * `src/levels/rooms/*.json`, including exact `spawnIds`, reciprocal exits,
 * backtracking shortcuts, NPC hubs, bosses, and progression grants.
 *
 * Pure TypeScript — zero Phaser dependencies.
 */
import type {
  AbilityId,
  BiomeThemeName,
  BossId,
  GateRequirement,
  KeyItemId,
  NpcId,
  RoomExitSpec,
} from '@/types';

export interface RoomGrants {
  abilities?: AbilityId[];
  keys?: KeyItemId[];
  flags?: string[];
  boss?: BossId;
}

export interface RoomNode {
  id: string;
  chapterId: '1-1' | '1-2' | '1-3' | '1-4' | '1-5';
  biome: BiomeThemeName;
  name: string;
  subtitle: string;
  isMainChapter: boolean;
  isSecret?: boolean;
  /** True for rooms that represent mandatory progression milestones. */
  isMilestone?: boolean;
  /** Normalized coordinates for MapPanel rendering (x: 0..100, y: 0..100). */
  mapPos: { x: number; y: number };
  /** Valid named spawn points inside this room. */
  spawnIds: string[];
  /** Outgoing room doors (every door has a reciprocal return path). */
  exits: RoomExitSpec[];
  npcs?: NpcId[];
  bossId?: BossId;
  hasCheckpoint?: boolean;
  /** Progression rewards obtainable in this room (used by graph reachability). */
  grants?: RoomGrants;
}

export const WORLD_ROOMS: readonly RoomNode[] = [
  // =========================================================================
  // CHAPTER 1 — FROSTFALL KINGDOM (1-1, ff-tower, ff-crypt)
  // =========================================================================
  {
    id: '1-1',
    chapterId: '1-1',
    biome: 'frostfall',
    name: 'Frostfall Crossing',
    subtitle: 'Chapter I · Village Hearth',
    isMainChapter: true,
    isMilestone: true,
    mapPos: { x: 18, y: 34 },
    spawnIds: ['start', 'hearth', 'from_tower', 'from_crypt', 'from_whisperwood', 'from_forge_lift'],
    npcs: ['sella', 'brann', 'tavi'],
    hasCheckpoint: true,
    grants: {
      flags: ['prologue_done', 'hearth_restored'],
    },
    exits: [
      {
        id: 'door_1-1_to_ff-tower',
        targetRoomId: 'ff-tower',
        targetSpawnId: 'from_hub',
        label: 'Bell Tower Ascent',
        direction: 'right',
      },
      {
        id: 'door_1-1_to_ff-crypt',
        targetRoomId: 'ff-crypt',
        targetSpawnId: 'from_hub',
        label: 'Sealed Crypt',
        direction: 'down',
        requires: { abilities: ['dashCore'] },
      },
      {
        id: 'door_1-1_to_1-2',
        targetRoomId: '1-2',
        targetSpawnId: 'from_frostfall',
        label: 'Northern Gate — Whisperwood',
        direction: 'right',
        requires: { items: ['frost_sigil'] },
      },
      {
        id: 'door_1-1_to_ef-conduits',
        targetRoomId: 'ef-conduits',
        targetSpawnId: 'from_frostfall',
        label: 'Repaired Forge Lift',
        direction: 'down',
        requires: { flags: ['forge_lift_repaired'] },
      },
    ],
  },
  {
    id: 'ff-tower',
    chapterId: '1-1',
    biome: 'frostfall',
    name: 'Frostfall Bell Tower',
    subtitle: 'Frozen Bridge & Warden Sanctum',
    isMainChapter: false,
    isMilestone: true,
    mapPos: { x: 30, y: 20 },
    spawnIds: ['start', 'from_hub', 'from_whisperwood'],
    bossId: 'frost_warden',
    hasCheckpoint: true,
    grants: {
      boss: 'frost_warden',
      keys: ['frost_sigil'],
      abilities: ['dashCore', 'emberBolt'],
      flags: ['frost_warden_defeated', 'cs02_seen'],
    },
    exits: [
      {
        id: 'door_ff-tower_to_1-1',
        targetRoomId: '1-1',
        targetSpawnId: 'from_tower',
        label: 'Return to Frostfall Crossing',
        direction: 'left',
      },
      {
        id: 'door_ff-tower_to_ww-canopy',
        targetRoomId: 'ww-canopy',
        targetSpawnId: 'from_tower',
        label: 'Old Aqueduct Shortcut',
        direction: 'right',
        requires: { abilities: ['wallJump'] },
      },
    ],
  },
  {
    id: 'ff-crypt',
    chapterId: '1-1',
    biome: 'frostfall',
    name: 'Sealed Frost Crypt',
    subtitle: 'Hidden Vault Beneath the Snow',
    isMainChapter: false,
    isSecret: true,
    mapPos: { x: 18, y: 54 },
    spawnIds: ['start', 'from_hub', 'from_crystal'],
    grants: {
      flags: ['ff_crypt_discovered'],
    },
    exits: [
      {
        id: 'door_ff-crypt_to_1-1',
        targetRoomId: '1-1',
        targetSpawnId: 'from_crypt',
        label: 'Ascend to Frostfall Crossing',
        direction: 'up',
      },
      {
        id: 'door_ff-crypt_to_cd-vault',
        targetRoomId: 'cd-vault',
        targetSpawnId: 'from_crypt',
        label: 'Echo Sight Secret Passage',
        direction: 'portal',
        requires: { abilities: ['echoSight'] },
      },
    ],
  },

  // =========================================================================
  // CHAPTER 2 — WHISPERWOOD (1-2, ww-canopy, ww-roots)
  // =========================================================================
  {
    id: '1-2',
    chapterId: '1-2',
    biome: 'whisperwood',
    name: 'Whisperwood Grove',
    subtitle: 'Chapter II · Life Under Ice',
    isMainChapter: true,
    isMilestone: true,
    mapPos: { x: 44, y: 34 },
    spawnIds: ['start', 'hearth', 'from_frostfall', 'from_canopy', 'from_roots', 'from_crystal'],
    npcs: ['aerin'],
    hasCheckpoint: true,
    exits: [
      {
        id: 'door_1-2_to_1-1',
        targetRoomId: '1-1',
        targetSpawnId: 'from_whisperwood',
        label: 'Frostfall Northern Gate',
        direction: 'left',
      },
      {
        id: 'door_1-2_to_ww-canopy',
        targetRoomId: 'ww-canopy',
        targetSpawnId: 'from_hub',
        label: 'Canopy Climb',
        direction: 'up',
      },
      {
        id: 'door_1-2_to_ww-roots',
        targetRoomId: 'ww-roots',
        targetSpawnId: 'from_hub',
        label: 'Root Sanctuary',
        direction: 'right',
      },
      {
        id: 'door_1-2_to_1-3',
        targetRoomId: '1-3',
        targetSpawnId: 'from_whisperwood',
        label: 'Root Elevator — Crystal Depths',
        direction: 'down',
        requires: { items: ['root_sigil'] },
      },
    ],
  },
  {
    id: 'ww-canopy',
    chapterId: '1-2',
    biome: 'whisperwood',
    name: 'Whisperwood Canopy',
    subtitle: 'Frozen Boughs & Aqueduct Ledge',
    isMainChapter: false,
    mapPos: { x: 44, y: 18 },
    spawnIds: ['start', 'from_hub', 'from_tower'],
    grants: {
      flags: ['canopy_root_freed'],
    },
    exits: [
      {
        id: 'door_ww-canopy_to_1-2',
        targetRoomId: '1-2',
        targetSpawnId: 'from_canopy',
        label: 'Descend to Whisperwood Grove',
        direction: 'down',
      },
      {
        id: 'door_ww-canopy_to_ff-tower',
        targetRoomId: 'ff-tower',
        targetSpawnId: 'from_whisperwood',
        label: 'Old Aqueduct -> Bell Tower',
        direction: 'left',
        requires: { abilities: ['wallJump'] },
      },
    ],
  },
  {
    id: 'ww-roots',
    chapterId: '1-2',
    biome: 'whisperwood',
    name: 'Root Sanctuary',
    subtitle: 'Living Roots & Beast Lair',
    isMainChapter: false,
    isMilestone: true,
    mapPos: { x: 58, y: 34 },
    spawnIds: ['start', 'from_hub'],
    bossId: 'rootbound_beast',
    hasCheckpoint: true,
    grants: {
      boss: 'rootbound_beast',
      keys: ['root_sigil'],
      abilities: ['wallJump', 'winterParry'],
      flags: ['roots_rescued', 'rootbound_beast_defeated', 'cs04_seen'],
    },
    exits: [
      {
        id: 'door_ww-roots_to_1-2',
        targetRoomId: '1-2',
        targetSpawnId: 'from_roots',
        label: 'Return to Whisperwood Grove',
        direction: 'left',
      },
    ],
  },

  // =========================================================================
  // CHAPTER 3 — CRYSTAL DEPTHS (1-3, cd-archive, cd-vault)
  // =========================================================================
  {
    id: '1-3',
    chapterId: '1-3',
    biome: 'crystal',
    name: 'Crystal Descent',
    subtitle: 'Chapter III · The Broken Memory',
    isMainChapter: true,
    isMilestone: true,
    mapPos: { x: 54, y: 54 },
    spawnIds: ['start', 'hearth', 'from_whisperwood', 'from_archive', 'from_vault', 'from_forge'],
    npcs: ['echo', 'tavi'],
    hasCheckpoint: true,
    exits: [
      {
        id: 'door_1-3_to_1-2',
        targetRoomId: '1-2',
        targetSpawnId: 'from_crystal',
        label: 'Root Elevator -> Whisperwood',
        direction: 'up',
      },
      {
        id: 'door_1-3_to_cd-archive',
        targetRoomId: 'cd-archive',
        targetSpawnId: 'from_hub',
        label: 'Chamber of Records',
        direction: 'left',
      },
      {
        id: 'door_1-3_to_cd-vault',
        targetRoomId: 'cd-vault',
        targetSpawnId: 'from_hub',
        label: 'Resonance Vault',
        direction: 'right',
      },
      {
        id: 'door_1-3_to_1-4',
        targetRoomId: '1-4',
        targetSpawnId: 'from_crystal',
        label: 'Memory Door — Ember Forge',
        direction: 'down',
        requires: { items: ['crystal_memory_shard'] },
      },
    ],
  },
  {
    id: 'cd-archive',
    chapterId: '1-3',
    biome: 'crystal',
    name: 'Chamber of Records',
    subtitle: 'Fractured Echoes & Memory Shrines',
    isMainChapter: false,
    mapPos: { x: 40, y: 54 },
    spawnIds: ['start', 'from_hub', 'from_vault'],
    grants: {
      flags: ['crystal_memory_decoded', 'cs06_seen'],
    },
    exits: [
      {
        id: 'door_cd-archive_to_1-3',
        targetRoomId: '1-3',
        targetSpawnId: 'from_archive',
        label: 'Crystal Descent',
        direction: 'right',
      },
      {
        id: 'door_cd-archive_to_cd-vault',
        targetRoomId: 'cd-vault',
        targetSpawnId: 'from_archive',
        label: 'Inner Prism Vault',
        direction: 'down',
      },
    ],
  },
  {
    id: 'cd-vault',
    chapterId: '1-3',
    biome: 'crystal',
    name: 'Resonance Vault',
    subtitle: 'Sentinel Prime Arena & Echo Bridge',
    isMainChapter: false,
    isMilestone: true,
    mapPos: { x: 40, y: 66 },
    spawnIds: ['start', 'from_hub', 'from_archive', 'from_crypt'],
    bossId: 'crystal_sentinel_prime',
    hasCheckpoint: true,
    grants: {
      boss: 'crystal_sentinel_prime',
      keys: ['crystal_memory_shard'],
      abilities: ['echoSight', 'doubleJump', 'chargedBlade'],
      flags: ['crystal_sentinel_defeated'],
    },
    exits: [
      {
        id: 'door_cd-vault_to_1-3',
        targetRoomId: '1-3',
        targetSpawnId: 'from_vault',
        label: 'Return to Crystal Descent',
        direction: 'right',
      },
      {
        id: 'door_cd-vault_to_cd-archive',
        targetRoomId: 'cd-archive',
        targetSpawnId: 'from_vault',
        label: 'Chamber of Records',
        direction: 'up',
      },
      {
        id: 'door_cd-vault_to_ff-crypt',
        targetRoomId: 'ff-crypt',
        targetSpawnId: 'from_crystal',
        label: 'Echo Bridge -> Frost Crypt',
        direction: 'portal',
        requires: { abilities: ['echoSight'] },
      },
    ],
  },

  // =========================================================================
  // CHAPTER 4 — EMBER FORGE (1-4, ef-workshop, ef-conduits)
  // =========================================================================
  {
    id: '1-4',
    chapterId: '1-4',
    biome: 'forge',
    name: 'Furnace Entrance',
    subtitle: 'Chapter IV · The Cost of Repair',
    isMainChapter: true,
    isMilestone: true,
    mapPos: { x: 54, y: 78 },
    spawnIds: ['start', 'hearth', 'from_crystal', 'from_workshop', 'from_conduits', 'from_citadel'],
    hasCheckpoint: true,
    exits: [
      {
        id: 'door_1-4_to_1-3',
        targetRoomId: '1-3',
        targetSpawnId: 'from_forge',
        label: 'Memory Door -> Crystal Descent',
        direction: 'up',
      },
      {
        id: 'door_1-4_to_ef-workshop',
        targetRoomId: 'ef-workshop',
        targetSpawnId: 'from_hub',
        label: 'Ivor’s Workshop',
        direction: 'left',
      },
      {
        id: 'door_1-4_to_ef-conduits',
        targetRoomId: 'ef-conduits',
        targetSpawnId: 'from_hub',
        label: 'Conduit Switchboard',
        direction: 'down',
      },
      {
        id: 'door_1-4_to_1-5',
        targetRoomId: '1-5',
        targetSpawnId: 'from_forge',
        label: 'Citadel Lift — Sky Citadel',
        direction: 'right',
        requires: { items: ['forge_key'] },
      },
    ],
  },
  {
    id: 'ef-workshop',
    chapterId: '1-4',
    biome: 'forge',
    name: 'Ivor’s Workshop',
    subtitle: 'Blade Tempering & Confession',
    isMainChapter: false,
    mapPos: { x: 34, y: 80 },
    spawnIds: ['start', 'from_hub'],
    npcs: ['ivor', 'brann'],
    hasCheckpoint: true,
    grants: {
      flags: ['ivor_confessed', 'cs08_seen'],
    },
    exits: [
      {
        id: 'door_ef-workshop_to_1-4',
        targetRoomId: '1-4',
        targetSpawnId: 'from_workshop',
        label: 'Furnace Entrance',
        direction: 'right',
      },
    ],
  },
  {
    id: 'ef-conduits',
    chapterId: '1-4',
    biome: 'forge',
    name: 'Conduit Switchboard',
    subtitle: 'Thermal Valves, Lift & Forge Warden',
    isMainChapter: false,
    isMilestone: true,
    mapPos: { x: 24, y: 90 },
    spawnIds: ['start', 'from_hub', 'from_frostfall'],
    bossId: 'forge_warden',
    hasCheckpoint: true,
    grants: {
      boss: 'forge_warden',
      keys: ['forge_key'],
      abilities: ['advancedLantern', 'seasonBurst'],
      flags: ['forge_conduits_repaired', 'forge_lift_repaired', 'forge_warden_defeated'],
    },
    exits: [
      {
        id: 'door_ef-conduits_to_1-4',
        targetRoomId: '1-4',
        targetSpawnId: 'from_conduits',
        label: 'Furnace Entrance',
        direction: 'up',
      },
      {
        id: 'door_ef-conduits_to_1-1',
        targetRoomId: '1-1',
        targetSpawnId: 'from_forge_lift',
        label: 'Repaired Lift -> Frostfall Crossing',
        direction: 'up',
        requires: { flags: ['forge_lift_repaired'] },
      },
    ],
  },

  // =========================================================================
  // CHAPTER 5 — SKY CITADEL (1-5, sc-observatory, sc-engine)
  // =========================================================================
  {
    id: '1-5',
    chapterId: '1-5',
    biome: 'citadel',
    name: 'Sky Citadel Ascent',
    subtitle: 'Chapter V · Winter Was the Lock',
    isMainChapter: true,
    isMilestone: true,
    mapPos: { x: 76, y: 42 },
    spawnIds: ['start', 'hearth', 'from_forge', 'from_observatory', 'from_engine'],
    npcs: ['echo'],
    hasCheckpoint: true,
    exits: [
      {
        id: 'door_1-5_to_1-4',
        targetRoomId: '1-4',
        targetSpawnId: 'from_citadel',
        label: 'Citadel Lift -> Ember Forge',
        direction: 'down',
      },
      {
        id: 'door_1-5_to_sc-observatory',
        targetRoomId: 'sc-observatory',
        targetSpawnId: 'from_hub',
        label: 'Sky Observatory',
        direction: 'up',
      },
      {
        id: 'door_1-5_to_sc-engine',
        targetRoomId: 'sc-engine',
        targetSpawnId: 'from_citadel',
        label: 'Season Engine Sanctum',
        direction: 'right',
        requires: { bosses: ['pale_keeper'] },
      },
    ],
  },
  {
    id: 'sc-observatory',
    chapterId: '1-5',
    biome: 'citadel',
    name: 'Sky Observatory',
    subtitle: 'Pale Keeper Sanctum',
    isMainChapter: false,
    isMilestone: true,
    mapPos: { x: 76, y: 20 },
    spawnIds: ['start', 'from_hub'],
    npcs: ['pale_keeper'],
    bossId: 'pale_keeper',
    hasCheckpoint: true,
    grants: {
      boss: 'pale_keeper',
      keys: ['keeper_oath'],
      flags: ['pale_keeper_defeated', 'cs10_seen'],
    },
    exits: [
      {
        id: 'door_sc-observatory_to_1-5',
        targetRoomId: '1-5',
        targetSpawnId: 'from_observatory',
        label: 'Citadel Ascent',
        direction: 'down',
      },
    ],
  },
  {
    id: 'sc-engine',
    chapterId: '1-5',
    biome: 'citadel',
    name: 'Season Engine Chamber',
    subtitle: 'The Five Seals & The Last Ember',
    isMainChapter: false,
    isMilestone: true,
    mapPos: { x: 92, y: 34 },
    spawnIds: ['start', 'from_citadel'],
    grants: {
      flags: ['engine_sealed', 'campaign_complete'],
    },
    exits: [
      {
        id: 'door_sc-engine_to_1-5',
        targetRoomId: '1-5',
        targetSpawnId: 'from_engine',
        label: 'Citadel Ascent',
        direction: 'left',
      },
    ],
  },
];

export const ROOM_BY_ID: ReadonlyMap<string, RoomNode> = new Map(
  WORLD_ROOMS.map((room) => [room.id, room]),
);

export function getRoomNode(roomId: string): RoomNode | undefined {
  return ROOM_BY_ID.get(roomId);
}

export function getRoomsForChapter(chapterId: string): RoomNode[] {
  return WORLD_ROOMS.filter((room) => room.chapterId === chapterId);
}

export function getRoomsForBiome(biome: BiomeThemeName): RoomNode[] {
  return WORLD_ROOMS.filter((room) => room.biome === biome);
}

export function getMilestoneRoomIds(): string[] {
  return WORLD_ROOMS.filter((room) => room.isMilestone).map((room) => room.id);
}

export function describeGateRequirement(req?: GateRequirement): string {
  if (!req) return '';
  const parts: string[] = [];
  if (req.items?.length) {
    parts.push(
      req.items
        .map((id) =>
          id
            .split('_')
            .map((w) => w[0].toUpperCase() + w.slice(1))
            .join(' '),
        )
        .join(' + '),
    );
  }
  if (req.abilities?.length) {
    const names: Record<AbilityId, string> = {
      dashCore: 'Dash Core',
      emberBolt: 'Ember Bolt',
      wallJump: 'Wall Jump',
      winterParry: 'Winter Parry',
      echoSight: 'Echo Sight',
      doubleJump: 'Double Jump',
      chargedBlade: 'Charged Blade',
      advancedLantern: 'Advanced Lantern',
      seasonBurst: 'Season Burst',
    };
    parts.push(req.abilities.map((a) => names[a] ?? a).join(' + '));
  }
  if (req.bosses?.length) {
    const bossNames: Record<BossId, string> = {
      frost_warden: 'Frost Warden',
      rootbound_beast: 'Rootbound Beast',
      crystal_sentinel_prime: 'Crystal Sentinel Prime',
      forge_warden: 'Forge Warden',
      pale_keeper: 'Pale Keeper',
    };
    parts.push(`Defeat ${req.bosses.map((b) => bossNames[b] ?? b).join(', ')}`);
  }
  if (req.seasonMode) {
    parts.push(req.seasonMode === 'kindle' ? 'Kindle Mode' : 'Preserve Mode');
  }
  if (req.flags?.length) {
    parts.push(
      req.flags
        .map((f) =>
          f
            .split('_')
            .map((w) => w[0].toUpperCase() + w.slice(1))
            .join(' '),
        )
        .join(', '),
    );
  }
  return parts.join(' · ');
}
