import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { PACK } from '@/core/packAssets';
import type { BossId } from '@/types';

export interface BossBarShowOptions {
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phases?: number;
  bossId?: BossId;
}

export interface BossBarUpdateOptions {
  hp: number;
  maxHp: number;
  phase?: number;
  stagger?: number;
  maxStagger?: number;
}

const BAR_WIDTH = 610;
const BAR_HEIGHT = 15;
const STAGGER_HEIGHT = 4;

/**
 * Full-width ornate Hollow Knight / Ori inspired boss health plate.
 * Features Asset Pack A boss frame, smooth trailing damage drain,
 * Phase I/II/III gems, stagger poise bar, and reduced-motion-safe hit pulse.
 */
export class BossHealthBar {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private backPlate: Phaser.GameObjects.Rectangle;
  private hpBg: Phaser.GameObjects.Rectangle;
  private hpTrail: Phaser.GameObjects.Rectangle;
  private hpFill: Phaser.GameObjects.Rectangle;
  private hpShine: Phaser.GameObjects.Rectangle;
  private staggerBg: Phaser.GameObjects.Rectangle;
  private staggerFill: Phaser.GameObjects.Rectangle;
  private staggerTag: Phaser.GameObjects.Text;
  private nameText: Phaser.GameObjects.Text;
  private titleText: Phaser.GameObjects.Text;
  private hpReadout: Phaser.GameObjects.Text;
  private phaseGems: Phaser.GameObjects.Polygon[] = [];
  private phaseNotches: Phaser.GameObjects.Rectangle[] = [];

  private visible = false;
  private currentRatio = 1;
  private trailRatio = 1;
  private staggerRatio = 0;
  private totalPhases = 2;
  private currentPhase = 1;
  private staggeredUntil = 0;
  private baseX = GAME.WIDTH / 2;
  private baseY = GAME.HEIGHT - 48;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    this.backPlate = scene.add
      .rectangle(0, 0, BAR_WIDTH + 116, 66, 0x070c18, 0.86)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0xd8a85a, 0.55);

    this.hpBg = scene.add
      .rectangle(0, 2, BAR_WIDTH, BAR_HEIGHT, 0x1b0b12, 0.96)
      .setOrigin(0.5);

    this.hpTrail = scene.add
      .rectangle(-BAR_WIDTH / 2, 2, BAR_WIDTH, BAR_HEIGHT - 2, 0xffe29c, 0.9)
      .setOrigin(0, 0.5);

    this.hpFill = scene.add
      .rectangle(-BAR_WIDTH / 2, 2, BAR_WIDTH, BAR_HEIGHT - 2, 0xe8483c, 1)
      .setOrigin(0, 0.5);

    this.hpShine = scene.add
      .rectangle(-BAR_WIDTH / 2, -1, BAR_WIDTH, 3, 0xffffff, 0.22)
      .setOrigin(0, 0.5);

    this.staggerBg = scene.add
      .rectangle(0, 14, BAR_WIDTH, STAGGER_HEIGHT, 0x101a2c, 0.92)
      .setOrigin(0.5);

    this.staggerFill = scene.add
      .rectangle(-BAR_WIDTH / 2, 14, 0, STAGGER_HEIGHT, 0xf6c94c, 0.95)
      .setOrigin(0, 0.5);

    const children: Phaser.GameObjects.GameObject[] = [
      this.backPlate,
      this.hpBg,
      this.hpTrail,
      this.hpFill,
      this.hpShine,
      this.staggerBg,
      this.staggerFill,
    ];

    if (scene.textures.exists(PACK.hud.bossBar)) {
      const frame = scene.add
        .image(0, 1, PACK.hud.bossBar)
        .setOrigin(0.5)
        .setDisplaySize(BAR_WIDTH + 54, 28);
      children.splice(1, 0, frame); // painted frame underneath live geometry
    }

    // Threshold tick notches (positioned dynamically per phase count)
    for (let i = 0; i < 2; i++) {
      const notch = scene.add
        .rectangle(0, 2, 2, BAR_HEIGHT + 2, 0x070c18, 0.9)
        .setOrigin(0.5)
        .setVisible(false);
      this.phaseNotches.push(notch);
      children.push(notch);
    }

    this.nameText = scene.add
      .text(-BAR_WIDTH / 2, -23, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffe9b8',
        stroke: '#060a14',
        strokeThickness: 5,
      })
      .setOrigin(0, 0.5);

    this.titleText = scene.add
      .text(0, 26, '', {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#cce3fa',
        stroke: '#060a14',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);

    this.hpReadout = scene.add
      .text(BAR_WIDTH / 2, -23, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#dbe7ff',
      })
      .setOrigin(1, 0.5);

    this.staggerTag = scene.add
      .text(0, 2, 'STAGGERED', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#fff6d6',
        stroke: '#402100',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setVisible(false);

    // Up to 3 diamond Phase gems (Phase I / II / III)
    for (let i = 0; i < 3; i++) {
      const gem = scene.add
        .polygon(BAR_WIDTH / 2 - 74 + i * 16, -23, [0, -6, 6, 0, 0, 6, -6, 0], 0xffd166, 1)
        .setStrokeStyle(1.5, 0x09111f, 0.95)
        .setVisible(false);
      this.phaseGems.push(gem);
      children.push(gem);
    }

    children.push(this.nameText, this.titleText, this.hpReadout, this.staggerTag);

    this.container = scene.add
      .container(this.baseX, this.baseY, children)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 4)
      .setAlpha(0)
      .setVisible(false);
  }

  show(opts: BossBarShowOptions): void {
    this.visible = true;
    this.totalPhases = Math.max(1, Math.min(3, opts.phases ?? (opts.bossId === 'forge_warden' || opts.bossId === 'pale_keeper' ? 3 : 2)));
    this.currentPhase = 1;
    this.currentRatio = Phaser.Math.Clamp(opts.hp / Math.max(1, opts.maxHp), 0, 1);
    this.trailRatio = this.currentRatio;
    this.staggerRatio = 0;
    this.staggeredUntil = 0;

    this.nameText.setText(opts.name.toUpperCase());
    this.titleText.setText(opts.title);
    this.configurePhaseMarkers();
    this.updateHealth({ hp: opts.hp, maxHp: opts.maxHp, phase: 1, stagger: 0, maxStagger: 100 });

    this.container.setVisible(true);
    this.scene.tweens.killTweensOf(this.container);
    this.container.setY(this.baseY + 18);
    this.scene.tweens.add({
      targets: this.container,
      alpha: 1,
      y: this.baseY,
      duration: 320,
      ease: 'Cubic.easeOut',
    });
  }

  updateHealth(opts: BossBarUpdateOptions): void {
    const maxHp = Math.max(1, opts.maxHp);
    const hp = Math.max(0, Math.round(opts.hp));
    const nextRatio = Phaser.Math.Clamp(hp / maxHp, 0, 1);
    const tookDamage = nextRatio < this.currentRatio - 0.001;
    this.currentRatio = nextRatio;

    if (opts.phase !== undefined) {
      this.currentPhase = Phaser.Math.Clamp(opts.phase, 1, this.totalPhases);
    }

    const fillW = Math.round(BAR_WIDTH * this.currentRatio);
    this.hpFill.setSize(Math.max(0.001, fillW), BAR_HEIGHT - 2).setVisible(fillW > 0);
    this.hpShine.setSize(Math.max(0.001, fillW), 3).setVisible(fillW > 0);

    const phaseColor =
      this.currentPhase >= 3 ? 0xb47bff : this.currentPhase === 2 ? 0x5be3ff : 0xe8483c;
    this.hpFill.setFillStyle(phaseColor, 1);

    this.hpReadout.setText(`${hp} / ${maxHp}`);
    this.refreshPhaseGems();

    if (opts.stagger !== undefined && opts.maxStagger !== undefined && opts.maxStagger > 0) {
      this.staggerRatio = Phaser.Math.Clamp(opts.stagger / opts.maxStagger, 0, 1);
      this.staggerFill.setSize(Math.max(0.001, Math.round(BAR_WIDTH * this.staggerRatio)), STAGGER_HEIGHT);
      this.staggerFill.setFillStyle(this.staggerRatio >= 0.99 ? 0xffffff : 0xf6c94c, 0.95);
    }

    if (tookDamage && this.visible) {
      this.hpFill.setAlpha(0.82);
      this.scene.tweens.add({
        targets: this.hpFill,
        alpha: 1,
        duration: 110,
      });
    }
  }

  flashStagger(durationMs = 1800): void {
    this.staggeredUntil = Date.now() + durationMs;
    this.staggerTag.setVisible(true);
    this.staggerFill.setSize(Math.max(0.001, BAR_WIDTH), STAGGER_HEIGHT);
    this.staggerFill.setFillStyle(0xffffff, 1);
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      y: this.baseY + 14,
      duration: 420,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.visible) this.container.setVisible(false);
      },
    });
  }

  update(delta: number): void {
    if (!this.visible) return;
    if (this.trailRatio > this.currentRatio) {
      const step = (delta / 1000) * 0.45;
      this.trailRatio = Math.max(this.currentRatio, this.trailRatio - step);
      this.hpTrail.setSize(Math.max(0.001, Math.round(BAR_WIDTH * this.trailRatio)), BAR_HEIGHT - 2);
    } else if (this.trailRatio < this.currentRatio) {
      this.trailRatio = this.currentRatio;
      this.hpTrail.setSize(Math.max(0.001, Math.round(BAR_WIDTH * this.trailRatio)), BAR_HEIGHT - 2);
    }

    if (this.staggeredUntil > 0 && Date.now() >= this.staggeredUntil) {
      this.staggeredUntil = 0;
      this.staggerTag.setVisible(false);
    }
  }

  isVisible(): boolean {
    return this.visible;
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.container.destroy(true);
  }

  private configurePhaseMarkers(): void {
    this.phaseNotches.forEach((n) => n.setVisible(false));
    if (this.totalPhases === 2) {
      this.phaseNotches[0].setPosition(-BAR_WIDTH / 2 + BAR_WIDTH * 0.55, 2).setVisible(true);
    } else if (this.totalPhases >= 3) {
      this.phaseNotches[0].setPosition(-BAR_WIDTH / 2 + BAR_WIDTH * 0.35, 2).setVisible(true);
      this.phaseNotches[1].setPosition(-BAR_WIDTH / 2 + BAR_WIDTH * 0.7, 2).setVisible(true);
    }

    const startX = BAR_WIDTH / 2 - 92 - (this.totalPhases - 1) * 16;
    this.phaseGems.forEach((gem, i) => {
      const show = i < this.totalPhases;
      gem.setVisible(show);
      if (show) gem.setPosition(startX + i * 16, -23);
    });
    this.refreshPhaseGems();
  }

  private refreshPhaseGems(): void {
    for (let i = 0; i < this.totalPhases; i++) {
      const gem = this.phaseGems[i];
      if (!gem) continue;
      // Remaining phase gems stay lit; past phases dim
      const remainingThreshold = this.totalPhases - this.currentPhase;
      const lit = i <= remainingThreshold;
      const color =
        this.currentPhase >= 3 ? 0xc495ff : this.currentPhase === 2 ? 0x6ce8ff : 0xffcb6b;
      gem.setFillStyle(lit ? color : 0x263246, lit ? 1 : 0.7);
    }
  }
}
