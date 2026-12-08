import Phaser from 'phaser';
import { generateEchoChamber } from '@/ai/oracle';
import { campaignState } from '@/campaign/CampaignState';
import { saveV2 } from '@/campaign/SaveV2';
import { accessibleRealmIds, toggleJudgeMode } from '@/campaign/releaseRules';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground, type ParallaxBackdrop } from '@/core/background';
import { PACK } from '@/core/packAssets';
import { WORLDS, type World } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import type { BossId, LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  accentColor: number;
  locked: boolean;
}

interface RematchBossSpec {
  bossId: BossId;
  levelId: string;
  name: string;
  subtitle: string;
  phases: string;
  iconKey: keyof typeof PACK.icons;
}

const BIOME_ICONS: Record<string, keyof typeof PACK.icons> = {
  '1-1': 'sigilFrost',
  '1-2': 'sigilRoot',
  '1-3': 'sigilCrystal',
  '1-4': 'forgeKey',
  '1-5': 'citadelSeal',
};

const BIOME_BOSSES: Record<string, string> = {
  '1-1': 'Boss: Frost Warden',
  '1-2': 'Boss: Rootbound Beast',
  '1-3': 'Boss: Sentinel Prime',
  '1-4': 'Boss: Forge Warden',
  '1-5': 'Boss: The Pale Keeper',
};

const REMATCH_BOSSES: RematchBossSpec[] = [
  { bossId: 'frost_warden', levelId: '1-1', name: 'Frost Warden', subtitle: 'Bell Tower Guardian', phases: '2 Phases', iconKey: 'sigilFrost' },
  { bossId: 'rootbound_beast', levelId: '1-2', name: 'Rootbound Beast', subtitle: 'Whisperwood Stalker', phases: '2 Phases', iconKey: 'sigilRoot' },
  { bossId: 'crystal_sentinel_prime', levelId: '1-3', name: 'Sentinel Prime', subtitle: 'Archive Prism', phases: '2 Phases', iconKey: 'sigilCrystal' },
  { bossId: 'forge_warden', levelId: '1-4', name: 'Forge Warden', subtitle: 'Crucible Colossus', phases: '3 Phases', iconKey: 'forgeKey' },
  { bossId: 'pale_keeper', levelId: '1-5', name: 'The Pale Keeper', subtitle: 'Warden of the Seal', phases: '3 Phases', iconKey: 'citadelSeal' },
];

/**
 * Elarune Realm Select.
 * Preserves:
 *  - `U` temporary judge unlock-all / relock toggle (never written to saves)
 *  - `ENTER` / `SPACE` to launch selected realm
 *  - `1`-`5` quick launch
 *  - `G` AI Echo Chamber generator
 *  - `ESC` back to Title
 * Adds:
 *  - `B` Postgame Boss Rematch arena selector (unlocked after completing `1-5` or pressing `U`)
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private backdrop?: ParallaxBackdrop;
  private aiStatusText!: Phaser.GameObjects.Text;
  private generatingEcho = false;
  private judgeMode = false;
  private accessibleRealms = new Set<string>();

  // Boss Rematch overlay
  private rematchUnlocked = false;
  private rematchOpen = false;
  private rematchSelected = 0;
  private rematchOverlay?: Phaser.GameObjects.Container;
  private rematchRows: Array<{ bg: Phaser.GameObjects.Rectangle; title: Phaser.GameObjects.Text }> = [];

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: { openRematch?: boolean }): void {
    if (campaignState.isJudgePreview) campaignState.exitJudgePreview();
    const saved = saveV2.loadWithMetadata();
    if (saved.source !== 'default') campaignState.load(saved.state);
    const realmIds = WORLDS.flatMap((w) => w.levels.map((l) => l.id));
    this.accessibleRealms = new Set(accessibleRealmIds(
      realmIds, campaignState.state.completedChapters, this.judgeMode,
    ));
    this.cards = [];
    this.generatingEcho = false;
    this.rematchOpen = false;
    this.rematchRows = [];
    this.rematchUnlocked = this.isBossRematchUnlocked();

    const theme = resolveTheme('frostfall');
    this.backdrop = createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 46, 'REALMS OF ELARUNE', {
        fontFamily: GAME.FONT,
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1628',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(
        GAME.WIDTH / 2,
        84,
        'Traverse five interconnected frozen realms to uncover the truth of the Season Engine',
        {
          fontFamily: GAME.FONT,
          fontSize: '13px',
          color: '#d6ebff',
          stroke: '#09111f',
          strokeThickness: 3,
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    for (const world of WORLDS) {
      this.add
        .text(GAME.WIDTH / 2, 116, world.name.toUpperCase(), {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#ffd27d',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      world.levels.forEach((level, localIndex) => {
        this.createCard(world, level, localIndex, 252);
      });
    }

    // Bottom action row: Track E AI Echo Chamber (G) + Boss Rematch (B)
    const aiBtnBg = this.add
      .rectangle(GAME.WIDTH / 2 - 196, 424, 372, 42, 0x16253b, 0.94)
      .setStrokeStyle(2, 0x8ceeff, 0.72)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true });

    this.aiStatusText = this.add
      .text(GAME.WIDTH / 2 - 196, 424, '✦  G · AI Echo Chamber (Bonus Trial)', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#a8f0ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 1);

    aiBtnBg.on('pointerover', () => aiBtnBg.setFillStyle(0x1f3654, 0.98));
    aiBtnBg.on('pointerout', () => aiBtnBg.setFillStyle(0x16253b, 0.94));
    aiBtnBg.on('pointerdown', () => {
      if (!this.rematchOpen) void this.launchAiEchoChamber();
    });

    const rematchBtnBg = this.add
      .rectangle(
        GAME.WIDTH / 2 + 196,
        424,
        372,
        42,
        this.rematchUnlocked ? 0x2d1828 : 0x151a24,
        0.94,
      )
      .setStrokeStyle(
        2,
        this.rematchUnlocked ? 0xffb35c : 0x4c5a70,
        this.rematchUnlocked ? 0.85 : 0.4,
      )
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: this.rematchUnlocked });

    this.add
      .text(
        GAME.WIDTH / 2 + 196,
        424,
        this.rematchUnlocked
          ? '⚔  B · Boss Rematch Arena (5 Bosses)'
          : '🔒  B · Boss Rematch (Clear 1-5 or U)',
        {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          fontStyle: 'bold',
          color: this.rematchUnlocked ? '#ffd58a' : '#7b8ba1',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 1);

    if (this.rematchUnlocked) {
      rematchBtnBg.on('pointerover', () => rematchBtnBg.setFillStyle(0x42223a, 0.98));
      rematchBtnBg.on('pointerout', () => rematchBtnBg.setFillStyle(0x2d1828, 0.94));
      rematchBtnBg.on('pointerdown', () => this.openRematchModal());
    } else {
      rematchBtnBg.on('pointerdown', () => this.cameras.main.shake(100, 0.003));
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        `← → Select · ENTER Play · 1-5 Quick · G Echo · B Rematch · U ${this.judgeMode ? 'Relock (JUDGE ON)' : 'Unlock All (JUDGE OFF)'} · ESC Back`,
        {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#dbe7ff',
          backgroundColor: '#09111faa',
          padding: { x: 10, y: 4 },
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.select(0);
    this.buildRematchOverlay();

    if (data?.openRematch && this.rematchUnlocked) {
      this.openRematchModal();
    }

    this.input.keyboard?.on('keydown-LEFT', () => {
      if (!this.rematchOpen) this.move(-1);
    });
    this.input.keyboard?.on('keydown-RIGHT', () => {
      if (!this.rematchOpen) this.move(1);
    });
    this.input.keyboard?.on('keydown-A', () => {
      if (!this.rematchOpen) this.move(-1);
    });
    this.input.keyboard?.on('keydown-D', () => {
      if (!this.rematchOpen) this.move(1);
    });
    this.input.keyboard?.on('keydown-UP', () => {
      if (this.rematchOpen) this.selectRematch(this.rematchSelected - 1);
    });
    this.input.keyboard?.on('keydown-W', () => {
      if (this.rematchOpen) this.selectRematch(this.rematchSelected - 1);
    });
    this.input.keyboard?.on('keydown-DOWN', () => {
      if (this.rematchOpen) this.selectRematch(this.rematchSelected + 1);
    });
    this.input.keyboard?.on('keydown-S', () => {
      if (this.rematchOpen) this.selectRematch(this.rematchSelected + 1);
    });
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.rematchOpen) this.startRematchSelected();
      else this.startSelected();
    });
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (this.rematchOpen) this.startRematchSelected();
      else this.startSelected();
    });
    this.input.keyboard?.on('keydown-G', () => {
      if (!this.rematchOpen) void this.launchAiEchoChamber();
    });
    this.input.keyboard?.on('keydown-B', () => {
      if (this.rematchOpen) {
        this.closeRematchModal();
      } else if (this.rematchUnlocked) {
        this.openRematchModal();
      } else {
        this.cameras.main.shake(100, 0.003);
      }
    });
    // The mandatory U judge shortcut is reversible, session-only and repeat-safe.
    this.input.keyboard?.on('keydown-U', (event: KeyboardEvent) => {
      if (event.repeat || this.generatingEcho) return;
      this.judgeMode = toggleJudgeMode(this.judgeMode);
      this.scene.restart({});
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.rematchOpen) {
        this.closeRematchModal();
      } else {
        this.judgeMode = false;
        this.scene.start(SCENES.TITLE);
      }
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (this.rematchOpen) return;
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });

    this.events.once('shutdown', () => {
      this.backdrop?.destroy();
      this.backdrop = undefined;
    });
  }

  private isBossRematchUnlocked(): boolean {
    return this.judgeMode || campaignState.state.completedChapters.includes('1-5');
  }

  private createCard(world: World, level: LevelDef, localIndex: number, y: number): void {
    const unlocked = this.accessibleRealms.has(level.id);
    const count = world.levels.length;
    const width = count <= 3 ? 230 : 168;
    const height = 220;
    const gap = count <= 3 ? 32 : 14;
    const total = count * width + (count - 1) * gap;
    const x = GAME.WIDTH / 2 - total / 2 + width / 2 + localIndex * (width + gap);

    const theme = resolveTheme(level.theme);

    const frame = this.add.rectangle(0, 0, width, height, 0x101c2e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, unlocked ? theme.accent : 0x56657a, unlocked ? 0.5 : 0.25);

    const idBadge = this.add
      .text(0, -height / 2 + 12, `STAGE ${level.id}`, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: unlocked ? '#ffd27d' : '#6c7c94',
      })
      .setOrigin(0.5, 0);

    const iconKeyName = BIOME_ICONS[level.id] ?? 'echoRelic';
    const iconKey = PACK.icons[iconKeyName];
    const items: Phaser.GameObjects.GameObject[] = [frame, idBadge];

    if (this.textures.exists(iconKey)) {
      const icon = this.add.image(0, -52, iconKey).setScale(1.08);
      if (!unlocked) icon.setAlpha(0.35);
      items.push(icon);
    }

    const name = this.add
      .text(0, -8, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#7a8ba3',
        align: 'center',
        wordWrap: { width: width - 18 },
      })
      .setOrigin(0.5);

    const bossLine = this.add
      .text(0, 22, BIOME_BOSSES[level.id] ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: unlocked ? '#a9c9e8' : '#5f6f85',
        align: 'center',
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const stats = this.add
      .text(0, 50, best ? `Best: ${best.coins} crowns\n${best.score} pts` : 'Unexplored', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b8cbe0',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 20, unlocked ? 'ENTER' : 'SEALED', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    items.push(name, bossLine, stats, badge);

    const container = this.add.container(x, y, items).setDepth(DEPTH.overlay);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => {
      if (!this.rematchOpen) this.select(cardIndex);
    });
    container.on('pointerdown', () => {
      if (this.rematchOpen) return;
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, accentColor: theme.accent, locked: !unlocked });
  }

  private buildRematchOverlay(): void {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;
    const w = 560;
    const h = 396;

    const shade = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x040710, 0.8)
      .setOrigin(0)
      .setInteractive();

    const panel = this.add
      .rectangle(cx, cy, w, h, 0x0b1324, 0.98)
      .setOrigin(0.5)
      .setStrokeStyle(2, 0xffb35c, 0.9);

    const heading = this.add
      .text(cx, cy - h / 2 + 28, '⚔  POSTGAME BOSS REMATCH', {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffe29a',
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(cx, cy - h / 2 + 54, 'Challenge any guardian directly with full campaign abilities.', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#c4daf2',
      })
      .setOrigin(0.5);

    const items: Phaser.GameObjects.GameObject[] = [shade, panel, heading, sub];

    REMATCH_BOSSES.forEach((boss, idx) => {
      const y = cy - 92 + idx * 52;
      const bg = this.add
        .rectangle(cx, y, w - 52, 44, 0x15233a, 0.95)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, 0x5c7ca3, 0.65)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.selectRematch(idx))
        .on('pointerdown', () => {
          this.selectRematch(idx);
          this.startRematchSelected();
        });

      const iconKey = PACK.icons[boss.iconKey];
      if (this.textures.exists(iconKey)) {
        items.push(this.add.image(cx - w / 2 + 54, y, iconKey).setScale(0.82));
      }

      const title = this.add
        .text(cx - w / 2 + 80, y - 9, boss.name, {
          fontFamily: GAME.FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0, 0.5);

      const subtitle = this.add
        .text(cx - w / 2 + 80, y + 10, `${boss.subtitle}  ·  Stage ${boss.levelId}`, {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          color: '#a9c6e4',
        })
        .setOrigin(0, 0.5);

      const phaseTag = this.add
        .text(cx + w / 2 - 42, y, boss.phases, {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffd27d',
        })
        .setOrigin(1, 0.5);

      items.push(bg, title, subtitle, phaseTag);
      this.rematchRows.push({ bg, title });
    });

    const footer = this.add
      .text(cx, cy + h / 2 - 20, '↑/↓ Choose Boss   ·   ENTER Fight   ·   ESC Close', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#a6c0dc',
      })
      .setOrigin(0.5);
    items.push(footer);

    this.rematchOverlay = this.add
      .container(0, 0, items)
      .setDepth(DEPTH.overlay + 20)
      .setVisible(false);
  }

  private openRematchModal(): void {
    this.rematchOpen = true;
    this.rematchOverlay?.setVisible(true);
    this.selectRematch(this.rematchSelected);
  }

  private closeRematchModal(): void {
    this.rematchOpen = false;
    this.rematchOverlay?.setVisible(false);
  }

  private selectRematch(index: number): void {
    this.rematchSelected = (index + REMATCH_BOSSES.length) % REMATCH_BOSSES.length;
    this.rematchRows.forEach((row, i) => {
      const active = i === this.rematchSelected;
      row.bg.setFillStyle(active ? 0x2a1e38 : 0x15233a, 0.98);
      row.bg.setStrokeStyle(active ? 2 : 1.5, active ? 0xffd166 : 0x5c7ca3, active ? 1 : 0.65);
      row.title.setColor(active ? '#ffe6a3' : '#ffffff');
    });
  }

  private startRematchSelected(): void {
    const boss = REMATCH_BOSSES[this.rematchSelected];
    if (!boss) return;
    gameState.startRun(boss.levelId);
    this.scene.start(SCENES.GAME, {
      levelId: boss.levelId,
      bossRematch: true,
      judgePreview: true,
      bossId: boss.bossId,
    });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(
        active ? 3 : 2,
        active ? 0xffd166 : card.locked ? 0x56657a : card.accentColor,
        active ? 0.98 : 0.45,
      );
      card.frame.setFillStyle(active ? 0x1b2d47 : 0x101c2e, 0.95);
      card.container.setScale(active ? 1.03 : 1);
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked || !this.accessibleRealms.has(card.level.id)) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id, judgePreview: this.judgeMode });
  }

  private async launchAiEchoChamber(): Promise<void> {
    if (this.generatingEcho) return;
    this.generatingEcho = true;
    this.aiStatusText.setText('✦  Weaving Echo Chamber from Elarune memory...');

    const { level, live } = await generateEchoChamber();
    if (!this.scene.isActive()) return;

    this.aiStatusText.setText(
      live ? '✦  AI Echo Chamber forged!' : '✦  Offline Echo Chamber ready!',
    );
    gameState.startRun(level.id);
    this.scene.start(SCENES.GAME, { levelId: level.id });
  }
}
