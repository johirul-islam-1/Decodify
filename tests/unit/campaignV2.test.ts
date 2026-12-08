import { describe, expect, it } from 'vitest';
import { accessibleRealmIds, toggleJudgeMode } from '@/campaign/releaseRules';
import {
  CampaignStateManager,
  ENERGY_BASE,
  ENERGY_MAX,
  SEED_SLOTS_BASE,
  SEED_SLOTS_MAX,
  WARMTH_BASE,
  WARMTH_MAX,
  computeSeedBonuses,
  createDefaultCampaignState,
  getBladeMultiplierForLevel,
  sanitizeCampaignState,
} from '@/campaign/CampaignState';
import {
  SAVE_V1_KEY,
  SAVE_V2_BACKUP_KEY,
  SAVE_V2_KEY,
  SaveV2Manager,
} from '@/campaign/SaveV2';
import { checkGateRequirement, validateWorldGraph } from '@/campaign/graph';
import { WORLD_ROOMS, type RoomNode } from '@/campaign/rooms';
import {
  addItem,
  dropItem,
  equipSeed,
  getInventoryCount,
  removeItem,
  sellItem,
  unequipSeed,
  useConsumable,
} from '@/items/InventoryRules';
import {
  BLADE_UPGRADE_PRICES,
  EMBER_SEED_IDS,
  ITEM_CATALOG,
  MAP_ITEM_IDS,
  PERMANENT_KEY_IDS,
} from '@/items/ItemCatalog';
import { getMerchantOffers, purchaseItem } from '@/items/ShopRules';
import { RoomTransitionController } from '@/systems/RoomTransitions';
import {
  SeasonResonanceController,
  canSafelyMaterialize,
  doesModeCounterEnemy,
  evaluateMechanismState,
} from '@/systems/SeasonResonance';
import type { StorageLike } from '@/systems/SaveManager';

function memoryStorage(): StorageLike & { dump: () => Map<string, string> } {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    dump: () => data,
  };
}

describe('SaveV2 persistence & V1 migration', () => {
  it('auto-migrates decodify.save.v1 into decodify.save.v2 without fabricating V2 progress or deleting v1', () => {
    const storage = memoryStorage();
    const v1Blob = JSON.stringify({
      version: 1,
      unlocked: ['1-1', '1-2', '1-3'],
      best: { '1-1': { coins: 24, score: 1400 } },
    });
    storage.setItem(SAVE_V1_KEY, v1Blob);

    const mgr = new SaveV2Manager(storage);
    const loaded = mgr.loadWithMetadata();

    expect(loaded.source).toBe('v1_migrated');
    expect(loaded.state.version).toBe(2);
    // Legacy unlock flags may have been permanently written by the old U shortcut.
    expect(loaded.state.unlockedChapters).toEqual(['1-1']);
    expect(loaded.state.bestScores['1-1']).toEqual({ coins: 24, score: 1400 });
    // Does not invent boss defeats, keys, or abilities
    expect(loaded.state.defeatedBosses).toEqual([]);
    expect(loaded.state.keys).toEqual([]);
    expect(loaded.state.unlockedAbilities).toEqual([]);
    // Preserves v1 untouched for SaveManager.ts backwards compatibility
    expect(storage.getItem(SAVE_V1_KEY)).toBe(v1Blob);
    // Persisted under v2 key
    expect(storage.getItem(SAVE_V2_KEY)).not.toBeNull();
  });

  it('survives malformed JSON and recovers from backup snapshot when available', () => {
    const storage = memoryStorage();
    const mgr = new SaveV2Manager(storage);

    // Save two valid snapshots so backup holds the first
    const first = createDefaultCampaignState({ crowns: 75, currentRoomId: 'ff-tower' });
    expect(mgr.save(first)).toBe(true);
    const second = createDefaultCampaignState({ crowns: 120, currentRoomId: '1-2' });
    expect(mgr.save(second)).toBe(true);
    expect(storage.getItem(SAVE_V2_BACKUP_KEY)).not.toBeNull();

    // Corrupt primary save
    storage.setItem(SAVE_V2_KEY, '{corrupt json!!!');
    const recovered = mgr.loadWithMetadata();
    expect(recovered.source).toBe('backup');
    expect(recovered.recoveredFromCorruption).toBe(true);
    expect(recovered.state.crowns).toBe(75);
    expect(recovered.state.currentRoomId).toBe('ff-tower');

    // Corrupt BOTH primary and backup -> falls back cleanly to defaults
    storage.setItem(SAVE_V2_BACKUP_KEY, 'not-json');
    const fallback = mgr.loadWithMetadata();
    expect(fallback.source).toBe('default');
    expect(fallback.recoveredFromCorruption).toBe(true);
    expect(fallback.state.currentRoomId).toBe('1-1');
    expect(fallback.state.maxWarmth).toBe(WARMTH_BASE);
  });

  it('clamps out-of-range values during sanitization and isolates Judge Preview from story save', () => {
    const dirty = sanitizeCampaignState({
      version: 2,
      crowns: -50,
      maxWarmth: 99,
      warmth: 999,
      maxEnergy: 999,
      energy: -10,
      bladeLevel: 9 as unknown as 3,
      seedSlots: 99,
      ownedSeeds: ['warm_thread'],
      equippedSeeds: ['warm_thread', 'coin_magnet'], // coin_magnet not owned!
    });

    expect(dirty.crowns).toBe(0);
    expect(dirty.maxWarmth).toBe(WARMTH_MAX);
    expect(dirty.maxEnergy).toBe(ENERGY_MAX);
    expect(dirty.energy).toBe(0);
    expect(dirty.bladeLevel).toBe(3);
    expect(dirty.seedSlots).toBe(SEED_SLOTS_MAX);
    expect(dirty.equippedSeeds).toEqual(['warm_thread']);

    // Judge preview isolation
    const storage = memoryStorage();
    const persistence = new SaveV2Manager(storage);
    const campaign = new CampaignStateManager({ crowns: 42, currentRoomId: '1-1' });
    expect(persistence.save(campaign.state)).toBe(true);

    const preview = campaign.enterJudgePreview('1-4');
    expect(preview.isJudgePreview).toBe(true);
    expect(preview.unlockedAbilities).toContain('echoSight');
    expect(preview.keys).toContain('crystal_memory_shard');
    // SaveV2 refuses to overwrite story save with a judge preview profile
    expect(persistence.save(preview)).toBe(false);

    // Exiting judge preview restores exact original story state
    const restored = campaign.exitJudgePreview();
    expect(restored.isJudgePreview).toBe(false);
    expect(restored.crowns).toBe(42);
    expect(restored.keys).toEqual([]);
    expect(persistence.load().crowns).toBe(42);
  });
});

describe('One-time pickups, progression caps & key permanence', () => {
  it('guards against duplicate pickup collection and upgrades Warmth (5..9) and Energy (100..160)', () => {
    const state = createDefaultCampaignState();

    // Duplicate pickup rejected
    const first = addItem(state, 'heart_fragment', 1, 'pickup_ff_heart_1');
    const dup = addItem(state, 'heart_fragment', 1, 'pickup_ff_heart_1');
    expect(first.ok).toBe(true);
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('already_collected');
    expect(state.heartFragments).toBe(1);

    // 3 Heart Fragments -> +1 maxWarmth (5 -> 6), up to max 9 (12 fragments)
    addItem(state, 'heart_fragment', 1, 'pickup_ff_heart_2');
    const third = addItem(state, 'heart_fragment', 1, 'pickup_ff_heart_3');
    expect(third.upgraded).toBe(true);
    expect(state.maxWarmth).toBe(6);

    addItem(state, 'heart_fragment', 9, 'pickup_remaining_hearts');
    expect(state.maxWarmth).toBe(WARMTH_MAX);
    expect(addItem(state, 'heart_fragment', 1, 'pickup_overflow_heart').ok).toBe(false);

    // 3 Bell Fragments -> +20 maxEnergy (100 -> 120), up to max 160 (9 fragments)
    expect(state.maxEnergy).toBe(ENERGY_BASE);
    addItem(state, 'bell_fragment', 3, 'pickup_bells_1');
    expect(state.maxEnergy).toBe(120);
    addItem(state, 'bell_fragment', 6, 'pickup_bells_2');
    expect(state.maxEnergy).toBe(ENERGY_MAX);
  });

  it('guarantees all 5 permanent keys can NEVER be sold, dropped, removed, or lost on death', () => {
    const mgr = new CampaignStateManager({ crowns: 185 });
    for (const key of PERMANENT_KEY_IDS) {
      expect(mgr.grantKey(key)).toBe(true);
      expect(mgr.hasKey(key)).toBe(true);

      const sellRes = sellItem(mgr.state, key);
      expect(sellRes.ok).toBe(false);
      expect(sellRes.reason).toBe('unsellable');

      const dropRes = dropItem(mgr.state, key);
      expect(dropRes.ok).toBe(false);
      expect(dropRes.reason).toBe('permanent_item');

      const rmRes = removeItem(mgr.state, key, 1);
      expect(rmRes.ok).toBe(false);
      expect(rmRes.reason).toBe('permanent_item');
    }

    // Death preserves crowns and ALL permanent keys
    mgr.state.warmth = 0;
    mgr.onPlayerDeath();
    expect(mgr.state.crowns).toBe(185);
    expect(mgr.state.keys).toEqual([...PERMANENT_KEY_IDS]);
    expect(mgr.state.warmth).toBe(mgr.state.maxWarmth);
  });
});

describe('Shop transactions, consumables & Ember Seed equipment slots', () => {
  it('enforces exact catalog prices, affordability, stack caps, and sequential blade upgrades', () => {
    expect(ITEM_CATALOG.warmth_vial.price).toBe(20);
    expect(ITEM_CATALOG.ember_tonic.price).toBe(30);
    for (const mapId of MAP_ITEM_IDS) {
      expect(ITEM_CATALOG[mapId].price).toBe(45);
    }
    expect(BLADE_UPGRADE_PRICES).toEqual([0, 100, 180, 260]);
    for (const seedId of EMBER_SEED_IDS) {
      expect(ITEM_CATALOG[seedId].price).toBeGreaterThanOrEqual(55);
      expect(ITEM_CATALOG[seedId].price).toBeLessThanOrEqual(90);
    }

    const state = createDefaultCampaignState({ crowns: 50, inventory: {} });

    // Rejects insufficient funds without mutating crowns
    const tooExpensive = purchaseItem(state, 'blade_upgrade_1', 'ivor');
    expect(tooExpensive.ok).toBe(false);
    expect(tooExpensive.reason).toBe('insufficient_funds');
    expect(state.crowns).toBe(50);

    // Buy Warmth Vial (20) + Ember Tonic (30) -> 0 Crowns left
    expect(purchaseItem(state, 'warmth_vial', 'aerin').ok).toBe(true);
    expect(purchaseItem(state, 'ember_tonic', 'aerin').ok).toBe(true);
    expect(state.crowns).toBe(0);
    expect(getInventoryCount(state, 'warmth_vial')).toBe(1);
    expect(getInventoryCount(state, 'ember_tonic')).toBe(1);

    // Rejects buying Blade II before Blade I even with plenty of Crowns
    state.crowns = 1000;
    const skipTier = purchaseItem(state, 'blade_upgrade_2', 'ivor');
    expect(skipTier.ok).toBe(false);
    expect(skipTier.reason).toBe('prerequisite_missing');

    // Sequential Blade I -> II -> III
    expect(purchaseItem(state, 'blade_upgrade_1', 'ivor').ok).toBe(true);
    expect(state.bladeLevel).toBe(1);
    expect(getBladeMultiplierForLevel(state.bladeLevel)).toBe(1.2);
    expect(purchaseItem(state, 'blade_upgrade_2', 'ivor').ok).toBe(true);
    expect(purchaseItem(state, 'blade_upgrade_3', 'ivor').ok).toBe(true);
    expect(state.bladeLevel).toBe(3);
    expect(getBladeMultiplierForLevel(state.bladeLevel)).toBe(1.6);
    expect(state.crowns).toBe(1000 - 100 - 180 - 260);

    // Rejects duplicate permanent purchases (Region Map & Blade & Ember Seed)
    expect(purchaseItem(state, 'map_frostfall', 'tavi').ok).toBe(true);
    const dupMap = purchaseItem(state, 'map_frostfall', 'tavi');
    expect(dupMap.ok).toBe(false);
    expect(dupMap.reason).toBe('already_owned');

    expect(purchaseItem(state, 'warm_thread', 'brann').ok).toBe(true);
    const dupSeed = purchaseItem(state, 'warm_thread', 'brann');
    expect(dupSeed.ok).toBe(false);
    expect(dupSeed.reason).toBe('already_owned');

    // Merchant offers reflect owned status cleanly
    const taviOffers = getMerchantOffers('tavi', state);
    expect(taviOffers.find((o) => o.item.id === 'map_frostfall')?.owned).toBe(true);
  });

  it('prevents wasting consumables at full stats and applies exact heal/energy values', () => {
    const state = createDefaultCampaignState({
      warmth: 5,
      maxWarmth: 5,
      energy: 100,
      maxEnergy: 100,
      inventory: { warmth_vial: 2, ember_tonic: 1 },
    });

    expect(useConsumable(state, 'warmth_vial').reason).toBe('already_full');
    expect(useConsumable(state, 'ember_tonic').reason).toBe('already_full');
    expect(getInventoryCount(state, 'warmth_vial')).toBe(2);

    state.warmth = 2;
    const healRes = useConsumable(state, 'warmth_vial');
    expect(healRes.ok).toBe(true);
    expect(healRes.healed).toBe(2);
    expect(state.warmth).toBe(4);
    expect(getInventoryCount(state, 'warmth_vial')).toBe(1);

    state.energy = 40;
    const tonicRes = useConsumable(state, 'ember_tonic');
    expect(tonicRes.ok).toBe(true);
    expect(tonicRes.energyRestored).toBe(30);
    expect(state.energy).toBe(70);
    expect(getInventoryCount(state, 'ember_tonic')).toBe(0);
  });

  it('enforces Ember Seed equip slot caps (2 -> 4) and computes passive bonuses', () => {
    const mgr = new CampaignStateManager({ crowns: 600 });
    expect(mgr.state.seedSlots).toBe(SEED_SLOTS_BASE); // 2

    // Cannot equip unowned seed
    expect(equipSeed(mgr.state, 'warm_thread').reason).toBe('not_owned');

    purchaseItem(mgr.state, 'warm_thread', 'brann');
    purchaseItem(mgr.state, 'deep_lens', 'brann');
    purchaseItem(mgr.state, 'coin_magnet', 'brann');
    purchaseItem(mgr.state, 'quick_wick', 'brann');

    expect(equipSeed(mgr.state, 'warm_thread').ok).toBe(true);
    expect(equipSeed(mgr.state, 'deep_lens').ok).toBe(true);
    // 3rd seed blocked at 2-slot base cap
    const blocked = equipSeed(mgr.state, 'coin_magnet');
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('slots_full');

    // Boss milestones expand seed slots 2 -> 3 -> 4
    mgr.markBossDefeated('frost_warden');
    expect(mgr.state.seedSlots).toBe(3);
    expect(equipSeed(mgr.state, 'coin_magnet').ok).toBe(true);

    mgr.markBossDefeated('rootbound_beast');
    mgr.markBossDefeated('crystal_sentinel_prime');
    expect(mgr.state.seedSlots).toBe(4);
    expect(equipSeed(mgr.state, 'quick_wick').ok).toBe(true);

    const bonuses = computeSeedBonuses(mgr.state);
    expect(bonuses.bonusWarmth).toBe(1);
    expect(bonuses.energyPerHitBonus).toBe(2);
    expect(bonuses.coinMagnetRadius).toBeGreaterThan(0);
    expect(bonuses.recoveryMultiplier).toBe(0.85);

    expect(unequipSeed(mgr.state, 'deep_lens').ok).toBe(true);
    expect(mgr.state.equippedSeeds).not.toContain('deep_lens');
  });
});

describe('Seasonal Resonance signature mechanic', () => {
  it('toggles between Kindle and Preserve with cooldown, charge regeneration, and enemy counters', () => {
    const res = new SeasonResonanceController('kindle');
    expect(res.mode).toBe('kindle');

    const t1 = res.toggle(1000, { emit: false });
    expect(t1.changed).toBe(true);
    expect(t1.mode).toBe('preserve');

    // Immediate toggle blocked by cooldown
    const tooSoon = res.toggle(1050, { emit: false });
    expect(tooSoon.changed).toBe(false);
    expect(tooSoon.reason).toBe('cooldown');

    // After cooldown, toggles back to Kindle
    const t2 = res.toggle(1400, { emit: false });
    expect(t2.changed).toBe(true);
    expect(t2.mode).toBe('kindle');

    // Charge regenerates cleanly
    const before = res.charge;
    res.update(1000);
    expect(res.charge).toBeGreaterThan(before);

    expect(doesModeCounterEnemy('kindle', 'root_mimic')).toBe(true);
    expect(doesModeCounterEnemy('preserve', 'ash_spark_drone')).toBe(true);
  });

  it('prevents freezing a water stream onto an overlapping player (safe occupancy check)', () => {
    const streamBox = { x: 100, y: 200, width: 96, height: 32 };
    const overlappingPlayer = { x: 120, y: 204, width: 24, height: 32 };
    const standingOnTopPlayer = { x: 120, y: 168, width: 24, height: 32 };
    const clearPlayer = { x: 40, y: 200, width: 24, height: 32 };

    // Inside stream -> blocked from solidifying so Kio is never trapped!
    expect(canSafelyMaterialize(overlappingPlayer, streamBox)).toBe(false);
    const blockedEffect = evaluateMechanismState(
      'stream_bridge',
      'preserve',
      overlappingPlayer,
      streamBox,
      false,
    );
    expect(blockedEffect.solid).toBe(false);
    expect(blockedEffect.blockedByOccupancy).toBe(true);

    // Standing on top edge or clear -> freezes solid safely
    expect(canSafelyMaterialize(standingOnTopPlayer, streamBox)).toBe(true);
    const frozenEffect = evaluateMechanismState(
      'stream_bridge',
      'preserve',
      clearPlayer,
      streamBox,
      false,
    );
    expect(frozenEffect.solid).toBe(true);
    expect(frozenEffect.blockedByOccupancy).toBe(false);

    // Kindle melts ice_barrier & reveals inscriptions; Preserve stabilizes molten_vent
    expect(evaluateMechanismState('ice_barrier', 'kindle').solid).toBe(false);
    expect(evaluateMechanismState('inscriptions', 'kindle').revealed).toBe(true);
    expect(evaluateMechanismState('molten_vent', 'kindle').hazardous).toBe(true);
    expect(evaluateMechanismState('molten_vent', 'preserve').hazardous).toBe(false);
  });
});

describe('Interconnected World Graph & RoomTransitions', () => {
  it('validates the full 15-room Elarune world graph with 0 errors and all milestones reachable', () => {
    const report = validateWorldGraph(WORLD_ROOMS, '1-1');

    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.valid).toBe(true);
    expect(report.reachableRooms).toHaveLength(WORLD_ROOMS.length);
    expect(report.unreachableMilestones).toEqual([]);
    expect(report.obtainedKeys).toEqual(expect.arrayContaining([...PERMANENT_KEY_IDS]));
    expect(report.obtainedAbilities).toEqual(
      expect.arrayContaining([
        'dashCore',
        'emberBolt',
        'wallJump',
        'echoSight',
        'doubleJump',
        'chargedBlade',
        'advancedLantern',
        'seasonBurst',
      ]),
    );
  });

  it('catches duplicate IDs, missing targets, one-way exits, and unreachable milestones', () => {
    const brokenGraph: RoomNode[] = [
      {
        id: '1-1',
        chapterId: '1-1',
        biome: 'frostfall',
        name: 'Start',
        subtitle: '',
        isMainChapter: true,
        isMilestone: true,
        mapPos: { x: 0, y: 0 },
        spawnIds: ['start'],
        exits: [
          {
            id: 'dup_exit',
            targetRoomId: 'missing-room',
            targetSpawnId: 'start',
          },
          {
            id: 'dup_exit',
            targetRoomId: 'locked-goal',
            targetSpawnId: 'bad_spawn',
            requires: { items: ['keeper_oath'] },
          },
        ],
      },
      {
        id: 'locked-goal',
        chapterId: '1-5',
        biome: 'citadel',
        name: 'Unreachable Goal',
        subtitle: '',
        isMainChapter: false,
        isMilestone: true,
        mapPos: { x: 50, y: 50 },
        spawnIds: ['start'],
        exits: [], // No reciprocal return exit
      },
    ];

    const report = validateWorldGraph(brokenGraph, '1-1');
    expect(report.valid).toBe(false);
    const codes = report.errors.map((e) => e.code);
    expect(codes).toContain('duplicate_exit_id');
    expect(codes).toContain('missing_target_room');
    expect(codes).toContain('missing_target_spawn');
    expect(codes).toContain('missing_reciprocal_exit');
    expect(codes).toContain('unreachable_milestone');
  });

  it('enforces gate requirements, transition lock, and arrival spawn grace in RoomTransitionController', () => {
    const storage = memoryStorage();
    const stateMgr = new CampaignStateManager();
    const persistence = new SaveV2Manager(storage);
    const transitions = new RoomTransitionController(stateMgr, persistence);

    // Gate check rejects Frostfall -> Whisperwood without frost_sigil
    const locked = transitions.beginTransition(
      {
        fromRoomId: '1-1',
        toRoomId: '1-2',
        targetSpawnId: 'from_frostfall',
        doorId: 'door_1-1_to_1-2',
        requires: { items: ['frost_sigil'] },
      },
      1000,
      { emit: false },
    );
    expect(locked.ok).toBe(false);
    expect(locked.reason).toBe('gate_locked');
    expect(checkGateRequirement(stateMgr.state, { items: ['frost_sigil'] }).missingItems).toEqual([
      'frost_sigil',
    ]);

    // Grant Frost Sigil -> transition succeeds & locks until completeTransition
    stateMgr.grantKey('frost_sigil');
    const started = transitions.beginTransition(
      {
        fromRoomId: '1-1',
        toRoomId: '1-2',
        targetSpawnId: 'from_frostfall',
        doorId: 'door_1-1_to_1-2',
        requires: { items: ['frost_sigil'] },
      },
      1000,
      { emit: false },
    );
    expect(started.ok).toBe(true);
    expect(transitions.isTransitioning).toBe(true);
    expect(stateMgr.state.currentRoomId).toBe('1-2');
    expect(stateMgr.isDoorOpened('door_1-1_to_1-2')).toBe(true);

    // Duplicate trigger rejected while transition is active
    const dup = transitions.beginTransition(
      { fromRoomId: '1-1', toRoomId: 'ff-tower', targetSpawnId: 'from_hub' },
      1050,
      { emit: false },
    );
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('locked_transition');

    // Completing transition arms spawn grace period so player cannot bounce right back
    transitions.completeTransition('1-2', 1200, { emit: false });
    expect(transitions.isTransitioning).toBe(false);
    const tooQuickReturn = transitions.beginTransition(
      { fromRoomId: '1-2', toRoomId: '1-1', targetSpawnId: 'from_whisperwood' },
      1300,
      { emit: false },
    );
    expect(tooQuickReturn.ok).toBe(false);
    expect(tooQuickReturn.reason).toBe('spawn_grace');

    // After spawn grace expires, return transition succeeds cleanly
    const validReturn = transitions.beginTransition(
      { fromRoomId: '1-2', toRoomId: '1-1', targetSpawnId: 'from_whisperwood' },
      2000,
      { emit: false },
    );
    expect(validReturn.ok).toBe(true);
    expect(stateMgr.state.currentRoomId).toBe('1-1');
  });
});

describe('Realm Select access and reversible judge toggle', () => {
  const ids = ['1-1', '1-2', '1-3', '1-4', '1-5'];
  it('starts locked, even when an old save contains all five unlock flags', () => {
    const storage = memoryStorage();
    const manager = new SaveV2Manager(storage);
    manager.save(createDefaultCampaignState({ unlockedChapters: ids, crowns: 42 }));
    const story = manager.load();
    expect(accessibleRealmIds(ids, story.completedChapters)).toEqual(['1-1']);
    expect(story.crowns).toBe(42);
  });
  it('toggles all levels without mutating storage and preserves earned story access', () => {
    const storage = memoryStorage();
    const manager = new SaveV2Manager(storage);
    manager.save(createDefaultCampaignState({ completedChapters: ['1-1'], unlockedChapters: ids, crowns: 75 }));
    const before = storage.getItem(SAVE_V2_KEY);
    const story = manager.load();
    const mode = toggleJudgeMode(false);
    expect(accessibleRealmIds(ids, story.completedChapters, mode)).toEqual(ids);
    expect(toggleJudgeMode(mode, true)).toBe(true);
    expect(accessibleRealmIds(ids, story.completedChapters, toggleJudgeMode(mode))).toEqual(['1-1', '1-2']);
    expect(storage.getItem(SAVE_V2_KEY)).toBe(before);
    expect(accessibleRealmIds(ids, manager.load().completedChapters)).toEqual(['1-1', '1-2']);
  });
  it('requires sequential completion and unlocks the next realm only', () => {
    expect(accessibleRealmIds(ids, ['1-4'])).toEqual(['1-1']);
    expect(accessibleRealmIds(ids, ['1-1', '1-2'])).toEqual(['1-1', '1-2', '1-3']);
    expect(accessibleRealmIds(ids, ids)).toEqual(ids);
  });
});
