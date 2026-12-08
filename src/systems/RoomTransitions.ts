/**
 * Two-way room transition coordinator with transition lock, arrival spawn
 * protection, gate validation, fade support, and SaveV2 checkpointing.
 *
 * Pure TypeScript core so transition locking and gate checks run in Node/Vitest;
 * optional Phaser camera fade helper delegates cleanly when a scene is present.
 */
import { campaignState, type CampaignStateManager } from '@/campaign/CampaignState';
import { saveV2, type SaveV2Manager } from '@/campaign/SaveV2';
import { checkGateRequirement, type GateCheckResult } from '@/campaign/graph';
import { getRoomNode } from '@/campaign/rooms';
import { bus } from '@/core/EventBus';
import type { GateRequirement, LevelDef, TilePoint } from '@/types';

export interface RoomTransitionRequest {
  fromRoomId: string;
  toRoomId: string;
  targetSpawnId: string;
  doorId?: string;
  requires?: GateRequirement;
}

export interface RoomTransitionOutcome {
  ok: boolean;
  reason?: 'locked_transition' | 'spawn_grace' | 'gate_locked' | 'missing_room';
  message: string;
  gateCheck?: GateCheckResult;
  request?: RoomTransitionRequest;
}

export interface PendingArrival {
  roomId: string;
  spawnId: string;
  fromRoomId: string;
  doorId?: string;
}

export const TRANSITION_FADE_MS = 220;
export const SPAWN_GRACE_MS = 450;

export class RoomTransitionController {
  private _transitioning = false;
  private _spawnGraceUntilMs = 0;
  private _pendingArrival: PendingArrival | null = null;

  constructor(
    private stateMgr: CampaignStateManager = campaignState,
    private persistence: SaveV2Manager = saveV2,
  ) {}

  get isTransitioning(): boolean {
    return this._transitioning;
  }

  get pendingArrival(): PendingArrival | null {
    return this._pendingArrival ? { ...this._pendingArrival } : null;
  }

  isInSpawnGrace(nowMs = Date.now()): boolean {
    return nowMs < this._spawnGraceUntilMs;
  }

  /**
   * Validates and begins a room transition, locking out duplicate triggers
   * until `completeTransition()` is called by the newly loaded room.
   */
  beginTransition(
    request: RoomTransitionRequest,
    nowMs = Date.now(),
    options?: { emit?: boolean; persist?: boolean; allowUnknownRoom?: boolean },
  ): RoomTransitionOutcome {
    const shouldEmit = options?.emit ?? true;
    const shouldPersist = options?.persist ?? true;

    if (this._transitioning) {
      return {
        ok: false,
        reason: 'locked_transition',
        message: 'Transition already in progress.',
      };
    }

    if (this.isInSpawnGrace(nowMs)) {
      return {
        ok: false,
        reason: 'spawn_grace',
        message: 'Just entered room — wait a moment before re-entering door.',
      };
    }

    const targetNode = getRoomNode(request.toRoomId);
    if (!targetNode && !options?.allowUnknownRoom) {
      return {
        ok: false,
        reason: 'missing_room',
        message: `Destination room "${request.toRoomId}" is not registered.`,
      };
    }

    const gateCheck = checkGateRequirement(
      this.stateMgr.state,
      request.requires,
      request.doorId,
    );
    if (!gateCheck.allowed) {
      return {
        ok: false,
        reason: 'gate_locked',
        message: gateCheck.reason || 'This passage is sealed.',
        gateCheck,
      };
    }

    // Commit transition state atomically
    this._transitioning = true;
    if (request.doorId) {
      this.stateMgr.markDoorOpened(request.doorId);
    }
    this.stateMgr.setCurrentRoom(request.toRoomId, request.targetSpawnId);
    if (targetNode?.isMainChapter) {
      this.stateMgr.unlockChapter(targetNode.chapterId);
    }

    this._pendingArrival = {
      roomId: request.toRoomId,
      spawnId: request.targetSpawnId,
      fromRoomId: request.fromRoomId,
      doorId: request.doorId,
    };

    if (shouldPersist) {
      this.persistence.save(this.stateMgr.state);
    }

    if (shouldEmit) {
      bus.emit('room:transition', {
        fromRoomId: request.fromRoomId,
        toRoomId: request.toRoomId,
        spawnId: request.targetSpawnId,
        doorId: request.doorId,
      });
    }

    return {
      ok: true,
      message: `Transitioning to ${targetNode?.name ?? request.toRoomId}.`,
      request,
    };
  }

  /**
   * Called when the destination room finishes creating its player and world.
   * Clears the transition lock and arms a short grace period so Kio does not
   * immediately bounce back through the reciprocal door.
   */
  completeTransition(
    roomId: string,
    nowMs = Date.now(),
    options?: { emit?: boolean; roomName?: string; subtitle?: string },
  ): PendingArrival | null {
    const arrival = this._pendingArrival;
    this._pendingArrival = null;
    this._transitioning = false;
    this._spawnGraceUntilMs = nowMs + SPAWN_GRACE_MS;

    const node = getRoomNode(roomId);
    if (options?.emit ?? true) {
      bus.emit('room:entered', {
        roomId,
        chapterId: node?.chapterId ?? roomId,
        name: options?.roomName ?? node?.name ?? roomId,
        subtitle: options?.subtitle ?? node?.subtitle,
        visitedCount: this.stateMgr.state.visitedRooms.length,
      });
    }
    return arrival;
  }

  /** Resolves the tile spawn point for a room given an explicit `spawnId`. */
  resolveSpawnPoint(def: Pick<LevelDef, 'playerStart' | 'spawnPoints'>, spawnId?: string): TilePoint {
    if (spawnId && def.spawnPoints && def.spawnPoints[spawnId]) {
      return def.spawnPoints[spawnId];
    }
    return def.playerStart;
  }

  /** Emergency unlock (e.g. scene shutdown, death reset, or level select jump). */
  resetLock(): void {
    this._transitioning = false;
    this._pendingArrival = null;
    this._spawnGraceUntilMs = 0;
  }
}

export const roomTransitions = new RoomTransitionController();

/**
 * Helper for Phaser scenes to perform a smooth camera fade-out before loading
 * the target room. Always guarantees `onLoadRoom` executes even if camera is
 * missing or fade is skipped for reduced motion.
 */
export function runCameraRoomTransition(
  scene: {
    cameras?: {
      main?: {
        fadeOut(duration: number, r: number, g: number, b: number): void;
        once(event: string, cb: () => void): void;
      };
    };
  },
  request: RoomTransitionRequest,
  onLoadRoom: (roomId: string, spawnId: string) => void,
): RoomTransitionOutcome {
  const outcome = roomTransitions.beginTransition(request);
  if (!outcome.ok) return outcome;

  const cam = scene.cameras?.main;
  const reducedMotion = campaignState.state.settings.reducedMotion;
  if (!cam || reducedMotion) {
    onLoadRoom(request.toRoomId, request.targetSpawnId);
    return outcome;
  }

  let loaded = false;
  const finish = () => {
    if (loaded) return;
    loaded = true;
    onLoadRoom(request.toRoomId, request.targetSpawnId);
  };

  cam.once('camerafadeoutcomplete', finish);
  cam.fadeOut(TRANSITION_FADE_MS, 8, 12, 24);
  return outcome;
}
