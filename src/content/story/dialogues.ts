import type {
  AbilityId,
  BiomeThemeName,
  BossId,
  CutsceneId,
  DialogueChoice,
  KeyItemId,
  NpcId,
  QuestId,
} from '@/types';
import type { QuestStatus } from '@/content/story/quests';

export type NpcServiceKind =
  | 'hearth_quest'
  | 'shop_aerin'
  | 'memory_replay'
  | 'blade_upgrade'
  | 'shop_tavi'
  | 'shop_brann'
  | 'none';

export interface NarrativeCondition {
  hasFlag?: string | string[];
  notFlag?: string | string[];
  bossDefeated?: BossId | BossId[];
  bossNotDefeated?: BossId | BossId[];
  questStatus?: { id: QuestId; status: QuestStatus | QuestStatus[] };
  questObjectivesReady?: QuestId;
  hasItem?: KeyItemId | KeyItemId[];
  hasAbility?: AbilityId | AbilityId[];
  minBossesDefeated?: number;
  minRelics?: number;
  seenCutscene?: CutsceneId;
  notSeenCutscene?: CutsceneId;
  inBiome?: BiomeThemeName;
}

export type NarrativeAction =
  | { type: 'setFlag'; flag: string; value?: boolean }
  | { type: 'startQuest'; questId: QuestId }
  | { type: 'advanceQuest'; questId: QuestId; objectiveId: string; nodeId?: string; amount?: number }
  | { type: 'completeQuest'; questId: QuestId }
  | { type: 'grantAbility'; ability: AbilityId }
  | { type: 'grantItem'; itemId: string; amount?: number; oneTimeId?: string }
  | { type: 'grantCrowns'; amount: number; oneTimeId?: string }
  | { type: 'openShop'; merchantId: NpcId; title: string }
  | { type: 'openUpgrade'; merchantId: NpcId; title: string }
  | { type: 'startCutscene'; cutsceneId: CutsceneId }
  | { type: 'healFull' }
  | { type: 'toast'; text: string }
  | { type: 'journalLore'; id: string; title: string; body: string };

export interface DialogueChoiceDef {
  id: string;
  label: string;
  action?: DialogueChoice['action'];
  nextNodeId?: string;
  condition?: NarrativeCondition;
  effects?: NarrativeAction[];
  closes?: boolean;
}

export interface DialogueNodeDef {
  id: string;
  /** Higher priority entry nodes win when multiple conditions match. */
  priority?: number;
  /** If true, eligible as a root greeting node when starting dialogue. */
  isEntry?: boolean;
  conditions?: NarrativeCondition;
  lines: string[];
  onEnterEffects?: NarrativeAction[];
  choices: DialogueChoiceDef[];
}

export interface NpcProfileDef {
  id: NpcId;
  name: string;
  role: string;
  portraitKey: string;
  accentColor: string;
  service: NpcServiceKind;
  defaultBiome: BiomeThemeName;
  nodes: DialogueNodeDef[];
}

/**
 * All 7 canonical Story NPCs for Decodify 2.0 with state-reactive dialogue
 * across boss defeats, quests, relics, revisits, and post-ending epilogue.
 */
export const NPC_DIALOGUES: Record<NpcId, NpcProfileDef> = {
  /* ================================================================= SELLA */
  sella: {
    id: 'sella',
    name: 'Sella the Snowkeeper',
    role: 'Snowkeeper of Frostfall',
    portraitKey: 'pack-npc-sella',
    accentColor: '#ffe49e',
    service: 'hearth_quest',
    defaultBiome: 'frostfall',
    nodes: [
      {
        id: 'sella_epilogue',
        isEntry: true,
        priority: 100,
        conditions: { hasFlag: 'ending_reached' },
        lines: [
          'Look beside the hearthstone, Kio. A pale green shoot broke through the frost at dawn.',
          'The bells are quiet, yet the air feels lighter than it has in twelve winters. Stay warm here as long as you wish.',
        ],
        choices: [
          {
            id: 'rest',
            label: 'Rest by Frostfall Hearth (Restore Warmth)',
            action: 'advance',
            effects: [
              { type: 'healFull' },
              { type: 'toast', text: 'Warmth restored at Frostfall Hearth.' },
            ],
            closes: true,
          },
          { id: 'ask_bell', label: 'Did you hear a distant bell?', action: 'advance', nextNodeId: 'sella_epilogue_bell' },
          { id: 'leave', label: 'Farewell for now', action: 'close', closes: true },
        ],
      },
      {
        id: 'sella_epilogue_bell',
        lines: [
          'A bell? No, child — Frostfall’s belfry is still cracked. If something rang, it came from far above the clouds... or far beneath them.',
          'Hold fast to your Lantern. Whatever you kept sealed, it remembers your name.',
        ],
        choices: [{ id: 'close', label: 'Leave quietly', action: 'close', closes: true }],
      },
      {
        id: 'sella_after_crystal_truth',
        isEntry: true,
        priority: 80,
        conditions: { hasFlag: 'crystal_archive_witnessed', notFlag: 'ending_reached' },
        lines: [
          'You saw the Archive recording... I knew that lantern would lead you back to the truth eventually.',
          'The night the bells stopped, an apprentice staggered out of the blizzard and pressed you—and that flame—into my arms. I swore I would hide you from the Engine.',
        ],
        onEnterEffects: [
          { type: 'setFlag', flag: 'sella_confessed_past', value: true },
          {
            type: 'journalLore',
            id: 'lore_sella_promise',
            title: 'Sella’s Promise',
            body: 'Sella sheltered child Kio the night the Heart Crystal shattered, keeping Kio’s past hidden to spare them the Engine’s burden.',
          },
        ],
        choices: [
          {
            id: 'rest',
            label: 'Rest by the Hearth',
            action: 'advance',
            effects: [{ type: 'healFull' }],
            closes: true,
          },
          { id: 'forgive', label: 'You kept the flame alive, Sella', action: 'advance', nextNodeId: 'sella_comfort' },
          { id: 'close', label: 'I must press on', action: 'close', closes: true },
        ],
      },
      {
        id: 'sella_comfort',
        lines: [
          'Oh, Kio... If Ivor truly broke the ring and the Pale Keeper sealed the wound, then be wiser than all of us. Do not rush to melt everything at once.',
        ],
        choices: [{ id: 'close', label: 'I will remember', action: 'close', closes: true }],
      },
      {
        id: 'sella_quest_turnin',
        isEntry: true,
        priority: 70,
        conditions: {
          bossDefeated: 'frost_warden',
          questStatus: { id: 'frostfall_bell', status: ['not_started', 'active'] },
        },
        lines: [
          'You carry the Frost Sigil—and your eyes are heavy. Tell me what you saw in the Bell Tower.',
          'He wasn’t hunting us... The Frost Warden held the bridge so Frostfall’s families could escape the storm. All these years, we cursed a shield.',
        ],
        choices: [
          {
            id: 'complete_bell',
            label: 'Claim Reward — Complete "The Silent Bell Tower"',
            action: 'quest',
            effects: [
              { type: 'completeQuest', questId: 'frostfall_bell' },
              { type: 'healFull' },
            ],
            nextNodeId: 'sella_after_warden_guidance',
          },
          { id: 'close', label: 'Speak later', action: 'close', closes: true },
        ],
      },
      {
        id: 'sella_after_warden_guidance',
        isEntry: true,
        priority: 55,
        conditions: { bossDefeated: 'frost_warden' },
        lines: [
          'With the Frost Sigil and Dash Core, the northern road into Whisperwood will yield to you. Seek Root-Mother Aerin beneath the frozen boughs.',
          'And Kio... toggle your Lantern with [T]. Kindle melts old ice; Preserve turns rushing water into solid footing.',
        ],
        choices: [
          {
            id: 'rest',
            label: 'Warm up at Hearth (Full Warmth)',
            action: 'advance',
            effects: [{ type: 'healFull' }, { type: 'toast', text: 'Warmth restored.' }],
            closes: true,
          },
          { id: 'ask_lantern', label: 'Where did my Lantern really come from?', action: 'advance', nextNodeId: 'sella_deflect_past' },
          { id: 'close', label: 'Head north', action: 'close', closes: true },
        ],
      },
      {
        id: 'sella_quest_active',
        isEntry: true,
        priority: 40,
        conditions: { questStatus: { id: 'frostfall_bell', status: 'active' } },
        lines: [
          'The Bell Tower lies past the frozen bridge. Press [T] to shift your Ember Lantern between Kindle and Preserve.',
          'Watch the Frost Warden’s windups—dash through his ice wave or leap cleanly over it. Return here whenever you need the hearth.',
        ],
        choices: [
          {
            id: 'rest',
            label: 'Rest by Frostfall Hearth',
            action: 'advance',
            effects: [{ type: 'healFull' }, { type: 'toast', text: 'Warmth restored.' }],
            closes: true,
          },
          { id: 'ask_lantern', label: 'Ask about the Ember Lantern', action: 'advance', nextNodeId: 'sella_deflect_past' },
          { id: 'close', label: 'Back to the Bell Tower', action: 'close', closes: true },
        ],
      },
      {
        id: 'sella_first_meet',
        isEntry: true,
        priority: 10,
        lines: [
          'Your Ember Lantern still burns... Then Elarune’s last warmth did not die in the blizzard.',
          'Frostfall’s Bell Tower fell silent the night the Long Winter began. The Frost Warden holds the Frost Sigil at its summit—bring it back so the northern gate can open.',
        ],
        onEnterEffects: [{ type: 'setFlag', flag: 'talked_sella', value: true }],
        choices: [
          {
            id: 'accept_bell',
            label: 'Accept Quest: The Silent Bell Tower',
            action: 'quest',
            effects: [
              { type: 'startQuest', questId: 'frostfall_bell' },
              { type: 'setFlag', flag: 'hearth_restored', value: true },
            ],
            nextNodeId: 'sella_tutorial_tip',
          },
          { id: 'ask_lantern', label: 'How did I get this Lantern?', action: 'advance', nextNodeId: 'sella_deflect_past' },
          { id: 'close', label: 'Step into the snow', action: 'close', closes: true },
        ],
      },
      {
        id: 'sella_tutorial_tip',
        lines: [
          'Strike with [J/X], hold [Down+J] mid-air to pogo off spikes, and press [T] to switch your Lantern between Kindle and Preserve. Brann and Tavi are camped nearby if you need supplies or a map.',
        ],
        choices: [{ id: 'close', label: 'I am ready', action: 'close', closes: true }],
      },
      {
        id: 'sella_deflect_past',
        lines: [
          '...You were clutching it tightly when I found you at the village edge, small enough to shiver in my cloak. Some memories are kinder left sleeping under snow, Kio.',
        ],
        choices: [{ id: 'close', label: 'Leave the question for now', action: 'close', closes: true }],
      },
    ],
  },

  /* ====================================================== ROOT-MOTHER AERIN */
  aerin: {
    id: 'aerin',
    name: 'Root-Mother Aerin',
    role: 'Guardian of Whisperwood',
    portraitKey: 'pack-npc-aerin',
    accentColor: '#7ef2c2',
    service: 'shop_aerin',
    defaultBiome: 'whisperwood',
    nodes: [
      {
        id: 'aerin_epilogue',
        isEntry: true,
        priority: 100,
        conditions: { hasFlag: 'ending_reached' },
        lines: [
          'The deep roots drink thawed snow at last—slowly, gently, without waking the rot beneath.',
          'You chose balance over haste. Whisperwood’s remedies are always yours.',
        ],
        choices: [
          {
            id: 'open_shop',
            label: 'Browse Aerin’s Healing & Seed Grove',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'aerin', title: 'Aerin’s Living Grove' }],
            closes: true,
          },
          { id: 'close', label: 'Walk in peace', action: 'close', closes: true },
        ],
      },
      {
        id: 'aerin_quest_turnin',
        isEntry: true,
        priority: 75,
        conditions: {
          questObjectivesReady: 'whisperwood_roots',
          questStatus: { id: 'whisperwood_roots', status: 'active' },
        },
        lines: [
          'All three roots breathe again, and the Rootbound Beast rests! I doubted a bearer of flame—forgive an old guardian’s fear.',
          'Take this Heart Fragment and the freedom of my grove. My finest healing draughts and Ember Seeds are open to you.',
        ],
        choices: [
          {
            id: 'complete_roots',
            label: 'Complete Quest: Three Living Roots',
            action: 'quest',
            effects: [{ type: 'completeQuest', questId: 'whisperwood_roots' }],
            nextNodeId: 'aerin_ally',
          },
          { id: 'close', label: 'Later', action: 'close', closes: true },
        ],
      },
      {
        id: 'aerin_ally',
        isEntry: true,
        priority: 55,
        conditions: { bossDefeated: 'rootbound_beast' },
        lines: [
          'With Rootstep wall-jumping and the Root Sigil, you can scale both the Crystal Depths descent and the hidden shortcut back to Frostfall’s Bell Tower.',
          'Remember what the canopy showed you: the Pale Keeper froze that bough to stop a darker blight.',
        ],
        choices: [
          {
            id: 'open_shop',
            label: 'Open Healing & Seed Shop',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'aerin', title: 'Aerin’s Living Grove' }],
            closes: true,
          },
          {
            id: 'memory_hint',
            label: 'Ask about the Pale Keeper',
            action: 'advance',
            nextNodeId: 'aerin_keeper_hint',
          },
          { id: 'close', label: 'Farewell', action: 'close', closes: true },
        ],
      },
      {
        id: 'aerin_in_progress',
        isEntry: true,
        priority: 35,
        conditions: { questStatus: { id: 'whisperwood_roots', status: 'active' } },
        lines: [
          'Seek the three Living Roots hidden through the canopy and root caverns. Kindle melts their frost shell; Preserve stills the rushing sap-streams into bridges.',
          'If your warmth falters, my herb pouches and Ember Seeds may aid you.',
        ],
        choices: [
          {
            id: 'open_shop',
            label: 'Browse Healing & Seeds',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'aerin', title: 'Aerin’s Living Grove' }],
            closes: true,
          },
          { id: 'hint', label: 'Ask about the Guardian’s frost', action: 'advance', nextNodeId: 'aerin_keeper_hint' },
          { id: 'close', label: 'Continue searching', action: 'close', closes: true },
        ],
      },
      {
        id: 'aerin_first_meet',
        isEntry: true,
        priority: 10,
        lines: [
          'Hold your flame low, traveler. Winter did not kill Whisperwood’s roots—it only bade them sleep.',
          'Three ancient roots are choking beneath tangled ice, and the Rootbound Beast thrashes in pain. Rescue the three roots and calm the Beast, and I will stand beside you.',
        ],
        onEnterEffects: [{ type: 'setFlag', flag: 'talked_aerin', value: true }],
        choices: [
          {
            id: 'accept_roots',
            label: 'Accept Quest: Three Living Roots',
            action: 'quest',
            effects: [{ type: 'startQuest', questId: 'whisperwood_roots' }],
            nextNodeId: 'aerin_keeper_hint',
          },
          {
            id: 'open_shop',
            label: 'Browse Healing Supplies',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'aerin', title: 'Aerin’s Living Grove' }],
            closes: true,
          },
          { id: 'close', label: 'Step into the canopy', action: 'close', closes: true },
        ],
      },
      {
        id: 'aerin_keeper_hint',
        lines: [
          'I watched the Pale Keeper press a bare palm against a blackened tree the night the sky froze. The black thread stopped dead inside the rime. Ask yourself why.',
        ],
        choices: [{ id: 'close', label: 'I will see for myself', action: 'close', closes: true }],
      },
    ],
  },

  /* ============================================================== THE ECHO */
  echo: {
    id: 'echo',
    name: 'The Echo',
    role: 'Fragmented Memory of Elarune',
    portraitKey: 'pack-npc-echo',
    accentColor: '#a8d8ff',
    service: 'memory_replay',
    defaultBiome: 'crystal',
    nodes: [
      {
        id: 'echo_epilogue',
        isEntry: true,
        priority: 100,
        conditions: { hasFlag: 'ending_reached' },
        lines: [
          'The hearth warms, yet you heard it too—the bell ringing behind the sealed chamber.',
          '"Whatever happens, never let this flame die." Funny... I never told you those words. Only the child who held the Lantern should know them.',
        ],
        choices: [
          {
            id: 'replay_cs06',
            label: 'Replay Crystal Archive Memory (CS06)',
            action: 'memory',
            effects: [{ type: 'startCutscene', cutsceneId: 'CS06' }],
            closes: true,
          },
          { id: 'close', label: 'Step back in silence', action: 'close', closes: true },
        ],
      },
      {
        id: 'echo_citadel',
        isEntry: true,
        priority: 85,
        conditions: { inBiome: 'citadel' },
        lines: [
          'At the summit waits the Pale Keeper—the last lock holding Elarune’s wound closed.',
          'Listen closely when you reach the Season Engine: reckless heat will tear the door open. Freeze the cracked vein first, then kindle the heart.',
        ],
        onEnterEffects: [{ type: 'startQuest', questId: 'citadel_engine' }],
        choices: [
          {
            id: 'replay_cs08',
            label: 'Replay Ivor’s Confession (CS08)',
            action: 'memory',
            condition: { hasFlag: 'ivor_confession_witnessed' },
            effects: [{ type: 'startCutscene', cutsceneId: 'CS08' }],
            closes: true,
          },
          { id: 'close', label: 'Ascend to the Keeper', action: 'close', closes: true },
        ],
      },
      {
        id: 'echo_quest_turnin',
        isEntry: true,
        priority: 75,
        conditions: {
          questObjectivesReady: 'crystal_memories',
          questStatus: { id: 'crystal_memories', status: 'active' },
        },
        lines: [
          'Three resonant shrines, the Archive vision, and the Sentinel’s Shard... the timeline fits together at last.',
          'Ivor’s bypass cracked the Heart Crystal BEFORE winter fell. Descend to the Ember Forge and confront the mechanist who lit the spark.',
        ],
        choices: [
          {
            id: 'complete_memories',
            label: 'Complete Quest: Echoes of the Fracture',
            action: 'quest',
            effects: [{ type: 'completeQuest', questId: 'crystal_memories' }],
            nextNodeId: 'echo_after_crystal',
          },
          { id: 'close', label: 'Reflect quietly', action: 'close', closes: true },
        ],
      },
      {
        id: 'echo_after_crystal',
        isEntry: true,
        priority: 55,
        conditions: { bossDefeated: 'crystal_sentinel_prime' },
        lines: [
          'Echo Sight reveals hidden memory paths—including a crystal aqueduct leading straight back to Frostfall, and the sealed descent into Ember Forge.',
          'Hold [J] to unleash Rift Cleave when armored guardians raise their shields.',
        ],
        choices: [
          {
            id: 'replay_cs02',
            label: 'Replay Bell Tower Memory (CS02)',
            action: 'memory',
            condition: { hasFlag: 'bell_memory_witnessed' },
            effects: [{ type: 'startCutscene', cutsceneId: 'CS02' }],
            closes: true,
          },
          {
            id: 'replay_cs06',
            label: 'Replay Crystal Archive Memory (CS06)',
            action: 'memory',
            condition: { hasFlag: 'crystal_archive_witnessed' },
            effects: [{ type: 'startCutscene', cutsceneId: 'CS06' }],
            closes: true,
          },
          { id: 'close', label: 'Depart for the Forge', action: 'close', closes: true },
        ],
      },
      {
        id: 'echo_in_progress',
        isEntry: true,
        priority: 35,
        conditions: { questStatus: { id: 'crystal_memories', status: 'active' } },
        lines: [
          'Three resonant memory shrines sleep inside these prism shafts. Watch the crystal lasers—three pulses before each beam fires.',
          'And when you reach the Crystal Archive, look closely at the child’s hands.',
        ],
        choices: [
          { id: 'puzzle_hint', label: 'Ask for a Crystal Depths clue', action: 'advance', nextNodeId: 'echo_clue' },
          { id: 'close', label: 'Return to the prisms', action: 'close', closes: true },
        ],
      },
      {
        id: 'echo_first_meet',
        isEntry: true,
        priority: 10,
        lines: [
          'You seek spring in a locked world. Ask first why it was locked.',
          'The Heart Crystal shattered before the first snowflake touched Elarune. Decode three resonant memory shrines here, and see whose hand first held your Lantern.',
        ],
        onEnterEffects: [{ type: 'setFlag', flag: 'talked_echo', value: true }],
        choices: [
          {
            id: 'accept_memories',
            label: 'Accept Quest: Echoes of the Fracture',
            action: 'quest',
            effects: [{ type: 'startQuest', questId: 'crystal_memories' }],
            nextNodeId: 'echo_clue',
          },
          { id: 'close', label: 'Step into the crystal dark', action: 'close', closes: true },
        ],
      },
      {
        id: 'echo_clue',
        lines: [
          'Crystal Sentinels block frontal slashes—leap behind them, pogo from above, or pierce their guard with Ember Bolt [Q]. Memory remembers angles.',
        ],
        choices: [{ id: 'close', label: 'Understood', action: 'close', closes: true }],
      },
    ],
  },

  /* ===================================================== IVOR THE MECHANIST */
  ivor: {
    id: 'ivor',
    name: 'Ivor the Mechanist',
    role: 'Master Smith of Ember Forge',
    portraitKey: 'pack-npc-ivor',
    accentColor: '#ffad66',
    service: 'blade_upgrade',
    defaultBiome: 'forge',
    nodes: [
      {
        id: 'ivor_epilogue',
        isEntry: true,
        priority: 100,
        conditions: { hasFlag: 'ending_reached' },
        lines: [
          'You did what I could not, Kio—warmed Elarune without breaking the cage.',
          'My hammer still rings if you ever want your blade honed for the old Guardians’ rematches.',
        ],
        choices: [
          {
            id: 'upgrade',
            label: 'Open Blade Upgrade Workshop',
            action: 'upgrade',
            effects: [{ type: 'openUpgrade', merchantId: 'ivor', title: 'Ivor’s Forge Workshop' }],
            closes: true,
          },
          { id: 'close', label: 'Rest easy, Ivor', action: 'close', closes: true },
        ],
      },
      {
        id: 'ivor_quest_turnin',
        isEntry: true,
        priority: 75,
        conditions: {
          questObjectivesReady: 'forge_conduits',
          questStatus: { id: 'forge_conduits', status: 'active' },
        },
        lines: [
          'All three conduits steady, and the Forge Warden’s key in hand... The Sky Citadel lift is humming again.',
          'Listen to an old fool one last time: winter was never our enemy. Freeze the crack before you light the fire.',
        ],
        choices: [
          {
            id: 'complete_conduits',
            label: 'Complete Quest: The Cost of Repair',
            action: 'quest',
            effects: [{ type: 'completeQuest', questId: 'forge_conduits' }],
            nextNodeId: 'ivor_after_warden',
          },
          { id: 'close', label: 'Later', action: 'close', closes: true },
        ],
      },
      {
        id: 'ivor_after_warden',
        isEntry: true,
        priority: 55,
        conditions: { bossDefeated: 'forge_warden' },
        lines: [
          'The repaired lift links straight back to Frostfall as well as up to Sky Citadel. Let me temper your blade before you face the Pale Keeper.',
        ],
        choices: [
          {
            id: 'upgrade',
            label: 'Blade Upgrade Workshop (Tier I–III)',
            action: 'upgrade',
            effects: [{ type: 'openUpgrade', merchantId: 'ivor', title: 'Ivor’s Forge Workshop' }],
            closes: true,
          },
          { id: 'close', label: 'Ascend to the Citadel', action: 'close', closes: true },
        ],
      },
      {
        id: 'ivor_after_confession',
        isEntry: true,
        priority: 45,
        conditions: { hasFlag: 'ivor_confession_witnessed' },
        lines: [
          'Now you know what I did. The harvests were dying—I thought a bypass could coax one more spring from the Heart Crystal. Instead I cracked the seal.',
          'Bring me Crowns and I will forge your Resonance Blade sharper than anything in the Citadel. It is the least atonement I owe.',
        ],
        choices: [
          {
            id: 'upgrade',
            label: 'Blade Upgrade Workshop',
            action: 'upgrade',
            effects: [{ type: 'openUpgrade', merchantId: 'ivor', title: 'Ivor’s Forge Workshop' }],
            closes: true,
          },
          { id: 'close', label: 'Finish repairing the conduits', action: 'close', closes: true },
        ],
      },
      {
        id: 'ivor_in_progress',
        isEntry: true,
        priority: 30,
        conditions: { questStatus: { id: 'forge_conduits', status: 'active' } },
        lines: [
          'Use Preserve [T] to chill overheating steam vents and stabilize the three Forge Conduits, then Kindle the dead valves.',
          'Need more bite on your blade? Step up to the anvil.',
        ],
        choices: [
          {
            id: 'upgrade',
            label: 'Blade Upgrade Workshop',
            action: 'upgrade',
            effects: [{ type: 'openUpgrade', merchantId: 'ivor', title: 'Ivor’s Forge Workshop' }],
            closes: true,
          },
          { id: 'close', label: 'Back to the machinery', action: 'close', closes: true },
        ],
      },
      {
        id: 'ivor_first_meet',
        isEntry: true,
        priority: 10,
        lines: [
          'People blame the cold. Fools. The cold came AFTER the wound.',
          'If you mean to reach Sky Citadel, the lift needs three balanced conduits and the Forge Key. Help me steady the Forge, and my anvil is yours.',
        ],
        onEnterEffects: [{ type: 'setFlag', flag: 'talked_ivor', value: true }],
        choices: [
          {
            id: 'accept_conduits',
            label: 'Accept Quest: The Cost of Repair',
            action: 'quest',
            effects: [{ type: 'startQuest', questId: 'forge_conduits' }],
            nextNodeId: 'ivor_workshop_offer',
          },
          {
            id: 'upgrade',
            label: 'Open Blade Upgrade Workshop',
            action: 'upgrade',
            effects: [{ type: 'openUpgrade', merchantId: 'ivor', title: 'Ivor’s Forge Workshop' }],
            closes: true,
          },
          { id: 'close', label: 'Leave the forge', action: 'close', closes: true },
        ],
      },
      {
        id: 'ivor_workshop_offer',
        lines: [
          'Bring Ember Crowns anytime—I can hone your Resonance Blade through three tiers of temper. Watch the Forge Warden’s molten slams.',
        ],
        choices: [
          {
            id: 'upgrade',
            label: 'Upgrade Blade Now',
            action: 'upgrade',
            effects: [{ type: 'openUpgrade', merchantId: 'ivor', title: 'Ivor’s Forge Workshop' }],
            closes: true,
          },
          { id: 'close', label: 'Head into the conduits', action: 'close', closes: true },
        ],
      },
    ],
  },

  /* ================================================= TAVI THE CARTOGRAPHER */
  tavi: {
    id: 'tavi',
    name: 'Tavi the Cartographer',
    role: 'Traveling Mapmaker of Elarune',
    portraitKey: 'pack-npc-sella',
    accentColor: '#78e2ff',
    service: 'shop_tavi',
    defaultBiome: 'frostfall',
    nodes: [
      {
        id: 'tavi_epilogue',
        isEntry: true,
        priority: 100,
        conditions: { hasFlag: 'ending_reached' },
        lines: [
          'My ink doesn’t freeze on the nib anymore! Every buried road from Frostfall to Sky Citadel is charted.',
          'Still... there is one blank space on my parchment right beneath the Season Engine. Maybe nobody is meant to map it.',
        ],
        choices: [
          {
            id: 'open_maps',
            label: 'Browse Region Maps & Fragments',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'tavi', title: 'Tavi’s Cartography Pack' }],
            closes: true,
          },
          { id: 'close', label: 'Safe travels, Tavi', action: 'close', closes: true },
        ],
      },
      {
        id: 'tavi_atlas_turnin',
        isEntry: true,
        priority: 75,
        conditions: {
          questObjectivesReady: 'cartographer_maps',
          questStatus: { id: 'cartographer_maps', status: 'active' },
        },
        lines: [
          'Three full regions charted—look how all the old aqueducts loop straight back to Frostfall! Here, take this Echo Relic I found in an old mile-marker.',
        ],
        choices: [
          {
            id: 'complete_atlas',
            label: 'Complete Quest: Atlas of Forgotten Roads',
            action: 'quest',
            effects: [{ type: 'completeQuest', questId: 'cartographer_maps' }],
            closes: true,
          },
          {
            id: 'open_maps',
            label: 'Buy More Maps',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'tavi', title: 'Tavi’s Cartography Pack' }],
            closes: true,
          },
        ],
      },
      {
        id: 'tavi_in_crystal',
        isEntry: true,
        priority: 50,
        conditions: { inBiome: 'crystal' },
        lines: [
          'Found me down in the Crystal Depths! These prism tunnels bend compass needles in circles, but I sketched every shaft and secret aqueduct.',
          'Press [M] or [Tab] anytime to check your World Map.',
        ],
        choices: [
          {
            id: 'open_maps',
            label: 'Buy Region Maps & Map Fragments',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'tavi', title: 'Tavi’s Cartography Pack' }],
            closes: true,
          },
          { id: 'close', label: 'Keep sketching', action: 'close', closes: true },
        ],
      },
      {
        id: 'tavi_traveling',
        isEntry: true,
        priority: 35,
        conditions: { minBossesDefeated: 1 },
        lines: [
          'Once a path clears, I pack my tripod and follow right behind you! I’ve drafted fresh charts of the newly opened biome and its hidden backtrack doors.',
        ],
        choices: [
          {
            id: 'open_maps',
            label: 'Buy Region Maps & Map Fragments',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'tavi', title: 'Tavi’s Cartography Pack' }],
            closes: true,
          },
          {
            id: 'accept_atlas',
            label: 'Accept Side Quest: Atlas of Forgotten Roads',
            action: 'quest',
            condition: { questStatus: { id: 'cartographer_maps', status: 'not_started' } },
            effects: [{ type: 'startQuest', questId: 'cartographer_maps' }],
            closes: true,
          },
          { id: 'close', label: 'See you in the next realm', action: 'close', closes: true },
        ],
      },
      {
        id: 'tavi_first_meet',
        isEntry: true,
        priority: 10,
        lines: [
          'Hold still—don’t blow snow over my parchment! I’m Tavi. Every road in Elarune loops together if you know where the old shortcuts sleep.',
          'Pick up a Region Map and press [M] or [Tab] to view rooms, doors, and secret ledges. I’ll move ahead as you open new biomes!',
        ],
        onEnterEffects: [{ type: 'setFlag', flag: 'talked_tavi', value: true }],
        choices: [
          {
            id: 'open_maps',
            label: 'Open Tavi’s Map Stall',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'tavi', title: 'Tavi’s Cartography Pack' }],
            closes: true,
          },
          {
            id: 'accept_atlas',
            label: 'Accept Quest: Atlas of Forgotten Roads',
            action: 'quest',
            effects: [{ type: 'startQuest', questId: 'cartographer_maps' }],
            closes: true,
          },
          { id: 'close', label: 'Happy mapping', action: 'close', closes: true },
        ],
      },
    ],
  },

  /* ================================================= BRANN THE EMBER MERCHANT */
  brann: {
    id: 'brann',
    name: 'Brann the Ember Merchant',
    role: 'Keeper of the Trade Caravan',
    portraitKey: 'pack-npc-ivor',
    accentColor: '#ffd166',
    service: 'shop_brann',
    defaultBiome: 'frostfall',
    nodes: [
      {
        id: 'brann_epilogue',
        isEntry: true,
        priority: 100,
        conditions: { hasFlag: 'ending_reached' },
        lines: [
          'Caravans are already rolling out of Frostfall! My full stock of Vials, Tonics, and Ember Seeds is open to Elarune’s finest customer.',
        ],
        choices: [
          {
            id: 'open_shop',
            label: 'Open Brann’s Full Caravan Shop',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'brann', title: 'Brann’s Ember Caravan' }],
            closes: true,
          },
          { id: 'close', label: 'Good business, Brann', action: 'close', closes: true },
        ],
      },
      {
        id: 'brann_tier3',
        isEntry: true,
        priority: 60,
        conditions: { minBossesDefeated: 3 },
        lines: [
          'Three biome guardians felled—and the Forge roads are clear! I’ve unpacked my rarest Ember Seeds alongside fresh Warmth Vials and Ember Tonics.',
          'Equip Ember Seeds anytime in your Bag [I], and tap [1] or [2] in combat for quick consumables!',
        ],
        choices: [
          {
            id: 'open_shop',
            label: 'Open Expanded Ember Shop (Tier III)',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'brann', title: 'Brann’s Ember Caravan' }],
            closes: true,
          },
          { id: 'close', label: 'Back to the road', action: 'close', closes: true },
        ],
      },
      {
        id: 'brann_tier2',
        isEntry: true,
        priority: 35,
        conditions: { minBossesDefeated: 1 },
        lines: [
          'Word travels fast when a Guardian falls! My scouts salvaged new Ember Seeds from the thawed passes—take a look at the expanded stock.',
        ],
        choices: [
          {
            id: 'open_shop',
            label: 'Open Expanded Ember Shop (Tier II)',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'brann', title: 'Brann’s Ember Caravan' }],
            closes: true,
          },
          { id: 'close', label: 'Maybe later', action: 'close', closes: true },
        ],
      },
      {
        id: 'brann_first_meet',
        isEntry: true,
        priority: 10,
        lines: [
          'Warmth Vials, Ember Tonics, and genuine Ember Seeds—all priced fairly in Ember Crowns! Keep your satchel stocked before facing any Guardian.',
          'Clear more biomes and I’ll unpack rarer wares along the route.',
        ],
        onEnterEffects: [{ type: 'setFlag', flag: 'talked_brann', value: true }],
        choices: [
          {
            id: 'open_shop',
            label: 'Open Brann’s Ember Shop',
            action: 'shop',
            effects: [{ type: 'openShop', merchantId: 'brann', title: 'Brann’s Ember Caravan' }],
            closes: true,
          },
          { id: 'close', label: 'Save my Crowns for now', action: 'close', closes: true },
        ],
      },
    ],
  },

  /* ======================================================= THE PALE KEEPER */
  pale_keeper: {
    id: 'pale_keeper',
    name: 'The Pale Keeper',
    role: 'Warden of the Season Engine',
    portraitKey: 'pack-boss-pale',
    accentColor: '#d9ecff',
    service: 'none',
    defaultBiome: 'citadel',
    nodes: [
      {
        id: 'keeper_post_defeat',
        isEntry: true,
        priority: 80,
        conditions: { bossDefeated: 'pale_keeper' },
        lines: [
          'My frost fades... Take the Keeper Oath, child of the Ember Lantern.',
          'Winter was never meant to be your prison. Winter was the lock—the Engine was the door. Freeze the fractured vein first, or what sleeps beneath will wake.',
        ],
        onEnterEffects: [
          { type: 'setFlag', flag: 'pale_keeper_truth', value: true },
          { type: 'grantItem', itemId: 'keeper_oath', amount: 1, oneTimeId: 'npc_keeper_oath' },
        ],
        choices: [{ id: 'close', label: 'Step toward the Season Engine', action: 'close', closes: true }],
      },
      {
        id: 'keeper_pre_fight',
        isEntry: true,
        priority: 10,
        lines: [
          'You believe I ended the seasons. You have not seen what sleeps beneath them.',
          'If you carry enough restraint to hold both frost and flame, prove it upon my blade. Otherwise, leave the seal unbroken.',
        ],
        choices: [{ id: 'close', label: 'Raise the Ember Lantern', action: 'close', closes: true }],
      },
    ],
  },
};

/**
 * Determines which biome traveling cartographer Tavi currently camps in
 * as the player unlocks new regions.
 */
export function getTaviCurrentBiome(defeatedBosses: BossId[]): BiomeThemeName {
  const set = new Set(defeatedBosses);
  if (set.has('forge_warden')) return 'citadel';
  if (set.has('crystal_sentinel_prime')) return 'forge';
  if (set.has('rootbound_beast')) return 'crystal';
  if (set.has('frost_warden')) return 'whisperwood';
  return 'frostfall';
}

/**
 * Determines Brann's shop stock tier (1..3) as bosses are defeated.
 */
export function getBrannStockTier(defeatedBosses: BossId[]): 1 | 2 | 3 {
  const count = defeatedBosses.length;
  if (count >= 3) return 3;
  if (count >= 1) return 2;
  return 1;
}
