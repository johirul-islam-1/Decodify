/**
 * SaveV2 persistence manager (`decodify.save.v2`) with automatic one-way
 * migration from V1 (`decodify.save.v1`), backup snapshot recovery, malformed
 * JSON safety, and Judge Preview isolation.
 *
 * Pure TypeScript — zero Phaser dependencies and leaves `SaveManager.ts` intact.
 */
import {
  createDefaultCampaignState,
  sanitizeCampaignState,
  type BestScoreEntry,
  type CampaignSaveV2,
} from '@/campaign/CampaignState';
import type { SaveData, StorageLike } from '@/systems/SaveManager';

export const SAVE_V2_KEY = 'decodify.save.v2';
export const SAVE_V2_BACKUP_KEY = 'decodify.save.v2.backup';
export const SAVE_V1_KEY = 'decodify.save.v1';

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

function tryParseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Migrates a V1 SaveData blob (`decodify.save.v1`) into a clean CampaignSaveV2.
 * Preserves unlocked chapter IDs and best scores without fabricating boss
 * defeats, keys, or abilities that the player has not earned in V2.
 */
export function migrateV1ToV2(v1Raw: Partial<SaveData> | null | undefined): CampaignSaveV2 {
  if (!v1Raw || typeof v1Raw !== 'object' || v1Raw.version !== 1) {
    return createDefaultCampaignState();
  }

  const unlockedChapters = Array.isArray(v1Raw.unlocked)
    ? ['1-1', ...v1Raw.unlocked.filter((id): id is string => typeof id === 'string' && id.length > 0)]
    : ['1-1'];

  const bestScores: Record<string, BestScoreEntry> = {};
  if (v1Raw.best && typeof v1Raw.best === 'object') {
    for (const [levelId, entry] of Object.entries(v1Raw.best)) {
      if (entry && typeof entry === 'object') {
        bestScores[levelId] = {
          coins: typeof entry.coins === 'number' && Number.isFinite(entry.coins) ? Math.max(0, Math.floor(entry.coins)) : 0,
          score: typeof entry.score === 'number' && Number.isFinite(entry.score) ? Math.max(0, Math.floor(entry.score)) : 0,
        };
      }
    }
  }

  return createDefaultCampaignState({
    unlockedChapters: [...new Set(unlockedChapters)],
    bestScores,
  });
}

export interface SaveLoadResult {
  state: CampaignSaveV2;
  source: 'v2' | 'backup' | 'v1_migrated' | 'default';
  recoveredFromCorruption: boolean;
}

export class SaveV2Manager {
  lastError: string | null = null;

  constructor(private storage: StorageLike | null = detectStorage()) {}

  loadWithMetadata(): SaveLoadResult {
    this.lastError = null;
    if (!this.storage) {
      return { state: createDefaultCampaignState(), source: 'default', recoveredFromCorruption: false };
    }

    let rawV2: string | null = null;
    try {
      rawV2 = this.storage.getItem(SAVE_V2_KEY);
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Storage read failed';
      return { state: createDefaultCampaignState(), source: 'default', recoveredFromCorruption: false };
    }

    let corruptedPrimary = false;
    if (rawV2 !== null) {
      const parsed = tryParseJson(rawV2) as Partial<CampaignSaveV2> | null;
      if (parsed && typeof parsed === 'object' && parsed.version === 2) {
        return {
          state: sanitizeCampaignState(parsed),
          source: 'v2',
          recoveredFromCorruption: false,
        };
      }
      corruptedPrimary = true;
    }

    // Attempt backup recovery if primary v2 was missing or corrupt
    try {
      const rawBackup = this.storage.getItem(SAVE_V2_BACKUP_KEY);
      if (rawBackup) {
        const parsedBackup = tryParseJson(rawBackup) as Partial<CampaignSaveV2> | null;
        if (parsedBackup && typeof parsedBackup === 'object' && parsedBackup.version === 2) {
          return {
            state: sanitizeCampaignState(parsedBackup),
            source: 'backup',
            recoveredFromCorruption: corruptedPrimary,
          };
        }
      }
    } catch {
      // Ignore backup read errors and fall through to v1 migration
    }

    // Auto-migrate from V1 (`decodify.save.v1`) without deleting or mutating V1
    try {
      const rawV1 = this.storage.getItem(SAVE_V1_KEY);
      if (rawV1) {
        const parsedV1 = tryParseJson(rawV1) as Partial<SaveData> | null;
        if (parsedV1 && typeof parsedV1 === 'object' && parsedV1.version === 1) {
          const migrated = migrateV1ToV2(parsedV1);
          this.save(migrated);
          return {
            state: migrated,
            source: 'v1_migrated',
            recoveredFromCorruption: corruptedPrimary,
          };
        }
      }
    } catch {
      // Fall through to default
    }

    return {
      state: createDefaultCampaignState(),
      source: 'default',
      recoveredFromCorruption: corruptedPrimary,
    };
  }

  load(): CampaignSaveV2 {
    return this.loadWithMetadata().state;
  }

  /**
   * Persists a validated snapshot of `state` to `decodify.save.v2`.
   * Never persists Judge Preview profiles (`isJudgePreview === true`) so `U`
   * never overwrites normal campaign progression.
   */
  save(state: CampaignSaveV2): boolean {
    this.lastError = null;
    if (state.isJudgePreview) {
      return false;
    }
    if (!this.storage) {
      return false;
    }
    const clean = sanitizeCampaignState({ ...state, isJudgePreview: false });
    const serialized = JSON.stringify(clean);

    try {
      const previous = this.storage.getItem(SAVE_V2_KEY);
      if (previous) {
        const parsedPrev = tryParseJson(previous) as Partial<CampaignSaveV2> | null;
        if (parsedPrev && typeof parsedPrev === 'object' && parsedPrev.version === 2) {
          try {
            this.storage.setItem(SAVE_V2_BACKUP_KEY, previous);
          } catch {
            // Backup write failure is non-fatal
          }
        }
      }
      this.storage.setItem(SAVE_V2_KEY, serialized);
      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Storage write failed';
      return false;
    }
  }

  hasSave(): boolean {
    if (!this.storage) return false;
    try {
      const raw = this.storage.getItem(SAVE_V2_KEY);
      const parsed = tryParseJson(raw) as Partial<CampaignSaveV2> | null;
      return Boolean(parsed && typeof parsed === 'object' && parsed.version === 2);
    } catch {
      return false;
    }
  }

  reset(): CampaignSaveV2 {
    const fresh = createDefaultCampaignState();
    if (this.storage) {
      try {
        this.storage.removeItem(SAVE_V2_BACKUP_KEY);
        this.storage.setItem(SAVE_V2_KEY, JSON.stringify(fresh));
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Storage reset failed';
      }
    }
    return fresh;
  }

  exportJson(state: CampaignSaveV2): string {
    return JSON.stringify(sanitizeCampaignState(state));
  }

  importJson(raw: string): CampaignSaveV2 | null {
    const parsed = tryParseJson(raw) as Partial<CampaignSaveV2> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 2) return null;
    return sanitizeCampaignState(parsed);
  }
}

export const saveV2 = new SaveV2Manager();
