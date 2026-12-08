import Phaser from 'phaser';
import { campaignState } from '@/campaign/CampaignState';
import { checkGateRequirement } from '@/campaign/graph';
import { describeGateRequirement, getRoomNode } from '@/campaign/rooms';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { audio } from '@/systems/AudioManager';
import {
  roomTransitions,
  runCameraRoomTransition,
  type RoomTransitionOutcome,
} from '@/systems/RoomTransitions';
import type { GateRequirement } from '@/types';

export interface RoomDoorOptions {
  doorId: string;
  targetRoomId: string;
  targetSpawnId: string;
  label?: string;
  direction?: 'left' | 'right' | 'up' | 'down' | 'portal';
  requires?: GateRequirement;
}

/**
 * Interactive two-way room passage entity (`room.door`).
 * Displays a crisp archway / portal stone with lock/unlock cue and triggers a
 * safe faded transition into `targetRoomId` at `targetSpawnId` when Kio
 * interacts (`E` / Up) or enters an open passage.
 */
export class RoomDoor extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly doorId: string;
  readonly targetRoomId: string;
  readonly targetSpawnId: string;
  readonly label: string;
  readonly direction: 'left' | 'right' | 'up' | 'down' | 'portal';
  readonly requires?: GateRequirement;

  private promptText: Phaser.GameObjects.Text;
  private glowRing: Phaser.GameObjects.Arc;
  private isNearPlayer = false;
  private lastLockedToastAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: RoomDoorOptions) {
    const tex = scene.textures.exists(PACK.props.portalStone)
      ? PACK.props.portalStone
      : scene.textures.exists(PACK.vfx.portal)
        ? PACK.vfx.portal
        : TEX.goal;
    super(scene, x, y + GAME.TILE_SIZE / 2, tex, 0);

    this.doorId = opts.doorId;
    this.targetRoomId = opts.targetRoomId;
    this.targetSpawnId = opts.targetSpawnId || 'start';
    this.direction = opts.direction ?? 'portal';
    this.requires = opts.requires;
    this.label = opts.label ?? getRoomNode(opts.targetRoomId)?.name ?? opts.targetRoomId;

    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);

    this.body.setSize(44, 62);
    this.body.setOffset(Math.max(0, (this.width - 44) / 2), Math.max(0, this.height - 62));

    this.glowRing = scene.add
      .circle(x, y - 14, 24, 0x7dd3fc, 0.14)
      .setStrokeStyle(2, 0xbae6fd, 0.55)
      .setDepth(DEPTH.items - 1);

    this.promptText = scene.add
      .text(x, y - 56, '', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#f8fafc',
        backgroundColor: '#0f172ad8',
        padding: { x: 7, y: 3 },
        align: 'center',
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.effects + 5)
      .setVisible(false);

    this.refreshVisualState();

    this.once('destroy', () => {
      this.promptText.destroy();
      this.glowRing.destroy();
    });
  }

  /** Evaluates current gate eligibility against CampaignState. */
  isUnlocked(): boolean {
    return checkGateRequirement(campaignState.state, this.requires, this.doorId).allowed;
  }

  /** Updates lock/open tint and floating prompt when Kio approaches. */
  refreshVisualState(nearPlayer = this.isNearPlayer): void {
    this.isNearPlayer = nearPlayer;
    const check = checkGateRequirement(campaignState.state, this.requires, this.doorId);

    if (check.allowed) {
      this.clearTint();
      this.glowRing.setFillStyle(0x7dd3fc, nearPlayer ? 0.28 : 0.14);
      this.glowRing.setStrokeStyle(2, 0x7dd3fc, nearPlayer ? 0.9 : 0.45);
      this.promptText.setText(`[E] ${this.label}`);
      this.promptText.setColor('#e0f2fe');
    } else {
      this.setTint(0x64748b);
      this.glowRing.setFillStyle(0xf97316, nearPlayer ? 0.2 : 0.08);
      this.glowRing.setStrokeStyle(2, 0xfb923c, nearPlayer ? 0.8 : 0.35);
      const reqDesc = describeGateRequirement(this.requires);
      this.promptText.setText(`SEALED · ${reqDesc || 'Locked'}`);
      this.promptText.setColor('#fed7aa');
    }

    this.promptText.setVisible(nearPlayer);
  }

  /**
   * Attempts to transition through this door from `fromRoomId`.
   * Calls `onLoadRoom(targetRoomId, targetSpawnId)` after fade completes.
   */
  tryEnter(
    fromRoomId: string,
    onLoadRoom: (roomId: string, spawnId: string) => void,
  ): RoomTransitionOutcome {
    if (roomTransitions.isTransitioning) {
      return { ok: false, reason: 'locked_transition', message: 'Transition already active.' };
    }

    const check = checkGateRequirement(campaignState.state, this.requires, this.doorId);
    if (!check.allowed) {
      const now = Date.now();
      if (now - this.lastLockedToastAt > 1200) {
        this.lastLockedToastAt = now;
        audio.playLever();
        this.scene.cameras.main?.shake(65, 0.003);
        bus.emit('toast', { text: `${this.label}: ${check.reason}` });
      }
      this.refreshVisualState(true);
      return {
        ok: false,
        reason: 'gate_locked',
        message: check.reason,
        gateCheck: check,
      };
    }

    audio.playGate();
    return runCameraRoomTransition(
      this.scene,
      {
        fromRoomId,
        toRoomId: this.targetRoomId,
        targetSpawnId: this.targetSpawnId,
        doorId: this.doorId,
        requires: this.requires,
      },
      onLoadRoom,
    );
  }
}
