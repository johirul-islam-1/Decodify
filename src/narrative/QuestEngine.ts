import { ALL_QUEST_IDS, QUEST_CATALOG, type QuestDef, type QuestRewardDef, type QuestStatus } from '@/content/story/quests';
import type { BossId, QuestId } from '@/types';

export interface QuestObjectiveState {
  id: string;
  count: number;
  target: number;
  completedNodes: string[];
  completed: boolean;
}

export interface QuestStateEntry {
  id: QuestId;
  status: QuestStatus;
  objectives: Record<string, QuestObjectiveState>;
  rewardClaimed: boolean;
  startedAt?: number;
  completedAt?: number;
}

export interface QuestSyncContext {
  flags?: Record<string, boolean>;
  defeatedBosses?: BossId[];
}

export interface QuestRewardCallbacks {
  onGrantCrowns?: (amount: number) => void;
  onGrantItem?: (itemId: string, amount: number) => void;
  onGrantAbility?: (abilityId: string) => void;
  onSetFlag?: (flag: string, value: boolean) => void;
  onAddJournalLore?: (lore: { id: string; title: string; body: string }) => void;
  onQuestUpdated?: (payload: {
    questId: QuestId;
    title: string;
    objective: string;
    status: 'active' | 'completed';
    progress: number;
    target: number;
  }) => void;
}

export interface QuestCompletionResult {
  completed: boolean;
  alreadyCompleted: boolean;
  rewardGranted: boolean;
  reward?: QuestRewardDef;
}

export interface SerializedQuestEngine {
  quests: Partial<Record<QuestId, QuestStateEntry>>;
}

function createInitialEntry(def: QuestDef): QuestStateEntry {
  const objectives: Record<string, QuestObjectiveState> = {};
  for (const obj of def.objectives) {
    objectives[obj.id] = {
      id: obj.id,
      count: 0,
      target: obj.targetCount,
      completedNodes: [],
      completed: false,
    };
  }
  return {
    id: def.id,
    status: 'not_started',
    objectives,
    rewardClaimed: false,
  };
}

/**
 * Pure TypeScript quest progression engine with deduplicated node tracking
 * and guaranteed one-time reward payouts.
 */
export class QuestEngine {
  private entries = new Map<QuestId, QuestStateEntry>();

  constructor(initial?: SerializedQuestEngine) {
    this.reset();
    if (initial) this.hydrate(initial);
  }

  reset(): void {
    this.entries.clear();
    for (const id of ALL_QUEST_IDS) {
      this.entries.set(id, createInitialEntry(QUEST_CATALOG[id]));
    }
  }

  getDef(questId: QuestId): QuestDef {
    return QUEST_CATALOG[questId];
  }

  getState(questId: QuestId): QuestStateEntry {
    const entry = this.entries.get(questId);
    if (!entry) {
      const created = createInitialEntry(QUEST_CATALOG[questId]);
      this.entries.set(questId, created);
      return created;
    }
    return entry;
  }

  getStatus(questId: QuestId): QuestStatus {
    return this.getState(questId).status;
  }

  startQuest(questId: QuestId, callbacks?: QuestRewardCallbacks): boolean {
    const entry = this.getState(questId);
    if (entry.status !== 'not_started') return false;
    entry.status = 'active';
    entry.startedAt = Date.now();
    this.notifyUpdate(questId, callbacks);
    return true;
  }

  /**
   * Record progress on a quest objective. When `nodeId` is provided, duplicate
   * interactions with the same world node (e.g. root_1) are ignored idempotently.
   */
  recordProgress(
    questId: QuestId,
    objectiveId: string,
    options?: { nodeId?: string; amount?: number; autoStart?: boolean },
    callbacks?: QuestRewardCallbacks,
  ): boolean {
    const entry = this.getState(questId);
    if (entry.status === 'completed') return false;
    if (entry.status === 'not_started') {
      if (options?.autoStart === false) return false;
      entry.status = 'active';
      entry.startedAt = Date.now();
    }

    const obj = entry.objectives[objectiveId];
    if (!obj || obj.completed) return false;

    if (options?.nodeId) {
      if (obj.completedNodes.includes(options.nodeId)) return false;
      obj.completedNodes.push(options.nodeId);
      obj.count = Math.min(obj.target, obj.completedNodes.length);
    } else {
      const delta = Math.max(1, options?.amount ?? 1);
      obj.count = Math.min(obj.target, obj.count + delta);
    }

    if (obj.count >= obj.target) {
      obj.completed = true;
    }

    this.notifyUpdate(questId, callbacks);
    return true;
  }

  /** Convenience: mark a specific objective fully done. */
  completeObjective(
    questId: QuestId,
    objectiveId: string,
    callbacks?: QuestRewardCallbacks,
  ): boolean {
    const entry = this.getState(questId);
    const obj = entry.objectives[objectiveId];
    if (!obj || obj.completed) return false;
    if (entry.status === 'not_started') {
      entry.status = 'active';
      entry.startedAt = Date.now();
    }
    obj.count = obj.target;
    obj.completed = true;
    this.notifyUpdate(questId, callbacks);
    return true;
  }

  /** True when every objective in the quest has been completed. */
  areObjectivesComplete(questId: QuestId): boolean {
    const entry = this.getState(questId);
    return Object.values(entry.objectives).every((o) => o.completed);
  }

  /** Get numeric summary `{ completed, total }` for UI progress badges. */
  getObjectiveProgress(questId: QuestId, objectiveId?: string): { count: number; target: number } {
    const entry = this.getState(questId);
    if (objectiveId && entry.objectives[objectiveId]) {
      const o = entry.objectives[objectiveId];
      return { count: o.count, target: o.target };
    }
    const list = Object.values(entry.objectives);
    const count = list.reduce((sum, o) => sum + o.count, 0);
    const target = list.reduce((sum, o) => sum + o.target, 0);
    return { count, target };
  }

  /**
   * Synchronize objective flags & defeated bosses into quest progress.
   * Never duplicates rewards; optionally auto-completes if requested.
   */
  syncFromWorld(
    ctx: QuestSyncContext,
    callbacks?: QuestRewardCallbacks,
    autoCompleteReady = false,
  ): QuestId[] {
    const updated: QuestId[] = [];
    const flags = ctx.flags ?? {};
    const bosses = new Set<BossId>(ctx.defeatedBosses ?? []);

    for (const id of ALL_QUEST_IDS) {
      const def = QUEST_CATALOG[id];
      const entry = this.getState(id);
      if (entry.status === 'completed') continue;

      let changed = false;
      for (const objDef of def.objectives) {
        const objState = entry.objectives[objDef.id];
        if (!objState || objState.completed) continue;

        const flagDone = Boolean(objDef.autoFlag && flags[objDef.autoFlag]);
        const bossDone = Boolean(objDef.autoBoss && bosses.has(objDef.autoBoss));
        if (flagDone || bossDone) {
          if (entry.status === 'not_started') {
            entry.status = 'active';
            entry.startedAt = Date.now();
          }
          objState.count = objState.target;
          objState.completed = true;
          changed = true;
        }
      }

      if (changed) {
        updated.push(id);
        this.notifyUpdate(id, callbacks);
      }

      if (autoCompleteReady && entry.status === 'active' && this.areObjectivesComplete(id)) {
        this.completeQuest(id, callbacks, true);
      }
    }

    return updated;
  }

  /**
   * Complete a quest and apply its one-time reward exactly once.
   * Calling `completeQuest` again on an already-completed quest is a safe no-op.
   */
  completeQuest(
    questId: QuestId,
    callbacks?: QuestRewardCallbacks,
    forceCompleteObjectives = false,
  ): QuestCompletionResult {
    const entry = this.getState(questId);
    if (entry.status === 'completed') {
      return { completed: true, alreadyCompleted: true, rewardGranted: false };
    }

    if (!forceCompleteObjectives && !this.areObjectivesComplete(questId)) {
      return { completed: false, alreadyCompleted: false, rewardGranted: false };
    }

    if (forceCompleteObjectives) {
      for (const obj of Object.values(entry.objectives)) {
        obj.count = obj.target;
        obj.completed = true;
      }
    }

    entry.status = 'completed';
    entry.completedAt = Date.now();

    const def = QUEST_CATALOG[questId];
    let rewardGranted = false;

    if (!entry.rewardClaimed) {
      entry.rewardClaimed = true;
      rewardGranted = true;
      this.applyReward(def.reward, callbacks);
    }

    this.notifyUpdate(questId, callbacks);
    return {
      completed: true,
      alreadyCompleted: false,
      rewardGranted,
      reward: rewardGranted ? def.reward : undefined,
    };
  }

  private applyReward(reward: QuestRewardDef, callbacks?: QuestRewardCallbacks): void {
    if (!callbacks) return;
    if (reward.crowns && reward.crowns > 0) {
      callbacks.onGrantCrowns?.(reward.crowns);
    }
    if (reward.items) {
      for (const it of reward.items) {
        callbacks.onGrantItem?.(it.itemId, it.amount);
      }
    }
    if (reward.abilities) {
      for (const ab of reward.abilities) {
        callbacks.onGrantAbility?.(ab);
      }
    }
    if (reward.flags) {
      for (const flag of reward.flags) {
        callbacks.onSetFlag?.(flag, true);
      }
    }
    if (reward.journalLore) {
      callbacks.onAddJournalLore?.(reward.journalLore);
    }
  }

  getActiveQuests(): Array<{ def: QuestDef; state: QuestStateEntry; nextObjective: string }> {
    const out: Array<{ def: QuestDef; state: QuestStateEntry; nextObjective: string }> = [];
    for (const id of ALL_QUEST_IDS) {
      const state = this.getState(id);
      if (state.status !== 'active') continue;
      const def = QUEST_CATALOG[id];
      out.push({ def, state, nextObjective: this.describeNextObjective(id) });
    }
    return out;
  }

  getCompletedQuests(): Array<{ def: QuestDef; state: QuestStateEntry }> {
    const out: Array<{ def: QuestDef; state: QuestStateEntry }> = [];
    for (const id of ALL_QUEST_IDS) {
      const state = this.getState(id);
      if (state.status !== 'completed') continue;
      out.push({ def: QUEST_CATALOG[id], state });
    }
    return out;
  }

  describeNextObjective(questId: QuestId): string {
    const def = QUEST_CATALOG[questId];
    const state = this.getState(questId);
    if (state.status === 'completed') return `${def.title} — Completed`;
    for (const objDef of def.objectives) {
      const obj = state.objectives[objDef.id];
      if (!obj || !obj.completed) {
        if (objDef.targetCount > 1) {
          return `${objDef.description} (${obj?.count ?? 0}/${objDef.targetCount})`;
        }
        return objDef.description;
      }
    }
    return `Return to ${def.giverNpcId} to complete "${def.title}"`;
  }

  /** Single-line HUD objective whisper for the highest-priority active quest. */
  getPrimaryObjectiveText(): string {
    const active = this.getActiveQuests();
    const main = active.find((q) => q.def.isMainQuest) ?? active[0];
    if (main) return main.nextObjective;
    const frostState = this.getState('frostfall_bell');
    if (frostState.status === 'not_started') {
      return 'Find Sella at Frostfall Hearth';
    }
    if (this.getState('citadel_engine').status === 'completed') {
      return 'Elarune rests beneath a fragile thaw — explore or challenge Boss Rematches';
    }
    return 'Explore Elarune and follow the Ember Lantern';
  }

  serialize(): SerializedQuestEngine {
    const quests: Partial<Record<QuestId, QuestStateEntry>> = {};
    for (const [id, entry] of this.entries.entries()) {
      const objectives: Record<string, QuestObjectiveState> = {};
      for (const [k, v] of Object.entries(entry.objectives)) {
        objectives[k] = { ...v, completedNodes: [...v.completedNodes] };
      }
      quests[id] = { ...entry, objectives };
    }
    return { quests };
  }

  hydrate(data: SerializedQuestEngine | null | undefined): void {
    this.reset();
    if (!data?.quests) return;
    for (const id of ALL_QUEST_IDS) {
      const saved = data.quests[id];
      if (!saved) continue;
      const base = createInitialEntry(QUEST_CATALOG[id]);
      base.status = saved.status === 'active' || saved.status === 'completed' ? saved.status : 'not_started';
      base.rewardClaimed = Boolean(saved.rewardClaimed);
      base.startedAt = saved.startedAt;
      base.completedAt = saved.completedAt;
      if (saved.objectives) {
        for (const objDef of QUEST_CATALOG[id].objectives) {
          const savedObj = saved.objectives[objDef.id];
          if (!savedObj) continue;
          const nodes = Array.isArray(savedObj.completedNodes)
            ? Array.from(new Set(savedObj.completedNodes.map(String)))
            : [];
          const count = Math.max(0, Math.min(objDef.targetCount, Number(savedObj.count) || nodes.length));
          base.objectives[objDef.id] = {
            id: objDef.id,
            count,
            target: objDef.targetCount,
            completedNodes: nodes,
            completed: Boolean(savedObj.completed || count >= objDef.targetCount),
          };
        }
      }
      this.entries.set(id, base);
    }
  }

  private notifyUpdate(questId: QuestId, callbacks?: QuestRewardCallbacks): void {
    if (!callbacks?.onQuestUpdated) return;
    const def = QUEST_CATALOG[questId];
    const entry = this.getState(questId);
    if (entry.status === 'not_started') return;
    const prog = this.getObjectiveProgress(questId);
    callbacks.onQuestUpdated({
      questId,
      title: def.title,
      objective: this.describeNextObjective(questId),
      status: entry.status,
      progress: prog.count,
      target: prog.target,
    });
  }
}

export const questEngine = new QuestEngine();
