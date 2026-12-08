import level11 from './world1/1-1.json';
import level12 from './world1/1-2.json';
import level13 from './world1/1-3.json';
import level14 from './world1/1-4.json';
import level15 from './world1/1-5.json';
import ffTower from './rooms/ff-tower.json';
import ffCrypt from './rooms/ff-crypt.json';
import wwCanopy from './rooms/ww-canopy.json';
import wwRoots from './rooms/ww-roots.json';
import cdArchive from './rooms/cd-archive.json';
import cdVault from './rooms/cd-vault.json';
import efWorkshop from './rooms/ef-workshop.json';
import efConduits from './rooms/ef-conduits.json';
import scObservatory from './rooms/sc-observatory.json';
import scEngine from './rooms/sc-engine.json';
import type { LevelDef } from '@/types';

/**
 * The five interconnected regions of Elarune in Decodify: The Last Ember.
 * Level select, save progression, and the judge `U` unlock-all shortcut all
 * read directly from `WORLDS` (`1-1` through `1-5`).
 */
export interface World {
  id: number;
  name: string;
  levels: LevelDef[];
}

export const WORLDS: World[] = [
  {
    id: 1,
    name: 'Elarune — The Long Winter',
    levels: [
      level11 as unknown as LevelDef,
      level12 as unknown as LevelDef,
      level13 as unknown as LevelDef,
      level14 as unknown as LevelDef,
      level15 as unknown as LevelDef,
    ],
  },
];

/**
 * Interconnected Metroidvania sub-rooms & secret chambers linked via `room.door`
 * objects to the five official chapter hubs (`1-1`..`1-5`).
 */
export const SUB_ROOMS: LevelDef[] = [
  ffTower as unknown as LevelDef,
  ffCrypt as unknown as LevelDef,
  wwCanopy as unknown as LevelDef,
  wwRoots as unknown as LevelDef,
  cdArchive as unknown as LevelDef,
  cdVault as unknown as LevelDef,
  efWorkshop as unknown as LevelDef,
  efConduits as unknown as LevelDef,
  scObservatory as unknown as LevelDef,
  scEngine as unknown as LevelDef,
];

/** All 15 authored rooms in the interconnected Elarune campaign (5 chapters + 10 sub-rooms). */
export const ALL_ROOMS: LevelDef[] = [
  ...WORLDS.flatMap((world) => world.levels),
  ...SUB_ROOMS,
];

/**
 * Levels built at runtime (e.g., forged by the Track E AI Echo Chamber).
 */
const runtimeLevels = new Map<string, LevelDef>();

/** Register a level that was built at runtime. Replaces any level with the same id. */
export function registerLevel(level: LevelDef): void {
  runtimeLevels.set(level.id, level);
}

/** Official chapter levels (`1-1`..`1-5`) plus runtime-registered levels. */
export function allLevels(): LevelDef[] {
  return [...WORLDS.flatMap((world) => world.levels), ...runtimeLevels.values()];
}

/** All rooms including interconnected sub-rooms and runtime levels. */
export function allRooms(): LevelDef[] {
  return [...ALL_ROOMS, ...runtimeLevels.values()];
}

/** Resolve any official chapter level, interconnected sub-room, or runtime level by id. */
export function getLevel(id: string): LevelDef | undefined {
  return allRooms().find((level) => level.id === id);
}

/** Alias for `getLevel(id)` when working with interconnected room transitions. */
export function getRoom(id: string): LevelDef | undefined {
  return getLevel(id);
}

/** Return all rooms (hub + sub-rooms) belonging to a given chapter id (e.g. `'1-1'`). */
export function roomsForChapter(chapterId: string): LevelDef[] {
  return ALL_ROOMS.filter((room) => (room.chapterId ?? room.id) === chapterId);
}

export function nextLevel(id: string): LevelDef | undefined {
  const levels = allLevels();
  const index = levels.findIndex((level) => level.id === id);
  return index >= 0 ? levels[index + 1] : undefined;
}

export function levelNumber(id: string): number {
  return allLevels().findIndex((level) => level.id === id) + 1;
}
