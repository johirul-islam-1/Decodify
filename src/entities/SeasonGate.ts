import Phaser from 'phaser';
import { campaignState } from '@/campaign/CampaignState';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { audio } from '@/systems/AudioManager';
import {
  evaluateMechanismState,
  seasonResonance,
  type AABB,
  type SeasonMechanismKind,
} from '@/systems/SeasonResonance';
import type { SeasonMode } from '@/types';

export interface SeasonGateOptions {
  id?: string;
  mode?: SeasonMode;
  kind?: SeasonMechanismKind;
  widthTiles?: number;
  heightTiles?: number;
  text?: string;
  flagOnReveal?: string;
}

/**
 * Seasonal Resonance world entity (`season.gate` and `season.stream`).
 *
 * Reacts automatically to `season:changed` events from the Ember Lantern (`T`):
 *  - `ice_barrier` (Kindle): melts open in Kindle mode, re-freezes safely in Preserve.
 *  - `stream_bridge` (`season.stream`, Preserve): freezes flowing water into a
 *    solid ice platform in Preserve mode with a safe player occupancy check so
 *    Kio is never trapped inside materialized geometry!
 *  - `molten_vent` (Preserve): hazardous flame vent in Kindle; stabilized & safe in Preserve.
 *  - `inscriptions` (Kindle): illuminates hidden lore clues & glyphs in Kindle mode.
 *  - `frozen_mechanism` (Kindle): thaws frozen gear/bell locks in Kindle mode.
 */
export class SeasonGate extends Phaser.GameObjects.Container {
  readonly gateId: string;
  readonly kind: SeasonMechanismKind;
  readonly targetMode: SeasonMode;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly inscriptionText?: string;
  readonly flagOnReveal?: string;

  /** Dedicated invisible physics collider enabled only when solid. */
  readonly colliderRect: Phaser.GameObjects.Rectangle & { body: Phaser.Physics.Arcade.StaticBody };

  solid = false;
  hazardous = false;
  activated = false;
  revealed = false;
  pendingMaterialize = false;

  private fillRect: Phaser.GameObjects.Rectangle;
  private badgeText: Phaser.GameObjects.Text;
  private loreText?: Phaser.GameObjects.Text;
  private spriteVisual?: Phaser.GameObjects.Image;
  private unsubscribeSeason: () => void;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: SeasonGateOptions = {}) {
    super(scene, x, y);

    this.gateId = opts.id ?? `season_${Math.round(x)}_${Math.round(y)}`;
    this.kind =
      opts.kind ??
      (opts.mode === 'preserve' ? 'stream_bridge' : 'ice_barrier');
    this.targetMode =
      opts.mode ??
      (this.kind === 'stream_bridge' || this.kind === 'molten_vent' ? 'preserve' : 'kindle');

    const wTiles = Math.max(1, opts.widthTiles ?? (this.kind === 'stream_bridge' ? 3 : 1));
    const hTiles = Math.max(1, opts.heightTiles ?? (this.kind === 'ice_barrier' ? 3 : 1));
    this.widthPx = wTiles * GAME.TILE_SIZE;
    this.heightPx = hTiles * GAME.TILE_SIZE;
    this.inscriptionText = opts.text;
    this.flagOnReveal = opts.flagOnReveal;

    // Base fill rectangle (visually styled per mechanism + mode)
    this.fillRect = scene.add
      .rectangle(0, 0, this.widthPx, this.heightPx, 0x38bdf8, 0.5)
      .setStrokeStyle(2, 0xe0f2fe, 0.85);
    this.add(this.fillRect);

    // Optional Pack A prop accent for ice barriers / molten vents
    if (this.kind === 'ice_barrier' && scene.textures.exists(PACK.props.iceWall)) {
      this.spriteVisual = scene.add
        .image(0, 0, PACK.props.iceWall)
        .setDisplaySize(this.widthPx, this.heightPx);
      this.add(this.spriteVisual);
    } else if (this.kind === 'molten_vent' && scene.textures.exists(PACK.props.fireVent)) {
      this.spriteVisual = scene.add
        .image(0, this.heightPx / 2, PACK.props.fireVent)
        .setOrigin(0.5, 1);
      this.add(this.spriteVisual);
    }

    // Non-color-only mode rune glyph (shape + text badge for accessibility)
    const glyph = this.targetMode === 'kindle' ? '🔥' : '❄️';
    this.badgeText = scene.add
      .text(0, 0, glyph, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.add(this.badgeText);

    if (this.kind === 'inscriptions' && this.inscriptionText) {
      this.loreText = scene.add
        .text(0, -this.heightPx / 2 - 12, this.inscriptionText, {
          fontFamily: GAME.FONT,
          fontSize: '12px',
          color: '#fde68a',
          backgroundColor: '#1e1b4bd9',
          padding: { x: 8, y: 4 },
          align: 'center',
          wordWrap: { width: 240 },
        })
        .setOrigin(0.5, 1)
        .setVisible(false);
      this.add(this.loreText);
    }

    this.setDepth(DEPTH.tiles + 3);
    scene.add.existing(this);

    // Static Arcade physics collider aligned to container bounds
    const rect = scene.add.rectangle(x, y, this.widthPx, this.heightPx, 0x000000, 0);
    scene.physics.add.existing(rect, true);
    this.colliderRect = rect as Phaser.GameObjects.Rectangle & {
      body: Phaser.Physics.Arcade.StaticBody;
    };

    // Apply initial mode immediately
    this.applySeasonMode(seasonResonance.mode, null, false);

    // React cleanly to Seasonal Resonance mode toggles
    this.unsubscribeSeason = bus.on('season:changed', ({ mode }) => {
      if (!this.active) return;
      this.applySeasonMode(mode, null, true);
    });

    this.once('destroy', () => {
      this.unsubscribeSeason();
      this.colliderRect.destroy();
    });
  }

  /** World-space AABB used for safe occupancy and hazard checks. */
  getSolidBounds(): AABB {
    return {
      x: this.x - this.widthPx / 2,
      y: this.y - this.heightPx / 2,
      width: this.widthPx,
      height: this.heightPx,
    };
  }

  /** Compatible with GameScene's dynamicHazards interface for molten_vent damage. */
  getHitBounds(): Phaser.Geom.Rectangle | null {
    if (!this.hazardous) return null;
    const b = this.getSolidBounds();
    return new Phaser.Geom.Rectangle(b.x + 2, b.y + 2, b.width - 4, b.height - 4);
  }

  /**
   * Call during scene update with the player's current physics body bounds so
   * any deferred freeze (blocked by occupancy) materializes cleanly once Kio
   * steps out of the footprint.
   */
  syncWithActor(actorBox: AABB | null, timeMs = 0): void {
    if (this.pendingMaterialize) {
      this.applySeasonMode(seasonResonance.mode, actorBox, true);
    }
    // Subtle pulse cue when molten_vent is active or stream is flowing
    if (this.kind === 'molten_vent' && this.hazardous) {
      this.fillRect.setAlpha(0.6 + 0.25 * Math.sin(timeMs / 90));
    } else if (this.kind === 'stream_bridge' && !this.solid) {
      this.fillRect.setAlpha(0.28 + 0.12 * Math.sin(timeMs / 180));
    }
  }

  applySeasonMode(mode: SeasonMode, actorBox: AABB | null = null, withFeedback = false): void {
    const effect = evaluateMechanismState(
      this.kind,
      mode,
      actorBox,
      this.getSolidBounds(),
      this.solid,
    );

    const prevSolid = this.solid;
    const prevRevealed = this.revealed;

    this.solid = effect.solid;
    this.hazardous = effect.hazardous;
    this.activated = effect.activated;
    this.revealed = effect.revealed;
    this.pendingMaterialize = effect.blockedByOccupancy;

    if (this.colliderRect.body) {
      this.colliderRect.body.enable = this.solid;
    }

    if (this.revealed && !prevRevealed && this.flagOnReveal) {
      campaignState.setFlag(this.flagOnReveal, true);
    }

    this.updateAppearance();

    if (withFeedback && prevSolid !== this.solid) {
      if (this.solid) {
        audio.playLever();
      } else {
        audio.playFlare();
      }
      this.emitBurst(mode);
    }
  }

  private updateAppearance(): void {
    switch (this.kind) {
      case 'ice_barrier':
        if (this.solid) {
          this.fillRect.setFillStyle(0x7dd3fc, 0.72);
          this.fillRect.setStrokeStyle(2, 0xe0f2fe, 0.95);
          this.spriteVisual?.setAlpha(0.95);
          this.badgeText.setText('🔥 MELT');
          this.badgeText.setAlpha(0.9);
        } else {
          this.fillRect.setFillStyle(0xf97316, 0.12);
          this.fillRect.setStrokeStyle(1, 0xfdba74, 0.35);
          this.spriteVisual?.setAlpha(0.12);
          this.badgeText.setText('MELTED');
          this.badgeText.setAlpha(0.45);
        }
        break;

      case 'stream_bridge':
        if (this.solid) {
          this.fillRect.setFillStyle(0xbae6fd, 0.88);
          this.fillRect.setStrokeStyle(2, 0xffffff, 0.95);
          this.badgeText.setText('❄️ SOLID ICE');
          this.badgeText.setAlpha(0.95);
        } else if (this.pendingMaterialize) {
          this.fillRect.setFillStyle(0x93c5fd, 0.45);
          this.fillRect.setStrokeStyle(2, 0xfef08a, 0.85);
          this.badgeText.setText('❄️ STEP CLEAR');
          this.badgeText.setAlpha(0.95);
        } else {
          this.fillRect.setFillStyle(0x0284c7, 0.3);
          this.fillRect.setStrokeStyle(1, 0x38bdf8, 0.55);
          this.badgeText.setText('❄️ FREEZE');
          this.badgeText.setAlpha(0.75);
        }
        break;

      case 'molten_vent':
        if (this.hazardous) {
          this.fillRect.setFillStyle(0xf97316, 0.72);
          this.fillRect.setStrokeStyle(2, 0xfef08a, 0.9);
          this.badgeText.setText('🔥 HOT · ❄️ COOL');
          this.badgeText.setAlpha(0.95);
        } else {
          this.fillRect.setFillStyle(0x38bdf8, 0.65);
          this.fillRect.setStrokeStyle(2, 0xe0f2fe, 0.95);
          this.badgeText.setText('❄️ STABILIZED');
          this.badgeText.setAlpha(0.95);
        }
        break;

      case 'inscriptions':
        if (this.revealed) {
          this.fillRect.setFillStyle(0xf59e0b, 0.32);
          this.fillRect.setStrokeStyle(2, 0xfde68a, 0.95);
          this.badgeText.setText('🔥 DECODED');
          this.badgeText.setAlpha(1);
          this.loreText?.setVisible(true);
        } else {
          this.fillRect.setFillStyle(0x475569, 0.16);
          this.fillRect.setStrokeStyle(1, 0x94a3b8, 0.4);
          this.badgeText.setText('🔥 REVEAL');
          this.badgeText.setAlpha(0.6);
          this.loreText?.setVisible(false);
        }
        break;

      case 'frozen_mechanism':
        if (this.activated) {
          this.fillRect.setFillStyle(0xf59e0b, 0.55);
          this.fillRect.setStrokeStyle(2, 0xfef08a, 0.95);
          this.badgeText.setText('🔥 ACTIVE');
          this.badgeText.setAlpha(1);
        } else {
          this.fillRect.setFillStyle(0x64748b, 0.45);
          this.fillRect.setStrokeStyle(2, 0xbae6fd, 0.8);
          this.badgeText.setText('❄️ FROZEN');
          this.badgeText.setAlpha(0.85);
        }
        break;
    }
  }

  private emitBurst(mode: SeasonMode): void {
    if (!this.scene.textures.exists(TEX.particle)) return;
    const tint = mode === 'kindle' ? [0xf97316, 0xfde047, 0xffffff] : [0x7dd3fc, 0xe0f2fe, 0xffffff];
    const em = this.scene.add.particles(this.x, this.y, TEX.particle, {
      speed: { min: 40, max: 140 },
      lifespan: 360,
      scale: { start: 0.7, end: 0 },
      tint,
      emitting: false,
    });
    em.setDepth(DEPTH.effects);
    em.explode(10);
    this.scene.time.delayedCall(420, () => em.destroy());
  }
}
