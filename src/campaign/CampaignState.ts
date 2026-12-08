/**
 * Unified CampaignState domain model for Decodify 2.0.
 * Pure TypeScript — zero Phaser dependencies so all rules run in Node/Vitest.
 */
import type {
  AbilityId,
  BiomeThemeName,
  BossId,
  EmberSeedId,
  KeyItemId,
  SeasonMode,
} from '@/types';
import {
  BLADE_DAMAGE_MULTIPLIERS,
  EMBER_SEED_IDS,
  PERMANENT_KEY_IDS,
  isEmberSeed,
  isPermanentKey,
} from '@/items/ItemCatalog';

export type { AbilityId, BossId, EmberSeedId, KeyItemId, SeasonMode };
export type BiomeId = BiomeThemeName;

export type QuestStatus = 'locked' | 'active' | 'completed';

export interface QuestRecord {
  status: QuestStatus;
  progress: number;
  goal: number;
  stage?: string;
}

export interface CampaignCheckpoint {
  roomId: string;
  spawnId: string;
  x?: number;
  y?: number;
}

export interface CampaignSettings {
  assistMode: boolean;
  reducedMotion: boolean;
  muted: boolean;
  textSpeed: 'normal' | 'fast' | 'instant';
  damageNumbers: boolean;
  highContrastCues: boolean;
}

export interface BestScoreEntry {
  coins: number;
  score: number;
}

export interface SeedBonuses {
  bonusWarmth: number;
  recoveryMultiplier: number;
  parryWindowBonusMs: number;
  hurtImmunityBonusMs: number;
  energyPerHitBonus: number;
  wallGripBonus: boolean;
  coinMagnetRadius: number;
}

export const WARMTH_BASE = 5;
export const WARMTH_MAX = 9;
export const HEART_FRAGMENTS_PER_UPGRADE = 3;
export const HEART_FRAGMENTS_MAX = (WARMTH_MAX - WARMTH_BASE) * HEART_FRAGMENTS_PER_UPGRADE; // 12

export const ENERGY_BASE = 100;
export const ENERGY_STEP = 20;
export const ENERGY_MAX = 160;
export const BELL_FRAGMENTS_PER_UPGRADE = 3;
export const BELL_FRAGMENTS_MAX =
  ((ENERGY_MAX - ENERGY_BASE) / ENERGY_STEP) * BELL_FRAGMENTS_PER_UPGRADE; // 9

export const SEED_SLOTS_BASE = 2;
export const SEED_SLOTS_MAX = 4;

export const ALL_ABILITY_IDS: readonly AbilityId[] = [
  'dashCore',
  'emberBolt',
  'wallJump',
  'winterParry',
  'echoSight',
  'doubleJump',
  'chargedBlade',
  'advancedLantern',
  'seasonBurst',
] as const;

export const ALL_BOSS_IDS: readonly BossId[] = [
  'frost_warden',
  'rootbound_beast',
  'crystal_sentinel_prime',
  'forge_warden',
  'pale_keeper',
] as const;

export interface CampaignSaveV2 {
  version: 2;
  profileId: string;
  /** True during Judge Chapter Preview (`U`) — never persisted to story save! */
  isJudgePreview: boolean;
  currentRoomId: string;
  currentSpawnId: string;
  checkpoint: CampaignCheckpoint;
  visitedRooms: string[];
  unlockedChapters: string[];
  completedChapters: string[];
  unlockedAbilities: AbilityId[];
  seasonMode: SeasonMode;
  flags: Record<string, boolean>;
  defeatedBosses: BossId[];
  openedDoors: string[];
  /** Globally unique pickup IDs collected once and never duplicated. */
  collectedPickups: string[];
  seenCutscenes: string[];
  quests: Record<string, QuestRecord>;
  /** Ember Crowns currency wallet. */
  crowns: number;
  warmth: number;
  maxWarmth: number;
  heartFragments: number;
  energy: number;
  maxEnergy: number;
  bellFragments: number;
  bladeLevel: 0 | 1 | 2 | 3;
  /** Item stack counts keyed by ItemId (consumables, maps, relics, keys, etc.). */
  inventory: Record<string, number>;
  /** Permanent story keys — never sellable, droppable, or lost on death. */
  keys: KeyItemId[];
  echoRelics: string[];
  mapFragments: string[];
  ownedSeeds: EmberSeedId[];
  equippedSeeds: EmberSeedId[];
  seedSlots: number;
  /** Migrated v1 personal bests per chapter id. */
  bestScores: Record<string, BestScoreEntry>;
  playtimeMs: number;
  deaths: number;
  settings: CampaignSettings;
}

export function defaultSettings(): CampaignSettings {
  return {
    assistMode: false,
    reducedMotion: false,
    muted: false,
    textSpeed: 'normal',
    damageNumbers: true,
    highContrastCues: false,
  };
}

export function createDefaultCampaignState(
  overrides: Partial<CampaignSaveV2> = {},
): CampaignSaveV2 {
  const base: CampaignSaveV2 = {
    version: 2,
    profileId: 'story-main',
    isJudgePreview: false,
    currentRoomId: '1-1',
    currentSpawnId: 'start',
    checkpoint: { roomId: '1-1', spawnId: 'start' },
    visitedRooms: ['1-1'],
    unlockedChapters: ['1-1'],
    completedChapters: [],
    unlockedAbilities: [],
    seasonMode: 'kindle',
    flags: {},
    defeatedBosses: [],
    openedDoors: [],
    collectedPickups: [],
    seenCutscenes: [],
    quests: {},
    crowns: 0,
    warmth: WARMTH_BASE,
    maxWarmth: WARMTH_BASE,
    heartFragments: 0,
    energy: 50,
    maxEnergy: ENERGY_BASE,
    bellFragments: 0,
    bladeLevel: 0,
    inventory: {
      warmth_vial: 1,
    },
    keys: [],
    echoRelics: [],
    mapFragments: [],
    ownedSeeds: [],
    equippedSeeds: [],
    seedSlots: SEED_SLOTS_BASE,
    bestScores: {},
    playtimeMs: 0,
    deaths: 0,
    settings: defaultSettings(),
  };
  return sanitizeCampaignState({ ...base, ...overrides });
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function uniqueStrings(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of arr) {
    if (typeof v === 'string' && v.length > 0 && !seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

/**
 * Validates and clamps any untrusted/deserialized CampaignSaveV2 object so
 * corrupt or partial JSON never produces invalid numbers, duplicate IDs,
 * over-capped equipment slots, or missing invariants.
 */
export function sanitizeCampaignState(raw: Partial<CampaignSaveV2> | null | undefined): CampaignSaveV2 {
  const src = raw && typeof raw === 'object' ? raw : {};

  const heartFragments = clampInt(src.heartFragments, 0, HEART_FRAGMENTS_MAX, 0);
  const derivedMaxWarmth = Math.min(
    WARMTH_MAX,
    WARMTH_BASE + Math.floor(heartFragments / HEART_FRAGMENTS_PER_UPGRADE),
  );
  const maxWarmth = clampInt(
    Math.max(typeof src.maxWarmth === 'number' ? src.maxWarmth : derivedMaxWarmth, derivedMaxWarmth),
    WARMTH_BASE,
    WARMTH_MAX,
    derivedMaxWarmth,
  );
  const warmth = clampInt(src.warmth, 0, maxWarmth + 1, maxWarmth);

  const bellFragments = clampInt(src.bellFragments, 0, BELL_FRAGMENTS_MAX, 0);
  const derivedMaxEnergy = Math.min(
    ENERGY_MAX,
    ENERGY_BASE + Math.floor(bellFragments / BELL_FRAGMENTS_PER_UPGRADE) * ENERGY_STEP,
  );
  const maxEnergy = clampInt(
    Math.max(typeof src.maxEnergy === 'number' ? src.maxEnergy : derivedMaxEnergy, derivedMaxEnergy),
    ENERGY_BASE,
    ENERGY_MAX,
    derivedMaxEnergy,
  );
  const energy = clampInt(src.energy, 0, maxEnergy, Math.min(50, maxEnergy));

  const bladeLevel = clampInt(src.bladeLevel, 0, 3, 0) as 0 | 1 | 2 | 3;
  const seedSlots = clampInt(src.seedSlots, SEED_SLOTS_BASE, SEED_SLOTS_MAX, SEED_SLOTS_BASE);
  const crowns = clampInt(src.crowns, 0, 999_999, 0);

  const currentRoomId =
    typeof src.currentRoomId === 'string' && src.currentRoomId.length > 0
      ? src.currentRoomId
      : '1-1';
  const currentSpawnId =
    typeof src.currentSpawnId === 'string' && src.currentSpawnId.length > 0
      ? src.currentSpawnId
      : 'start';

  const visitedRooms = uniqueStrings(['1-1', currentRoomId, ...(Array.isArray(src.visitedRooms) ? src.visitedRooms : [])]);
  const unlockedChapters = uniqueStrings(['1-1', ...(Array.isArray(src.unlockedChapters) ? src.unlockedChapters : [])]);
  const completedChapters = uniqueStrings(src.completedChapters);

  const unlockedAbilities = uniqueStrings(src.unlockedAbilities).filter((a): a is AbilityId =>
    (ALL_ABILITY_IDS as readonly string[]).includes(a),
  );
  const defeatedBosses = uniqueStrings(src.defeatedBosses).filter((b): b is BossId =>
    (ALL_BOSS_IDS as readonly string[]).includes(b),
  );

  // Sync inventory map safely
  const inventory: Record<string, number> = {};
  if (src.inventory && typeof src.inventory === 'object') {
    for (const [k, v] of Object.entries(src.inventory)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        inventory[k] = Math.floor(v);
      }
    }
  }

  // Merge permanent keys from both `keys` array and `inventory`
  const keySet = new Set<KeyItemId>();
  for (const k of uniqueStrings(src.keys)) {
    if (isPermanentKey(k)) keySet.add(k);
  }
  for (const k of PERMANENT_KEY_IDS) {
    if ((inventory[k] ?? 0) > 0) keySet.add(k);
  }
  const keys = [...keySet];
  for (const k of keys) {
    inventory[k] = 1;
  }

  // Merge owned Ember Seeds from both `ownedSeeds` and `inventory`
  const ownedSeedSet = new Set<EmberSeedId>();
  for (const s of uniqueStrings(src.ownedSeeds)) {
    if (isEmberSeed(s)) ownedSeedSet.add(s);
  }
  for (const s of EMBER_SEED_IDS) {
    if ((inventory[s] ?? 0) > 0) ownedSeedSet.add(s);
  }
  const ownedSeeds = [...ownedSeedSet];
  for (const s of ownedSeeds) {
    inventory[s] = 1;
  }

  // Equipped seeds must be owned and within seedSlots cap
  const equippedSeeds = uniqueStrings(src.equippedSeeds)
    .filter((s): s is EmberSeedId => isEmberSeed(s) && ownedSeedSet.has(s))
    .slice(0, seedSlots);

  const flags: Record<string, boolean> = {};
  if (src.flags && typeof src.flags === 'object') {
    for (const [k, v] of Object.entries(src.flags)) {
      if (typeof v === 'boolean') flags[k] = v;
    }
  }

  const quests: Record<string, QuestRecord> = {};
  if (src.quests && typeof src.quests === 'object') {
    for (const [k, q] of Object.entries(src.quests)) {
      if (q && typeof q === 'object') {
        const status: QuestStatus =
          q.status === 'active' || q.status === 'completed' || q.status === 'locked'
            ? q.status
            : 'locked';
        const goal = clampInt(q.goal, 1, 999, 1);
        const progress = clampInt(q.progress, 0, goal, 0);
        quests[k] = {
          status,
          progress,
          goal,
          ...(typeof q.stage === 'string' ? { stage: q.stage } : {}),
        };
      }
    }
  }

  const bestScores: Record<string, BestScoreEntry> = {};
  if (src.bestScores && typeof src.bestScores === 'object') {
    for (const [lvl, entry] of Object.entries(src.bestScores)) {
      if (entry && typeof entry === 'object') {
        bestScores[lvl] = {
          coins: clampInt(entry.coins, 0, 999_999, 0),
          score: clampInt(entry.score, 0, 99_999_999, 0),
        };
      }
    }
  }

  const cpRaw = src.checkpoint;
  const checkpoint: CampaignCheckpoint =
    cpRaw && typeof cpRaw === 'object' && typeof cpRaw.roomId === 'string'
      ? {
          roomId: cpRaw.roomId || currentRoomId,
          spawnId: typeof cpRaw.spawnId === 'string' && cpRaw.spawnId ? cpRaw.spawnId : 'start',
          ...(typeof cpRaw.x === 'number' && Number.isFinite(cpRaw.x) ? { x: cpRaw.x } : {}),
          ...(typeof cpRaw.y === 'number' && Number.isFinite(cpRaw.y) ? { y: cpRaw.y } : {}),
        }
      : { roomId: currentRoomId, spawnId: currentSpawnId };

  const rawSettings: Partial<CampaignSettings> =
    src.settings && typeof src.settings === 'object' ? src.settings : {};
  const defaults = defaultSettings();
  const settings: CampaignSettings = {
    assistMode: typeof rawSettings.assistMode === 'boolean' ? rawSettings.assistMode : defaults.assistMode,
    reducedMotion:
      typeof rawSettings.reducedMotion === 'boolean' ? rawSettings.reducedMotion : defaults.reducedMotion,
    muted: typeof rawSettings.muted === 'boolean' ? rawSettings.muted : defaults.muted,
    textSpeed:
      rawSettings.textSpeed === 'normal' ||
      rawSettings.textSpeed === 'fast' ||
      rawSettings.textSpeed === 'instant'
        ? rawSettings.textSpeed
        : defaults.textSpeed,
    damageNumbers:
      typeof rawSettings.damageNumbers === 'boolean' ? rawSettings.damageNumbers : defaults.damageNumbers,
    highContrastCues:
      typeof rawSettings.highContrastCues === 'boolean'
        ? rawSettings.highContrastCues
        : defaults.highContrastCues,
  };

  return {
    version: 2,
    profileId: typeof src.profileId === 'string' && src.profileId ? src.profileId : 'story-main',
    isJudgePreview: Boolean(src.isJudgePreview),
    currentRoomId,
    currentSpawnId,
    checkpoint,
    visitedRooms,
    unlockedChapters,
    completedChapters,
    unlockedAbilities,
    seasonMode: src.seasonMode === 'preserve' ? 'preserve' : 'kindle',
    flags,
    defeatedBosses,
    openedDoors: uniqueStrings(src.openedDoors),
    collectedPickups: uniqueStrings(src.collectedPickups),
    seenCutscenes: uniqueStrings(src.seenCutscenes),
    quests,
    crowns,
    warmth,
    maxWarmth,
    heartFragments,
    energy,
    maxEnergy,
    bellFragments,
    bladeLevel,
    inventory,
    keys,
    echoRelics: uniqueStrings(src.echoRelics),
    mapFragments: uniqueStrings(src.mapFragments),
    ownedSeeds,
    equippedSeeds,
    seedSlots,
    bestScores,
    playtimeMs: clampInt(src.playtimeMs, 0, Number.MAX_SAFE_INTEGER, 0),
    deaths: clampInt(src.deaths, 0, 999_999, 0),
    settings,
  };
}

/**
 * Builds an isolated Judge Preview profile for launching directly into chapter
 * `1-1`..`1-5` via the `U` Level Select shortcut without mutating or persisting
 * over the player's normal story campaign save.
 */
export function buildJudgePreviewState(chapterId: string): CampaignSaveV2 {
  const base = createDefaultCampaignState({
    profileId: `judge-preview-${chapterId}`,
    isJudgePreview: true,
    currentRoomId: chapterId,
    currentSpawnId: 'start',
    checkpoint: { roomId: chapterId, spawnId: 'start' },
    unlockedChapters: ['1-1', '1-2', '1-3', '1-4', '1-5'],
    crowns: 120,
    inventory: { warmth_vial: 2, ember_tonic: 1 },
  });

  if (chapterId === '1-1') {
    return base;
  }

  // Entering Whisperwood (1-2): has Frostfall prerequisites
  base.unlockedAbilities.push('dashCore', 'emberBolt');
  base.keys.push('frost_sigil');
  base.inventory.frost_sigil = 1;
  base.flags['prologue_done'] = true;
  base.flags['hearth_restored'] = true;
  base.visitedRooms.push('1-1', 'ff-tower');
  base.seedSlots = 3;
  if (chapterId === '1-2') return sanitizeCampaignState(base);

  // Entering Crystal Depths (1-3): has Whisperwood prerequisites
  base.unlockedAbilities.push('wallJump');
  base.keys.push('root_sigil');
  base.inventory.root_sigil = 1;
  base.flags['roots_rescued'] = true;
  base.visitedRooms.push('1-2', 'ww-canopy', 'ww-roots');
  base.bladeLevel = 1;
  if (chapterId === '1-3') return sanitizeCampaignState(base);

  // Entering Ember Forge (1-4): has Crystal Depths prerequisites
  base.unlockedAbilities.push('echoSight', 'doubleJump', 'chargedBlade');
  base.keys.push('crystal_memory_shard');
  base.inventory.crystal_memory_shard = 1;
  base.flags['crystal_memory_decoded'] = true;
  base.visitedRooms.push('1-3', 'cd-archive', 'cd-vault');
  base.seedSlots = 4;
  base.bladeLevel = 2;
  if (chapterId === '1-4') return sanitizeCampaignState(base);

  // Entering Sky Citadel (1-5): has Ember Forge prerequisites
  base.unlockedAbilities.push('advancedLantern', 'seasonBurst');
  base.keys.push('forge_key');
  base.inventory.forge_key = 1;
  base.flags['forge_conduits_repaired'] = true;
  base.visitedRooms.push('1-4', 'ef-workshop', 'ef-conduits');
  base.bladeLevel = 2;
  base.maxWarmth = 7;
  base.warmth = 7;
  base.maxEnergy = 120;
  base.energy = 100;
  return sanitizeCampaignState(base);
}

export function computeSeedBonuses(state: Pick<CampaignSaveV2, 'equippedSeeds'>): SeedBonuses {
  const eq = new Set(state.equippedSeeds);
  return {
    bonusWarmth: eq.has('warm_thread') ? 1 : 0,
    recoveryMultiplier: eq.has('quick_wick') ? 0.85 : 1.0,
    parryWindowBonusMs: eq.has('winter_guard') ? 30 : 0,
    hurtImmunityBonusMs: eq.has('winter_guard') ? 150 : 0,
    energyPerHitBonus: eq.has('deep_lens') ? 2 : 0,
    wallGripBonus: eq.has('root_grip'),
    coinMagnetRadius: eq.has('coin_magnet') ? 140 : 0,
  };
}

export function getBladeMultiplierForLevel(level: number): number {
  const idx = Math.max(0, Math.min(3, Math.floor(level))) as 0 | 1 | 2 | 3;
  return BLADE_DAMAGE_MULTIPLIERS[idx];
}

/**
 * Stateful facade over CampaignSaveV2 with isolated judge preview swapping.
 * Systems and UI panels read/mutate through this manager and persist via SaveV2.
 */
export class CampaignStateManager {
  private _state: CampaignSaveV2;
  private _stashedStoryState: CampaignSaveV2 | null = null;

  constructor(initial?: Partial<CampaignSaveV2>) {
    this._state = createDefaultCampaignState(initial);
  }

  get state(): CampaignSaveV2 {
    return this._state;
  }

  get isJudgePreview(): boolean {
    return this._state.isJudgePreview;
  }

  load(next: CampaignSaveV2): void {
    this._stashedStoryState = null;
    this._state = sanitizeCampaignState(next);
  }

  reset(overrides?: Partial<CampaignSaveV2>): CampaignSaveV2 {
    this._stashedStoryState = null;
    this._state = createDefaultCampaignState(overrides);
    return this._state;
  }

  snapshot(): CampaignSaveV2 {
    return JSON.parse(JSON.stringify(this._state)) as CampaignSaveV2;
  }

  /**
   * Switches into an isolated judge preview profile for `chapterId`.
   * The real story state is preserved in memory and restored on `exitJudgePreview()`.
   */
  enterJudgePreview(chapterId: string): CampaignSaveV2 {
    if (!this._state.isJudgePreview) {
      this._stashedStoryState = this.snapshot();
    }
    this._state = buildJudgePreviewState(chapterId);
    return this._state;
  }

  exitJudgePreview(): CampaignSaveV2 {
    if (this._stashedStoryState) {
      this._state = sanitizeCampaignState(this._stashedStoryState);
      this._stashedStoryState = null;
    } else if (this._state.isJudgePreview) {
      this._state = createDefaultCampaignState();
    }
    return this._state;
  }

  setCurrentRoom(roomId: string, spawnId = 'start'): void {
    this._state.currentRoomId = roomId;
    this._state.currentSpawnId = spawnId;
    if (!this._state.visitedRooms.includes(roomId)) {
      this._state.visitedRooms.push(roomId);
    }
  }

  setCheckpoint(roomId: string, spawnId = 'hearth', x?: number, y?: number): void {
    this._state.checkpoint = {
      roomId,
      spawnId,
      ...(typeof x === 'number' ? { x } : {}),
      ...(typeof y === 'number' ? { y } : {}),
    };
    const bonuses = computeSeedBonuses(this._state);
    this._state.warmth = this._state.maxWarmth + bonuses.bonusWarmth;
    this._state.energy = Math.max(this._state.energy, Math.floor(this._state.maxEnergy * 0.5));
  }

  unlockChapter(chapterId: string): void {
    if (!this._state.unlockedChapters.includes(chapterId)) {
      this._state.unlockedChapters.push(chapterId);
    }
  }

  markChapterCompleted(chapterId: string): void {
    this.unlockChapter(chapterId);
    if (!this._state.completedChapters.includes(chapterId)) {
      this._state.completedChapters.push(chapterId);
    }
  }

  unlockAbility(ability: AbilityId): boolean {
    if (this._state.unlockedAbilities.includes(ability)) return false;
    this._state.unlockedAbilities.push(ability);
    return true;
  }

  hasAbility(ability: AbilityId): boolean {
    return this._state.unlockedAbilities.includes(ability);
  }

  setSeasonMode(mode: SeasonMode): void {
    this._state.seasonMode = mode;
  }

  setFlag(flag: string, value = true): void {
    this._state.flags[flag] = value;
  }

  getFlag(flag: string): boolean {
    return Boolean(this._state.flags[flag]);
  }

  markBossDefeated(bossId: BossId): boolean {
    if (this._state.defeatedBosses.includes(bossId)) return false;
    this._state.defeatedBosses.push(bossId);
    // Expand Ember Seed equip slots cleanly at 1st and 3rd boss milestones (2 -> 3 -> 4)
    if (this._state.defeatedBosses.length >= 1 && this._state.seedSlots < 3) {
      this._state.seedSlots = 3;
    }
    if (this._state.defeatedBosses.length >= 3 && this._state.seedSlots < 4) {
      this._state.seedSlots = 4;
    }
    return true;
  }

  isBossDefeated(bossId: BossId): boolean {
    return this._state.defeatedBosses.includes(bossId);
  }

  markDoorOpened(doorId: string): boolean {
    if (this._state.openedDoors.includes(doorId)) return false;
    this._state.openedDoors.push(doorId);
    return true;
  }

  isDoorOpened(doorId: string): boolean {
    return this._state.openedDoors.includes(doorId);
  }

  /**
   * One-time pickup persistence guard. Returns true the first time a pickupId
   * is collected, and false on any subsequent attempt.
   */
  collectPickup(pickupId: string): boolean {
    if (!pickupId) return false;
    if (this._state.collectedPickups.includes(pickupId)) return false;
    this._state.collectedPickups.push(pickupId);
    return true;
  }

  hasCollectedPickup(pickupId: string): boolean {
    return this._state.collectedPickups.includes(pickupId);
  }

  markCutsceneSeen(cutsceneId: string): boolean {
    if (this._state.seenCutscenes.includes(cutsceneId)) return false;
    this._state.seenCutscenes.push(cutsceneId);
    return true;
  }

  hasSeenCutscene(cutsceneId: string): boolean {
    return this._state.seenCutscenes.includes(cutsceneId);
  }

  addCrowns(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return this._state.crowns;
    this._state.crowns = Math.min(999_999, this._state.crowns + Math.floor(amount));
    return this._state.crowns;
  }

  spendCrowns(amount: number): boolean {
    const cost = Math.floor(amount);
    if (!Number.isFinite(cost) || cost < 0 || this._state.crowns < cost) return false;
    this._state.crowns -= cost;
    return true;
  }

  addHeartFragment(pickupId?: string): { collected: boolean; upgraded: boolean; maxWarmth: number } {
    if (pickupId && !this.collectPickup(pickupId)) {
      return { collected: false, upgraded: false, maxWarmth: this._state.maxWarmth };
    }
    if (this._state.heartFragments >= HEART_FRAGMENTS_MAX) {
      return { collected: true, upgraded: false, maxWarmth: this._state.maxWarmth };
    }
    this._state.heartFragments += 1;
    const prevMax = this._state.maxWarmth;
    const nextMax = Math.min(
      WARMTH_MAX,
      WARMTH_BASE + Math.floor(this._state.heartFragments / HEART_FRAGMENTS_PER_UPGRADE),
    );
    const upgraded = nextMax > prevMax;
    if (upgraded) {
      this._state.maxWarmth = nextMax;
      this._state.warmth = Math.min(this._state.maxWarmth, this._state.warmth + 1);
    }
    return { collected: true, upgraded, maxWarmth: this._state.maxWarmth };
  }

  addBellFragment(pickupId?: string): { collected: boolean; upgraded: boolean; maxEnergy: number } {
    if (pickupId && !this.collectPickup(pickupId)) {
      return { collected: false, upgraded: false, maxEnergy: this._state.maxEnergy };
    }
    if (this._state.bellFragments >= BELL_FRAGMENTS_MAX) {
      return { collected: true, upgraded: false, maxEnergy: this._state.maxEnergy };
    }
    this._state.bellFragments += 1;
    const prevMax = this._state.maxEnergy;
    const nextMax = Math.min(
      ENERGY_MAX,
      ENERGY_BASE + Math.floor(this._state.bellFragments / BELL_FRAGMENTS_PER_UPGRADE) * ENERGY_STEP,
    );
    const upgraded = nextMax > prevMax;
    if (upgraded) {
      this._state.maxEnergy = nextMax;
      this._state.energy = Math.min(this._state.maxEnergy, this._state.energy + ENERGY_STEP);
    }
    return { collected: true, upgraded, maxEnergy: this._state.maxEnergy };
  }

  expandSeedSlots(amount = 1): number {
    this._state.seedSlots = Math.min(SEED_SLOTS_MAX, this._state.seedSlots + Math.max(0, Math.floor(amount)));
    return this._state.seedSlots;
  }

  grantKey(keyId: KeyItemId): boolean {
    const added = !this._state.keys.includes(keyId);
    if (added) this._state.keys.push(keyId);
    this._state.inventory[keyId] = 1;
    return added;
  }

  hasKey(keyId: KeyItemId): boolean {
    return this._state.keys.includes(keyId);
  }

  grantRelic(relicId: string, pickupId?: string): boolean {
    if (pickupId && !this.collectPickup(pickupId)) return false;
    if (this._state.echoRelics.includes(relicId)) return false;
    this._state.echoRelics.push(relicId);
    this._state.inventory[relicId] = 1;
    return true;
  }

  hasRelic(relicId: string): boolean {
    return this._state.echoRelics.includes(relicId);
  }

  grantMapFragment(mapId: string): boolean {
    if (this._state.mapFragments.includes(mapId)) return false;
    this._state.mapFragments.push(mapId);
    this._state.inventory[mapId] = 1;
    return true;
  }

  hasMapFragment(mapId: string): boolean {
    return this._state.mapFragments.includes(mapId);
  }

  setQuestState(questId: string, record: QuestRecord): void {
    this._state.quests[questId] = {
      status: record.status,
      progress: Math.max(0, Math.min(record.goal, Math.floor(record.progress))),
      goal: Math.max(1, Math.floor(record.goal)),
      ...(record.stage ? { stage: record.stage } : {}),
    };
  }

  getQuestState(questId: string): QuestRecord | undefined {
    return this._state.quests[questId];
  }

  getBladeMultiplier(): number {
    return getBladeMultiplierForLevel(this._state.bladeLevel);
  }

  getSeedBonuses(): SeedBonuses {
    return computeSeedBonuses(this._state);
  }

  /**
   * Handles Kio falling in combat: preserves ALL Ember Crowns, permanent keys,
   * abilities, collected pickups, quests, and opened doors. Restores Warmth at
   * the active Checkpoint Hearth.
   */
  onPlayerDeath(): CampaignCheckpoint {
    this._state.deaths += 1;
    const bonuses = computeSeedBonuses(this._state);
    this._state.warmth = this._state.maxWarmth + bonuses.bonusWarmth;
    this._state.energy = Math.max(this._state.energy, Math.floor(this._state.maxEnergy * 0.5));
    this._state.currentRoomId = this._state.checkpoint.roomId;
    this._state.currentSpawnId = this._state.checkpoint.spawnId;
    return { ...this._state.checkpoint };
  }
}

export const campaignState = new CampaignStateManager();
