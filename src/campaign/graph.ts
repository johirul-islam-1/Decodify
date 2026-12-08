/**
 * Interconnected world graph queries, gate evaluation, and fixed-point
 * reachability validator for Decodify 2.0.
 *
 * Pure TypeScript — zero Phaser dependencies.
 */
import type { CampaignSaveV2 } from '@/campaign/CampaignState';
import { WORLD_ROOMS, describeGateRequirement, type RoomNode } from '@/campaign/rooms';
import type { AbilityId, BossId, GateRequirement, KeyItemId, RoomExitSpec } from '@/types';

export interface GateCheckResult {
  allowed: boolean;
  missingAbilities: AbilityId[];
  missingItems: KeyItemId[];
  missingFlags: string[];
  missingBosses: BossId[];
  wrongSeasonMode: boolean;
  reason: string;
}

/**
 * Evaluates whether the player's current CampaignState satisfies a door/gate
 * prerequisite (abilities, permanent keys, story flags, bosses, season mode).
 */
export function checkGateRequirement(
  state: Pick<
    CampaignSaveV2,
    'unlockedAbilities' | 'keys' | 'inventory' | 'flags' | 'defeatedBosses' | 'seasonMode' | 'openedDoors'
  >,
  req?: GateRequirement,
  doorId?: string,
): GateCheckResult {
  if (doorId && state.openedDoors.includes(doorId)) {
    return {
      allowed: true,
      missingAbilities: [],
      missingItems: [],
      missingFlags: [],
      missingBosses: [],
      wrongSeasonMode: false,
      reason: '',
    };
  }
  if (!req) {
    return {
      allowed: true,
      missingAbilities: [],
      missingItems: [],
      missingFlags: [],
      missingBosses: [],
      wrongSeasonMode: false,
      reason: '',
    };
  }

  const missingAbilities = (req.abilities ?? []).filter(
    (ab) => !state.unlockedAbilities.includes(ab),
  );
  const missingItems = (req.items ?? []).filter(
    (item) => !state.keys.includes(item) && (state.inventory[item] ?? 0) <= 0,
  );
  const missingFlags = (req.flags ?? []).filter((f) => !state.flags[f]);
  const missingBosses = (req.bosses ?? []).filter((b) => !state.defeatedBosses.includes(b));
  const wrongSeasonMode = Boolean(req.seasonMode && state.seasonMode !== req.seasonMode);

  const allowed =
    missingAbilities.length === 0 &&
    missingItems.length === 0 &&
    missingFlags.length === 0 &&
    missingBosses.length === 0 &&
    !wrongSeasonMode;

  const missingReq: GateRequirement = {
    ...(missingAbilities.length ? { abilities: missingAbilities } : {}),
    ...(missingItems.length ? { items: missingItems } : {}),
    ...(missingFlags.length ? { flags: missingFlags } : {}),
    ...(missingBosses.length ? { bosses: missingBosses } : {}),
    ...(wrongSeasonMode && req.seasonMode ? { seasonMode: req.seasonMode } : {}),
  };

  return {
    allowed,
    missingAbilities,
    missingItems,
    missingFlags,
    missingBosses,
    wrongSeasonMode,
    reason: allowed ? '' : `Requires ${describeGateRequirement(missingReq)}`,
  };
}

export function findExit(
  rooms: readonly RoomNode[],
  fromRoomId: string,
  doorIdOrTarget: string,
): RoomExitSpec | undefined {
  const room = rooms.find((r) => r.id === fromRoomId);
  if (!room) return undefined;
  return room.exits.find(
    (exit) => exit.id === doorIdOrTarget || exit.targetRoomId === doorIdOrTarget,
  );
}

export function getConnectedRoomIds(
  roomId: string,
  rooms: readonly RoomNode[] = WORLD_ROOMS,
): string[] {
  const room = rooms.find((r) => r.id === roomId);
  if (!room) return [];
  return [...new Set(room.exits.map((e) => e.targetRoomId))];
}

export interface GraphValidationIssue {
  severity: 'error' | 'warning';
  code:
    | 'duplicate_room_id'
    | 'duplicate_exit_id'
    | 'missing_target_room'
    | 'missing_target_spawn'
    | 'missing_reciprocal_exit'
    | 'unreachable_milestone'
    | 'unreachable_room'
    | 'missing_start_room';
  roomId: string;
  message: string;
}

export interface GraphValidationReport {
  valid: boolean;
  errors: GraphValidationIssue[];
  warnings: GraphValidationIssue[];
  reachableRooms: string[];
  unreachableMilestones: string[];
  obtainedAbilities: AbilityId[];
  obtainedKeys: KeyItemId[];
}

/**
 * Validates an interconnected room graph:
 * 1. Detects duplicate room IDs and duplicate exit IDs.
 * 2. Detects exits pointing to missing target rooms or undeclared target spawnIds.
 * 3. Checks two-way reciprocity (every exit A->B has a return exit B->A).
 * 4. Runs a fixed-point progression simulation from `startRoomId` (`1-1`)
 *    collecting abilities, keys, flags, and boss milestones to verify every
 *    mandatory milestone room (and normal room) is reachable without softlocks!
 */
export function validateWorldGraph(
  rooms: readonly RoomNode[] = WORLD_ROOMS,
  startRoomId = '1-1',
): GraphValidationReport {
  const errors: GraphValidationIssue[] = [];
  const warnings: GraphValidationIssue[] = [];

  const roomMap = new Map<string, RoomNode>();
  const exitIds = new Set<string>();

  for (const room of rooms) {
    if (roomMap.has(room.id)) {
      errors.push({
        severity: 'error',
        code: 'duplicate_room_id',
        roomId: room.id,
        message: `Duplicate room id "${room.id}".`,
      });
    } else {
      roomMap.set(room.id, room);
    }

    for (const exit of room.exits) {
      if (exitIds.has(exit.id)) {
        errors.push({
          severity: 'error',
          code: 'duplicate_exit_id',
          roomId: room.id,
          message: `Duplicate exit id "${exit.id}" in room "${room.id}".`,
        });
      }
      exitIds.add(exit.id);
    }
  }

  if (!roomMap.has(startRoomId)) {
    errors.push({
      severity: 'error',
      code: 'missing_start_room',
      roomId: startRoomId,
      message: `Start room "${startRoomId}" not found in graph.`,
    });
  }

  // Validate targets, spawnIds, and two-way reciprocity
  for (const room of rooms) {
    for (const exit of room.exits) {
      const target = roomMap.get(exit.targetRoomId);
      if (!target) {
        errors.push({
          severity: 'error',
          code: 'missing_target_room',
          roomId: room.id,
          message: `Exit "${exit.id}" targets missing room "${exit.targetRoomId}".`,
        });
        continue;
      }

      if (!target.spawnIds.includes(exit.targetSpawnId)) {
        errors.push({
          severity: 'error',
          code: 'missing_target_spawn',
          roomId: room.id,
          message: `Exit "${exit.id}" targets unknown spawnId "${exit.targetSpawnId}" in room "${target.id}".`,
        });
      }

      const hasReturn = target.exits.some((rev) => rev.targetRoomId === room.id);
      if (!hasReturn) {
        errors.push({
          severity: 'error',
          code: 'missing_reciprocal_exit',
          roomId: room.id,
          message: `One-way exit "${exit.id}" (${room.id} -> ${target.id}) has no reciprocal return path.`,
        });
      }
    }
  }

  // Fixed-point progression reachability simulation
  const reachable = new Set<string>();
  const abilities = new Set<AbilityId>();
  const keys = new Set<KeyItemId>();
  const flags = new Set<string>();
  const bosses = new Set<BossId>();

  if (roomMap.has(startRoomId)) {
    reachable.add(startRoomId);
  }

  const canTraverse = (req?: GateRequirement): boolean => {
    if (!req) return true;
    if (req.abilities?.some((a) => !abilities.has(a))) return false;
    if (req.items?.some((k) => !keys.has(k))) return false;
    if (req.flags?.some((f) => !flags.has(f))) return false;
    if (req.bosses?.some((b) => !bosses.has(b))) return false;
    return true;
  };

  let changed = true;
  let guard = 0;
  while (changed && guard < 100) {
    changed = false;
    guard += 1;

    // Collect grants from all currently reachable rooms
    for (const roomId of reachable) {
      const node = roomMap.get(roomId);
      const grants = node?.grants;
      if (!grants) continue;
      for (const a of grants.abilities ?? []) {
        if (!abilities.has(a)) {
          abilities.add(a);
          changed = true;
        }
      }
      for (const k of grants.keys ?? []) {
        if (!keys.has(k)) {
          keys.add(k);
          changed = true;
        }
      }
      for (const f of grants.flags ?? []) {
        if (!flags.has(f)) {
          flags.add(f);
          changed = true;
        }
      }
      if (grants.boss && !bosses.has(grants.boss)) {
        bosses.add(grants.boss);
        changed = true;
      }
    }

    // Expand reachable frontier through satisfied exits
    for (const roomId of [...reachable]) {
      const node = roomMap.get(roomId);
      if (!node) continue;
      for (const exit of node.exits) {
        if (!reachable.has(exit.targetRoomId) && roomMap.has(exit.targetRoomId) && canTraverse(exit.requires)) {
          reachable.add(exit.targetRoomId);
          changed = true;
        }
      }
    }
  }

  const unreachableMilestones: string[] = [];
  for (const room of rooms) {
    if (!reachable.has(room.id)) {
      if (room.isMilestone) {
        unreachableMilestones.push(room.id);
        errors.push({
          severity: 'error',
          code: 'unreachable_milestone',
          roomId: room.id,
          message: `Mandatory milestone room "${room.id}" (${room.name}) is unreachable from "${startRoomId}".`,
        });
      } else {
        warnings.push({
          severity: 'warning',
          code: 'unreachable_room',
          roomId: room.id,
          message: `Optional room "${room.id}" (${room.name}) is unreachable from "${startRoomId}".`,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    reachableRooms: [...reachable],
    unreachableMilestones,
    obtainedAbilities: [...abilities],
    obtainedKeys: [...keys],
  };
}
