import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import type { CutsceneId, QuestId } from '@/types';

export interface JournalQuestEntry {
  id: QuestId;
  title: string;
  region: string;
  giver: string;
  objective: string;
  status: 'locked' | 'active' | 'completed';
  progress?: number;
  target?: number;
  rewardText?: string;
}

export interface JournalLoreEntry {
  id: string;
  title: string;
  region: string;
  text: string;
  gateHint?: string;
  discovered: boolean;
}

export interface JournalMemoryEntry {
  cutsceneId: CutsceneId;
  title: string;
  summary: string;
  seen: boolean;
  replayable?: boolean;
}

export interface JournalSnapshot {
  quests: JournalQuestEntry[];
  lore: JournalLoreEntry[];
  memories: JournalMemoryEntry[];
}

export interface JournalCallbacks {
  onReplayMemory?: (cutsceneId: CutsceneId) => void;
  onSwitchToInventory?: () => void;
  onClose?: () => void;
}

type JournalTab = 'quests' | 'lore' | 'memories';

export const DEFAULT_JOURNAL_QUESTS: JournalQuestEntry[] = [
  {
    id: 'frostfall_bell',
    title: 'Silence of the Bell Tower',
    region: 'Frostfall Kingdom',
    giver: 'Sella',
    objective: 'Reach the Bell Tower and recover the Frost Sigil from the Frost Warden.',
    status: 'active',
    progress: 0,
    target: 1,
    rewardText: 'Frost Sigil · Dash Core · Ember Bolt',
  },
  {
    id: 'whisperwood_roots',
    title: 'Life Under Ice',
    region: 'Whisperwood',
    giver: 'Root-Mother Aerin',
    objective: 'Awaken the three living roots beneath the canopy and best the Rootbound Beast.',
    status: 'locked',
    progress: 0,
    target: 3,
    rewardText: 'Root Sigil · Rootstep Wall-Jump',
  },
  {
    id: 'crystal_memories',
    title: 'The Broken Memory',
    region: 'Crystal Depths',
    giver: 'The Echo',
    objective: 'Decode three resonant memory glyphs to reconstruct the night of the fracture.',
    status: 'locked',
    progress: 0,
    target: 3,
    rewardText: 'Crystal Memory Shard · Echo Sight · Double Jump',
  },
  {
    id: 'forge_conduits',
    title: 'The Cost of Repair',
    region: 'Ember Forge',
    giver: 'Ivor',
    objective: 'Restore three thermal conduits using Kindle and Preserve to repair the Citadel lift.',
    status: 'locked',
    progress: 0,
    target: 3,
    rewardText: 'Forge Key · Advanced Lantern · Season Burst',
  },
  {
    id: 'citadel_engine',
    title: 'Winter Was the Lock',
    region: 'Sky Citadel',
    giver: 'The Pale Keeper',
    objective: 'Ascend to the Season Engine, face the Pale Keeper, and seal the fracture.',
    status: 'locked',
    progress: 0,
    target: 1,
    rewardText: 'Keeper Oath · Elarune Restored',
  },
  {
    id: 'cartographer_maps',
    title: 'Charting the Long Winter',
    region: 'All Realms',
    giver: 'Tavi',
    objective: 'Acquire regional maps from Tavi to reveal hidden paths and backtracking gates.',
    status: 'active',
    progress: 0,
    target: 5,
    rewardText: 'Reveals secret rooms & gate hints',
  },
];

export const DEFAULT_JOURNAL_MEMORIES: JournalMemoryEntry[] = [
  { cutsceneId: 'CS00', title: 'CS00 · The Night the Bells Stopped', summary: 'The Heart Crystal fractures; a gloved hand presses the Ember Lantern into young Kio’s grasp.', seen: true, replayable: true },
  { cutsceneId: 'CS01', title: 'CS01 · Sella at the Hearth', summary: 'Sella entrusts Kio with restoring Frostfall’s warmth while keeping older truths unspoken.', seen: false, replayable: true },
  { cutsceneId: 'CS02', title: 'CS02 · Bell Tower Memory', summary: 'A playable echo shows the Frost Warden shielding fleeing villagers before winter bound him.', seen: false, replayable: true },
  { cutsceneId: 'CS04', title: 'CS04 · Frozen Roots Flashback', summary: 'The Pale Keeper froze Whisperwood’s heart-root to halt a dark thread creeping through the sap.', seen: false, replayable: true },
  { cutsceneId: 'CS06', title: 'CS06 · Crystal Archive Fracture', summary: 'In the shattered vault, Kio recognizes their own child’s hand carrying the Ember Lantern.', seen: false, replayable: true },
  { cutsceneId: 'CS08', title: 'CS08 · Ivor’s Confession', summary: 'Ivor admits he opened the Engine bypass to save failing harvests — and broke the seal.', seen: false, replayable: true },
  { cutsceneId: 'CS11', title: 'CS11 · The Pale Keeper’s Vigil', summary: '“You believe I ended the seasons. You have not seen what sleeps beneath them.”', seen: false, replayable: true },
  { cutsceneId: 'CS14', title: 'CS14 · The Last Ember', summary: 'A green shoot rises beneath softening snow. Behind the sealed door, a distant bell rings.', seen: false, replayable: true },
];

export const DEFAULT_JOURNAL_LORE: JournalLoreEntry[] = [
  {
    id: 'lore_lantern',
    title: 'The Ember Lantern',
    region: 'Frostfall Kingdom',
    text: 'Attuned to both warmth and frost. Press [T] to shift between Kindle (melts ice, reveals glyphs) and Preserve (freezes streams, steadies forge vents).',
    gateHint: 'Seasonal Resonance switches open sealed ice barriers and water bridges.',
    discovered: true,
  },
  {
    id: 'lore_frost_gate',
    title: 'Northern Bell Gate',
    region: 'Frostfall Kingdom',
    text: 'The gate to Whisperwood answers only to the Frost Sigil kept inside the Bell Tower.',
    gateHint: 'Requires: Frost Sigil (Frost Warden).',
    discovered: true,
  },
  {
    id: 'lore_root_seal',
    title: 'Whisperwood Sap Channels',
    region: 'Whisperwood',
    text: 'Living roots sleep under translucent frost rather than rot. Freezing the falls reveals ledges to the Crystal Depths.',
    gateHint: 'Requires: Root Sigil + Rootstep Wall-Jump.',
    discovered: false,
  },
  {
    id: 'lore_bypass',
    title: 'Notes on the Engine Bypass',
    region: 'Crystal Depths',
    text: 'An apprentice ledger signed “I.” records an attempt to draw spring early from the Season Engine core.',
    gateHint: 'Requires: Crystal Memory Shard + Echo Sight.',
    discovered: false,
  },
  {
    id: 'lore_hollow_thaw',
    title: 'The Hollow Thaw',
    region: 'Sky Citadel',
    text: 'Margins scratched into the Keeper’s tablet warn: “Never melt the lowest chamber. Winter was the lock.”',
    gateHint: 'Requires: Forge Key + Keeper Oath.',
    discovered: false,
  },
];

/**
 * Journal overlay for Active/Completed Quests, Lore & Gate Clues, and Echo Memories.
 * Accessible directly via `N` or linked from InventoryPanel and PauseScene.
 */
export class JournalPanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private contentContainer: Phaser.GameObjects.Container;
  private tabButtons: Record<JournalTab, { bg: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text }> =
    {} as Record<JournalTab, { bg: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text }>;

  private activeTab: JournalTab = 'quests';
  private openState = false;
  private openedAt = 0;
  private snapshot: JournalSnapshot = {
    quests: DEFAULT_JOURNAL_QUESTS,
    lore: DEFAULT_JOURNAL_LORE,
    memories: DEFAULT_JOURNAL_MEMORIES,
  };
  private callbacks: JournalCallbacks = {};
  private selectedIndex = 0;
  private keyHandler?: (event: KeyboardEvent) => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    const backdrop = scene.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x040812, 0.78)
      .setOrigin(0)
      .setInteractive();

    const panelW = 820;
    const panelH = 446;
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;

    const panelBg = scene.add
      .rectangle(cx, cy, panelW, panelH, 0x091324, 0.97)
      .setOrigin(0.5)
      .setStrokeStyle(2, 0xd8a85a, 0.8);

    const headerTitle = scene.add
      .text(cx - panelW / 2 + 24, cy - panelH / 2 + 20, 'CHRONICLE OF ELARUNE', {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffe5a3',
      })
      .setOrigin(0, 0);

    const closeBtn = scene.add
      .text(cx + panelW / 2 - 22, cy - panelH / 2 + 22, '✕ ESC', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9dcf2',
        backgroundColor: '#1a2840',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.close(true));

    const bagBtn = scene.add
      .text(cx + panelW / 2 - 96, cy - panelH / 2 + 22, 'I Bag', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#a8f0ff',
        backgroundColor: '#15253a',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.close(false);
        this.callbacks.onSwitchToInventory?.();
      });

    const tabDefs: Array<{ id: JournalTab; label: string }> = [
      { id: 'quests', label: 'Regional Quests' },
      { id: 'lore', label: 'Lore & Gate Clues' },
      { id: 'memories', label: 'Echo Memories' },
    ];

    const tabNodes: Phaser.GameObjects.GameObject[] = [];
    tabDefs.forEach((tab, idx) => {
      const tx = cx - panelW / 2 + 114 + idx * 184;
      const ty = cy - panelH / 2 + 68;
      const bg = scene.add
        .rectangle(tx, ty, 172, 30, 0x15233a, 0.95)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, 0x5c7fa8, 0.65)
        .setInteractive({ useHandCursor: true });
      const text = scene.add
        .text(tx, ty, tab.label, {
          fontFamily: GAME.FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#dcecff',
        })
        .setOrigin(0.5);

      bg.on('pointerdown', () => {
        this.activeTab = tab.id;
        this.selectedIndex = 0;
        this.render();
      });

      this.tabButtons[tab.id] = { bg, text };
      tabNodes.push(bg, text);
    });

    this.contentContainer = scene.add.container(cx - panelW / 2 + 24, cy - panelH / 2 + 96);

    const footer = scene.add
      .text(
        cx,
        cy + panelH / 2 - 18,
        '←/→ Switch Section   ·   ↑/↓ Select   ·   ENTER Replay Memory   ·   I Inventory   ·   ESC Close',
        {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#9db7d4',
        },
      )
      .setOrigin(0.5);

    this.container = scene.add
      .container(0, 0, [
        backdrop,
        panelBg,
        headerTitle,
        closeBtn,
        bagBtn,
        ...tabNodes,
        this.contentContainer,
        footer,
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 18)
      .setVisible(false);

    this.keyHandler = (event: KeyboardEvent) => this.handleKey(event);
    scene.input.keyboard?.on('keydown', this.keyHandler);
  }

  open(snapshot?: Partial<JournalSnapshot>, callbacks: JournalCallbacks = {}): void {
    this.snapshot = {
      quests: snapshot?.quests && snapshot.quests.length > 0 ? snapshot.quests : DEFAULT_JOURNAL_QUESTS,
      lore: snapshot?.lore && snapshot.lore.length > 0 ? snapshot.lore : DEFAULT_JOURNAL_LORE,
      memories:
        snapshot?.memories && snapshot.memories.length > 0
          ? snapshot.memories
          : DEFAULT_JOURNAL_MEMORIES,
    };
    this.callbacks = callbacks;
    this.openState = true;
    this.openedAt = performance.now();
    this.selectedIndex = 0;
    this.container.setVisible(true);
    this.render();
  }

  close(emitEvent = false): void {
    if (!this.openState) return;
    this.openState = false;
    this.container.setVisible(false);
    this.callbacks.onClose?.();
    if (emitEvent) {
      bus.emit('ui:toggle', { panel: 'journal', open: false });
    }
  }

  isOpen(): boolean {
    return this.openState;
  }

  destroy(): void {
    if (this.keyHandler) {
      this.scene.input.keyboard?.off('keydown', this.keyHandler);
      this.keyHandler = undefined;
    }
    this.container.destroy(true);
  }

  private render(): void {
    // Update tab highlight
    (['quests', 'lore', 'memories'] as JournalTab[]).forEach((tab) => {
      const ref = this.tabButtons[tab];
      const active = tab === this.activeTab;
      ref.bg.setFillStyle(active ? 0x263d5e : 0x132033, 0.98);
      ref.bg.setStrokeStyle(active ? 2 : 1.5, active ? 0xffd27d : 0x4b698c, active ? 1 : 0.55);
      ref.text.setColor(active ? '#ffe9b3' : '#adc6e0');
    });

    this.contentContainer.removeAll(true);

    if (this.activeTab === 'quests') {
      this.renderQuests();
    } else if (this.activeTab === 'lore') {
      this.renderLore();
    } else {
      this.renderMemories();
    }
  }

  private renderQuests(): void {
    const visibleQuests = this.snapshot.quests;
    visibleQuests.forEach((q, idx) => {
      const y = idx * 52;
      const selected = idx === this.selectedIndex;
      const statusColor =
        q.status === 'completed' ? '#7ef2c2' : q.status === 'active' ? '#ffd27d' : '#73859c';
      const statusBadge =
        q.status === 'completed' ? 'COMPLETE' : q.status === 'active' ? 'ACTIVE' : 'UNDISCOVERED';

      const row = this.scene.add
        .rectangle(386, y + 22, 772, 46, selected ? 0x182b45 : 0x0f1c30, 0.95)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, selected ? 0xffd27d : 0x334d6e, selected ? 0.95 : 0.45)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          this.selectedIndex = idx;
          this.render();
        });

      const title = this.scene.add
        .text(14, y + 6, `${q.title}  ·  ${q.region}`, {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          fontStyle: 'bold',
          color: q.status === 'locked' ? '#7e90a8' : '#f2f8ff',
        })
        .setOrigin(0, 0);

      const progressSuffix =
        q.target && q.target > 1 && q.status !== 'locked'
          ? `  [${Math.min(q.progress ?? 0, q.target)}/${q.target}]`
          : '';

      const desc = this.scene.add
        .text(
          14,
          y + 25,
          q.status === 'locked' ? `Speak with ${q.giver} in ${q.region} to begin.` : `${q.objective}${progressSuffix}`,
          {
            fontFamily: GAME.FONT,
            fontSize: '12px',
            color: q.status === 'locked' ? '#63758c' : '#bfd8f2',
          },
        )
        .setOrigin(0, 0);

      const badge = this.scene.add
        .text(758, y + 8, statusBadge, {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: statusColor,
        })
        .setOrigin(1, 0);

      this.contentContainer.add([row, title, desc, badge]);
    });
  }

  private renderLore(): void {
    const list = this.snapshot.lore;
    list.forEach((entry, idx) => {
      const y = idx * 62;
      const selected = idx === this.selectedIndex;

      const row = this.scene.add
        .rectangle(386, y + 27, 772, 56, selected ? 0x182b45 : 0x0f1c30, 0.95)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, selected ? 0x8be4ff : 0x334d6e, selected ? 0.95 : 0.45)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          this.selectedIndex = idx;
          this.render();
        });

      const title = this.scene.add
        .text(
          14,
          y + 6,
          entry.discovered ? `${entry.title}  —  ${entry.region}` : `???  (${entry.region})`,
          {
            fontFamily: GAME.FONT,
            fontSize: '14px',
            fontStyle: 'bold',
            color: entry.discovered ? '#b3e8ff' : '#74869e',
          },
        )
        .setOrigin(0, 0);

      const text = this.scene.add
        .text(
          14,
          y + 25,
          entry.discovered ? entry.text : 'Explore deeper or decode Echo Relics to uncover this truth.',
          {
            fontFamily: GAME.FONT,
            fontSize: '11px',
            color: entry.discovered ? '#e3f0ff' : '#5f7187',
            wordWrap: { width: 744 },
          },
        )
        .setOrigin(0, 0);

      this.contentContainer.add([row, title, text]);
    });
  }

  private renderMemories(): void {
    const list = this.snapshot.memories;
    const cols = 2;
    const cardW = 378;
    const cardH = 72;
    list.slice(0, 8).forEach((mem, idx) => {
      const col = idx % cols;
      const rowIdx = Math.floor(idx / cols);
      const x = col * (cardW + 16);
      const y = rowIdx * (cardH + 8);
      const selected = idx === this.selectedIndex;

      const bg = this.scene.add
        .rectangle(x + cardW / 2, y + cardH / 2, cardW, cardH, selected ? 0x1f2345 : 0x10192d, 0.96)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, selected ? 0xc29cff : mem.seen ? 0x627ea8 : 0x2d3c52, selected ? 1 : 0.55)
        .setInteractive({ useHandCursor: mem.seen })
        .on('pointerover', () => {
          this.selectedIndex = idx;
          this.render();
        })
        .on('pointerdown', () => {
          if (mem.seen && mem.replayable && this.callbacks.onReplayMemory) {
            this.close(false);
            this.callbacks.onReplayMemory(mem.cutsceneId);
          }
        });

      const title = this.scene.add
        .text(x + 12, y + 8, mem.seen ? mem.title : `${mem.cutsceneId} · Unseen Echo`, {
          fontFamily: GAME.FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: mem.seen ? '#e6c8ff' : '#6c7c94',
        })
        .setOrigin(0, 0);

      const summary = this.scene.add
        .text(
          x + 12,
          y + 27,
          mem.seen ? mem.summary : 'Witness this memory during Kio’s journey across Elarune.',
          {
            fontFamily: GAME.FONT,
            fontSize: '11px',
            color: mem.seen ? '#d7e7fa' : '#596980',
            wordWrap: { width: cardW - 24 },
          },
        )
        .setOrigin(0, 0);

      this.contentContainer.add([bg, title, summary]);

      if (mem.seen && mem.replayable && this.callbacks.onReplayMemory) {
        const tag = this.scene.add
          .text(x + cardW - 10, y + 8, '▶ Replay', {
            fontFamily: GAME.MONO,
            fontSize: '10px',
            color: '#93f2d0',
          })
          .setOrigin(1, 0);
        this.contentContainer.add(tag);
      }
    });
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.openState || performance.now() - this.openedAt < 80) return;
    const tabs: JournalTab[] = ['quests', 'lore', 'memories'];
    switch (event.code) {
      case 'Escape':
      case 'KeyN':
        this.close(true);
        break;
      case 'KeyI':
        this.close(false);
        this.callbacks.onSwitchToInventory?.();
        break;
      case 'ArrowLeft':
      case 'KeyA': {
        const idx = (tabs.indexOf(this.activeTab) + tabs.length - 1) % tabs.length;
        this.activeTab = tabs[idx];
        this.selectedIndex = 0;
        this.render();
        break;
      }
      case 'ArrowRight':
      case 'KeyD': {
        const idx = (tabs.indexOf(this.activeTab) + 1) % tabs.length;
        this.activeTab = tabs[idx];
        this.selectedIndex = 0;
        this.render();
        break;
      }
      case 'ArrowUp':
      case 'KeyW':
        this.selectedIndex = Math.max(0, this.selectedIndex - 1);
        this.render();
        break;
      case 'ArrowDown':
      case 'KeyS': {
        const max =
          this.activeTab === 'quests'
            ? this.snapshot.quests.length - 1
            : this.activeTab === 'lore'
              ? this.snapshot.lore.length - 1
              : Math.min(7, this.snapshot.memories.length - 1);
        this.selectedIndex = Math.min(Math.max(0, max), this.selectedIndex + 1);
        this.render();
        break;
      }
      case 'Enter':
      case 'Space':
        if (this.activeTab === 'memories') {
          const mem = this.snapshot.memories[this.selectedIndex];
          if (mem?.seen && mem.replayable && this.callbacks.onReplayMemory) {
            this.close(false);
            this.callbacks.onReplayMemory(mem.cutsceneId);
          }
        }
        break;
    }
  }
}
