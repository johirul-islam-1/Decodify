import { describe, expect, it } from 'vitest';
import { createDefaultCampaignState } from '@/campaign/CampaignState';
import { chapterLock, bossApproach, rewardForKill, nextChapterObjective } from '@/campaign/releaseRules';
describe('final campaign contract', () => {
  it('requires both the boss and story memory before advancing Frostfall', () => {
    const state = createDefaultCampaignState();
    expect(chapterLock('1-1', state)).toContain('Frost Warden');
    state.defeatedBosses.push('frost_warden'); state.keys.push('frost_sigil');
    expect(chapterLock('1-1', state)).toContain('Bell Tower');
    state.flags.bell_memory_witnessed = true;
    expect(chapterLock('1-1', state)).toBe('');
  });
  it('requires every root, not merely its sigil', () => {
    const state = createDefaultCampaignState({defeatedBosses:['rootbound_beast'],keys:['root_sigil']});
    expect(chapterLock('1-2', state)).toContain('0/3');
    for (const n of [1,2,3]) state.flags[`node:ww-root-${n}`]=true;
    expect(chapterLock('1-2', state)).toBe('');
  });
  it('requires the Pale Keeper, both physical conduits and the final story', () => {
    const state = createDefaultCampaignState({defeatedBosses:['pale_keeper'],keys:['keeper_oath']});
    expect(chapterLock('1-5',state)).toContain('Engine');
    state.flags['node:sc-engine-preserve']=true; state.flags['node:sc-engine-kindle']=true;
    expect(chapterLock('1-5',state)).toContain('Altar');
    state.flags.cs13_seen=true;
    expect(chapterLock('1-5',state)).toBe('');
  });
  it('boss pursuit stops near player and stays within arena', () => {
    expect(bossApproach(100, 300, 200, 80, 1)).toBeGreaterThan(0);
    expect(bossApproach(300, 320, 200, 80, 1)).toBe(0);
    expect(bossApproach(430, 600, 200, 80, 2)).toBeLessThanOrEqual(0);
  });
  it('deterministic milestone loot supports combat and inventory', () => {
    expect(rewardForKill(1)).toBe('warmth_vial');
    expect(rewardForKill(2)).toBe('ember_tonic');
    expect(rewardForKill(3)).toBe('heart_fragment');
    expect(nextChapterObjective('1-1',createDefaultCampaignState())).toContain('Bell Tower');
  });
});
