import { beforeEach, describe, expect, it } from 'vitest';
import { buildFallbackEchoChamber, offlineHintFor } from '@/ai/oracle';
import { resolveTheme } from '@/config/theme';
import { WORLDS, allLevels, getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { validateLevel } from '@/utils/validateLevel';

describe('Elarune Campaign & Systems', () => {
  beforeEach(() => {
    gameState.assistMode = false;
    gameState.reset();
  });

  it('registers all five Elarune biome levels in order and validates cleanly', () => {
    const ids = WORLDS.flatMap((w) => w.levels.map((l) => l.id));
    expect(ids).toEqual(['1-1', '1-2', '1-3', '1-4', '1-5']);

    for (const lvl of allLevels()) {
      const { errors, warnings } = validateLevel(lvl, lvl.id);
      expect(errors).toEqual([]);
      expect(warnings).toEqual([]);
    }

    expect(getLevel('1-1')?.name).toBe('Frostfall Kingdom');
    expect(nextLevel('1-1')?.id).toBe('1-2');
    expect(nextLevel('1-4')?.id).toBe('1-5');
  });

  it('resolves all five Elarune themes and legacy aliases', () => {
    expect(resolveTheme('frostfall').tilePrefix).toBe('frostfall');
    expect(resolveTheme('whisperwood').tilePrefix).toBe('whisperwood');
    expect(resolveTheme('crystal').tilePrefix).toBe('crystal');
    expect(resolveTheme('forge').tilePrefix).toBe('forge');
    expect(resolveTheme('citadel').tilePrefix).toBe('citadel');
    expect(resolveTheme('meadow').tilePrefix).toBe('frostfall');
    expect(resolveTheme('cave').tilePrefix).toBe('crystal');
    expect(resolveTheme('dusk').tilePrefix).toBe('forge');
  });

  it('tracks Warmth Masks, Ember Charge, Checkpoints, Relics, and Assist Mode', () => {
    gameState.startRun('1-1');
    expect(gameState.lives).toBe(4);
    expect(gameState.ember).toBe(2);

    expect(gameState.spendEmber(2)).toBe(true);
    expect(gameState.ember).toBe(0);
    expect(gameState.spendEmber(1)).toBe(false);

    gameState.addEmber(3);
    expect(gameState.ember).toBe(3);

    expect(gameState.loseLife()).toBe(true);
    expect(gameState.lives).toBe(3);
    expect(gameState.heal(1)).toBe(true);
    expect(gameState.lives).toBe(4);

    gameState.setCheckpoint('1-1', 640, 420);
    expect(gameState.checkpoint).toEqual({ levelId: '1-1', x: 640, y: 420 });

    expect(gameState.addRelic('echo-frostfall')).toBe(true);
    expect(gameState.addRelic('echo-frostfall')).toBe(false);
    expect(gameState.relics).toEqual(['echo-frostfall']);

    gameState.recordBossDefeat('The Pale Keeper');
    expect(gameState.bossesDefeated).toContain('The Pale Keeper');

    expect(gameState.toggleAssistMode()).toBe(true);
    expect(gameState.maxLives).toBe(6);
  });

  it('provides deterministic offline AI fallbacks and valid procedural Echo Chambers', () => {
    expect(offlineHintFor('frostfall', 0)).toContain('Ember Whisper:');
    expect(offlineHintFor('citadel', 1)).toContain('Ember Whisper:');

    for (let seed = 0; seed < 5; seed++) {
      const chamber = buildFallbackEchoChamber(seed);
      const { errors, warnings } = validateLevel(chamber, `echo-${seed}`);
      expect(errors).toEqual([]);
      expect(warnings).toEqual([]);
      expect(chamber.id).toBe('ai-echo');
    }
  });
});
