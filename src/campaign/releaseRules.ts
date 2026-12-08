import type { CampaignSaveV2 } from './CampaignState';
import type { BossId, KeyItemId } from '@/types';

const CHAPTERS = [
  { id: '1-1', boss: 'frost_warden', name: 'Frost Warden', key: 'frost_sigil', nodes: [], memory: 'bell_memory_witnessed', place: 'Bell Tower memory' },
  { id: '1-2', boss: 'rootbound_beast', name: 'Rootbound Beast', key: 'root_sigil', nodes: ['ww-root-1','ww-root-2','ww-root-3'], memory: '', place: 'Living Roots (Crossing, Canopy, Roots)' },
  { id: '1-3', boss: 'crystal_sentinel_prime', name: 'Crystal Sentinel Prime', key: 'crystal_memory_shard', nodes: ['cd-mem-1','cd-mem-2','cd-mem-3'], memory: 'crystal_archive_witnessed', place: 'Crystal Archive memory' },
  { id: '1-4', boss: 'forge_warden', name: 'Forge Warden', key: 'forge_key', nodes: ['ef-conduit-1','ef-conduit-2','ef-conduit-3'], memory: 'ivor_confession_witnessed', place: 'Ivor’s Workshop confession' },
  { id: '1-5', boss: 'pale_keeper', name: 'Pale Keeper', key: 'keeper_oath', nodes: ['sc-engine-preserve','sc-engine-kindle'], memory: 'cs13_seen', place: 'Season Engine Altar' },
] as const;
export function chapterLock(id: string, s: CampaignSaveV2): string {
  const c = CHAPTERS.find(x => x.id === id);
  if (!c) return '';
  if (!s.defeatedBosses.includes(c.boss as BossId)) return `Defeat ${c.name}`;
  if (!s.keys.includes(c.key as KeyItemId)) return `Claim the ${c.key.replaceAll('_',' ')}`;
  const n = c.nodes.filter(k => s.flags[`node:${k}`]).length;
  if (n !== c.nodes.length) return `Restore ${id === '1-5' ? 'Engine conduits' : c.name === 'Rootbound Beast' ? 'Living Roots' : id === '1-3' ? 'Memory Shrines' : 'Forge Conduits'} (${n}/${c.nodes.length})`;
  if (c.memory && !s.flags[c.memory]) return `Witness ${c.place}`;
  return '';
}
export function nextChapterObjective(id: string, s: CampaignSaveV2): string {
  const c = CHAPTERS.find(x => x.id === id);
  if (!c) return 'Explore the room';
  // Show the story and puzzle route before the fight, except the Engine which comes after its guardian.
  if (id === '1-5' && !s.defeatedBosses.includes('pale_keeper')) return 'Defeat the Pale Keeper · then enter the Engine';
  const n = c.nodes.filter(k => s.flags[`node:${k}`]).length;
  if (n !== c.nodes.length) return `${id === '1-2' ? 'Restore roots' : id === '1-3' ? 'Decode shrines' : id === '1-4' ? 'Balance conduits' : 'Balance Engine'} ${n}/${c.nodes.length} · Map [M]`;
  if (c.memory && !s.flags[c.memory]) return `Witness ${c.place}`;
  return chapterLock(id,s) || (id === '1-5' ? 'Seal the Engine at the altar [E]' : 'Sigil secured · take the next region gate [E]');
}
export function bossApproach(x:number, target:number, home:number, desiredGap:number, phase:number):number {
  const left=home-205,right=home+205;
  if(x<left) return 100;
  if(x>right) return -100;
  const dx=target-x;
  if(Math.abs(dx)<=desiredGap) return 0;
  return Math.sign(dx)*(78+phase*16);
}
export function rewardForKill(n:number): string {
  return n===1?'warmth_vial':n===2?'ember_tonic':n===3?'heart_fragment':n===4?'bell_fragment': n===5?'warmth_vial':'';
}

/** Realm Select access is independent of legacy persistent judge unlock flags. */
export function accessibleRealmIds(
  realmIds: readonly string[], completedChapters: readonly string[], judgeMode = false,
): string[] {
  if (judgeMode) return [...realmIds];
  const completed = new Set(completedChapters);
  const accessible: string[] = [];
  for (const id of realmIds) {
    accessible.push(id);
    if (!completed.has(id)) break;
  }
  return accessible;
}

/** Ignore operating-system key repeat so a held U cannot repeatedly toggle. */
export function toggleJudgeMode(current: boolean, repeat = false): boolean {
  return repeat ? current : !current;
}
