/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/* ----------------------------------------------------------- V2 Domain IDs */

/** Signature Seasonal Resonance mechanic: Kindle (warmth/fire) vs Preserve (frost/stasis). */
export type SeasonMode = 'kindle' | 'preserve';

/** Persistent movement & combat abilities unlocked across the 5 chapters. */
export type AbilityId =
  | 'dashCore'
  | 'emberBolt'
  | 'wallJump'
  | 'winterParry'
  | 'echoSight'
  | 'doubleJump'
  | 'chargedBlade'
  | 'advancedLantern'
  | 'seasonBurst';

/** Canonical 5 biome bosses. */
export type BossId =
  | 'frost_warden'
  | 'rootbound_beast'
  | 'crystal_sentinel_prime'
  | 'forge_warden'
  | 'pale_keeper';

/** Canonical 7 story NPCs. */
export type NpcId = 'sella' | 'aerin' | 'echo' | 'ivor' | 'tavi' | 'brann' | 'pale_keeper';

/** Permanent story keys — never sellable, consumable, or lost on death. */
export type KeyItemId =
  | 'frost_sigil'
  | 'root_sigil'
  | 'crystal_memory_shard'
  | 'forge_key'
  | 'keeper_oath';

/** Quick-slot consumables. */
export type ConsumableId = 'warmth_vial' | 'ember_tonic';

/** Equippable passive Ember Seeds. */
export type EmberSeedId =
  | 'warm_thread'
  | 'quick_wick'
  | 'winter_guard'
  | 'deep_lens'
  | 'root_grip'
  | 'coin_magnet';

export type ItemCategory = 'key' | 'consumable' | 'upgrade' | 'equipment' | 'lore' | 'map';

/** All 8 combat moves + core movement/heal moves. */
export type MoveId =
  | 'resonance_slash'
  | 'crosscut_2'
  | 'crosscut_3'
  | 'rising_arc'
  | 'falling_strike'
  | 'ember_bolt'
  | 'rift_cleave'
  | 'winter_parry'
  | 'season_burst'
  | 'ember_dash'
  | 'rekindle';

/** All 15 standard enemy archetypes across the 5 biomes. */
export type EnemyKind =
  | 'frostling'
  | 'hush_wisp'
  | 'snow_stalker'
  | 'briarthorn'
  | 'spore_moth'
  | 'root_mimic'
  | 'crystal_sentinel'
  | 'prism_caster'
  | 'echo_phantom'
  | 'ash_spark_drone'
  | 'gearbound_walker'
  | 'furnace_brute'
  | 'citadel_sentry'
  | 'shard_harrier'
  | 'oathbound_knight';

/** All 15 canonical cutscenes & playable flashbacks. */
export type CutsceneId =
  | 'CS00'
  | 'CS01'
  | 'CS02'
  | 'CS03'
  | 'CS04'
  | 'CS05'
  | 'CS06'
  | 'CS07'
  | 'CS08'
  | 'CS09'
  | 'CS10'
  | 'CS11'
  | 'CS12'
  | 'CS13'
  | 'CS14';

/** Regional story & side quests. */
export type QuestId =
  | 'frostfall_bell'
  | 'whisperwood_roots'
  | 'crystal_memories'
  | 'forge_conduits'
  | 'citadel_engine'
  | 'cartographer_maps';

/** Declarative prerequisite check for gates, doors, and shortcuts. */
export interface GateRequirement {
  abilities?: AbilityId[];
  items?: KeyItemId[];
  flags?: string[];
  bosses?: BossId[];
  seasonMode?: SeasonMode;
}

/** Two-way room connection metadata for the interconnected Metroidvania graph. */
export interface RoomExitSpec {
  id: string;
  targetRoomId: string;
  targetSpawnId: string;
  label?: string;
  direction?: 'left' | 'right' | 'up' | 'down' | 'portal';
  requires?: GateRequirement;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual biome theme. Defaults to `frostfall`. */
  theme?: ThemeName;
  /** Optional subtitle displayed on the area entry banner. */
  subtitle?: string;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, bosses, checkpoints, gates, levers, relics, goal… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
  /** V2: Owning chapter id (e.g. '1-1'..'1-5') for sub-rooms & map grouping. */
  chapterId?: string;
  /** V2: True for interconnected sub-rooms/secret chambers linked via RoomDoor. */
  isSubRoom?: boolean;
  /** V2: Named spawn coordinates (in tile units) targeted by RoomDoors. */
  spawnPoints?: Record<string, TilePoint>;
  /** V2: Optional declarative exits summary (mirrors `room.door` objects). */
  exits?: RoomExitSpec[];
  /** V2: Optional music track override. */
  musicTrack?: string;
  /** V2: Optional cutscene triggered automatically on first room entry. */
  cutsceneOnEnter?: CutsceneId;
}

export type BiomeThemeName = 'frostfall' | 'whisperwood' | 'crystal' | 'forge' | 'citadel';
export type ThemeName = BiomeThemeName | 'meadow' | 'cave' | 'dusk';

/** Theme colours + parallax/tileset keys for each biome. */
export interface Theme {
  id: BiomeThemeName;
  sky: number;
  skyBottom: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  particleColor: number;
  particleMode: 'snow' | 'spores' | 'crystal' | 'embers' | 'aurora';
  ambientDarkness: number;
  tilePrefix: BiomeThemeName;
  bgPrefix: BiomeThemeName;
  titleColor: string;
}

/** Dialogue action button surfaced by DialoguePanel. */
export interface DialogueChoice {
  id: string;
  label: string;
  action?: 'advance' | 'quest' | 'shop' | 'upgrade' | 'memory' | 'close';
  disabled?: boolean;
}

/** Payloads for the global event bus. */
export interface GameEvents {
  /* ---- V1 events (100% preserved) ---- */
  'coins:changed': { coins: number };
  'lives:changed': { lives: number; maxLives: number };
  'ember:changed': { ember: number; maxEmber: number };
  'score:changed': { score: number };
  'level:started': {
    levelId: string;
    name: string;
    subtitle?: string;
    hint?: string;
    lives: number;
    maxLives: number;
    ember: number;
    maxEmber: number;
    coins: number;
    score: number;
    roomId?: string;
    seasonMode?: SeasonMode;
    crowns?: number;
    energy?: number;
    maxEnergy?: number;
    objective?: string;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  'boss:spawn': {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    bossId?: BossId;
    phases?: number;
  };
  'boss:health': {
    name: string;
    hp: number;
    maxHp: number;
    phase?: number;
    stagger?: number;
    maxStagger?: number;
  };
  'boss:defeated': { name: string; bossId?: BossId };
  'checkpoint:activated': { label: string; roomId?: string };
  'relic:collected': { id: string; name: string; lore: string; icon: string };
  'ai:status': { mode: 'live' | 'offline'; note?: string };
  toast: { text: string; icon?: string; durationMs?: number };
  'tuning:changed': { key: string; value: number };

  /* ---- V2 events ---- */
  'season:changed': { mode: SeasonMode; charge?: number };
  'energy:changed': { energy: number; maxEnergy: number };
  'crowns:changed': { crowns: number; delta?: number };
  'inventory:changed': {
    vials: number;
    tonics: number;
    bladeLevel: number;
    equippedSeeds: EmberSeedId[];
    keys: KeyItemId[];
  };
  'ability:unlocked': { ability: AbilityId; name: string; description: string };
  'combat:parry': { x: number; y: number; counterDamage: number };
  'combat:stagger': { targetName: string; isBoss: boolean; durationMs: number };
  'combat:damage': { x: number; y: number; amount: number; crit?: boolean; isPlayer?: boolean };
  'room:transition': { fromRoomId: string; toRoomId: string; spawnId: string; doorId?: string };
  'room:entered': {
    roomId: string;
    chapterId: string;
    name: string;
    subtitle?: string;
    visitedCount?: number;
  };
  'dialogue:open': {
    npcId: NpcId;
    speaker: string;
    role: string;
    portrait?: string;
    text: string;
    nodeId?: string;
    choices?: DialogueChoice[];
  };
  'dialogue:close': { npcId?: NpcId };
  'shop:open': { merchantId: NpcId; title: string };
  'shop:close': { merchantId?: NpcId };
  'cutscene:start': { cutsceneId: CutsceneId; title?: string; skippable?: boolean };
  'cutscene:beat': {
    cutsceneId: CutsceneId;
    speaker?: string;
    portrait?: string;
    text: string;
    index: number;
    total: number;
    isMemory?: boolean;
  };
  'cutscene:end': { cutsceneId: CutsceneId; skipped: boolean };
  'quest:updated': {
    questId: QuestId;
    title: string;
    objective: string;
    status: 'active' | 'completed';
    progress?: number;
    target?: number;
  };
  'ui:toggle': {
    panel: 'inventory' | 'map' | 'journal' | 'shop' | 'dialogue';
    open?: boolean;
  };
  'settings:changed': {
    reducedMotion?: boolean;
    muted?: boolean;
    assistMode?: boolean;
    textSpeed?: number;
  };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
  relics?: number;
  bossesDefeated?: number;
  elapsedMs?: number;
  isEnding?: boolean;
  crowns?: number;
  rematchBossId?: BossId;
  endingFlags?: string[];
}
