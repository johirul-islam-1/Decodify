import type { NarrativeAction } from '@/content/story/dialogues';
import type { CutsceneId, NpcId } from '@/types';

export type CutsceneMood = 'warm' | 'frost' | 'memory' | 'ominous' | 'hopeful';

export type CutsceneSfx =
  | 'chime'
  | 'bell'
  | 'shatter'
  | 'frost'
  | 'ember'
  | 'memory'
  | 'relic'
  | 'victory';

export type CutsceneMusicCue =
  | 'title'
  | 'frostfall'
  | 'whisperwood'
  | 'crystal'
  | 'forge'
  | 'citadel'
  | 'boss'
  | 'memory'
  | 'ending'
  | 'stop';

export type CutsceneStep =
  | { type: 'letterbox'; visible: boolean; durationMs?: number }
  | { type: 'fade'; direction: 'in' | 'out'; color?: number; durationMs: number }
  | { type: 'camera'; zoom?: number; panX?: number; panY?: number; shake?: number; durationMs: number }
  | { type: 'sound'; sfx?: CutsceneSfx; music?: CutsceneMusicCue; mood?: CutsceneMood }
  | {
      type: 'say';
      speakerId?: NpcId | 'kio' | 'narrator' | 'mysterious_figure';
      speakerName: string;
      role?: string;
      portraitKey?: string;
      text: string;
      durationMs: number;
      mood?: CutsceneMood;
    }
  | { type: 'titleCard'; title: string; subtitle?: string; durationMs: number }
  | { type: 'wait'; durationMs: number }
  | {
      type: 'waitForInput';
      prompt: string;
      choices?: Array<{ id: string; label: string; actions?: NarrativeAction[] }>;
    }
  | { type: 'effect'; id: string; actions: NarrativeAction[]; requiredOnSkip?: boolean }
  | {
      type: 'loadMemory';
      memoryId: string;
      targetRoomId?: string;
      targetSpawnId?: string;
      tint?: number;
    }
  | { type: 'returnFromMemory'; memoryId: string };

export interface CutsceneDef {
  id: CutsceneId;
  title: string;
  subtitle?: string;
  isMemory?: boolean;
  skippable: boolean;
  once: boolean;
  estimatedSeconds: number;
  /** Effects that MUST be applied idempotently even if the player skips immediately. */
  requiredEffects: Array<{ id: string; actions: NarrativeAction[] }>;
  steps: CutsceneStep[];
}

const PORTRAITS = {
  kio: 'pack-kio',
  sella: 'pack-npc-sella',
  aerin: 'pack-npc-aerin',
  echo: 'pack-npc-echo',
  ivor: 'pack-npc-ivor',
  tavi: 'pack-npc-sella',
  brann: 'pack-npc-ivor',
  pale_keeper: 'pack-boss-pale',
} as const;

/**
 * All 15 canonical cutscenes & playable flashbacks (CS00-CS14) for Decodify 2.0.
 * Tightly paced (10-25s each), emotionally grounded, skippable without ever softlocking.
 */
export const CUTSCENES: Record<CutsceneId, CutsceneDef> = {
  /* ------------------------------------------------------------------ CS00 */
  CS00: {
    id: 'CS00',
    title: 'The Night the Bells Stopped',
    subtitle: 'Prologue — Elarune',
    skippable: true,
    once: true,
    estimatedSeconds: 22,
    requiredEffects: [
      {
        id: 'cs00_flags',
        actions: [
          { type: 'setFlag', flag: 'cs00_seen', value: true },
          { type: 'setFlag', flag: 'prologue_complete', value: true },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 300 },
      { type: 'sound', music: 'memory', sfx: 'bell', mood: 'warm' },
      { type: 'titleCard', title: 'THE NIGHT THE BELLS STOPPED', subtitle: 'Prologue · Elarune', durationMs: 2200 },
      { type: 'camera', zoom: 1.08, durationMs: 1200 },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Chronicle of Elarune',
        text: 'Four seasons once turned in quiet harmony beneath the great Season Engine—until the night the Heart Crystal fractured.',
        durationMs: 4200,
        mood: 'warm',
      },
      { type: 'sound', sfx: 'shatter', mood: 'ominous' },
      { type: 'camera', zoom: 1.15, shake: 0.008, durationMs: 700 },
      {
        type: 'say',
        speakerId: 'pale_keeper',
        speakerName: 'The Pale Keeper',
        role: 'Warden of the Season Engine',
        portraitKey: PORTRAITS.pale_keeper,
        text: 'In silence, the Pale Keeper drew endless winter across the spires—and sealed the Engine door against the dark below.',
        durationMs: 4200,
        mood: 'frost',
      },
      { type: 'sound', sfx: 'ember', mood: 'warm' },
      {
        type: 'say',
        speakerId: 'mysterious_figure',
        speakerName: 'Cloaked Figure',
        role: 'Through the Blizzard',
        text: 'A gloved hand presses a warm Ember Lantern into a shivering child’s chest: "Whatever happens, never let this flame die."',
        durationMs: 4600,
        mood: 'memory',
      },
      { type: 'fade', direction: 'out', color: 0x050914, durationMs: 500 },
      {
        type: 'effect',
        id: 'cs00_flags',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs00_seen', value: true },
          { type: 'setFlag', flag: 'prologue_complete', value: true },
        ],
      },
      { type: 'fade', direction: 'in', color: 0x050914, durationMs: 450 },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 300 },
    ],
  },

  /* ------------------------------------------------------------------ CS01 */
  CS01: {
    id: 'CS01',
    title: 'Frostfall Hearth',
    subtitle: 'Sella & Kio',
    skippable: true,
    once: true,
    estimatedSeconds: 15,
    requiredEffects: [
      {
        id: 'cs01_quest',
        actions: [
          { type: 'setFlag', flag: 'cs01_seen', value: true },
          { type: 'setFlag', flag: 'hearth_restored', value: true },
          { type: 'startQuest', questId: 'frostfall_bell' },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', sfx: 'chime', mood: 'warm' },
      { type: 'camera', zoom: 1.1, durationMs: 700 },
      {
        type: 'say',
        speakerId: 'sella',
        speakerName: 'Sella the Snowkeeper',
        role: 'Snowkeeper of Frostfall',
        portraitKey: PORTRAITS.sella,
        text: 'Kio... your Lantern’s ember is waking the village hearth! After twelve silent winters, the snow remembers heat.',
        durationMs: 3800,
        mood: 'warm',
      },
      {
        type: 'say',
        speakerId: 'sella',
        speakerName: 'Sella the Snowkeeper',
        role: 'Snowkeeper of Frostfall',
        portraitKey: PORTRAITS.sella,
        text: 'The Bell Tower beyond the frozen bridge has not rung since the Long Winter fell. The Frost Warden guards the Frost Sigil at its crest.',
        durationMs: 4200,
        mood: 'frost',
      },
      {
        type: 'say',
        speakerId: 'sella',
        speakerName: 'Sella the Snowkeeper',
        role: 'Snowkeeper of Frostfall',
        portraitKey: PORTRAITS.sella,
        text: 'Shift your Lantern with [T] between Kindle and Preserve. Bring back the Sigil—and promise me you will come home safe.',
        durationMs: 3800,
        mood: 'warm',
      },
      {
        type: 'effect',
        id: 'cs01_quest',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs01_seen', value: true },
          { type: 'setFlag', flag: 'hearth_restored', value: true },
          { type: 'startQuest', questId: 'frostfall_bell' },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS02 */
  CS02: {
    id: 'CS02',
    title: 'Memory of the Bell Tower',
    subtitle: 'Playable Flashback',
    isMemory: true,
    skippable: true,
    once: true,
    estimatedSeconds: 18,
    requiredEffects: [
      {
        id: 'cs02_memory',
        actions: [
          { type: 'setFlag', flag: 'cs02_seen', value: true },
          { type: 'setFlag', flag: 'bell_memory_witnessed', value: true },
          { type: 'advanceQuest', questId: 'frostfall_bell', objectiveId: 'bell_memory' },
          {
            type: 'journalLore',
            id: 'lore_cs02_warden',
            title: 'Bell Tower Echo',
            body: 'Touching the frost-crusted halberd revealed the Frost Warden shielding fleeing Frostfall villagers as the blizzard closed in.',
          },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', music: 'memory', sfx: 'memory', mood: 'memory' },
      { type: 'loadMemory', memoryId: 'mem_bell_tower', tint: 0x99ccff },
      { type: 'camera', zoom: 1.12, durationMs: 800 },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Resonant Memory',
        text: 'Your fingers brush the frost-crusted halberd. The bells roar back to life—not in conquest, but in warning.',
        durationMs: 3800,
        mood: 'memory',
      },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Frost Warden’s Oath',
        text: '"Run south to the hearth! I will hold the Bell Bridge until the last lantern passes!"',
        durationMs: 3600,
        mood: 'frost',
      },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Resonant Memory',
        text: 'As the villagers vanish into safety, rime climbs his gauntlets—locking a protector inside an endless vigil.',
        durationMs: 3800,
        mood: 'memory',
      },
      { type: 'returnFromMemory', memoryId: 'mem_bell_tower' },
      {
        type: 'effect',
        id: 'cs02_memory',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs02_seen', value: true },
          { type: 'setFlag', flag: 'bell_memory_witnessed', value: true },
          { type: 'advanceQuest', questId: 'frostfall_bell', objectiveId: 'bell_memory' },
          {
            type: 'journalLore',
            id: 'lore_cs02_warden',
            title: 'Bell Tower Echo',
            body: 'Touching the frost-crusted halberd revealed the Frost Warden shielding fleeing Frostfall villagers as the blizzard closed in.',
          },
        ],
      },
      { type: 'sound', music: 'frostfall' },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS03 */
  CS03: {
    id: 'CS03',
    title: 'Release of the Frost Warden',
    subtitle: 'Chapter I Complete',
    skippable: true,
    once: true,
    estimatedSeconds: 15,
    requiredEffects: [
      {
        id: 'cs03_rewards',
        actions: [
          { type: 'setFlag', flag: 'cs03_seen', value: true },
          { type: 'grantItem', itemId: 'frost_sigil', amount: 1, oneTimeId: 'cs03_frost_sigil' },
          { type: 'grantAbility', ability: 'dashCore' },
          { type: 'grantAbility', ability: 'emberBolt' },
          { type: 'advanceQuest', questId: 'frostfall_bell', objectiveId: 'defeat_frost_warden' },
          { type: 'toast', text: 'Unlocked: Frost Sigil, Dash Core [Shift/K], Ember Bolt [Q]!' },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', sfx: 'victory', mood: 'hopeful' },
      { type: 'camera', zoom: 1.12, durationMs: 600 },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'The Fallen Watchman',
        text: 'The Frost Warden lowers his halberd and bows once—freed at last from a vigil that outlived the storm.',
        durationMs: 3600,
        mood: 'frost',
      },
      { type: 'sound', sfx: 'relic', mood: 'warm' },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Ember Awakening',
        text: 'The Frost Sigil settles into your satchel. Your Lantern flares—awakening Dash Core [Shift/K] and Ember Bolt [Q].',
        durationMs: 4000,
        mood: 'warm',
      },
      {
        type: 'effect',
        id: 'cs03_rewards',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs03_seen', value: true },
          { type: 'grantItem', itemId: 'frost_sigil', amount: 1, oneTimeId: 'cs03_frost_sigil' },
          { type: 'grantAbility', ability: 'dashCore' },
          { type: 'grantAbility', ability: 'emberBolt' },
          { type: 'advanceQuest', questId: 'frostfall_bell', objectiveId: 'defeat_frost_warden' },
          { type: 'toast', text: 'Unlocked: Frost Sigil, Dash Core [Shift/K], Ember Bolt [Q]!' },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS04 */
  CS04: {
    id: 'CS04',
    title: 'The Frozen Bough',
    subtitle: 'Whisperwood Flashback',
    isMemory: true,
    skippable: true,
    once: true,
    estimatedSeconds: 18,
    requiredEffects: [
      {
        id: 'cs04_memory',
        actions: [
          { type: 'setFlag', flag: 'cs04_seen', value: true },
          { type: 'setFlag', flag: 'whisperwood_memory_witnessed', value: true },
          {
            type: 'journalLore',
            id: 'lore_cs04_tree',
            title: 'What the Ice Halted',
            body: 'In Whisperwood’s memory, the Pale Keeper froze a living elder tree just as black corruption climbed its bark—saving the forest from hollowing.',
          },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', music: 'memory', sfx: 'memory', mood: 'memory' },
      { type: 'loadMemory', memoryId: 'mem_whisperwood_tree', tint: 0x8ef2c0 },
      { type: 'camera', zoom: 1.12, durationMs: 700 },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Whisperwood Memory',
        text: 'Through crystalline bark, you witness the night winter reached the forest—and the dark veins already creeping up the elder trunk.',
        durationMs: 4000,
        mood: 'ominous',
      },
      { type: 'sound', sfx: 'frost', mood: 'frost' },
      {
        type: 'say',
        speakerId: 'pale_keeper',
        speakerName: 'The Pale Keeper',
        role: 'Memory Vision',
        portraitKey: PORTRAITS.pale_keeper,
        text: 'The Pale Keeper kneels and seals the living tree in clear rime. The creeping rot freezes an inch shy of the heartwood.',
        durationMs: 4200,
        mood: 'frost',
      },
      {
        type: 'say',
        speakerId: 'aerin',
        speakerName: 'Root-Mother Aerin',
        role: 'Guardian of Whisperwood',
        portraitKey: PORTRAITS.aerin,
        text: 'Winter was never cruelty, Kio. It was a tourniquet.',
        durationMs: 3200,
        mood: 'memory',
      },
      { type: 'returnFromMemory', memoryId: 'mem_whisperwood_tree' },
      {
        type: 'effect',
        id: 'cs04_memory',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs04_seen', value: true },
          { type: 'setFlag', flag: 'whisperwood_memory_witnessed', value: true },
          {
            type: 'journalLore',
            id: 'lore_cs04_tree',
            title: 'What the Ice Halted',
            body: 'In Whisperwood’s memory, the Pale Keeper froze a living elder tree just as black corruption climbed its bark—saving the forest from hollowing.',
          },
        ],
      },
      { type: 'sound', music: 'whisperwood' },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS05 */
  CS05: {
    id: 'CS05',
    title: 'Alliance of the Roots',
    subtitle: 'Chapter II Complete',
    skippable: true,
    once: true,
    estimatedSeconds: 15,
    requiredEffects: [
      {
        id: 'cs05_rewards',
        actions: [
          { type: 'setFlag', flag: 'cs05_seen', value: true },
          { type: 'setFlag', flag: 'aerin_ally', value: true },
          { type: 'grantItem', itemId: 'root_sigil', amount: 1, oneTimeId: 'cs05_root_sigil' },
          { type: 'grantAbility', ability: 'wallJump' },
          { type: 'grantAbility', ability: 'winterParry' },
          { type: 'advanceQuest', questId: 'whisperwood_roots', objectiveId: 'defeat_rootbound_beast' },
          { type: 'toast', text: 'Unlocked: Root Sigil, Rootstep Wall Jump & Winter Parry [L]!' },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', sfx: 'victory', mood: 'hopeful' },
      { type: 'camera', zoom: 1.1, durationMs: 600 },
      {
        type: 'say',
        speakerId: 'aerin',
        speakerName: 'Root-Mother Aerin',
        role: 'Guardian of Whisperwood',
        portraitKey: PORTRAITS.aerin,
        text: 'The Rootbound Beast sleeps peacefully once more. Whisperwood stands with you, lantern-bearer.',
        durationMs: 3600,
        mood: 'hopeful',
      },
      { type: 'sound', sfx: 'relic', mood: 'warm' },
      {
        type: 'say',
        speakerId: 'aerin',
        speakerName: 'Root-Mother Aerin',
        role: 'Guardian of Whisperwood',
        portraitKey: PORTRAITS.aerin,
        text: 'Take the Root Sigil, Rootstep Wall Jump, and Winter Parry [L]. Descend into Crystal Depths—and learn who truly broke the seasons.',
        durationMs: 4200,
        mood: 'warm',
      },
      {
        type: 'effect',
        id: 'cs05_rewards',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs05_seen', value: true },
          { type: 'setFlag', flag: 'aerin_ally', value: true },
          { type: 'grantItem', itemId: 'root_sigil', amount: 1, oneTimeId: 'cs05_root_sigil' },
          { type: 'grantAbility', ability: 'wallJump' },
          { type: 'grantAbility', ability: 'winterParry' },
          { type: 'advanceQuest', questId: 'whisperwood_roots', objectiveId: 'defeat_rootbound_beast' },
          { type: 'toast', text: 'Unlocked: Root Sigil, Rootstep Wall Jump & Winter Parry [L]!' },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS06 */
  CS06: {
    id: 'CS06',
    title: 'The Crystal Archive',
    subtitle: 'Memory of the Experiment',
    isMemory: true,
    skippable: true,
    once: true,
    estimatedSeconds: 20,
    requiredEffects: [
      {
        id: 'cs06_memory',
        actions: [
          { type: 'setFlag', flag: 'cs06_seen', value: true },
          { type: 'setFlag', flag: 'crystal_archive_witnessed', value: true },
          { type: 'advanceQuest', questId: 'crystal_memories', objectiveId: 'crystal_archive_vision' },
          {
            type: 'journalLore',
            id: 'lore_cs06_archive',
            title: 'Crystal Archive Recording',
            body: 'An ancient prism replays the failed Engine experiment. Amid the shattering glass stands a small child clutching Kio’s exact Ember Lantern.',
          },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', music: 'memory', sfx: 'memory', mood: 'memory' },
      { type: 'loadMemory', memoryId: 'mem_crystal_archive', tint: 0xb6d6ff },
      { type: 'camera', zoom: 1.15, durationMs: 700 },
      {
        type: 'say',
        speakerId: 'echo',
        speakerName: 'The Echo',
        role: 'Crystal Archive Playback',
        portraitKey: PORTRAITS.echo,
        text: 'Watch the prism carefully. Long before the snow fell, the Engine chamber burned with a reckless experiment.',
        durationMs: 3800,
        mood: 'memory',
      },
      { type: 'sound', sfx: 'shatter', mood: 'ominous' },
      { type: 'camera', zoom: 1.2, shake: 0.007, durationMs: 600 },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Archive Projection',
        text: 'Arcs of gold tear across the Heart Crystal! An apprentice shouts—and turns to shield a small child clutching a bright brass Lantern.',
        durationMs: 4400,
        mood: 'ominous',
      },
      {
        type: 'say',
        speakerId: 'echo',
        speakerName: 'The Echo',
        role: 'Fragmented Witness',
        portraitKey: PORTRAITS.echo,
        text: 'Look at the dented latch on that Lantern, Kio. You were not merely found in the snow. You were there when the door cracked.',
        durationMs: 4200,
        mood: 'memory',
      },
      { type: 'returnFromMemory', memoryId: 'mem_crystal_archive' },
      {
        type: 'effect',
        id: 'cs06_memory',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs06_seen', value: true },
          { type: 'setFlag', flag: 'crystal_archive_witnessed', value: true },
          { type: 'advanceQuest', questId: 'crystal_memories', objectiveId: 'crystal_archive_vision' },
          {
            type: 'journalLore',
            id: 'lore_cs06_archive',
            title: 'Crystal Archive Recording',
            body: 'An ancient prism replays the failed Engine experiment. Amid the shattering glass stands a small child clutching Kio’s exact Ember Lantern.',
          },
        ],
      },
      { type: 'sound', music: 'crystal' },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS07 */
  CS07: {
    id: 'CS07',
    title: 'Memory Restored',
    subtitle: 'Chapter III Complete',
    skippable: true,
    once: true,
    estimatedSeconds: 16,
    requiredEffects: [
      {
        id: 'cs07_rewards',
        actions: [
          { type: 'setFlag', flag: 'cs07_seen', value: true },
          { type: 'setFlag', flag: 'bypass_truth_known', value: true },
          {
            type: 'grantItem',
            itemId: 'crystal_memory_shard',
            amount: 1,
            oneTimeId: 'cs07_crystal_shard',
          },
          { type: 'grantAbility', ability: 'echoSight' },
          { type: 'grantAbility', ability: 'doubleJump' },
          { type: 'grantAbility', ability: 'chargedBlade' },
          { type: 'advanceQuest', questId: 'crystal_memories', objectiveId: 'defeat_crystal_sentinel' },
          {
            type: 'toast',
            text: 'Unlocked: Memory Shard, Echo Sight, Double Jump & Rift Cleave [Hold J]!',
          },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', sfx: 'victory', mood: 'hopeful' },
      { type: 'camera', zoom: 1.12, durationMs: 600 },
      {
        type: 'say',
        speakerId: 'echo',
        speakerName: 'The Echo',
        role: 'Fragmented Witness',
        portraitKey: PORTRAITS.echo,
        text: 'The Sentinel’s core yields the Crystal Memory Shard. Now the final name surfaces: Ivor of the Ember Forge opened the bypass.',
        durationMs: 4000,
        mood: 'memory',
      },
      { type: 'sound', sfx: 'relic', mood: 'warm' },
      {
        type: 'say',
        speakerId: 'echo',
        speakerName: 'The Echo',
        role: 'Fragmented Witness',
        portraitKey: PORTRAITS.echo,
        text: 'Echo Sight, Echo Leap (Double Jump), and Rift Cleave [Hold J] are yours. Descend to the Forge and hear his truth.',
        durationMs: 4000,
        mood: 'warm',
      },
      {
        type: 'effect',
        id: 'cs07_rewards',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs07_seen', value: true },
          { type: 'setFlag', flag: 'bypass_truth_known', value: true },
          {
            type: 'grantItem',
            itemId: 'crystal_memory_shard',
            amount: 1,
            oneTimeId: 'cs07_crystal_shard',
          },
          { type: 'grantAbility', ability: 'echoSight' },
          { type: 'grantAbility', ability: 'doubleJump' },
          { type: 'grantAbility', ability: 'chargedBlade' },
          { type: 'advanceQuest', questId: 'crystal_memories', objectiveId: 'defeat_crystal_sentinel' },
          {
            type: 'toast',
            text: 'Unlocked: Memory Shard, Echo Sight, Double Jump & Rift Cleave [Hold J]!',
          },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS08 */
  CS08: {
    id: 'CS08',
    title: 'Ivor’s Confession',
    subtitle: 'Ember Forge Flashback',
    isMemory: true,
    skippable: true,
    once: true,
    estimatedSeconds: 19,
    requiredEffects: [
      {
        id: 'cs08_memory',
        actions: [
          { type: 'setFlag', flag: 'cs08_seen', value: true },
          { type: 'setFlag', flag: 'ivor_confession_witnessed', value: true },
          { type: 'advanceQuest', questId: 'forge_conduits', objectiveId: 'ivor_confession' },
          {
            type: 'journalLore',
            id: 'lore_cs08_confession',
            title: 'The Bypass Conduit',
            body: 'Ivor tried to draw extra warmth from the Season Engine to save starving harvests—triggering the fracture that forced the Pale Keeper to lock Elarune in winter.',
          },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', music: 'memory', sfx: 'memory', mood: 'memory' },
      { type: 'loadMemory', memoryId: 'mem_ivor_forge', tint: 0xffb36b },
      { type: 'camera', zoom: 1.12, durationMs: 700 },
      {
        type: 'say',
        speakerId: 'ivor',
        speakerName: 'Ivor the Mechanist',
        role: 'Forge Memory',
        portraitKey: PORTRAITS.ivor,
        text: 'Two lean autumns had emptied every granary. I swore I could bridge the Engine’s outer ring and coax one extra harvest...',
        durationMs: 4200,
        mood: 'memory',
      },
      { type: 'sound', sfx: 'shatter', mood: 'ominous' },
      { type: 'camera', zoom: 1.16, shake: 0.006, durationMs: 500 },
      {
        type: 'say',
        speakerId: 'ivor',
        speakerName: 'Ivor the Mechanist',
        role: 'Forge Memory',
        portraitKey: PORTRAITS.ivor,
        text: 'The crystal shrieked like a waking throat. Something cold and hollow answered from beneath the chamber—and the Pale Keeper threw themselves into the breach to freeze it shut.',
        durationMs: 4600,
        mood: 'ominous',
      },
      {
        type: 'say',
        speakerId: 'ivor',
        speakerName: 'Ivor the Mechanist',
        role: 'Master Smith of Ember Forge',
        portraitKey: PORTRAITS.ivor,
        text: 'I broke Elarune trying to save it. Don’t repeat my pride at the summit, Kio.',
        durationMs: 3600,
        mood: 'warm',
      },
      { type: 'returnFromMemory', memoryId: 'mem_ivor_forge' },
      {
        type: 'effect',
        id: 'cs08_memory',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs08_seen', value: true },
          { type: 'setFlag', flag: 'ivor_confession_witnessed', value: true },
          { type: 'advanceQuest', questId: 'forge_conduits', objectiveId: 'ivor_confession' },
          {
            type: 'journalLore',
            id: 'lore_cs08_confession',
            title: 'The Bypass Conduit',
            body: 'Ivor tried to draw extra warmth from the Season Engine to save starving harvests—triggering the fracture that forced the Pale Keeper to lock Elarune in winter.',
          },
        ],
      },
      { type: 'sound', music: 'forge' },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS09 */
  CS09: {
    id: 'CS09',
    title: 'The Citadel Lift Awakens',
    subtitle: 'Chapter IV Complete',
    skippable: true,
    once: true,
    estimatedSeconds: 15,
    requiredEffects: [
      {
        id: 'cs09_rewards',
        actions: [
          { type: 'setFlag', flag: 'cs09_seen', value: true },
          { type: 'setFlag', flag: 'citadel_lift_repaired', value: true },
          { type: 'setFlag', flag: 'forge_lift_repaired', value: true },
          { type: 'grantItem', itemId: 'forge_key', amount: 1, oneTimeId: 'cs09_forge_key' },
          { type: 'grantAbility', ability: 'advancedLantern' },
          { type: 'grantAbility', ability: 'seasonBurst' },
          { type: 'advanceQuest', questId: 'forge_conduits', objectiveId: 'defeat_forge_warden' },
          {
            type: 'toast',
            text: 'Unlocked: Forge Key, Advanced Lantern & Season Burst [F]! Citadel Lift Active!',
          },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', sfx: 'victory', mood: 'warm' },
      { type: 'camera', zoom: 1.1, durationMs: 600 },
      {
        type: 'say',
        speakerId: 'ivor',
        speakerName: 'Ivor the Mechanist',
        role: 'Master Smith of Ember Forge',
        portraitKey: PORTRAITS.ivor,
        text: 'The Forge Warden’s furnace cools—and the great lift chains roar back to life! Both Frostfall and the Sky Citadel stand open.',
        durationMs: 3800,
        mood: 'warm',
      },
      { type: 'sound', sfx: 'relic', mood: 'hopeful' },
      {
        type: 'say',
        speakerId: 'ivor',
        speakerName: 'Ivor the Mechanist',
        role: 'Master Smith of Ember Forge',
        portraitKey: PORTRAITS.ivor,
        text: 'Take the Forge Key, the Advanced Lantern casing, and Season Burst [F]. Ascend into the aurora, Kio.',
        durationMs: 3800,
        mood: 'hopeful',
      },
      {
        type: 'effect',
        id: 'cs09_rewards',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs09_seen', value: true },
          { type: 'setFlag', flag: 'citadel_lift_repaired', value: true },
          { type: 'setFlag', flag: 'forge_lift_repaired', value: true },
          { type: 'grantItem', itemId: 'forge_key', amount: 1, oneTimeId: 'cs09_forge_key' },
          { type: 'grantAbility', ability: 'advancedLantern' },
          { type: 'grantAbility', ability: 'seasonBurst' },
          { type: 'advanceQuest', questId: 'forge_conduits', objectiveId: 'defeat_forge_warden' },
          {
            type: 'toast',
            text: 'Unlocked: Forge Key, Advanced Lantern & Season Burst [F]! Citadel Lift Active!',
          },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS10 */
  CS10: {
    id: 'CS10',
    title: 'Ascent to the Sky Citadel',
    subtitle: 'Chapter V — Above the Clouds',
    skippable: true,
    once: true,
    estimatedSeconds: 14,
    requiredEffects: [
      {
        id: 'cs10_flags',
        actions: [
          { type: 'setFlag', flag: 'cs10_seen', value: true },
          { type: 'startQuest', questId: 'citadel_engine' },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', music: 'citadel', sfx: 'bell', mood: 'frost' },
      { type: 'titleCard', title: 'SKY CITADEL', subtitle: 'The Season Engine Awaits', durationMs: 2000 },
      { type: 'camera', zoom: 1.08, durationMs: 800 },
      {
        type: 'say',
        speakerId: 'echo',
        speakerName: 'The Echo',
        role: 'At the Citadel Gate',
        portraitKey: PORTRAITS.echo,
        text: 'Above the storms, the aurora hums over the Season Engine. Every sigil you carried brought you to this threshold.',
        durationMs: 3800,
        mood: 'frost',
      },
      {
        type: 'say',
        speakerId: 'echo',
        speakerName: 'The Echo',
        role: 'At the Citadel Gate',
        portraitKey: PORTRAITS.echo,
        text: 'Beyond these wind corridors waits the Pale Keeper. Remember both lessons of your Lantern—heat to heal, frost to hold.',
        durationMs: 3800,
        mood: 'memory',
      },
      {
        type: 'effect',
        id: 'cs10_flags',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs10_seen', value: true },
          { type: 'startQuest', questId: 'citadel_engine' },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS11 */
  CS11: {
    id: 'CS11',
    title: 'The Pale Keeper',
    subtitle: 'Final Confrontation',
    skippable: true,
    once: true,
    estimatedSeconds: 12,
    requiredEffects: [
      {
        id: 'cs11_flags',
        actions: [{ type: 'setFlag', flag: 'cs11_seen', value: true }],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', music: 'boss', sfx: 'frost', mood: 'ominous' },
      { type: 'camera', zoom: 1.15, durationMs: 700 },
      {
        type: 'say',
        speakerId: 'pale_keeper',
        speakerName: 'The Pale Keeper',
        role: 'Warden of the Season Engine',
        portraitKey: PORTRAITS.pale_keeper,
        text: 'You believe I ended the seasons. You have not seen what sleeps beneath them.',
        durationMs: 3800,
        mood: 'frost',
      },
      {
        type: 'say',
        speakerId: 'pale_keeper',
        speakerName: 'The Pale Keeper',
        role: 'Warden of the Season Engine',
        portraitKey: PORTRAITS.pale_keeper,
        text: 'If you would claim this Engine, prove your flame is steady enough to keep the door closed!',
        durationMs: 3600,
        mood: 'ominous',
      },
      {
        type: 'effect',
        id: 'cs11_flags',
        requiredOnSkip: true,
        actions: [{ type: 'setFlag', flag: 'cs11_seen', value: true }],
      },
      { type: 'camera', zoom: 1, durationMs: 350 },
      { type: 'letterbox', visible: false, durationMs: 200 },
    ],
  },

  /* ------------------------------------------------------------------ CS12 */
  CS12: {
    id: 'CS12',
    title: 'The Keeper’s Sacrifice',
    subtitle: 'Truth of the Long Winter',
    isMemory: true,
    skippable: true,
    once: true,
    estimatedSeconds: 18,
    requiredEffects: [
      {
        id: 'cs12_rewards',
        actions: [
          { type: 'setFlag', flag: 'cs12_seen', value: true },
          { type: 'setFlag', flag: 'pale_keeper_truth', value: true },
          { type: 'grantItem', itemId: 'keeper_oath', amount: 1, oneTimeId: 'cs12_keeper_oath' },
          { type: 'advanceQuest', questId: 'citadel_engine', objectiveId: 'defeat_pale_keeper' },
          { type: 'toast', text: 'Obtained: Keeper Oath — Approach the Season Engine!' },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', music: 'memory', sfx: 'memory', mood: 'memory' },
      { type: 'camera', zoom: 1.14, durationMs: 700 },
      {
        type: 'say',
        speakerId: 'pale_keeper',
        speakerName: 'The Pale Keeper',
        role: 'Warden of the Season Engine',
        portraitKey: PORTRAITS.pale_keeper,
        text: 'My helm cracks... and at last you see the frost-burned scars beneath. I gave my own warmth to freeze the breach the night the bells stopped.',
        durationMs: 4200,
        mood: 'memory',
      },
      {
        type: 'say',
        speakerId: 'pale_keeper',
        speakerName: 'The Pale Keeper',
        role: 'Warden of the Season Engine',
        portraitKey: PORTRAITS.pale_keeper,
        text: 'You hold both cold and fire without breaking. Take the Keeper Oath—my watch is yours now.',
        durationMs: 3800,
        mood: 'frost',
      },
      { type: 'sound', sfx: 'relic', mood: 'hopeful' },
      {
        type: 'say',
        speakerId: 'pale_keeper',
        speakerName: 'The Pale Keeper',
        role: 'Warden of the Season Engine',
        portraitKey: PORTRAITS.pale_keeper,
        text: 'Freeze the fractured conduit first... only then kindle the heart. Do not wake what waits below.',
        durationMs: 3800,
        mood: 'warm',
      },
      {
        type: 'effect',
        id: 'cs12_rewards',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs12_seen', value: true },
          { type: 'setFlag', flag: 'pale_keeper_truth', value: true },
          { type: 'grantItem', itemId: 'keeper_oath', amount: 1, oneTimeId: 'cs12_keeper_oath' },
          { type: 'advanceQuest', questId: 'citadel_engine', objectiveId: 'defeat_pale_keeper' },
          { type: 'toast', text: 'Obtained: Keeper Oath — Approach the Season Engine!' },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS13 */
  CS13: {
    id: 'CS13',
    title: 'The Season Engine',
    subtitle: 'Preserve the Seal · Kindle the Heart',
    skippable: true,
    once: true,
    estimatedSeconds: 18,
    requiredEffects: [
      {
        id: 'cs13_balance',
        actions: [
          { type: 'setFlag', flag: 'cs13_seen', value: true },
          { type: 'setFlag', flag: 'engine_balanced', value: true },
          { type: 'advanceQuest', questId: 'citadel_engine', objectiveId: 'balance_season_engine' },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 250 },
      { type: 'sound', music: 'citadel', sfx: 'chime', mood: 'frost' },
      { type: 'camera', zoom: 1.14, durationMs: 700 },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Season Engine Altar',
        text: 'Five seals hover around the cracked Heart Crystal. Dark ripples pulse behind the lower conduit—while the upper core waits for warmth.',
        durationMs: 4000,
        mood: 'ominous',
      },
      {
        type: 'waitForInput',
        prompt: 'Channel Seasonal Resonance into the Season Engine:',
        choices: [
          {
            id: 'balanced_restoration',
            label: '❄️ Preserve the Cracked Vein, then 🔥 Kindle the Intact Core',
            actions: [
              { type: 'setFlag', flag: 'ending_choice_balanced', value: true },
              { type: 'toast', text: 'Frost seals the breach; warm ember flows across Elarune.' },
            ],
          },
          {
            id: 'cautious_ember',
            label: '🔥 Share a Measured Ember while Holding the Winter Lock',
            actions: [
              { type: 'setFlag', flag: 'ending_choice_measured', value: true },
              { type: 'toast', text: 'A gentle controlled thaw warms the distant hearths.' },
            ],
          },
        ],
      },
      { type: 'sound', sfx: 'frost', mood: 'frost' },
      { type: 'sound', sfx: 'ember', mood: 'warm' },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Controlled Restoration',
        text: 'Blue rime binds the fracture tight. Warm gold spirals outward across the five realms—not an endless summer, but a living breath.',
        durationMs: 4200,
        mood: 'hopeful',
      },
      {
        type: 'effect',
        id: 'cs13_balance',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs13_seen', value: true },
          { type: 'setFlag', flag: 'engine_balanced', value: true },
          { type: 'advanceQuest', questId: 'citadel_engine', objectiveId: 'balance_season_engine' },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 250 },
    ],
  },

  /* ------------------------------------------------------------------ CS14 */
  CS14: {
    id: 'CS14',
    title: 'The Last Ember',
    subtitle: 'Mystery Ending',
    skippable: true,
    once: true,
    estimatedSeconds: 22,
    requiredEffects: [
      {
        id: 'cs14_ending',
        actions: [
          { type: 'setFlag', flag: 'cs14_seen', value: true },
          { type: 'setFlag', flag: 'ending_reached', value: true },
          { type: 'setFlag', flag: 'postgame_unlocked', value: true },
          { type: 'completeQuest', questId: 'citadel_engine' },
        ],
      },
    ],
    steps: [
      { type: 'letterbox', visible: true, durationMs: 300 },
      { type: 'sound', music: 'ending', sfx: 'chime', mood: 'hopeful' },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Epilogue',
        text: 'Winter was the lock. The Engine was the door.',
        durationMs: 3800,
        mood: 'frost',
      },
      {
        type: 'say',
        speakerId: 'narrator',
        speakerName: 'Frostfall Village',
        text: 'Far below the spires, snow softens around Frostfall’s hearth—and beneath a melted drift, a single small green sprout lifts toward the sky.',
        durationMs: 4400,
        mood: 'hopeful',
      },
      { type: 'sound', sfx: 'bell', mood: 'ominous' },
      {
        type: 'say',
        speakerId: 'echo',
        speakerName: 'The Echo',
        role: 'Beyond the Seal',
        portraitKey: PORTRAITS.echo,
        text: 'Yet deep behind the sealed chamber, in a rhythm no clockwork ever kept... a distant bell rings once, all on its own.',
        durationMs: 4600,
        mood: 'ominous',
      },
      { type: 'titleCard', title: 'DECODIFY — THE LAST EMBER', subtitle: 'Winter was the lock. The Engine was the door.', durationMs: 3200 },
      {
        type: 'effect',
        id: 'cs14_ending',
        requiredOnSkip: true,
        actions: [
          { type: 'setFlag', flag: 'cs14_seen', value: true },
          { type: 'setFlag', flag: 'ending_reached', value: true },
          { type: 'setFlag', flag: 'postgame_unlocked', value: true },
          { type: 'completeQuest', questId: 'citadel_engine' },
        ],
      },
      { type: 'camera', zoom: 1, durationMs: 400 },
      { type: 'letterbox', visible: false, durationMs: 300 },
    ],
  },
};

export const ALL_CUTSCENE_IDS: CutsceneId[] = [
  'CS00',
  'CS01',
  'CS02',
  'CS03',
  'CS04',
  'CS05',
  'CS06',
  'CS07',
  'CS08',
  'CS09',
  'CS10',
  'CS11',
  'CS12',
  'CS13',
  'CS14',
];

export function getCutsceneDef(id: CutsceneId): CutsceneDef {
  return CUTSCENES[id];
}
