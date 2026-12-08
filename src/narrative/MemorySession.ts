import type { CutsceneId, SeasonMode } from '@/types';

/**
 * Snapshot of the player's real-world state prior to entering a playable flashback.
 * Deep-cloned on entry so nothing inside a memory can corrupt or duplicate real inventory.
 */
export interface MemorySnapshot {
  memoryId: string;
  cutsceneId?: CutsceneId;
  returnRoomId: string;
  returnSpawnId: string;
  playerX: number;
  playerY: number;
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
  seasonMode: SeasonMode;
  crowns: number;
  inventory: Record<string, number>;
  keys: string[];
  equippedSeeds: string[];
  enteredAt: number;
}

export interface MemoryReturnPayload {
  memoryId: string;
  completed: boolean;
  aborted: boolean;
  wasReplay: boolean;
  returnRoomId: string;
  returnSpawnId: string;
  playerX: number;
  playerY: number;
  /** Clamped >= 1 so returning from a memory can never accidentally kill Kio. */
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
  seasonMode: SeasonMode;
  crowns: number;
  inventory: Record<string, number>;
  keys: string[];
  equippedSeeds: string[];
  newlyEarnedFlags: string[];
}

export interface SerializedMemorySession {
  completedMemories: string[];
  claimedRewards: string[];
}

function cloneSnapshot(snap: MemorySnapshot): MemorySnapshot {
  return {
    ...snap,
    inventory: { ...snap.inventory },
    keys: [...snap.keys],
    equippedSeeds: [...snap.equippedSeeds],
  };
}

/**
 * Manages entering and cleanly returning from playable flashbacks (CS02, CS04, CS06, CS08, CS12).
 * Guarantees exact room/spawn/health/inventory restoration and prevents duplicate rewards on replay.
 */
export class MemorySession {
  private active: MemorySnapshot | null = null;
  private completedMemories = new Set<string>();
  private claimedRewards = new Set<string>();

  constructor(initial?: SerializedMemorySession) {
    if (initial) this.hydrate(initial);
  }

  get isActive(): boolean {
    return this.active !== null;
  }

  get currentMemoryId(): string | null {
    return this.active?.memoryId ?? null;
  }

  getActiveSnapshot(): MemorySnapshot | null {
    return this.active ? cloneSnapshot(this.active) : null;
  }

  hasCompleted(memoryId: string): boolean {
    return this.completedMemories.has(memoryId);
  }

  hasClaimedReward(rewardId: string): boolean {
    return this.claimedRewards.has(rewardId);
  }

  /**
   * Begins a playable memory session by snapshotting Kio's exact pre-memory world state.
   * Rejects nested double-entry while another memory is already active.
   */
  enterMemory(snapshot: Omit<MemorySnapshot, 'enteredAt'> & { enteredAt?: number }): {
    entered: boolean;
    isReplay: boolean;
    snapshot: MemorySnapshot;
  } {
    if (this.active) {
      return {
        entered: false,
        isReplay: this.completedMemories.has(this.active.memoryId),
        snapshot: cloneSnapshot(this.active),
      };
    }

    const stored = cloneSnapshot({
      ...snapshot,
      enteredAt: snapshot.enteredAt ?? Date.now(),
    });
    this.active = stored;

    return {
      entered: true,
      isReplay: this.completedMemories.has(stored.memoryId),
      snapshot: cloneSnapshot(stored),
    };
  }

  /**
   * Claims a one-time reward associated with a flashback.
   * Returns `true` ONLY on the first claim; replays always return `false`.
   */
  claimRewardOnce(rewardId: string): boolean {
    if (this.claimedRewards.has(rewardId)) return false;
    this.claimedRewards.add(rewardId);
    return true;
  }

  /**
   * Cleanly exits the active memory and returns the exact pre-memory world state
   * (with health guaranteed >= 1) plus any story flags earned during first completion.
   */
  completeMemory(earnedFlags: string[] = []): MemoryReturnPayload | null {
    if (!this.active) return null;
    const snap = this.active;
    const wasReplay = this.completedMemories.has(snap.memoryId);
    this.completedMemories.add(snap.memoryId);
    this.active = null;

    return {
      memoryId: snap.memoryId,
      completed: true,
      aborted: false,
      wasReplay,
      returnRoomId: snap.returnRoomId,
      returnSpawnId: snap.returnSpawnId,
      playerX: snap.playerX,
      playerY: snap.playerY,
      health: Math.max(1, Math.min(snap.maxHealth, snap.health)),
      maxHealth: snap.maxHealth,
      energy: Math.max(0, Math.min(snap.maxEnergy, snap.energy)),
      maxEnergy: snap.maxEnergy,
      seasonMode: snap.seasonMode,
      crowns: snap.crowns,
      inventory: { ...snap.inventory },
      keys: [...snap.keys],
      equippedSeeds: [...snap.equippedSeeds],
      newlyEarnedFlags: wasReplay ? [] : [...earnedFlags],
    };
  }

  /**
   * Emergency cleanup (e.g. scene restart / shutdown / skip) that safely restores
   * pre-memory state without marking completion or losing items.
   */
  abortMemory(): MemoryReturnPayload | null {
    if (!this.active) return null;
    const snap = this.active;
    const wasReplay = this.completedMemories.has(snap.memoryId);
    this.active = null;

    return {
      memoryId: snap.memoryId,
      completed: false,
      aborted: true,
      wasReplay,
      returnRoomId: snap.returnRoomId,
      returnSpawnId: snap.returnSpawnId,
      playerX: snap.playerX,
      playerY: snap.playerY,
      health: Math.max(1, Math.min(snap.maxHealth, snap.health)),
      maxHealth: snap.maxHealth,
      energy: Math.max(0, Math.min(snap.maxEnergy, snap.energy)),
      maxEnergy: snap.maxEnergy,
      seasonMode: snap.seasonMode,
      crowns: snap.crowns,
      inventory: { ...snap.inventory },
      keys: [...snap.keys],
      equippedSeeds: [...snap.equippedSeeds],
      newlyEarnedFlags: [],
    };
  }

  reset(): void {
    this.active = null;
    this.completedMemories.clear();
    this.claimedRewards.clear();
  }

  serialize(): SerializedMemorySession {
    return {
      completedMemories: Array.from(this.completedMemories),
      claimedRewards: Array.from(this.claimedRewards),
    };
  }

  hydrate(data: SerializedMemorySession | null | undefined): void {
    this.active = null;
    this.completedMemories.clear();
    this.claimedRewards.clear();
    if (!data) return;
    if (Array.isArray(data.completedMemories)) {
      for (const id of data.completedMemories) this.completedMemories.add(String(id));
    }
    if (Array.isArray(data.claimedRewards)) {
      for (const id of data.claimedRewards) this.claimedRewards.add(String(id));
    }
  }
}

export const memorySession = new MemorySession();
