import type { AbilityId, BossId, ConsumableId, KeyItemId, NpcId, QuestId } from '@/types';

export type QuestStatus = 'not_started' | 'active' | 'completed';

export interface QuestObjectiveDef {
  id: string;
  description: string;
  /** Number of steps/nodes required (defaults to 1). */
  targetCount: number;
  /** Optional canonical node IDs (e.g. root_1, root_2, root_3) for deduplication. */
  nodeIds?: string[];
  /** Optional story flag that automatically marks this objective done. */
  autoFlag?: string;
  /** Optional defeated boss that automatically marks this objective done. */
  autoBoss?: BossId;
}

export interface QuestRewardDef {
  crowns?: number;
  items?: Array<{ itemId: KeyItemId | ConsumableId | 'heart_fragment' | 'bell_fragment' | 'echo_relic'; amount: number }>;
  abilities?: AbilityId[];
  flags?: string[];
  journalLore?: { id: string; title: string; body: string };
}

export interface QuestDef {
  id: QuestId;
  title: string;
  chapterId: string;
  giverNpcId: NpcId;
  summary: string;
  isMainQuest: boolean;
  objectives: QuestObjectiveDef[];
  reward: QuestRewardDef;
  completionLine: string;
}

/**
 * All 6 canonical Decodify 2.0 quests across Elarune's five biomes + Tavi's atlas.
 */
export const QUEST_CATALOG: Record<QuestId, QuestDef> = {
  frostfall_bell: {
    id: 'frostfall_bell',
    title: 'The Silent Bell Tower',
    chapterId: '1-1',
    giverNpcId: 'sella',
    summary:
      'Sella begs Kio to ascend Frostfall’s silent Bell Tower, witness what broke the bells, and recover the Frost Sigil from the Frost Warden.',
    isMainQuest: true,
    objectives: [
      {
        id: 'bell_memory',
        description: 'Touch the frost-bound halberd in the Bell Tower',
        targetCount: 1,
        autoFlag: 'bell_memory_witnessed',
      },
      {
        id: 'defeat_frost_warden',
        description: 'Defeat the Frost Warden and claim the Frost Sigil',
        targetCount: 1,
        autoBoss: 'frost_warden',
      },
    ],
    reward: {
      crowns: 45,
      items: [{ itemId: 'warmth_vial', amount: 1 }],
      flags: ['quest_frostfall_bell_done', 'sella_bell_truth'],
      journalLore: {
        id: 'lore_bell_oath',
        title: 'The Warden’s Last Stand',
        body: 'The Frost Warden did not attack Frostfall. He held the northern bridge so villagers could flee before the Long Winter froze him in place.',
      },
    },
    completionLine:
      'Then he was guarding us all along... Kio, forgive me. I should never have sent you in fearing a monster.',
  },

  whisperwood_roots: {
    id: 'whisperwood_roots',
    title: 'Three Living Roots',
    chapterId: '1-2',
    giverNpcId: 'aerin',
    summary:
      'Root-Mother Aerin asks Kio to rescue three ancient sleeping roots beneath Whisperwood’s ice and calm the Rootbound Beast.',
    isMainQuest: true,
    objectives: [
      {
        id: 'roots_rescued',
        description: 'Rescue the three Living Roots beneath the ice',
        targetCount: 3,
        nodeIds: ['root_1', 'root_2', 'root_3'],
      },
      {
        id: 'defeat_rootbound_beast',
        description: 'Calm the Rootbound Beast and obtain the Root Sigil',
        targetCount: 1,
        autoBoss: 'rootbound_beast',
      },
    ],
    reward: {
      crowns: 60,
      items: [
        { itemId: 'warmth_vial', amount: 1 },
        { itemId: 'heart_fragment', amount: 1 },
      ],
      flags: ['quest_whisperwood_roots_done', 'aerin_ally', 'aerin_shop_expanded'],
      journalLore: {
        id: 'lore_living_ice',
        title: 'Cold That Preserved',
        body: 'Beneath Whisperwood’s canopy, the Pale Keeper’s frost halted a dark creeping vein before it could devour the forest heart.',
      },
    },
    completionLine:
      'The sap stirs gently without tearing the seal. Whisperwood remembers your restraint, young lantern-bearer.',
  },

  crystal_memories: {
    id: 'crystal_memories',
    title: 'Echoes of the Fracture',
    chapterId: '1-3',
    giverNpcId: 'echo',
    summary:
      'The Echo guides Kio to decode three resonant memory shrines in Crystal Depths and uncover who fractured the Season Engine.',
    isMainQuest: true,
    objectives: [
      {
        id: 'memories_decoded',
        description: 'Decode the three Ancient Memory Shrines',
        targetCount: 3,
        nodeIds: ['mem_1', 'mem_2', 'mem_3'],
      },
      {
        id: 'crystal_archive_vision',
        description: 'Witness the Crystal Archive recording',
        targetCount: 1,
        autoFlag: 'crystal_archive_witnessed',
      },
      {
        id: 'defeat_crystal_sentinel',
        description: 'Defeat Crystal Sentinel Prime for the Crystal Memory Shard',
        targetCount: 1,
        autoBoss: 'crystal_sentinel_prime',
      },
    ],
    reward: {
      crowns: 75,
      items: [{ itemId: 'bell_fragment', amount: 1 }],
      flags: ['quest_crystal_memories_done', 'bypass_truth_known'],
      journalLore: {
        id: 'lore_child_lantern',
        title: 'The Hand Around the Flame',
        body: 'In the Crystal Archive recording, a child clutches Kio’s exact Ember Lantern as the Heart Crystal splits — and Ivor’s bypass conduit ignites before the first snow falls.',
      },
    },
    completionLine:
      'Now you remember the hand that held your lantern. Winter did not break Elarune — winter answered the break.',
  },

  forge_conduits: {
    id: 'forge_conduits',
    title: 'The Cost of Repair',
    chapterId: '1-4',
    giverNpcId: 'ivor',
    summary:
      'Ivor needs three volatile Ember Forge conduits balanced with both Preserve and Kindle to repair the lift to Sky Citadel.',
    isMainQuest: true,
    objectives: [
      {
        id: 'conduits_repaired',
        description: 'Balance the three Forge Conduits using Preserve & Kindle',
        targetCount: 3,
        nodeIds: ['conduit_1', 'conduit_2', 'conduit_3'],
      },
      {
        id: 'ivor_confession',
        description: 'Witness Ivor’s Forge Memory',
        targetCount: 1,
        autoFlag: 'ivor_confession_witnessed',
      },
      {
        id: 'defeat_forge_warden',
        description: 'Defeat the Forge Warden and claim the Forge Key',
        targetCount: 1,
        autoBoss: 'forge_warden',
      },
    ],
    reward: {
      crowns: 90,
      items: [{ itemId: 'ember_tonic', amount: 1 }],
      flags: ['quest_forge_conduits_done', 'citadel_lift_repaired', 'forge_lift_repaired'],
      journalLore: {
        id: 'lore_ivors_bypass',
        title: 'Ivor’s Confession',
        body: 'Seeking to save failing harvests, Ivor bridged the Heart Crystal’s containment ring. The fracture opened something sleeping below — and the Pale Keeper sealed it in ice.',
      },
    },
    completionLine:
      'The Sky Citadel lift holds. Do not smash the winter lock, Kio — temper it with both frost and flame.',
  },

  citadel_engine: {
    id: 'citadel_engine',
    title: 'Winter Was the Lock',
    chapterId: '1-5',
    giverNpcId: 'echo',
    summary:
      'Ascend the Sky Citadel, confront the Pale Keeper, and temper the Season Engine without unleashing what sleeps behind the door.',
    isMainQuest: true,
    objectives: [
      {
        id: 'defeat_pale_keeper',
        description: 'Confront the Pale Keeper and earn the Keeper Oath',
        targetCount: 1,
        autoBoss: 'pale_keeper',
      },
      {
        id: 'balance_season_engine',
        description: 'Preserve the fractured vein and Kindle the intact Season Engine',
        targetCount: 1,
        autoFlag: 'engine_balanced',
      },
    ],
    reward: {
      crowns: 150,
      flags: ['quest_citadel_engine_done', 'ending_reached', 'postgame_unlocked'],
      journalLore: {
        id: 'lore_the_door',
        title: 'Winter Was the Lock',
        body: 'Snow softens around Frostfall’s hearth and a lone green sprout rises — yet deep behind the sealed chamber, a distant bell rings on its own.',
      },
    },
    completionLine:
      'Winter was the lock. The Engine was the door. And behind the door, something still listens.',
  },

  cartographer_maps: {
    id: 'cartographer_maps',
    title: 'Atlas of Forgotten Roads',
    chapterId: '1-1',
    giverNpcId: 'tavi',
    summary:
      'Help traveling cartographer Tavi chart Elarune’s buried shortcuts by collecting three Regional Maps or Map Fragments.',
    isMainQuest: false,
    objectives: [
      {
        id: 'maps_collected',
        description: 'Collect three Regional Maps or Map Fragments',
        targetCount: 3,
        nodeIds: ['map_frostfall', 'map_whisperwood', 'map_crystal', 'map_forge', 'map_citadel'],
      },
    ],
    reward: {
      crowns: 55,
      items: [{ itemId: 'echo_relic', amount: 1 }],
      flags: ['quest_cartographer_maps_done', 'tavi_master_atlas'],
      journalLore: {
        id: 'lore_tavi_compass',
        title: 'Tavi’s Margin Note',
        body: 'Every old road in Elarune curves away from the Engine Spire — as if the ancient builders wanted travelers to forget the center.',
      },
    },
    completionLine:
      'Every shortcut from Frostfall to the Spire is inked! Keep this old Echo Relic — I found it wedged in an aqueduct milestone.',
  },
};

export const ALL_QUEST_IDS: QuestId[] = [
  'frostfall_bell',
  'whisperwood_roots',
  'crystal_memories',
  'forge_conduits',
  'citadel_engine',
  'cartographer_maps',
];

export function getQuestDef(questId: QuestId): QuestDef {
  return QUEST_CATALOG[questId];
}
