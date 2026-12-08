import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import type { BiomeThemeName, BossId } from '@/types';

export interface MapRoomNode {
  id: string;
  name: string;
  biome: BiomeThemeName;
  chapterId: string;
  /** Normalized 0..1 map layout coordinates inside the canvas map area. */
  x: number;
  y: number;
  isHub?: boolean;
  isSecret?: boolean;
  hasCheckpoint?: boolean;
  npcs?: string[];
  bossId?: BossId;
  bossName?: string;
  gateNote?: string;
  connections: Array<{
    targetId: string;
    shortcut?: boolean;
    gated?: boolean;
    label?: string;
  }>;
}

export interface MapSnapshot {
  currentRoomId: string;
  visitedRooms: string[];
  revealedBiomes?: BiomeThemeName[];
  defeatedBosses?: BossId[];
  rooms?: MapRoomNode[];
}

export interface MapCallbacks {
  onClose?: () => void;
  onOpenInventory?: () => void;
}

const BIOME_STYLE: Record<BiomeThemeName, { label: string; fill: number; stroke: number; hex: string }> = {
  frostfall: { label: 'Frostfall Kingdom', fill: 0x1b3a5c, stroke: 0x82d8ff, hex: '#82d8ff' },
  whisperwood: { label: 'Whisperwood', fill: 0x183d33, stroke: 0x6ef2b8, hex: '#6ef2b8' },
  crystal: { label: 'Crystal Depths', fill: 0x26214f, stroke: 0xb89cff, hex: '#b89cff' },
  forge: { label: 'Ember Forge', fill: 0x4a2216, stroke: 0xff9f59, hex: '#ff9f59' },
  citadel: { label: 'Sky Citadel', fill: 0x3b3316, stroke: 0xffe484, hex: '#ffe484' },
};

/** Default interconnected Elarune 5-biome Metroidvania layout (mirrors campaign graph). */
export const DEFAULT_ELARUNE_MAP: MapRoomNode[] = [
  // Frostfall Kingdom (left-upper)
  {
    id: '1-1',
    name: 'Frostfall Village',
    biome: 'frostfall',
    chapterId: '1-1',
    x: 0.14,
    y: 0.42,
    isHub: true,
    hasCheckpoint: true,
    npcs: ['Sella', 'Brann', 'Tavi'],
    connections: [
      { targetId: 'ff-tower', label: 'East to Bell Tower' },
      { targetId: 'ff-crypt', gated: true, label: 'Dash Core Crypt' },
      { targetId: '1-2', gated: true, label: 'Frost Sigil Northern Gate' },
      { targetId: 'ef-conduits', shortcut: true, gated: true, label: 'Repaired Forge Lift' },
    ],
  },
  {
    id: 'ff-tower',
    name: 'Bell Tower Sanctum',
    biome: 'frostfall',
    chapterId: '1-1',
    x: 0.28,
    y: 0.34,
    hasCheckpoint: true,
    bossId: 'frost_warden',
    bossName: 'Frost Warden',
    gateNote: 'Bell Tower Flashback & Frost Warden Sanctum',
    connections: [
      { targetId: '1-1' },
      { targetId: 'ww-canopy', shortcut: true, gated: true, label: 'Rootstep Wall-Jump Shortcut' },
    ],
  },
  {
    id: 'ff-crypt',
    name: 'Sealed Crypt',
    biome: 'frostfall',
    chapterId: '1-1',
    x: 0.14,
    y: 0.64,
    isSecret: true,
    gateNote: 'Dash Core Crypt & Echo Sight Tunnel to Crystal Vault',
    connections: [
      { targetId: '1-1' },
      { targetId: 'cd-vault', shortcut: true, gated: true, label: 'Echo Sight Tunnel' },
    ],
  },

  // Whisperwood (center-upper)
  {
    id: '1-2',
    name: "Aerin's Grove",
    biome: 'whisperwood',
    chapterId: '1-2',
    x: 0.44,
    y: 0.3,
    isHub: true,
    hasCheckpoint: true,
    npcs: ['Root-Mother Aerin'],
    connections: [
      { targetId: '1-1', gated: true, label: 'Frost Sigil Gate' },
      { targetId: 'ww-canopy', label: 'Canopy Ascent' },
      { targetId: 'ww-roots', label: 'Frozen Roots' },
      { targetId: '1-3', gated: true, label: 'Root Sigil Descent' },
    ],
  },
  {
    id: 'ww-canopy',
    name: 'Whisperwood Canopy',
    biome: 'whisperwood',
    chapterId: '1-2',
    x: 0.44,
    y: 0.14,
    isSecret: true,
    gateNote: 'Rootstep Wall-Jump shortcut back to Frostfall Bell Tower',
    connections: [
      { targetId: '1-2' },
      { targetId: 'ff-tower', shortcut: true, gated: true },
    ],
  },
  {
    id: 'ww-roots',
    name: 'Rootbound Hollow',
    biome: 'whisperwood',
    chapterId: '1-2',
    x: 0.58,
    y: 0.36,
    hasCheckpoint: true,
    bossId: 'rootbound_beast',
    bossName: 'Rootbound Beast',
    gateNote: 'Three Living Roots & Rootbound Beast Arena',
    connections: [{ targetId: '1-2' }],
  },

  // Crystal Depths (center-lower)
  {
    id: '1-3',
    name: 'Crystal Descent',
    biome: 'crystal',
    chapterId: '1-3',
    x: 0.56,
    y: 0.6,
    isHub: true,
    hasCheckpoint: true,
    npcs: ['The Echo', 'Tavi'],
    connections: [
      { targetId: '1-2', gated: true, label: 'Root Sigil Passage' },
      { targetId: 'cd-archive', label: 'Archive of Records' },
      { targetId: 'cd-vault', label: 'Resonance Vault' },
      { targetId: '1-4', gated: true, label: 'Crystal Memory Gate' },
    ],
  },
  {
    id: 'cd-archive',
    name: 'Crystal Archive',
    biome: 'crystal',
    chapterId: '1-3',
    x: 0.69,
    y: 0.68,
    hasCheckpoint: true,
    bossId: 'crystal_sentinel_prime',
    bossName: 'Crystal Sentinel Prime',
    gateNote: 'Engine Fracture Memory & Sentinel Prime Sanctum',
    connections: [{ targetId: '1-3' }, { targetId: 'cd-vault' }],
  },
  {
    id: 'cd-vault',
    name: 'Hidden Echo Vault',
    biome: 'crystal',
    chapterId: '1-3',
    x: 0.38,
    y: 0.72,
    isSecret: true,
    gateNote: 'Hidden Echo Sight passage toward Frostfall Crypt',
    connections: [
      { targetId: '1-3' },
      { targetId: 'cd-archive' },
      { targetId: 'ff-crypt', shortcut: true, gated: true },
    ],
  },

  // Ember Forge (right-lower)
  {
    id: '1-4',
    name: 'Furnace Approach',
    biome: 'forge',
    chapterId: '1-4',
    x: 0.82,
    y: 0.68,
    isHub: true,
    hasCheckpoint: true,
    npcs: ['Ivor', 'Brann'],
    connections: [
      { targetId: '1-3', gated: true, label: 'Crystal Memory Passage' },
      { targetId: 'ef-workshop', label: 'Ivor Workshop' },
      { targetId: 'ef-conduits', label: 'Conduit Core & Lift' },
      { targetId: '1-5', gated: true, label: 'Forge Key Citadel Lift' },
    ],
  },
  {
    id: 'ef-workshop',
    name: "Ivor's Foundry",
    biome: 'forge',
    chapterId: '1-4',
    x: 0.74,
    y: 0.48,
    hasCheckpoint: true,
    npcs: ['Ivor'],
    gateNote: 'Blade Upgrade Workshop (Levels I–III) & Confession Memory',
    connections: [{ targetId: '1-4' }],
  },
  {
    id: 'ef-conduits',
    name: 'Conduit Core',
    biome: 'forge',
    chapterId: '1-4',
    x: 0.9,
    y: 0.52,
    bossId: 'forge_warden',
    bossName: 'Forge Warden',
    gateNote: 'Three thermal conduits & Repaired Lift back to Frostfall',
    connections: [
      { targetId: '1-4' },
      { targetId: '1-1', shortcut: true, gated: true, label: 'Repaired Forge Lift' },
    ],
  },

  // Sky Citadel (top-right)
  {
    id: '1-5',
    name: 'Sky Citadel Bridges',
    biome: 'citadel',
    chapterId: '1-5',
    x: 0.74,
    y: 0.24,
    isHub: true,
    hasCheckpoint: true,
    npcs: ['The Echo'],
    connections: [
      { targetId: '1-4', gated: true, label: 'Forge Key Lift' },
      { targetId: 'sc-observatory', label: 'Aurora Observatory' },
      { targetId: 'sc-engine', gated: true, label: 'Pale Keeper Sanctum' },
    ],
  },
  {
    id: 'sc-observatory',
    name: 'Aurora Observatory',
    biome: 'citadel',
    chapterId: '1-5',
    x: 0.64,
    y: 0.12,
    isSecret: true,
    gateNote: 'Final memory of the Pale Keeper’s sacrifice',
    connections: [{ targetId: '1-5' }],
  },
  {
    id: 'sc-engine',
    name: 'The Season Engine',
    biome: 'citadel',
    chapterId: '1-5',
    x: 0.89,
    y: 0.18,
    hasCheckpoint: true,
    bossId: 'pale_keeper',
    bossName: 'The Pale Keeper',
    gateNote: 'Final Seal: Keeper Oath + Dual Resonance',
    connections: [{ targetId: '1-5' }],
  },
];

/**
 * Interactive Metroidvania World Map of Elarune's 5 interconnected biomes & sub-rooms.
 * Toggled with `Tab` or `M`. Shows visited rooms, current room beacon, pathways,
 * backtracking shortcuts, checkpoints, NPCs, bosses, and Region Map reveals.
 */
export class MapPanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private mapLayer: Phaser.GameObjects.Container;
  private inspectorText: Phaser.GameObjects.Text;
  private inspectorTitle: Phaser.GameObjects.Text;
  private pulseRing?: Phaser.GameObjects.Arc;

  private openState = false;
  private openedAt = 0;
  private rooms: MapRoomNode[] = DEFAULT_ELARUNE_MAP;
  private snapshot: MapSnapshot = { currentRoomId: '1-1', visitedRooms: ['1-1'] };
  private selectedIndex = 0;
  private callbacks: MapCallbacks = {};
  private keyHandler?: (event: KeyboardEvent) => void;

  private readonly mapOriginX = 86;
  private readonly mapOriginY = 104;
  private readonly mapW = 788;
  private readonly mapH = 296;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    const backdrop = scene.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x040812, 0.82)
      .setOrigin(0)
      .setInteractive();

    const panelW = 864;
    const panelH = 468;
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;

    const panelBg = scene.add
      .rectangle(cx, cy, panelW, panelH, 0x081120, 0.97)
      .setOrigin(0.5)
      .setStrokeStyle(2, 0x7fd2ff, 0.78);

    const title = scene.add
      .text(cx - panelW / 2 + 24, cy - panelH / 2 + 16, 'WORLD MAP OF ELARUNE', {
        fontFamily: GAME.FONT,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#a8f0ff',
      })
      .setOrigin(0, 0);

    const legendTop = scene.add
      .text(
        cx - panelW / 2 + 24,
        cy - panelH / 2 + 44,
        '● Current   ■ Visited   ▢ Map-Revealed   --- Shortcut/Gate   🔥 Hearth   ⚔ Boss   ✓ Cleared',
        {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          color: '#a7c4e0',
        },
      )
      .setOrigin(0, 0);

    const bagBtn = scene.add
      .text(cx + panelW / 2 - 90, cy - panelH / 2 + 18, 'I Bag', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ffe29a',
        backgroundColor: '#1b2638',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.close(false);
        this.callbacks.onOpenInventory?.();
      });

    const closeBtn = scene.add
      .text(cx + panelW / 2 - 20, cy - panelH / 2 + 18, '✕ ESC', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#d4e2f4',
        backgroundColor: '#1a2840',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.close(true));

    const mapBg = scene.add
      .rectangle(
        this.mapOriginX + this.mapW / 2,
        this.mapOriginY + this.mapH / 2,
        this.mapW,
        this.mapH,
        0x060d19,
        0.95,
      )
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x2c4768, 0.7);

    this.mapLayer = scene.add.container(0, 0);

    // Bottom room inspector strip
    const inspectorBg = scene.add
      .rectangle(cx, cy + panelH / 2 - 58, panelW - 44, 62, 0x0e1c31, 0.96)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x4c7199, 0.65);

    this.inspectorTitle = scene.add
      .text(cx - panelW / 2 + 36, cy + panelH / 2 - 82, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe5a3',
      })
      .setOrigin(0, 0);

    this.inspectorText = scene.add
      .text(cx - panelW / 2 + 36, cy + panelH / 2 - 61, '', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#cfe5fa',
        wordWrap: { width: panelW - 76 },
      })
      .setOrigin(0, 0);

    const footer = scene.add
      .text(cx, cy + panelH / 2 - 14, '←/→ Inspect Room   ·   I Inventory   ·   TAB / M / ESC Close Map', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9db7d4',
      })
      .setOrigin(0.5);

    this.container = scene.add
      .container(0, 0, [
        backdrop,
        panelBg,
        title,
        legendTop,
        bagBtn,
        closeBtn,
        mapBg,
        this.mapLayer,
        inspectorBg,
        this.inspectorTitle,
        this.inspectorText,
        footer,
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 17)
      .setVisible(false);

    this.keyHandler = (event: KeyboardEvent) => this.handleKey(event);
    scene.input.keyboard?.on('keydown', this.keyHandler);
  }

  open(snapshot: MapSnapshot, callbacks: MapCallbacks = {}): void {
    this.snapshot = {
      currentRoomId: snapshot.currentRoomId || '1-1',
      visitedRooms: snapshot.visitedRooms ?? ['1-1'],
      revealedBiomes: snapshot.revealedBiomes ?? [],
      defeatedBosses: snapshot.defeatedBosses ?? [],
      rooms: snapshot.rooms,
    };
    this.rooms = snapshot.rooms && snapshot.rooms.length > 0 ? snapshot.rooms : DEFAULT_ELARUNE_MAP;
    this.callbacks = callbacks;
    this.openState = true;
    this.openedAt = performance.now();

    const curIdx = this.rooms.findIndex((r) => r.id === this.snapshot.currentRoomId);
    this.selectedIndex = curIdx >= 0 ? curIdx : 0;

    this.container.setVisible(true);
    this.render();
  }

  close(emitEvent = false): void {
    if (!this.openState) return;
    this.openState = false;
    this.container.setVisible(false);
    if (this.pulseRing) {
      this.scene.tweens.killTweensOf(this.pulseRing);
      this.pulseRing = undefined;
    }
    this.callbacks.onClose?.();
    if (emitEvent) {
      bus.emit('ui:toggle', { panel: 'map', open: false });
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

  private toScreen(node: MapRoomNode): { x: number; y: number } {
    return {
      x: this.mapOriginX + 44 + node.x * (this.mapW - 88),
      y: this.mapOriginY + 26 + node.y * (this.mapH - 52),
    };
  }

  private render(): void {
    if (this.pulseRing) {
      this.scene.tweens.killTweensOf(this.pulseRing);
      this.pulseRing = undefined;
    }
    this.mapLayer.removeAll(true);

    const visitedSet = new Set(this.snapshot.visitedRooms);
    const revealedBiomes = new Set(this.snapshot.revealedBiomes ?? []);
    const defeatedBosses = new Set(this.snapshot.defeatedBosses ?? []);
    const roomById = new Map(this.rooms.map((r) => [r.id, r]));

    // 1. Draw pathways / connections
    const gfx = this.scene.add.graphics();
    const drawnPairs = new Set<string>();
    for (const room of this.rooms) {
      const from = this.toScreen(room);
      const fromKnown = visitedSet.has(room.id) || revealedBiomes.has(room.biome);
      for (const conn of room.connections) {
        const pairKey = [room.id, conn.targetId].sort().join('--');
        if (drawnPairs.has(pairKey)) continue;
        const target = roomById.get(conn.targetId);
        if (!target) continue;
        drawnPairs.add(pairKey);

        const to = this.toScreen(target);
        const toKnown = visitedSet.has(target.id) || revealedBiomes.has(target.biome);
        const alpha = fromKnown || toKnown ? (conn.shortcut ? 0.65 : 0.85) : 0.22;
        const color = conn.shortcut ? 0xffd27d : conn.gated ? 0x8be2ff : 0x5c7fa3;
        const width = conn.shortcut ? 1.5 : 2;

        gfx.lineStyle(width, color, alpha);
        if (conn.shortcut || conn.gated) {
          this.drawDashedLine(gfx, from.x, from.y, to.x, to.y, 6, 5);
        } else {
          gfx.lineBetween(from.x, from.y, to.x, to.y);
        }
      }
    }
    this.mapLayer.add(gfx);

    // 2. Draw biome region watermarks
    const biomeCenters: Array<{ biome: BiomeThemeName; x: number; y: number }> = [
      { biome: 'frostfall', x: this.mapOriginX + 80, y: this.mapOriginY + 18 },
      { biome: 'whisperwood', x: this.mapOriginX + 365, y: this.mapOriginY + 18 },
      { biome: 'crystal', x: this.mapOriginX + 460, y: this.mapOriginY + this.mapH - 16 },
      { biome: 'forge', x: this.mapOriginX + 675, y: this.mapOriginY + this.mapH - 16 },
      { biome: 'citadel', x: this.mapOriginX + 675, y: this.mapOriginY + 18 },
    ];
    for (const label of biomeCenters) {
      const style = BIOME_STYLE[label.biome];
      const mapOwned = revealedBiomes.has(label.biome);
      this.mapLayer.add(
        this.scene.add
          .text(label.x, label.y, `${style.label.toUpperCase()}${mapOwned ? ' [MAP]' : ''}`, {
            fontFamily: GAME.MONO,
            fontSize: '10px',
            color: style.hex,
          })
          .setOrigin(0.5)
          .setAlpha(mapOwned ? 0.92 : 0.55),
      );
    }

    // 3. Draw room nodes
    this.rooms.forEach((room, idx) => {
      const pos = this.toScreen(room);
      const style = BIOME_STYLE[room.biome];
      const visited = visitedSet.has(room.id) || room.id === this.snapshot.currentRoomId;
      const revealed = visited || revealedBiomes.has(room.biome);
      const isCurrent = room.id === this.snapshot.currentRoomId;
      const isSelected = idx === this.selectedIndex;

      const nodeW = room.isHub ? 78 : 66;
      const nodeH = room.isHub ? 32 : 26;

      if (isCurrent) {
        this.pulseRing = this.scene.add
          .circle(pos.x, pos.y, 24, 0xffc857, 0.22)
          .setStrokeStyle(2, 0xffd166, 0.95);
        this.mapLayer.add(this.pulseRing);
        this.scene.tweens.add({
          targets: this.pulseRing,
          scale: 1.32,
          alpha: 0.35,
          duration: 850,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }

      const rect = this.scene.add
        .rectangle(
          pos.x,
          pos.y,
          nodeW,
          nodeH,
          visited ? style.fill : revealed ? 0x101c2d : 0x0a1220,
          visited ? 0.96 : revealed ? 0.72 : 0.45,
        )
        .setOrigin(0.5)
        .setStrokeStyle(
          isSelected ? 2.5 : isCurrent ? 2 : 1.5,
          isSelected ? 0xffe08a : isCurrent ? 0xffc857 : revealed ? style.stroke : 0x33465e,
          isSelected || isCurrent ? 1 : revealed ? 0.75 : 0.35,
        )
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          this.selectedIndex = idx;
          this.render();
        })
        .on('pointerdown', () => {
          this.selectedIndex = idx;
          this.render();
        });

      const shortName = revealed
        ? room.name.length > 13
          ? `${room.name.slice(0, 12)}…`
          : room.name
        : '???';

      const txt = this.scene.add
        .text(pos.x, pos.y - 2, shortName, {
          fontFamily: GAME.FONT,
          fontSize: '9px',
          fontStyle: visited ? 'bold' : 'normal',
          color: visited ? '#ffffff' : revealed ? '#a8c2de' : '#58697f',
        })
        .setOrigin(0.5);

      const markers: string[] = [];
      if (isCurrent) markers.push('●');
      if (room.hasCheckpoint && revealed) markers.push('🔥');
      if (room.bossId && revealed) {
        markers.push(defeatedBosses.has(room.bossId) ? '✓' : '⚔');
      }
      if (room.npcs && room.npcs.length > 0 && revealed) markers.push('★');

      this.mapLayer.add([rect, txt]);

      if (markers.length > 0) {
        this.mapLayer.add(
          this.scene.add
            .text(pos.x, pos.y + 8, markers.join(' '), {
              fontFamily: GAME.MONO,
              fontSize: '8px',
              color: isCurrent ? '#ffd166' : '#cbe6ff',
            })
            .setOrigin(0.5),
        );
      }
    });

    this.updateInspector(visitedSet, revealedBiomes, defeatedBosses);
  }

  private updateInspector(
    visitedSet: Set<string>,
    revealedBiomes: Set<BiomeThemeName>,
    defeatedBosses: Set<BossId>,
  ): void {
    const room = this.rooms[this.selectedIndex];
    if (!room) return;
    const style = BIOME_STYLE[room.biome];
    const visited = visitedSet.has(room.id) || room.id === this.snapshot.currentRoomId;
    const revealed = visited || revealedBiomes.has(room.biome);
    const isCurrent = room.id === this.snapshot.currentRoomId;

    const statusTag = isCurrent
      ? 'YOU ARE HERE'
      : visited
        ? 'EXPLORED'
        : revealed
          ? 'CHARTED BY MAP'
          : 'UNCHARTED';

    this.inspectorTitle.setText(
      `${revealed ? room.name : 'Uncharted Chamber'}  ·  ${style.label}  [${statusTag}]`,
    );

    if (!revealed) {
      this.inspectorText.setText(
        'Explore connected passages or purchase this Region Map from Tavi to reveal hidden paths and gates.',
      );
      return;
    }

    const parts: string[] = [];
    if (room.npcs && room.npcs.length > 0) parts.push(`NPCs: ${room.npcs.join(', ')}`);
    if (room.bossName && room.bossId) {
      parts.push(
        `Boss: ${room.bossName} (${defeatedBosses.has(room.bossId) ? 'Defeated' : 'Active'})`,
      );
    }
    if (room.hasCheckpoint) parts.push('Hearth Checkpoint');
    if (room.gateNote) parts.push(room.gateNote);

    this.inspectorText.setText(parts.join('   ·   ') || 'Connected chamber of Elarune.');
  }

  private drawDashedLine(
    gfx: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dash: number,
    gap: number,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist <= 0.1) return;
    const ux = dx / dist;
    const uy = dy / dist;
    let pos = 0;
    while (pos < dist) {
      const end = Math.min(dist, pos + dash);
      gfx.lineBetween(x1 + ux * pos, y1 + uy * pos, x1 + ux * end, y1 + uy * end);
      pos += dash + gap;
    }
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.openState || performance.now() - this.openedAt < 80) return;
    switch (event.code) {
      case 'Escape':
      case 'KeyM':
      case 'Tab':
        event.preventDefault();
        this.close(true);
        break;
      case 'KeyI':
        this.close(false);
        this.callbacks.onOpenInventory?.();
        break;
      case 'ArrowLeft':
      case 'KeyA':
      case 'ArrowUp':
      case 'KeyW':
        this.selectedIndex = (this.selectedIndex - 1 + this.rooms.length) % this.rooms.length;
        this.render();
        break;
      case 'ArrowRight':
      case 'KeyD':
      case 'ArrowDown':
      case 'KeyS':
        this.selectedIndex = (this.selectedIndex + 1) % this.rooms.length;
        this.render();
        break;
    }
  }
}
