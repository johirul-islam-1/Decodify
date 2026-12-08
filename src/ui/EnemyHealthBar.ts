import Phaser from 'phaser';
import { DEPTH } from '@/config/game';

/**
 * Overhead Enemy Health & Poise/Stagger Bar.
 *
 * Hollow Knight / Ori inspired compact world-space indicator:
 *  - Hidden while the enemy is idle at full health to keep exploration clean.
 *  - Appears immediately when damaged or actively engaged in combat.
 *  - Includes a trailing white/amber damage catch-up segment + thin stagger bar.
 *  - Smoothly fades out 2.2s after leaving combat.
 */
export class EnemyHealthBar {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly width: number;
  private readonly height: number;
  private readonly offsetY: number;

  private displayHpRatio = 1;
  private trailHpRatio = 1;
  private staggerRatio = 0;
  private visibleUntil = 0;
  private currentAlpha = 0;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    opts: { width?: number; height?: number; offsetY?: number } = {},
  ) {
    this.width = opts.width ?? 42;
    this.height = opts.height ?? 5;
    this.offsetY = opts.offsetY ?? 32;
    this.gfx = scene.add.graphics().setDepth(DEPTH.effects + 2).setAlpha(0);
  }

  /** Reveal bar (e.g. on damage, block, stagger, or nearby combat engagement). */
  show(nowMs: number, holdMs = 2400): void {
    this.visibleUntil = Math.max(this.visibleUntil, nowMs + holdMs);
  }

  update(
    nowMs: number,
    deltaMs: number,
    x: number,
    y: number,
    hp: number,
    maxHp: number,
    stagger = 0,
    maxStagger = 0,
    opts: { shielded?: boolean; staggered?: boolean; inCombat?: boolean; alwaysShow?: boolean } = {},
  ): void {
    if (this.destroyed || !this.gfx.active) return;

    const ratio = maxHp > 0 ? Phaser.Math.Clamp(hp / maxHp, 0, 1) : 0;
    this.displayHpRatio = ratio;
    if (this.trailHpRatio > ratio) {
      this.trailHpRatio = Math.max(ratio, this.trailHpRatio - (deltaMs / 1000) * 0.9);
    } else {
      this.trailHpRatio = ratio;
    }

    this.staggerRatio = maxStagger > 0 ? Phaser.Math.Clamp(stagger / maxStagger, 0, 1) : 0;

    if (opts.inCombat || opts.staggered || ratio < 1) {
      this.show(nowMs, opts.inCombat ? 1400 : 2200);
    }

    const wantVisible = opts.alwaysShow || nowMs < this.visibleUntil;
    const targetAlpha = wantVisible && ratio > 0 ? 0.94 : 0;
    const fadeSpeed = wantVisible ? 8 : 2.6;
    this.currentAlpha = Phaser.Math.Linear(
      this.currentAlpha,
      targetAlpha,
      Math.min(1, (deltaMs / 1000) * fadeSpeed),
    );

    if (this.currentAlpha < 0.02) {
      this.gfx.clear().setAlpha(0);
      return;
    }

    const left = Math.round(x - this.width / 2);
    const top = Math.round(y - this.offsetY);
    const w = this.width;
    const h = this.height;

    this.gfx.clear().setAlpha(this.currentAlpha);

    // Dark obsidian backing frame
    this.gfx.fillStyle(0x0b1220, 0.88);
    this.gfx.fillRoundedRect(left - 2, top - 2, w + 4, h + (maxStagger > 0 ? 7 : 4), 2);

    // Border highlights cyan if shielded, gold if staggered
    const borderColor = opts.staggered ? 0xffd166 : opts.shielded ? 0x8be6ff : 0x3b4f6e;
    this.gfx.lineStyle(1, borderColor, 0.9);
    this.gfx.strokeRoundedRect(left - 2, top - 2, w + 4, h + (maxStagger > 0 ? 7 : 4), 2);

    // Trailing damage bar (warm ivory-amber)
    if (this.trailHpRatio > this.displayHpRatio) {
      this.gfx.fillStyle(0xffe09e, 0.92);
      this.gfx.fillRect(left, top, Math.ceil(w * this.trailHpRatio), h);
    }

    // Current HP fill
    const hpColor = opts.staggered ? 0xffb347 : ratio < 0.3 ? 0xff5e6c : 0xe85d75;
    this.gfx.fillStyle(hpColor, 1);
    this.gfx.fillRect(left, top, Math.ceil(w * this.displayHpRatio), h);

    // Subtle specular top line
    this.gfx.fillStyle(0xffffff, 0.25);
    this.gfx.fillRect(left, top, Math.ceil(w * this.displayHpRatio), 1);

    // Thin stagger / poise bar underneath
    if (maxStagger > 0) {
      const sy = top + h + 1;
      this.gfx.fillStyle(0x1b2638, 0.9);
      this.gfx.fillRect(left, sy, w, 2);
      if (this.staggerRatio > 0) {
        this.gfx.fillStyle(opts.staggered ? 0xfff3b0 : 0x73d2ff, 1);
        this.gfx.fillRect(left, sy, Math.ceil(w * this.staggerRatio), 2);
      }
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.gfx.destroy();
  }
}
