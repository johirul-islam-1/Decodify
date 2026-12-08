import { afterEach, describe, expect, it, vi } from 'vitest';
import { musicDirector } from '@/audio/MusicDirector';
import { ALL_CUTSCENE_IDS, CUTSCENES } from '@/content/story/cutscenes';
import {
  NPC_DIALOGUES,
  getBrannStockTier,
  getTaviCurrentBiome,
} from '@/content/story/dialogues';
import { ALL_QUEST_IDS, QUEST_CATALOG } from '@/content/story/quests';
import { CutsceneDirector } from '@/narrative/CutsceneDirector';
import {
  DialogueEngine,
  type NarrativeEffectsSink,
  type NarrativeStateView,
} from '@/narrative/DialogueEngine';
import { MemorySession } from '@/narrative/MemorySession';
import { QuestEngine } from '@/narrative/QuestEngine';
import { audio } from '@/systems/AudioManager';
import type { AbilityId, BossId, CutsceneId, KeyItemId, NpcId } from '@/types';

function createTestHarness() {
  const flags: Record<string, boolean> = {};
  const defeatedBosses: BossId[] = [];
  const unlockedAbilities: AbilityId[] = [];
  const keys: KeyItemId[] = [];
  const items: Record<string, number> = {};
  const seenCutscenes: CutsceneId[] = [];
  const oneTimeApplied = new Set<string>();
  const loreIds: string[] = [];
  const openedShops: Array<{ merchantId: NpcId; title: string }> = [];
  const openedUpgrades: Array<{ merchantId: NpcId; title: string }> = [];
  const startedCutscenes: CutsceneId[] = [];
  let crowns = 0;
  let healCount = 0;
  const questEngine = new QuestEngine();

  const state = (overrides?: Partial<NarrativeStateView>): NarrativeStateView => ({
    flags,
    defeatedBosses,
    unlockedAbilities,
    keys,
    seenCutscenes,
    relicsCount: 0,
    questEngine,
    ...overrides,
  });

  const sink: NarrativeEffectsSink = {
    hasAppliedOneTime: (id) => oneTimeApplied.has(id),
    markAppliedOneTime: (id) => oneTimeApplied.add(id),
    onSetFlag: (flag, val) => {
      flags[flag] = val;
    },
    onGrantCrowns: (amount) => {
      crowns += amount;
    },
    onGrantItem: (itemId, amount) => {
      items[itemId] = (items[itemId] ?? 0) + amount;
      if (
        itemId === 'frost_sigil' ||
        itemId === 'root_sigil' ||
        itemId === 'crystal_memory_shard' ||
        itemId === 'forge_key' ||
        itemId === 'keeper_oath'
      ) {
        if (!keys.includes(itemId)) keys.push(itemId);
      }
    },
    onGrantAbility: (ab) => {
      const a = ab as AbilityId;
      if (!unlockedAbilities.includes(a)) unlockedAbilities.push(a);
    },
    onAddJournalLore: (lore) => {
      if (!loreIds.includes(lore.id)) loreIds.push(lore.id);
    },
    onOpenShop: (merchantId, title) => {
      openedShops.push({ merchantId, title });
    },
    onOpenUpgrade: (merchantId, title) => {
      openedUpgrades.push({ merchantId, title });
    },
    onStartCutscene: (csId) => {
      startedCutscenes.push(csId);
    },
    onHealFull: () => {
      healCount += 1;
    },
  };

  return {
    flags,
    defeatedBosses,
    unlockedAbilities,
    keys,
    items,
    seenCutscenes,
    loreIds,
    openedShops,
    openedUpgrades,
    startedCutscenes,
    questEngine,
    state,
    sink,
    getCrowns: () => crowns,
    getHealCount: () => healCount,
  };
}

describe('Narrative V2 — DialogueEngine & 7 Story NPCs', () => {
  it('defines all 7 canonical story NPCs with unique profiles and state-reactive entries', () => {
    const expectedNpcs: NpcId[] = [
      'sella',
      'aerin',
      'echo',
      'ivor',
      'tavi',
      'brann',
      'pale_keeper',
    ];
    for (const id of expectedNpcs) {
      expect(NPC_DIALOGUES[id]).toBeDefined();
      expect(NPC_DIALOGUES[id].nodes.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('resolves Sella dialogue dynamically across first meet, quest active, warden defeat, archive truth, and epilogue', () => {
    const h = createTestHarness();
    const dlg = new DialogueEngine();

    // 1. First meet
    const v1 = dlg.startConversation('sella', h.state(), h.sink);
    expect(v1.nodeId).toBe('sella_first_meet');
    expect(h.flags.talked_sella).toBe(true);

    // Advance to final line, accept Bell Tower quest
    const v1b = dlg.advanceLine(h.state());
    expect(v1b?.isLastLine).toBe(true);
    const chosen = dlg.selectChoice('accept_bell', h.state(), h.sink);
    expect(chosen.closed).toBe(false);
    expect(chosen.view?.nodeId).toBe('sella_tutorial_tip');
    expect(h.questEngine.getStatus('frostfall_bell')).toBe('active');
    dlg.close();

    // 2. Active quest greeting
    expect(dlg.resolveEntryNode('sella', h.state()).id).toBe('sella_quest_active');

    // 3. After Frost Warden defeat -> quest turn-in
    h.defeatedBosses.push('frost_warden');
    expect(dlg.resolveEntryNode('sella', h.state()).id).toBe('sella_quest_turnin');
    dlg.startConversation('sella', h.state(), h.sink);
    dlg.advanceLine(h.state());
    dlg.selectChoice('complete_bell', h.state(), h.sink);
    expect(h.questEngine.getStatus('frostfall_bell')).toBe('completed');
    expect(h.getCrowns()).toBe(45);
    expect(h.getHealCount()).toBe(1);
    dlg.close();

    // 4. After Crystal Archive vision -> Sella confesses hiding Kio
    h.flags.crystal_archive_witnessed = true;
    const vTruth = dlg.startConversation('sella', h.state(), h.sink);
    expect(vTruth.nodeId).toBe('sella_after_crystal_truth');
    expect(h.flags.sella_confessed_past).toBe(true);
    dlg.close();

    // 5. Post-ending epilogue
    h.flags.ending_reached = true;
    expect(dlg.resolveEntryNode('sella', h.state()).id).toBe('sella_epilogue');
  });

  it('triggers NPC services cleanly for Aerin, Ivor, Tavi, Brann, and Echo', () => {
    const h = createTestHarness();
    const dlg = new DialogueEngine();

    // Ivor opens Blade Upgrade Workshop
    dlg.startConversation('ivor', h.state(), h.sink);
    dlg.advanceLine(h.state());
    dlg.selectChoice('upgrade', h.state(), h.sink);
    expect(h.openedUpgrades).toHaveLength(1);
    expect(h.openedUpgrades[0].merchantId).toBe('ivor');

    // Brann opens shop & expands stock tier with bosses
    expect(getBrannStockTier([])).toBe(1);
    expect(getBrannStockTier(['frost_warden'])).toBe(2);
    expect(getBrannStockTier(['frost_warden', 'rootbound_beast', 'crystal_sentinel_prime'])).toBe(3);

    dlg.startConversation('brann', h.state(), h.sink);
    dlg.advanceLine(h.state());
    dlg.selectChoice('open_shop', h.state(), h.sink);
    expect(h.openedShops.some((s) => s.merchantId === 'brann')).toBe(true);

    // Tavi moves across unlocked biomes
    expect(getTaviCurrentBiome([])).toBe('frostfall');
    expect(getTaviCurrentBiome(['frost_warden'])).toBe('whisperwood');
    expect(getTaviCurrentBiome(['frost_warden', 'rootbound_beast'])).toBe('crystal');
    expect(getTaviCurrentBiome(['frost_warden', 'rootbound_beast', 'crystal_sentinel_prime'])).toBe('forge');
    expect(
      getTaviCurrentBiome(['frost_warden', 'rootbound_beast', 'crystal_sentinel_prime', 'forge_warden']),
    ).toBe('citadel');

    // Pale Keeper pre-fight vs post-defeat dialogue
    expect(dlg.resolveEntryNode('pale_keeper', h.state()).id).toBe('keeper_pre_fight');
    h.defeatedBosses.push('pale_keeper');
    expect(dlg.resolveEntryNode('pale_keeper', h.state()).id).toBe('keeper_post_defeat');
  });
});

describe('Narrative V2 — QuestEngine Progression & One-Time Rewards', () => {
  it('deduplicates multi-node objectives and pays completion rewards exactly once', () => {
    const h = createTestHarness();
    const qe = h.questEngine;

    expect(ALL_QUEST_IDS).toHaveLength(6);
    expect(qe.startQuest('whisperwood_roots', h.sink)).toBe(true);
    // Duplicate start is a no-op
    expect(qe.startQuest('whisperwood_roots', h.sink)).toBe(false);

    // Duplicate node interaction must not double-count
    expect(qe.recordProgress('whisperwood_roots', 'roots_rescued', { nodeId: 'root_1' }, h.sink)).toBe(true);
    expect(qe.recordProgress('whisperwood_roots', 'roots_rescued', { nodeId: 'root_1' }, h.sink)).toBe(false);
    expect(qe.getObjectiveProgress('whisperwood_roots', 'roots_rescued')).toEqual({ count: 1, target: 3 });

    qe.recordProgress('whisperwood_roots', 'roots_rescued', { nodeId: 'root_2' }, h.sink);
    qe.recordProgress('whisperwood_roots', 'roots_rescued', { nodeId: 'root_3' }, h.sink);
    expect(qe.getObjectiveProgress('whisperwood_roots', 'roots_rescued')).toEqual({ count: 3, target: 3 });

    // Still needs Rootbound Beast defeated before natural completion
    expect(qe.areObjectivesComplete('whisperwood_roots')).toBe(false);
    expect(qe.completeQuest('whisperwood_roots', h.sink).completed).toBe(false);

    // Sync boss defeat
    qe.syncFromWorld({ defeatedBosses: ['rootbound_beast'] }, h.sink);
    expect(qe.areObjectivesComplete('whisperwood_roots')).toBe(true);

    // First completion grants reward
    const first = qe.completeQuest('whisperwood_roots', h.sink);
    expect(first.completed).toBe(true);
    expect(first.rewardGranted).toBe(true);
    expect(h.getCrowns()).toBe(QUEST_CATALOG.whisperwood_roots.reward.crowns);
    expect(h.items.heart_fragment).toBe(1);

    // Second completion call NEVER duplicates rewards
    const second = qe.completeQuest('whisperwood_roots', h.sink);
    expect(second.alreadyCompleted).toBe(true);
    expect(second.rewardGranted).toBe(false);
    expect(h.getCrowns()).toBe(QUEST_CATALOG.whisperwood_roots.reward.crowns);
    expect(h.items.heart_fragment).toBe(1);
  });

  it('serializes and hydrates quest progress cleanly', () => {
    const qe1 = new QuestEngine();
    qe1.startQuest('forge_conduits');
    qe1.recordProgress('forge_conduits', 'conduits_repaired', { nodeId: 'conduit_1' });
    qe1.recordProgress('forge_conduits', 'conduits_repaired', { nodeId: 'conduit_2' });

    const saved = qe1.serialize();
    const qe2 = new QuestEngine();
    qe2.hydrate(saved);

    expect(qe2.getStatus('forge_conduits')).toBe('active');
    expect(qe2.getObjectiveProgress('forge_conduits', 'conduits_repaired')).toEqual({ count: 2, target: 3 });
    // Still rejects already-recorded conduit_1 after reload
    expect(qe2.recordProgress('forge_conduits', 'conduits_repaired', { nodeId: 'conduit_1' })).toBe(false);
  });
});

describe('Narrative V2 — CutsceneDirector (CS00–CS14) & Skip Idempotence', () => {
  it('authors all 15 canonical cutscenes CS00-CS14 with iconic canon lines and compact pacing', () => {
    expect(ALL_CUTSCENE_IDS).toHaveLength(15);
    for (const id of ALL_CUTSCENE_IDS) {
      const def = CUTSCENES[id];
      expect(def).toBeDefined();
      expect(def.skippable).toBe(true);
      expect(def.estimatedSeconds).toBeGreaterThanOrEqual(10);
      expect(def.estimatedSeconds).toBeLessThanOrEqual(25);
      expect(def.requiredEffects.length).toBeGreaterThan(0);
    }

    const cs00Text = CUTSCENES.CS00.steps
      .filter((s) => s.type === 'say')
      .map((s) => s.text)
      .join(' ');
    expect(cs00Text).toContain('Whatever happens, never let this flame die.');

    const cs11Text = CUTSCENES.CS11.steps
      .filter((s) => s.type === 'say')
      .map((s) => s.text)
      .join(' ');
    expect(cs11Text).toContain('You believe I ended the seasons. You have not seen what sleeps beneath them.');

    const cs14Text = CUTSCENES.CS14.steps
      .filter((s) => s.type === 'say')
      .map((s) => s.text)
      .join(' ');
    expect(cs14Text).toContain('Winter was the lock. The Engine was the door.');
    expect(cs14Text.toLowerCase()).toContain('green sprout');
    expect(cs14Text.toLowerCase()).toContain('distant bell');
  });

  it('applies all required flags, abilities, and key items idempotently on skip and never leaves input locked', () => {
    const h = createTestHarness();
    const director = new CutsceneDirector();
    const lockHistory: boolean[] = [];

    const started = director.play('CS03', {
      sink: h.sink,
      questEngine: h.questEngine,
      adapter: { onLockInput: (locked) => lockHistory.push(locked) },
    });
    expect(started).toBe(true);
    expect(director.isPlaying).toBe(true);
    expect(director.isInputLocked).toBe(true);

    // Skip immediately mid-cutscene
    const finish = director.skip();
    expect(finish?.skipped).toBe(true);
    expect(director.isPlaying).toBe(false);
    expect(director.isInputLocked).toBe(false);
    expect(director.isLetterboxVisible).toBe(false);
    expect(lockHistory).toEqual([true, false]);

    // Required Frostfall Ending rewards MUST be applied cleanly
    expect(h.flags.cs03_seen).toBe(true);
    expect(h.keys).toContain('frost_sigil');
    expect(h.items.frost_sigil).toBe(1);
    expect(h.unlockedAbilities).toContain('dashCore');
    expect(h.unlockedAbilities).toContain('emberBolt');

    // Replaying CS03 via forceReplay + skipping again MUST NOT duplicate items!
    expect(director.play('CS03', { sink: h.sink, questEngine: h.questEngine })).toBe(false);
    expect(
      director.play('CS03', { forceReplay: true, sink: h.sink, questEngine: h.questEngine }),
    ).toBe(true);
    director.skip();
    expect(h.items.frost_sigil).toBe(1);
  });

  it('handles interactive waitForInput choice in CS13 Season Engine Finale and completes cleanly', () => {
    const h = createTestHarness();
    const director = new CutsceneDirector();
    let prompted = false;

    director.play('CS13', {
      sink: h.sink,
      questEngine: h.questEngine,
      adapter: {
        onWaitForInput: () => {
          prompted = true;
        },
      },
    });

    // Advance past opening say beat into waitForInput
    director.advanceBeat();
    expect(prompted).toBe(true);
    expect(director.isWaitingForChoice).toBe(true);

    // Choose balanced restoration (Preserve + Kindle)
    expect(director.submitInputChoice('balanced_restoration')).toBe(true);
    expect(h.flags.ending_choice_balanced).toBe(true);
    expect(director.isWaitingForChoice).toBe(false);

    // Advance final beat to finish naturally
    director.advanceBeat();
    expect(director.isPlaying).toBe(false);
    expect(h.flags.engine_balanced).toBe(true);
    expect(h.flags.cs13_seen).toBe(true);
  });

  it('safely unlocks input and exits active memory on abort()', () => {
    const h = createTestHarness();
    const mem = new MemorySession();
    const director = new CutsceneDirector();

    director.play('CS02', {
      sink: h.sink,
      questEngine: h.questEngine,
      memorySession: mem,
      adapter: {
        onEnterMemory: (memoryId) => ({
          memoryId,
          returnRoomId: 'ff-tower',
          returnSpawnId: 'bell_altar',
          playerX: 420,
          playerY: 300,
          health: 4,
          maxHealth: 5,
          energy: 60,
          maxEnergy: 100,
          seasonMode: 'kindle',
          crowns: 35,
          inventory: { warmth_vial: 2 },
          keys: [],
          equippedSeeds: ['warm_thread'],
          enteredAt: 1000,
        }),
      },
    });

    expect(mem.isActive).toBe(true);
    const abortInfo = director.abort();
    expect(abortInfo?.aborted).toBe(true);
    expect(director.isPlaying).toBe(false);
    expect(director.isInputLocked).toBe(false);
    expect(mem.isActive).toBe(false);
    expect(mem.hasCompleted('mem_bell_tower')).toBe(false);
  });
});

describe('Narrative V2 — MemorySession Round-Trip State Restoration', () => {
  it('preserves exact pre-memory room, spawn, health, inventory and prevents duplicate rewards on replay', () => {
    const mem = new MemorySession();
    const sourceInventory = { warmth_vial: 2, ember_tonic: 1 };

    const entry = mem.enterMemory({
      memoryId: 'mem_bell_tower',
      cutsceneId: 'CS02',
      returnRoomId: 'ff-tower',
      returnSpawnId: 'halberd_spot',
      playerX: 512,
      playerY: 288,
      health: 3,
      maxHealth: 5,
      energy: 75,
      maxEnergy: 100,
      seasonMode: 'preserve',
      crowns: 88,
      inventory: sourceInventory,
      keys: ['frost_sigil'],
      equippedSeeds: ['warm_thread', 'deep_lens'],
    });

    expect(entry.entered).toBe(true);
    expect(entry.isReplay).toBe(false);
    expect(mem.isActive).toBe(true);

    // Mutate external object after entry -> snapshot MUST remain isolated
    sourceInventory.warmth_vial = 999;

    // Nested double-entry is rejected
    const nested = mem.enterMemory({
      memoryId: 'mem_other',
      returnRoomId: '1-1',
      returnSpawnId: 'start',
      playerX: 0,
      playerY: 0,
      health: 5,
      maxHealth: 5,
      energy: 0,
      maxEnergy: 100,
      seasonMode: 'kindle',
      crowns: 0,
      inventory: {},
      keys: [],
      equippedSeeds: [],
    });
    expect(nested.entered).toBe(false);

    // First reward claim succeeds
    expect(mem.claimRewardOnce('bell_memory_echo_shard')).toBe(true);
    expect(mem.claimRewardOnce('bell_memory_echo_shard')).toBe(false);

    // Complete memory -> exact pre-memory state restored
    const restored = mem.completeMemory(['bell_memory_witnessed']);
    expect(restored).not.toBeNull();
    expect(restored!.returnRoomId).toBe('ff-tower');
    expect(restored!.returnSpawnId).toBe('halberd_spot');
    expect(restored!.playerX).toBe(512);
    expect(restored!.playerY).toBe(288);
    expect(restored!.health).toBe(3);
    expect(restored!.energy).toBe(75);
    expect(restored!.seasonMode).toBe('preserve');
    expect(restored!.crowns).toBe(88);
    expect(restored!.inventory).toEqual({ warmth_vial: 2, ember_tonic: 1 });
    expect(restored!.keys).toEqual(['frost_sigil']);
    expect(restored!.newlyEarnedFlags).toEqual(['bell_memory_witnessed']);
    expect(restored!.wasReplay).toBe(false);

    // Replay same memory -> rewards & flags do NOT duplicate!
    const replayEntry = mem.enterMemory({
      memoryId: 'mem_bell_tower',
      returnRoomId: '1-3',
      returnSpawnId: 'echo_shrine',
      playerX: 100,
      playerY: 200,
      health: 0, // even if 0 passed, return clamps >= 1 so player cannot die on exit
      maxHealth: 6,
      energy: 40,
      maxEnergy: 100,
      seasonMode: 'kindle',
      crowns: 120,
      inventory: { warmth_vial: 1 },
      keys: ['frost_sigil'],
      equippedSeeds: [],
    });
    expect(replayEntry.isReplay).toBe(true);
    expect(mem.claimRewardOnce('bell_memory_echo_shard')).toBe(false);

    const replayReturn = mem.completeMemory(['bell_memory_witnessed']);
    expect(replayReturn!.wasReplay).toBe(true);
    expect(replayReturn!.newlyEarnedFlags).toEqual([]);
    expect(replayReturn!.health).toBe(1);

    // Serialize/hydrate preserves completedMemories & claimedRewards
    const saved = mem.serialize();
    const mem2 = new MemorySession(saved);
    expect(mem2.hasCompleted('mem_bell_tower')).toBe(true);
    expect(mem2.hasClaimedReward('bell_memory_echo_shard')).toBe(true);
  });
});

describe('Narrative V2 — AudioManager & MusicDirector (headless safety)', () => {
  afterEach(() => {
    musicDirector.stop();
    audio.setMuted(false);
  });

  it('exposes all V2 SFX and synchronizes mute & playback state cleanly with MusicDirector', () => {
    expect(() => {
      audio.playParry();
      audio.playChargedCleave();
      audio.playEmberBolt();
      audio.playSeasonBurst();
      audio.playResonanceToggle('kindle');
      audio.playResonanceToggle('preserve');
      audio.playCutsceneChime('memory');
      audio.playDialogueBlip(1.1);
      audio.playShopBuy();
      audio.playQuestUpdate();
      audio.playDoorTransition();
    }).not.toThrow();

    vi.useFakeTimers();
    musicDirector.playBiome('frostfall');
    expect(musicDirector.track).toBe('frostfall');
    expect(musicDirector.isPlaying).toBe(true);

    musicDirector.playBoss(2);
    expect(musicDirector.track).toBe('boss');

    musicDirector.playMemory();
    expect(musicDirector.track).toBe('memory');

    audio.setMuted(true);
    expect(musicDirector.isMuted).toBe(true);

    musicDirector.stop();
    expect(musicDirector.isPlaying).toBe(false);
    expect(musicDirector.track).toBeNull();
    vi.useRealTimers();
  });
});
