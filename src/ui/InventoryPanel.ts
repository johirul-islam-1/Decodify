import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import type { AbilityId, ConsumableId, EmberSeedId, KeyItemId } from '@/types';

export interface InventorySnapshot {
  crowns: number;
  lives: number;
  maxLives: number;
  energy: number;
  maxEnergy: number;
  bladeLevel: number; // 0..3
  vials: number;
  maxVials: number;
  tonics: number;
  maxTonics: number;
  heartFragments: number; // 0..3 progress toward next mask
  bellFragments: number; // 0..3 progress toward next energy upgrade
  relicCount: number;
  keys: KeyItemId[];
  ownedSeeds: EmberSeedId[];
  equippedSeeds: EmberSeedId[];
  maxSeedSlots: number;
  abilities: AbilityId[];
}

export interface InventoryCallbacks {
  onUseConsumable?: (id: ConsumableId) => { ok: boolean; message?: string };
  onToggleSeed?: (id: EmberSeedId) => { ok: boolean; message?: string };
  onOpenJournal?: () => void;
  onOpenMap?: () => void;
  onClose?: () => void;
  getSnapshot?: () => InventorySnapshot;
}

type InvTab = 'items' | 'seeds' | 'abilities';

const KEY_META: Array<{ id: KeyItemId; name: string; icon: keyof typeof PACK.icons; gateHint: string }> = [
  { id: 'frost_sigil', name: 'Frost Sigil', icon: 'sigilFrost', gateHint: 'Opens Northern Gate to Whisperwood' },
  { id: 'root_sigil', name: 'Root Sigil', icon: 'sigilRoot', gateHint: 'Opens Root Elevator to Crystal Depths' },
  { id: 'crystal_memory_shard', name: 'Crystal Memory Shard', icon: 'sigilCrystal', gateHint: 'Unlocks Crystal Archive & Forge route' },
  { id: 'forge_key', name: 'Forge Key', icon: 'forgeKey', gateHint: 'Powers the repaired Lift to Sky Citadel' },
  { id: 'keeper_oath', name: 'Keeper Oath', icon: 'citadelSeal', gateHint: 'Final seal for the Season Engine' },
];

const SEED_META: Array<{ id: EmberSeedId; name: string; cost: number; desc: string }> = [
  { id: 'warm_thread', name: 'Warm Thread', cost: 1, desc: '+1 bonus Warmth Mask capacity while equipped.' },
  { id: 'quick_wick', name: 'Quick Wick', cost: 1, desc: '-15% spell & attack recovery for faster combos.' },
  { id: 'winter_guard', name: 'Winter Guard', cost: 1, desc: '+35ms Winter Parry window & stronger stagger.' },
  { id: 'deep_lens', name: 'Deep Lens', cost: 1, desc: '+4 bonus Ember Energy per melee strike (+12 total).' },
  { id: 'root_grip', name: 'Root Grip', cost: 1, desc: 'Steadier wall-cling & wider downward pogo bounce.' },
  { id: 'coin_magnet', name: 'Coin Magnet', cost: 1, desc: 'Pulls nearby Ember Crowns & fragments toward Kio.' },
];

const ABILITY_META: Array<{ id: AbilityId | 'base_slash' | 'rekindle'; name: string; input: string; desc: string; alwaysUnlocked?: boolean }> = [
  { id: 'base_slash', name: 'Resonance Slash & 3-Hit Combo', input: 'J / X', desc: '12/14/20 combo, Up+J Rising Arc, Down+J Pogo.', alwaysUnlocked: true },
  { id: 'rekindle', name: 'Rekindle Focus Heal', input: 'V (30 Ember)', desc: 'Brief channel restores +1 Warmth Mask.', alwaysUnlocked: true },
  { id: 'dashCore', name: 'Dash Core', input: 'Shift / K', desc: 'Swift ember dash across gaps and hazards.' },
  { id: 'emberBolt', name: 'Ember Bolt', input: 'Q (25 Ember)', desc: 'Ranged fire-ice bolt (25 dmg).' },
  { id: 'wallJump', name: 'Rootstep Wall-Jump', input: 'Jump on Wall', desc: 'Cling and leap off vertical timber & stone walls.' },
  { id: 'winterParry', name: 'Winter Parry', input: 'L', desc: 'Timed guard deflects blows for 24 counter dmg + stagger.' },
  { id: 'echoSight', name: 'Echo Sight', input: 'Passive / T', desc: 'Reveals hidden memory paths and crystal inscriptions.' },
  { id: 'doubleJump', name: 'Echo Leap', input: 'Space (Air)', desc: 'Second mid-air jump to reach high sanctuaries.' },
  { id: 'chargedBlade', name: 'Rift Cleave', input: 'Hold J', desc: 'Charged armor-breaking strike (36 dmg).' },
  { id: 'advancedLantern', name: 'Advanced Lantern', input: 'T Mode', desc: 'Stronger Kindle/Preserve resonance & forge control.' },
  { id: 'seasonBurst', name: 'Season Burst', input: 'F (50 Ember)', desc: '45 dmg AoE shockwave that shatters shields & ice.' },
];

const BLADE_TIERS = [
  { level: 0, name: 'Apprentice Blade', mult: '1.0x (+0 dmg)' },
  { level: 1, name: 'Tempered Blade I', mult: '1.2x (+4 dmg)' },
  { level: 2, name: 'Resonant Blade II', mult: '1.4x (+8 dmg)' },
  { level: 3, name: 'Dawnforged Blade III', mult: '1.6x (+14 dmg)' },
];

/**
 * Tabbed Inventory modal toggled with `I`:
 *  1. Items & Keys (Permanent story keys, usable consumables, Heart/Bell fragments, Echo Relics)
 *  2. Ember Seeds (Equip/unequip passive seeds within slot cap)
 *  3. Abilities & Blade (8-move combat kit, movement upgrades, Blade Level I-III)
 *  + Direct jump links to Journal (`N`) and World Map (`M`).
 */
export class InventoryPanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private contentContainer: Phaser.GameObjects.Container;
  private feedbackText: Phaser.GameObjects.Text;
  private crownsText: Phaser.GameObjects.Text;
  private tabRefs: Record<InvTab, { bg: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text }> =
    {} as Record<InvTab, { bg: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text }>;

  private activeTab: InvTab = 'items';
  private openState = false;
  private openedAt = 0;
  private selectedIndex = 0;
  private snapshot: InventorySnapshot = this.defaultSnapshot();
  private callbacks: InventoryCallbacks = {};
  private keyHandler?: (event: KeyboardEvent) => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    const backdrop = scene.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x040812, 0.78)
      .setOrigin(0)
      .setInteractive();

    const panelW = 840;
    const panelH = 456;
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;

    const panelBg = scene.add
      .rectangle(cx, cy, panelW, panelH, 0x091324, 0.97)
      .setOrigin(0.5)
      .setStrokeStyle(2, 0xd8a85a, 0.82);

    const title = scene.add
      .text(cx - panelW / 2 + 24, cy - panelH / 2 + 18, "KIO'S PACK & RELICS", {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffe5a3',
      })
      .setOrigin(0, 0);

    this.crownsText = scene.add
      .text(cx + panelW / 2 - 220, cy - panelH / 2 + 22, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd27d',
      })
      .setOrigin(1, 0);

    const journalLink = scene.add
      .text(cx + panelW / 2 - 144, cy - panelH / 2 + 20, 'N Journal', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#e5c8ff',
        backgroundColor: '#211c3b',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.close(false);
        this.callbacks.onOpenJournal?.();
      });

    const mapLink = scene.add
      .text(cx + panelW / 2 - 78, cy - panelH / 2 + 20, 'M Map', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#a8f0ff',
        backgroundColor: '#13283d',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.close(false);
        this.callbacks.onOpenMap?.();
      });

    const closeBtn = scene.add
      .text(cx + panelW / 2 - 20, cy - panelH / 2 + 20, '✕ ESC', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#d4e2f4',
        backgroundColor: '#1a2840',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.close(true));

    const tabs: Array<{ id: InvTab; label: string }> = [
      { id: 'items', label: '1 · Items & Keys' },
      { id: 'seeds', label: '2 · Ember Seeds' },
      { id: 'abilities', label: '3 · Abilities & Blade' },
    ];

    const tabNodes: Phaser.GameObjects.GameObject[] = [];
    tabs.forEach((tab, idx) => {
      const tx = cx - panelW / 2 + 122 + idx * 204;
      const ty = cy - panelH / 2 + 64;
      const bg = scene.add
        .rectangle(tx, ty, 192, 30, 0x15233a, 0.96)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, 0x56779e, 0.65)
        .setInteractive({ useHandCursor: true });
      const label = scene.add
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

      this.tabRefs[tab.id] = { bg, text: label };
      tabNodes.push(bg, label);
    });

    this.contentContainer = scene.add.container(cx - panelW / 2 + 22, cy - panelH / 2 + 90);

    this.feedbackText = scene.add
      .text(cx, cy + panelH / 2 - 38, '', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#9af5d0',
      })
      .setOrigin(0.5);

    const footer = scene.add
      .text(
        cx,
        cy + panelH / 2 - 16,
        '←/→ Tab   ·   ↑/↓ Select   ·   ENTER Use / Equip   ·   N Journal   ·   M Map   ·   I / ESC Close',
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
        title,
        this.crownsText,
        journalLink,
        mapLink,
        closeBtn,
        ...tabNodes,
        this.contentContainer,
        this.feedbackText,
        footer,
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 16)
      .setVisible(false);

    this.keyHandler = (event: KeyboardEvent) => this.handleKey(event);
    scene.input.keyboard?.on('keydown', this.keyHandler);
  }

  open(snapshot?: Partial<InventorySnapshot>, callbacks: InventoryCallbacks = {}): void {
    this.callbacks = callbacks;
    this.snapshot = { ...this.defaultSnapshot(), ...(callbacks.getSnapshot?.() ?? {}), ...snapshot };
    this.openState = true;
    this.openedAt = performance.now();
    this.selectedIndex = 0;
    this.feedbackText.setText('');
    this.container.setVisible(true);
    this.render();
  }

  refresh(snapshot?: Partial<InventorySnapshot>): void {
    if (!this.openState) return;
    this.snapshot = { ...this.snapshot, ...(this.callbacks.getSnapshot?.() ?? {}), ...snapshot };
    this.render();
  }

  close(emitEvent = false): void {
    if (!this.openState) return;
    this.openState = false;
    this.container.setVisible(false);
    this.callbacks.onClose?.();
    if (emitEvent) {
      bus.emit('ui:toggle', { panel: 'inventory', open: false });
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

  private defaultSnapshot(): InventorySnapshot {
    return {
      crowns: 0,
      lives: 5,
      maxLives: 5,
      energy: 50,
      maxEnergy: 100,
      bladeLevel: 0,
      vials: 1,
      maxVials: 3,
      tonics: 1,
      maxTonics: 2,
      heartFragments: 0,
      bellFragments: 0,
      relicCount: 0,
      keys: [],
      ownedSeeds: [],
      equippedSeeds: [],
      maxSeedSlots: 2,
      abilities: [],
    };
  }

  private render(): void {
    this.crownsText.setText(`✦ ${this.snapshot.crowns} Ember Crowns`);

    (['items', 'seeds', 'abilities'] as InvTab[]).forEach((tab) => {
      const ref = this.tabRefs[tab];
      const active = tab === this.activeTab;
      ref.bg.setFillStyle(active ? 0x263d5e : 0x132033, 0.98);
      ref.bg.setStrokeStyle(active ? 2 : 1.5, active ? 0xffd27d : 0x4b698c, active ? 1 : 0.55);
      ref.text.setColor(active ? '#ffe9b3' : '#adc6e0');
    });

    this.contentContainer.removeAll(true);

    if (this.activeTab === 'items') {
      this.renderItemsTab();
    } else if (this.activeTab === 'seeds') {
      this.renderSeedsTab();
    } else {
      this.renderAbilitiesTab();
    }
  }

  private renderItemsTab(): void {
    // Left column: Permanent Story Keys
    this.contentContainer.add(
      this.scene.add.text(4, 0, 'ESSENTIAL STORY KEYS (Never sold or lost)', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ffd27d',
      }),
    );

    KEY_META.forEach((keyInfo, idx) => {
      const owned = this.snapshot.keys.includes(keyInfo.id);
      const y = 22 + idx * 56;
      const box = this.scene.add
        .rectangle(206, y + 24, 412, 50, owned ? 0x152740 : 0x0d1626, 0.95)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, owned ? 0x79d8ff : 0x2b3b52, owned ? 0.8 : 0.45);
      this.contentContainer.add(box);

      const texKey = PACK.icons[keyInfo.icon];
      if (this.scene.textures.exists(texKey)) {
        const icon = this.scene.add
          .image(28, y + 24, texKey)
          .setScale(0.95)
          .setAlpha(owned ? 1 : 0.25);
        this.contentContainer.add(icon);
      }

      this.contentContainer.add(
        this.scene.add.text(56, y + 7, owned ? keyInfo.name : `${keyInfo.name} (Unfound)`, {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          fontStyle: 'bold',
          color: owned ? '#ffffff' : '#6f829c',
        }),
      );
      this.contentContainer.add(
        this.scene.add.text(56, y + 26, keyInfo.gateHint, {
          fontFamily: GAME.FONT,
          fontSize: '11px',
          color: owned ? '#a8d5f5' : '#56677d',
        }),
      );
    });

    // Right column: Consumables (usable!) + Upgrade Fragments
    const rx = 434;
    this.contentContainer.add(
      this.scene.add.text(rx, 0, 'QUICK CONSUMABLES (Click or ENTER to Use)', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9af5d0',
      }),
    );

    const consumables: Array<{
      id: ConsumableId;
      name: string;
      hotkey: string;
      count: number;
      cap: number;
      desc: string;
      icon: keyof typeof PACK.icons;
    }> = [
      {
        id: 'warmth_vial',
        name: 'Warmth Vial',
        hotkey: '[1]',
        count: this.snapshot.vials,
        cap: this.snapshot.maxVials,
        desc: 'Restores +2 Warmth Masks immediately.',
        icon: 'warmthVial',
      },
      {
        id: 'ember_tonic',
        name: 'Ember Tonic',
        hotkey: '[2]',
        count: this.snapshot.tonics,
        cap: this.snapshot.maxTonics,
        desc: 'Restores +30 Ember Energy for spells & heal.',
        icon: 'lantern',
      },
    ];

    consumables.forEach((item, idx) => {
      const y = 22 + idx * 72;
      const selected = idx === this.selectedIndex;
      const canUse = item.count > 0;
      const bg = this.scene.add
        .rectangle(rx + 180, y + 32, 360, 64, selected ? 0x1c344f : 0x112036, 0.96)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, selected ? 0xffe08a : canUse ? 0x62b89a : 0x33445c, selected ? 1 : 0.65)
        .setInteractive({ useHandCursor: canUse })
        .on('pointerover', () => {
          this.selectedIndex = idx;
          this.render();
        })
        .on('pointerdown', () => this.useConsumable(item.id));

      this.contentContainer.add(bg);

      const texKey = PACK.icons[item.icon];
      if (this.scene.textures.exists(texKey)) {
        this.contentContainer.add(
          this.scene.add.image(rx + 28, y + 32, texKey).setScale(1).setAlpha(canUse ? 1 : 0.35),
        );
      }

      this.contentContainer.add(
        this.scene.add.text(rx + 56, y + 10, `${item.hotkey} ${item.name}  x${item.count}/${item.cap}`, {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          fontStyle: 'bold',
          color: canUse ? '#f4fbff' : '#7a8ba3',
        }),
      );
      this.contentContainer.add(
        this.scene.add.text(rx + 56, y + 30, item.desc, {
          fontFamily: GAME.FONT,
          fontSize: '11px',
          color: '#b7d4ed',
        }),
      );

      const useBtn = this.scene.add
        .text(rx + 346, y + 12, canUse ? 'USE' : 'EMPTY', {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: canUse ? '#8ff5cc' : '#6c7c94',
          backgroundColor: canUse ? '#193d32' : '#151e2c',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(1, 0);
      this.contentContainer.add(useBtn);
    });

    // Upgrade Fragments & Relics Summary
    const fragY = 178;
    this.contentContainer.add(
      this.scene.add.text(rx, fragY, 'UPGRADE FRAGMENTS & ECHO RELICS', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#a8e3ff',
      }),
    );

    const fragBox = this.scene.add
      .rectangle(rx + 180, fragY + 64, 360, 102, 0x0e1a2e, 0.96)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x3b597d, 0.65);
    this.contentContainer.add(fragBox);

    const summaryLines = [
      `Heart Fragments:   ${this.snapshot.heartFragments} / 3  (Warmth Max: ${this.snapshot.maxLives}/9)`,
      `Bell Fragments:    ${this.snapshot.bellFragments} / 3  (Ember Max: ${this.snapshot.maxEnergy}/160)`,
      `Echo Relics Found: ${this.snapshot.relicCount}`,
      `Current Warmth:    ${this.snapshot.lives}/${this.snapshot.maxLives}   ·   Ember: ${Math.round(this.snapshot.energy)}/${this.snapshot.maxEnergy}`,
    ];
    this.contentContainer.add(
      this.scene.add.text(rx + 14, fragY + 24, summaryLines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#dbe9fa',
        lineSpacing: 7,
      }),
    );
  }

  private renderSeedsTab(): void {
    const usedSlots = this.snapshot.equippedSeeds.length;
    const maxSlots = this.snapshot.maxSeedSlots;

    this.contentContainer.add(
      this.scene.add.text(
        4,
        0,
        `EMBER SEEDS (Passive Charms)  —  Active Slots: ${usedSlots} / ${maxSlots}`,
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffd27d',
        },
      ),
    );

    // Visual slot pips
    for (let i = 0; i < maxSlots; i++) {
      const filled = i < usedSlots;
      this.contentContainer.add(
        this.scene.add
          .circle(680 + i * 24, 8, 7, filled ? 0xffc857 : 0x1d2b40, 1)
          .setStrokeStyle(1.5, 0xffe8a3, filled ? 1 : 0.45),
      );
    }

    const cols = 2;
    const cardW = 388;
    const cardH = 84;

    SEED_META.forEach((seed, idx) => {
      const owned = this.snapshot.ownedSeeds.includes(seed.id);
      const equipped = this.snapshot.equippedSeeds.includes(seed.id);
      const selected = idx === this.selectedIndex;

      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = col * (cardW + 18);
      const y = 28 + row * (cardH + 12);

      const bg = this.scene.add
        .rectangle(
          x + cardW / 2,
          y + cardH / 2,
          cardW,
          cardH,
          equipped ? 0x1a3630 : selected ? 0x1b2d47 : 0x0f1b2e,
          0.96,
        )
        .setOrigin(0.5)
        .setStrokeStyle(
          selected ? 2.5 : 1.5,
          selected ? 0xffe08a : equipped ? 0x7ef2c2 : owned ? 0x567ba6 : 0x2b394d,
          selected ? 1 : 0.7,
        )
        .setInteractive({ useHandCursor: owned })
        .on('pointerover', () => {
          this.selectedIndex = idx;
          this.render();
        })
        .on('pointerdown', () => this.toggleSeed(seed.id, owned));

      this.contentContainer.add(bg);

      if (this.scene.textures.exists(PACK.icons.emberSeed)) {
        this.contentContainer.add(
          this.scene.add
            .image(x + 28, y + cardH / 2, PACK.icons.emberSeed)
            .setScale(1.05)
            .setAlpha(owned ? 1 : 0.25),
        );
      }

      this.contentContainer.add(
        this.scene.add.text(x + 56, y + 10, seed.name, {
          fontFamily: GAME.FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: owned ? '#ffffff' : '#6c7c94',
        }),
      );

      this.contentContainer.add(
        this.scene.add.text(x + 56, y + 32, seed.desc, {
          fontFamily: GAME.FONT,
          fontSize: '11px',
          color: owned ? '#cbe0f5' : '#58697f',
          wordWrap: { width: cardW - 72 },
        }),
      );

      const status = !owned ? 'UNOWNED' : equipped ? 'EQUIPPED' : 'EQUIP';
      const statusColor = !owned ? '#6f8096' : equipped ? '#82f5c8' : '#ffd27d';
      this.contentContainer.add(
        this.scene.add
          .text(x + cardW - 12, y + 10, status, {
            fontFamily: GAME.MONO,
            fontSize: '11px',
            fontStyle: 'bold',
            color: statusColor,
          })
          .setOrigin(1, 0),
      );
    });
  }

  private renderAbilitiesTab(): void {
    // Top Blade Banner
    const tier = BLADE_TIERS[Math.max(0, Math.min(3, this.snapshot.bladeLevel))] ?? BLADE_TIERS[0];
    const bladeBox = this.scene.add
      .rectangle(398, 28, 796, 52, 0x16243b, 0.96)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0xffbe66, 0.78);
    this.contentContainer.add(bladeBox);

    if (this.scene.textures.exists(PACK.icons.blade)) {
      this.contentContainer.add(this.scene.add.image(34, 28, PACK.icons.blade).setScale(1.15));
    }

    this.contentContainer.add(
      this.scene.add.text(68, 10, `RESONANCE BLADE: ${tier.name.toUpperCase()}`, {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe29a',
      }),
    );
    this.contentContainer.add(
      this.scene.add.text(68, 30, `Damage Scaling: ${tier.mult}   ·   Visit Ivor in Ember Forge to reforge Blade Levels I–III.`, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#cde2f7',
      }),
    );

    // 2-column grid of Kio's combat moves & movement abilities
    const cols = 2;
    const cardW = 390;
    const cardH = 42;
    ABILITY_META.forEach((ab, idx) => {
      const unlocked =
        Boolean(ab.alwaysUnlocked) ||
        this.snapshot.abilities.includes(ab.id as AbilityId);
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = col * (cardW + 16);
      const y = 66 + row * (cardH + 5);

      const bg = this.scene.add
        .rectangle(x + cardW / 2, y + cardH / 2, cardW, cardH, unlocked ? 0x122238 : 0x0c1422, 0.95)
        .setOrigin(0.5)
        .setStrokeStyle(1, unlocked ? 0x6ecbff : 0x2a384c, unlocked ? 0.65 : 0.4);
      this.contentContainer.add(bg);

      this.contentContainer.add(
        this.scene.add.text(x + 12, y + 6, unlocked ? ab.name : `${ab.name} (Locked)`, {
          fontFamily: GAME.FONT,
          fontSize: '12px',
          fontStyle: 'bold',
          color: unlocked ? '#f4faff' : '#697a91',
        }),
      );
      this.contentContainer.add(
        this.scene.add.text(x + 12, y + 23, ab.desc, {
          fontFamily: GAME.FONT,
          fontSize: '10px',
          color: unlocked ? '#b8d4ee' : '#53647a',
        }),
      );
      this.contentContainer.add(
        this.scene.add
          .text(x + cardW - 10, y + 6, ab.input, {
            fontFamily: GAME.MONO,
            fontSize: '10px',
            color: unlocked ? '#ffd27d' : '#596980',
          })
          .setOrigin(1, 0),
      );
    });
  }

  private useConsumable(id: ConsumableId): void {
    if (!this.callbacks.onUseConsumable) {
      this.setFeedback('Consumables can be used during exploration.', '#ffd27d');
      return;
    }
    const res = this.callbacks.onUseConsumable(id);
    this.setFeedback(
      res.message ?? (res.ok ? 'Used successfully!' : 'Cannot use right now.'),
      res.ok ? '#8ef5cb' : '#ffb3b3',
    );
    this.refresh();
  }

  private toggleSeed(id: EmberSeedId, owned: boolean): void {
    if (!owned) {
      this.setFeedback('Purchase this Ember Seed from Brann or Aerin first.', '#ffb3b3');
      return;
    }
    if (!this.callbacks.onToggleSeed) {
      this.setFeedback('Equipment changes applied.', '#8ef5cb');
      return;
    }
    const res = this.callbacks.onToggleSeed(id);
    this.setFeedback(
      res.message ?? (res.ok ? 'Ember Seed updated.' : 'Slot limit reached — unequip a seed first.'),
      res.ok ? '#8ef5cb' : '#ffb3b3',
    );
    this.refresh();
  }

  private setFeedback(msg: string, color: string): void {
    this.feedbackText.setText(msg).setColor(color);
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.openState || performance.now() - this.openedAt < 80) return;
    const tabs: InvTab[] = ['items', 'seeds', 'abilities'];
    switch (event.code) {
      case 'Escape':
      case 'KeyI':
        this.close(true);
        break;
      case 'KeyN':
        this.close(false);
        this.callbacks.onOpenJournal?.();
        break;
      case 'KeyM':
        this.close(false);
        this.callbacks.onOpenMap?.();
        break;
      case 'Digit1':
        this.activeTab = 'items';
        this.selectedIndex = 0;
        this.render();
        break;
      case 'Digit2':
        this.activeTab = 'seeds';
        this.selectedIndex = 0;
        this.render();
        break;
      case 'Digit3':
        this.activeTab = 'abilities';
        this.selectedIndex = 0;
        this.render();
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
        const max = this.activeTab === 'items' ? 1 : this.activeTab === 'seeds' ? SEED_META.length - 1 : 0;
        this.selectedIndex = Math.min(max, this.selectedIndex + 1);
        this.render();
        break;
      }
      case 'Enter':
      case 'Space':
        if (this.activeTab === 'items') {
          this.useConsumable(this.selectedIndex === 0 ? 'warmth_vial' : 'ember_tonic');
        } else if (this.activeTab === 'seeds') {
          const seed = SEED_META[this.selectedIndex];
          if (seed) this.toggleSeed(seed.id, this.snapshot.ownedSeeds.includes(seed.id));
        }
        break;
    }
  }
}
