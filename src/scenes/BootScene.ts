import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground, type ParallaxBackdrop } from '@/core/background';
import { PACK, preloadPackAssets } from '@/core/packAssets';
import { TEX, createGameTextures } from '@/core/textures';
import { campaignState } from '@/campaign/CampaignState';
import { saveV2 } from '@/campaign/SaveV2';
import { PLAYER_SPEC } from '@/content/player';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';

/**
 * Boot: build fallback procedural textures and restore physics tuning.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: load all sliced pixel-art sprites, tilesets, props, UI, and parallax
 * layers from Decodify Asset Pack A (`public/assets/pack/`).
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;

    this.cameras.main.setBackgroundColor(0x0b1628);

    this.add
      .text(cx, cy - 34, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#eaf6ff',
      })
      .setOrigin(0.5);

    const barBg = this.add.rectangle(cx, cy + 16, 280, 10, 0x1e2d45).setOrigin(0.5);
    const barFill = this.add.rectangle(cx - 138, cy + 16, 4, 6, 0xffb347).setOrigin(0, 0.5);

    this.load.on('progress', (pct: number) => {
      barFill.width = Math.max(4, Math.round(276 * pct));
    });
    this.load.once('complete', () => {
      barBg.destroy();
      barFill.destroy();
    });

    preloadPackAssets(this);
  }

  create(): void {
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

interface MenuOption {
  label: string;
  sub: string;
  bg: Phaser.GameObjects.Rectangle;
  titleText: Phaser.GameObjects.Text;
  subText: Phaser.GameObjects.Text;
  action: () => void;
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;
  private backdrop?: ParallaxBackdrop;
  private scrollX = 0;
  private options: MenuOption[] = [];
  private selectedIndex = 0;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    const theme = resolveTheme('citadel');
    this.backdrop = createBackground(this, theme, GAME.WIDTH * 2, 'title');
    this.options = [];
    this.selectedIndex = 0;

    const centerX = GAME.WIDTH / 2;

    // Warm smooth radial lantern glow behind Kio
    this.add
      .image(centerX, 266, TEX.glow)
      .setScale(1.75)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH.player - 1);

    // Keep exact "DECODIFY" title (Rule R1 / verify-submission.ts)
    this.add
      .text(centerX, 88, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '72px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1628',
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setShadow(0, 8, '#00000088', 16);

    this.add
      .text(centerX, 142, 'T H E   L A S T   E M B E R', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffd27d',
        stroke: '#0b1628',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    if (this.textures.exists(PACK.icons.lantern)) {
      this.add.image(centerX - 180, 142, PACK.icons.lantern).setScale(0.74).setDepth(DEPTH.overlay);
      this.add.image(centerX + 180, 142, PACK.icons.lantern).setScale(0.74).setDepth(DEPTH.overlay);
    }

    this.add
      .text(
        centerX,
        172,
        'A fading world trapped in Long Winter. Master Kindle & Preserve to reach the Season Engine.',
        {
          fontFamily: GAME.FONT,
          fontSize: '13px',
          color: '#d9ecff',
          stroke: '#09111f',
          strokeThickness: 3,
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Animated Kio hero showcase
    const kioTex = this.textures.exists(PLAYER_SPEC.texture) ? PLAYER_SPEC.texture : 'hero';
    const hero = this.add
      .sprite(centerX, 250, kioTex, 0)
      .setScale(1.95)
      .setDepth(DEPTH.overlay);
    if (this.anims.exists('player-idle')) hero.play('player-idle');
    this.tweens.add({
      targets: hero,
      y: 243,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Three menu choices:
    // Index 0 ("Realms of Elarune") is default so pressing ENTER/SPACE immediately
    // opens LevelSelectScene (preserves smoke.spec.ts!).
    const hasProgress = this.hasExistingCampaignSave();
    const defs: Array<{ label: string; sub: string; action: () => void }> = [
      {
        label: 'Realms of Elarune',
        sub: 'Chapter Select · Judge U · Boss Rematch',
        action: () => this.openRealmSelect(),
      },
      {
        label: 'New Journey (Prologue)',
        sub: 'Begin at Frostfall with CS00 Intro',
        action: () => this.startNewJourney(),
      },
      {
        label: hasProgress ? 'Continue Journey' : 'Continue (Frostfall)',
        sub: hasProgress ? 'Resume your saved Elarune campaign' : 'Enter Frostfall Village directly',
        action: () => this.continueJourney(),
      },
    ];

    const btnW = 248;
    const btnH = 54;
    const gap = 18;
    const totalW = defs.length * btnW + (defs.length - 1) * gap;
    const startX = centerX - totalW / 2 + btnW / 2;
    const btnY = 368;

    defs.forEach((def, idx) => {
      const bx = startX + idx * (btnW + gap);
      const bg = this.add
        .rectangle(bx, btnY, btnW, btnH, 0x101e33, 0.94)
        .setOrigin(0.5)
        .setStrokeStyle(2, 0x5c82ad, 0.65)
        .setDepth(DEPTH.overlay)
        .setInteractive({ useHandCursor: true });

      const titleText = this.add
        .text(bx, btnY - 9, def.label, {
          fontFamily: GAME.FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#f2f8ff',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay + 1);

      const subText = this.add
        .text(bx, btnY + 12, def.sub, {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          color: '#a9c6e4',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay + 1);

      bg.on('pointerover', () => this.selectOption(idx));
      bg.on('pointerdown', () => {
        this.selectOption(idx);
        this.activateSelected();
      });

      this.options.push({ ...def, bg, titleText, subText });
    });

    this.selectOption(0);

    this.add
      .text(
        centerX,
        444,
        'A/D Move · Space Jump · J/X Blade · Shift Dash · T Kindle/Preserve · Q Bolt · L Parry · F Burst · V Heal',
        {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#e0efff',
          backgroundColor: '#09111fbb',
          padding: { x: 10, y: 5 },
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.footer = this.add
      .text(
        centerX,
        GAME.HEIGHT - 24,
        '←/→ Choose  ·  ENTER Confirm  ·  I Bag  ·  M Map  ·  H Hint  ·  R x2 Reset Save',
        {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#bdd3ec',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-LEFT', () => this.selectOption(this.selectedIndex - 1));
    this.input.keyboard?.on('keydown-A', () => this.selectOption(this.selectedIndex - 1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.selectOption(this.selectedIndex + 1));
    this.input.keyboard?.on('keydown-D', () => this.selectOption(this.selectedIndex + 1));
    this.input.keyboard?.on('keydown-ENTER', () => this.activateSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.activateSelected());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());

    this.events.once('shutdown', () => {
      this.backdrop?.destroy();
      this.backdrop = undefined;
    });
  }

  override update(_time: number, delta: number): void {
    this.scrollX += delta * 0.025;
    this.backdrop?.update(this.scrollX);
  }

  private selectOption(index: number): void {
    if (this.options.length === 0) return;
    this.selectedIndex = (index + this.options.length) % this.options.length;
    this.options.forEach((opt, i) => {
      const active = i === this.selectedIndex;
      opt.bg.setFillStyle(active ? 0x1d3554 : 0x101e33, active ? 0.98 : 0.9);
      opt.bg.setStrokeStyle(active ? 2.5 : 1.5, active ? 0xffd166 : 0x5c82ad, active ? 1 : 0.55);
      opt.titleText.setColor(active ? '#ffe6a3' : '#d6e7fa');
    });
  }

  private activateSelected(): void {
    this.options[this.selectedIndex]?.action();
  }

  private openRealmSelect(): void {
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private startNewJourney(): void {
    const fresh = saveV2.reset();
    campaignState.load(fresh);
    gameState.startRun('1-1');
    this.scene.start(SCENES.GAME, { levelId: '1-1', playPrologue: true, freshCampaign: true });
  }

  private continueJourney(): void {
    const loaded = saveV2.load();
    campaignState.load(loaded);
    const resumeRoom = loaded.currentRoomId || '1-1';
    gameState.startRun(resumeRoom);
    this.scene.start(SCENES.GAME, { levelId: resumeRoom, continueCampaign: true });
  }

  private hasExistingCampaignSave(): boolean {
    if (saveV2.hasSave()) return true;
    const snap = save.snapshot;
    return snap.unlocked.length > 1 || Object.keys(snap.best).length > 0;
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        if (!this.scene.isActive()) return;
        this.resetArmed = false;
        this.footer
          .setText('←/→ Choose  ·  ENTER Confirm  ·  I Bag  ·  M Map  ·  H Hint  ·  R x2 Reset Save')
          .setColor('#bdd3ec');
      });
      return;
    }

    save.reset();
    campaignState.load(saveV2.reset());
    this.resetArmed = false;
    this.footer.setText('Saved progress erased.').setColor('#b7f0c8');
  }
}
