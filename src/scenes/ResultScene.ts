import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground, type ParallaxBackdrop } from '@/core/background';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import type { RunResult } from '@/types';

/**
 * End-of-stage summary, Game Over, Boss Rematch Victory, and full Mystery Ending (CS14)
 * epilogue screen for Decodify: The Last Ember.
 * Preserves `this.result` (`outcome: 'complete' | 'gameover'`) and Enter/R/Esc keys
 * for full smoke.spec.ts compatibility.
 */
export class ResultScene extends Phaser.Scene {
  result!: RunResult;
  private backdrop?: ParallaxBackdrop;
  private snowFlakes: Array<{ obj: Phaser.GameObjects.Arc; vx: number; vy: number }> = [];

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    this.snowFlakes = [];

    const complete = data.outcome === 'complete';
    const isRematch = Boolean(data.rematchBossId);
    const isEnding =
      complete &&
      !isRematch &&
      Boolean(data.isEnding || data.levelId === '1-5' || data.levelId === 'sc-engine');
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    const theme = resolveTheme(isEnding ? 'citadel' : level?.theme);
    this.backdrop = createBackground(this, theme, GAME.WIDTH);

    this.add
      .rectangle(
        0,
        0,
        GAME.WIDTH,
        GAME.HEIGHT,
        isEnding ? 0x060d1e : complete ? 0x0a1c1d : 0x200d14,
        isEnding ? 0.82 : 0.78,
      )
      .setOrigin(0)
      .setDepth(DEPTH.overlay - 2);

    if (isEnding) {
      this.renderMysteryEnding(data);
    } else {
      this.renderStandardResult(data, complete, isRematch, level?.name ?? data.levelId, next, best);
    }

    // Preserve Enter / R / Esc key contract for smoke.spec.ts
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next && !isEnding && !isRematch) {
        this.startNext(next.id);
      } else {
        this.toSelect(isRematch);
      }
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect(isRematch));
    this.input.keyboard?.on('keydown-R', () => this.retry());
    if (isEnding) {
      this.input.keyboard?.on('keydown-B', () => this.toSelect(true));
    }

    this.events.once('shutdown', () => {
      this.backdrop?.destroy();
      this.backdrop = undefined;
      this.snowFlakes = [];
    });
  }

  override update(_time: number, delta: number): void {
    if (this.snowFlakes.length === 0) return;
    const dt = delta / 1000;
    for (const flake of this.snowFlakes) {
      flake.obj.x += flake.vx * dt;
      flake.obj.y += flake.vy * dt;
      if (flake.obj.y > GAME.HEIGHT + 8) {
        flake.obj.y = -8;
        flake.obj.x = Math.random() * GAME.WIDTH;
      }
      if (flake.obj.x < -8) flake.obj.x = GAME.WIDTH + 8;
      if (flake.obj.x > GAME.WIDTH + 8) flake.obj.x = -8;
    }
  }

  /**
   * Canonical CS14 Mystery Ending:
   *  - Softening snow & a small green sprout rising beneath the hearth glow
   *  - "Winter was the lock. The Engine was the door."
   *  - Distant bell behind the sealed chamber & open mystery
   *  - Postgame Boss Rematch unlock banner
   */
  private renderMysteryEnding(data: RunResult): void {
    const cx = GAME.WIDTH / 2;

    // Gentle softening snow drift
    for (let i = 0; i < 34; i++) {
      const flake = this.add
        .circle(
          Math.random() * GAME.WIDTH,
          Math.random() * GAME.HEIGHT,
          1.4 + Math.random() * 1.8,
          0xdcf2ff,
          0.35 + Math.random() * 0.4,
        )
        .setDepth(DEPTH.overlay - 1);
      this.snowFlakes.push({
        obj: flake,
        vx: -10 + Math.random() * 20,
        vy: 16 + Math.random() * 24,
      });
    }

    this.add
      .text(cx, 44, 'THE LAST EMBER ENDURES', {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffe8a3',
        stroke: '#060c18',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(cx, 80, 'EPILOGUE  ·  CS14  ·  "WINTER WAS THE LOCK. THE ENGINE WAS THE DOOR."', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#a8ecff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Visual centerpiece: softening snow mound + rising green sprout + warm ember aura
    const vignetteY = 148;
    const aura = this.add
      .circle(cx, vignetteY, 46, 0xffc864, 0.16)
      .setDepth(DEPTH.overlay);
    this.tweens.add({
      targets: aura,
      scale: 1.18,
      alpha: 0.28,
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Softening snow bank + delicate green sprout rendered cleanly via Graphics
    const sproutGfx = this.add.graphics().setDepth(DEPTH.overlay + 1);
    // Snow mound
    sproutGfx.fillStyle(0xd8efff, 0.85);
    sproutGfx.fillEllipse(cx, vignetteY + 26, 128, 22);
    sproutGfx.fillStyle(0x9bc4e2, 0.45);
    sproutGfx.fillEllipse(cx, vignetteY + 30, 152, 14);
    // Rising stem
    sproutGfx.lineStyle(3, 0x62e6a4, 1);
    sproutGfx.beginPath();
    sproutGfx.moveTo(cx, vignetteY + 22);
    sproutGfx.lineTo(cx, vignetteY - 4);
    sproutGfx.strokePath();
    // Two unfurling emerald leaves
    sproutGfx.fillStyle(0x7af5b8, 1);
    sproutGfx.fillEllipse(cx - 10, vignetteY - 4, 18, 9);
    sproutGfx.fillEllipse(cx + 10, vignetteY - 8, 18, 9);

    if (this.textures.exists(PACK.icons.bell)) {
      const bell = this.add
        .image(cx + 146, vignetteY, PACK.icons.bell)
        .setScale(0.95)
        .setAlpha(0.75)
        .setDepth(DEPTH.overlay + 1);
      this.tweens.add({
        targets: bell,
        angle: { from: -6, to: 6 },
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    if (this.textures.exists(PACK.icons.lantern)) {
      this.add
        .image(cx - 146, vignetteY, PACK.icons.lantern)
        .setScale(0.95)
        .setAlpha(0.85)
        .setDepth(DEPTH.overlay + 1);
    }

    const epilogueText =
      'Before the kneeling Pale Keeper, Kio freezes the fractured conduit and kindles only a measured ember.\n' +
      'Across Frostfall, hearths awaken and a single green shoot rises through softening snow.\n' +
      'Yet behind the sealed chamber, an unfamiliar rhythm pulses—a distant bell rings once,\n' +
      'and Echo speaks a memory only Kio could know. What still sleeps beneath Elarune?';

    this.add
      .text(cx, 198, epilogueText, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#eaf4ff',
        align: 'center',
        lineSpacing: 5,
        wordWrap: { width: 770 },
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    const elapsedSec = ((data.elapsedMs ?? 0) / 1000).toFixed(1);
    const crowns = data.crowns ?? data.coins;
    const stats = [
      `Ember Crowns   ${crowns}      Echo Relics   ${data.relics ?? 0}      Score   ${data.score}`,
      `Bosses Bested  ${data.bossesDefeated ?? 5}      Warmth Left   ${data.lives}      Time    ${elapsedSec}s`,
    ];

    this.add
      .text(cx, 304, stats.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#dbe7ff',
        backgroundColor: '#091224cc',
        padding: { x: 18, y: 8 },
        align: 'center',
        lineSpacing: 6,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    this.add
      .text(cx, 368, '⚔  POSTGAME UNLOCKED: BOSS REMATCH ARENA (All 5 Guardians Available in Realm Select)', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffd584',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, cx - 220, 424, '⚔ Boss Rematch [B]', {
      primary: true,
      width: 210,
      height: 44,
      onClick: () => this.toSelect(true),
    });
    new Button(this, cx, 424, 'Realms of Elarune', {
      width: 204,
      height: 44,
      onClick: () => this.toSelect(false),
    });
    new Button(this, cx + 220, 424, 'Replay Citadel [R]', {
      width: 204,
      height: 44,
      onClick: () => this.retry(),
    });

    this.add
      .text(
        cx,
        GAME.HEIGHT - 24,
        'B Boss Rematch   ·   ENTER / ESC Realm Select   ·   R Replay Sky Citadel',
        { fontFamily: GAME.MONO, fontSize: '11px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
  }

  private renderStandardResult(
    data: RunResult,
    complete: boolean,
    isRematch: boolean,
    levelName: string,
    next: ReturnType<typeof nextLevel>,
    best: ReturnType<typeof save.bestFor>,
  ): void {
    const cx = GAME.WIDTH / 2;
    const heading = isRematch
      ? complete
        ? 'GUARDIAN BESTED'
        : 'REMATCH DEFEAT'
      : complete
        ? 'REALM TRAVERSED'
        : 'THE EMBER FADES';

    this.add
      .text(cx, 96, heading, {
        fontFamily: GAME.FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: complete ? '#a8f5d6' : '#ffb4b4',
        stroke: '#070d18',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(cx, 150, isRematch ? `Boss Rematch · ${levelName}` : levelName, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const elapsedSec = ((data.elapsedMs ?? 0) / 1000).toFixed(1);
    const crowns = data.crowns ?? data.coins;
    const statLines = complete
      ? [
          `Ember Crowns       ${crowns}        Echo Relics      ${data.relics ?? 0}`,
          `Score              ${data.score}      Bosses Bested    ${data.bossesDefeated ?? 0}`,
          `Warmth Remaining   ${data.lives}        Journey Time     ${elapsedSec}s`,
        ]
      : [
          `Ember Crowns       ${crowns}        Score            ${data.score}`,
          `Echo Relics        ${data.relics ?? 0}        Journey Time     ${elapsedSec}s`,
        ];

    this.add
      .text(cx, 198, statLines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#dbe7ff',
        backgroundColor: '#091224bb',
        padding: { x: 18, y: 10 },
        align: 'center',
        lineSpacing: 7,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best && !isRematch) {
      this.add
        .text(cx, 304, `Stage Best  ·  ${best.coins} crowns  ·  ${best.score} pts`, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#ffd27d',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next && !isRematch) {
      new Button(this, cx, 382, `Next: ${next.name}`, {
        primary: true,
        width: 280,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, cx, 442, 'Retry this realm', {
        width: 240,
        onClick: () => this.retry(),
      });
    } else {
      new Button(
        this,
        cx,
        382,
        isRematch ? 'Back to Boss Rematch' : complete ? 'Return to Realms of Elarune' : 'Rise Again',
        {
          primary: true,
          width: 290,
          onClick: () => (complete ? this.toSelect(isRematch) : this.retry()),
        },
      );
      new Button(this, cx, 442, complete ? 'Rematch Again' : 'Realm Select', {
        width: 240,
        onClick: () => (complete ? this.retry() : this.toSelect(isRematch)),
      });
    }

    this.add
      .text(
        cx,
        GAME.HEIGHT - 24,
        complete && next && !isRematch
          ? 'ENTER Next Realm   ·   R Retry   ·   ESC Realm Select'
          : 'ENTER / ESC Realm Select   ·   R Retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, {
      levelId: this.result.levelId,
      bossRematch: Boolean(this.result.rematchBossId),
      bossId: this.result.rematchBossId,
    });
  }

  private toSelect(openRematch = false): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT, openRematch ? { openRematch: true } : undefined);
  }
}
