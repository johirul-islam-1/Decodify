import {
  NPC_DIALOGUES,
  type DialogueChoiceDef,
  type DialogueNodeDef,
  type NarrativeAction,
  type NarrativeCondition,
  type NpcProfileDef,
} from '@/content/story/dialogues';
import type { QuestEngine, QuestRewardCallbacks } from '@/narrative/QuestEngine';
import type {
  AbilityId,
  BiomeThemeName,
  BossId,
  CutsceneId,
  DialogueChoice,
  KeyItemId,
  NpcId,
  QuestId,
} from '@/types';
import type { QuestStatus } from '@/content/story/quests';

/**
 * Framework-free read view of campaign/world state used by DialogueEngine & CutsceneDirector.
 */
export interface NarrativeStateView {
  flags: Record<string, boolean>;
  defeatedBosses: BossId[];
  unlockedAbilities: AbilityId[];
  keys: KeyItemId[];
  seenCutscenes: CutsceneId[];
  relicsCount: number;
  currentBiome?: BiomeThemeName;
  questStatuses?: Partial<Record<QuestId, QuestStatus>>;
  questObjectivesReady?: Partial<Record<QuestId, boolean>>;
  questEngine?: QuestEngine;
}

/**
 * Mutation sink used when dialogue choices, quests, or cutscenes trigger world effects.
 */
export interface NarrativeEffectsSink extends QuestRewardCallbacks {
  hasAppliedOneTime?: (oneTimeId: string) => boolean;
  markAppliedOneTime?: (oneTimeId: string) => void;
  onStartQuest?: (questId: QuestId) => void;
  onAdvanceQuest?: (questId: QuestId, objectiveId: string, nodeId?: string, amount?: number) => void;
  onCompleteQuest?: (questId: QuestId) => void;
  onOpenShop?: (merchantId: NpcId, title: string) => void;
  onOpenUpgrade?: (merchantId: NpcId, title: string) => void;
  onStartCutscene?: (cutsceneId: CutsceneId) => void;
  onHealFull?: () => void;
  onToast?: (text: string) => void;
}

export interface ActiveDialogueView {
  npcId: NpcId;
  speaker: string;
  role: string;
  portraitKey: string;
  accentColor: string;
  nodeId: string;
  text: string;
  lineIndex: number;
  totalLines: number;
  isLastLine: boolean;
  choices: DialogueChoice[];
}

function asArray<T>(v: T | T[] | undefined): T[] {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

/**
 * Evaluates a declarative NarrativeCondition against a state snapshot.
 */
export function evaluateNarrativeCondition(
  cond: NarrativeCondition | undefined,
  state: NarrativeStateView,
): boolean {
  if (!cond) return true;

  for (const f of asArray(cond.hasFlag)) {
    if (!state.flags[f]) return false;
  }
  for (const f of asArray(cond.notFlag)) {
    if (state.flags[f]) return false;
  }
  for (const b of asArray(cond.bossDefeated)) {
    if (!state.defeatedBosses.includes(b)) return false;
  }
  for (const b of asArray(cond.bossNotDefeated)) {
    if (state.defeatedBosses.includes(b)) return false;
  }
  for (const item of asArray(cond.hasItem)) {
    if (!state.keys.includes(item)) return false;
  }
  for (const ab of asArray(cond.hasAbility)) {
    if (!state.unlockedAbilities.includes(ab)) return false;
  }
  if (cond.minBossesDefeated !== undefined && state.defeatedBosses.length < cond.minBossesDefeated) {
    return false;
  }
  if (cond.minRelics !== undefined && state.relicsCount < cond.minRelics) {
    return false;
  }
  if (cond.seenCutscene && !state.seenCutscenes.includes(cond.seenCutscene)) {
    return false;
  }
  if (cond.notSeenCutscene && state.seenCutscenes.includes(cond.notSeenCutscene)) {
    return false;
  }
  if (cond.inBiome && state.currentBiome !== cond.inBiome) {
    return false;
  }
  if (cond.questStatus) {
    const actual: QuestStatus =
      state.questEngine?.getStatus(cond.questStatus.id) ??
      state.questStatuses?.[cond.questStatus.id] ??
      'not_started';
    const expected = asArray(cond.questStatus.status);
    if (!expected.includes(actual)) return false;
  }
  if (cond.questObjectivesReady) {
    const ready =
      state.questEngine?.areObjectivesComplete(cond.questObjectivesReady) ??
      Boolean(state.questObjectivesReady?.[cond.questObjectivesReady]);
    if (!ready) return false;
  }

  return true;
}

/**
 * Executes a list of NarrativeActions idempotently via `sink` (and optional `questEngine`).
 */
export function applyNarrativeActions(
  actions: NarrativeAction[] | undefined,
  sink?: NarrativeEffectsSink,
  questEngine?: QuestEngine,
): void {
  if (!actions || actions.length === 0) return;

  for (const act of actions) {
    switch (act.type) {
      case 'setFlag':
        sink?.onSetFlag?.(act.flag, act.value ?? true);
        break;
      case 'startQuest':
        questEngine?.startQuest(act.questId, sink);
        sink?.onStartQuest?.(act.questId);
        break;
      case 'advanceQuest':
        questEngine?.recordProgress(
          act.questId,
          act.objectiveId,
          { nodeId: act.nodeId, amount: act.amount },
          sink,
        );
        sink?.onAdvanceQuest?.(act.questId, act.objectiveId, act.nodeId, act.amount);
        break;
      case 'completeQuest':
        questEngine?.completeQuest(act.questId, sink, true);
        sink?.onCompleteQuest?.(act.questId);
        break;
      case 'grantAbility':
        sink?.onGrantAbility?.(act.ability);
        break;
      case 'grantItem': {
        if (act.oneTimeId && sink?.hasAppliedOneTime?.(act.oneTimeId)) break;
        sink?.onGrantItem?.(act.itemId, act.amount ?? 1);
        if (act.oneTimeId) sink?.markAppliedOneTime?.(act.oneTimeId);
        break;
      }
      case 'grantCrowns': {
        if (act.oneTimeId && sink?.hasAppliedOneTime?.(act.oneTimeId)) break;
        sink?.onGrantCrowns?.(act.amount);
        if (act.oneTimeId) sink?.markAppliedOneTime?.(act.oneTimeId);
        break;
      }
      case 'openShop':
        sink?.onOpenShop?.(act.merchantId, act.title);
        break;
      case 'openUpgrade':
        sink?.onOpenUpgrade?.(act.merchantId, act.title);
        break;
      case 'startCutscene':
        sink?.onStartCutscene?.(act.cutsceneId);
        break;
      case 'healFull':
        sink?.onHealFull?.();
        break;
      case 'toast':
        sink?.onToast?.(act.text);
        break;
      case 'journalLore':
        sink?.onAddJournalLore?.({ id: act.id, title: act.title, body: act.body });
        break;
    }
  }
}

/**
 * Pure TypeScript Dialogue Engine powering all 7 story NPCs, state-reactive node selection,
 * branching choices, service triggers, and overhead quick-bubble fallback lines.
 */
export class DialogueEngine {
  private activeNpcId: NpcId | null = null;
  private activeNode: DialogueNodeDef | null = null;
  private lineIndex = 0;

  getProfile(npcId: NpcId): NpcProfileDef {
    return NPC_DIALOGUES[npcId];
  }

  /** Selects the highest-priority entry node whose conditions match current world state. */
  resolveEntryNode(npcId: NpcId, state: NarrativeStateView): DialogueNodeDef {
    const profile = NPC_DIALOGUES[npcId];
    const eligible = profile.nodes
      .filter((n) => n.isEntry && evaluateNarrativeCondition(n.conditions, state))
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

    return eligible[0] ?? profile.nodes[profile.nodes.length - 1];
  }

  /** Returns concise ambient lines for an NPC's overhead bubble matching current state. */
  getQuickLines(npcId: NpcId, state: NarrativeStateView): string[] {
    const entry = this.resolveEntryNode(npcId, state);
    return [...entry.lines];
  }

  /** Begins a stateful conversation with an NPC and returns the initial panel view. */
  startConversation(
    npcId: NpcId,
    state: NarrativeStateView,
    sink?: NarrativeEffectsSink,
  ): ActiveDialogueView {
    const node = this.resolveEntryNode(npcId, state);
    this.activeNpcId = npcId;
    this.activeNode = node;
    this.lineIndex = 0;
    applyNarrativeActions(node.onEnterEffects, sink, state.questEngine);
    return this.buildView(state);
  }

  get isOpen(): boolean {
    return this.activeNpcId !== null && this.activeNode !== null;
  }

  getActiveView(state: NarrativeStateView): ActiveDialogueView | null {
    if (!this.isOpen) return null;
    return this.buildView(state);
  }

  /**
   * Advances to the next line in the current node. Returns `null` if already on
   * the final line and there are no choices (closing the dialogue).
   */
  advanceLine(state: NarrativeStateView): ActiveDialogueView | null {
    if (!this.activeNode || !this.activeNpcId) return null;
    if (this.lineIndex + 1 < this.activeNode.lines.length) {
      this.lineIndex += 1;
      return this.buildView(state);
    }
    const choices = this.filterChoices(this.activeNode, state);
    if (choices.length === 0) {
      this.close();
      return null;
    }
    return this.buildView(state);
  }

  /**
   * Selects a dialogue choice by its ID (or index), executes its effects, and either
   * transitions to `nextNodeId` or closes the session.
   */
  selectChoice(
    choiceIdOrIndex: string | number,
    state: NarrativeStateView,
    sink?: NarrativeEffectsSink,
  ): { closed: boolean; view: ActiveDialogueView | null; selected?: DialogueChoiceDef } {
    if (!this.activeNode || !this.activeNpcId) {
      return { closed: true, view: null };
    }

    const available = this.filterChoices(this.activeNode, state);
    const chosen =
      typeof choiceIdOrIndex === 'number'
        ? available[choiceIdOrIndex]
        : available.find((c) => c.id === choiceIdOrIndex);

    if (!chosen) {
      return { closed: false, view: this.buildView(state) };
    }

    applyNarrativeActions(chosen.effects, sink, state.questEngine);

    if (chosen.closes || !chosen.nextNodeId) {
      this.close();
      return { closed: true, view: null, selected: chosen };
    }

    const profile = NPC_DIALOGUES[this.activeNpcId];
    const nextNode = profile.nodes.find((n) => n.id === chosen.nextNodeId);
    if (!nextNode) {
      this.close();
      return { closed: true, view: null, selected: chosen };
    }

    this.activeNode = nextNode;
    this.lineIndex = 0;
    applyNarrativeActions(nextNode.onEnterEffects, sink, state.questEngine);
    return { closed: false, view: this.buildView(state), selected: chosen };
  }

  close(): void {
    this.activeNpcId = null;
    this.activeNode = null;
    this.lineIndex = 0;
  }

  private filterChoices(node: DialogueNodeDef, state: NarrativeStateView): DialogueChoiceDef[] {
    return node.choices.filter((c) => evaluateNarrativeCondition(c.condition, state));
  }

  private buildView(state: NarrativeStateView): ActiveDialogueView {
    const npcId = this.activeNpcId!;
    const profile = NPC_DIALOGUES[npcId];
    const node = this.activeNode!;
    const isLastLine = this.lineIndex >= node.lines.length - 1;
    const choices: DialogueChoice[] = isLastLine
      ? this.filterChoices(node, state).map((c) => ({
          id: c.id,
          label: c.label,
          action: c.action ?? (c.closes ? 'close' : 'advance'),
        }))
      : [{ id: '__continue__', label: 'Continue', action: 'advance' }];

    return {
      npcId,
      speaker: profile.name,
      role: profile.role,
      portraitKey: profile.portraitKey,
      accentColor: profile.accentColor,
      nodeId: node.id,
      text: node.lines[this.lineIndex] ?? '',
      lineIndex: this.lineIndex,
      totalLines: node.lines.length,
      isLastLine,
      choices,
    };
  }
}

export const dialogueEngine = new DialogueEngine();
