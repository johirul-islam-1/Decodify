import { kindForChar } from '@/data/legend';
import type { LevelDef } from '@/types';

export interface RopeLanding { x:number; y:number; surfaceY:number; left:number; right:number }
/** Find the real platform just below the rope anchor, not the anchor itself.
 * The returned sprite position keeps the entire collision body above the surface. */
export function resolveRopeLanding(level:LevelDef,tile:number,x:number,top:number,feet:number,halfWidth:number):RopeLanding|null {
  const col=Math.floor(x/tile), anchorRow=Math.floor(top/tile);
  for(let row=anchorRow+1;row<=anchorRow+2;row++) {
    const line=level.map[row]; if(!line) continue;
    const walkable=(c:number)=>['solid','oneway'].includes(kindForChar(level,line[c]??'.')??'');
    if(!walkable(col)) continue;
    let first=col,last=col;
    while(first>0&&walkable(first-1))first--;
    while(last+1<line.length&&walkable(last+1))last++;
    const left=first*tile,right=(last+1)*tile,margin=halfWidth+3;
    if(right-left<margin*2)continue;
    return {x:Math.max(left+margin,Math.min(right-margin,x)),y:row*tile-feet-2,surfaceY:row*tile,left,right};
  }
  return null;
}
export function ropeIntent(up:boolean,down:boolean,dir:number,jump:boolean,atTop:boolean):'hold'|'up'|'down'|'exit'|'jump' {
  if(jump) return 'jump';
  if(dir&&atTop&&!down)return 'exit';
  if(up&&!down)return 'up';
  if(down&&!up)return 'down';
  if(dir)return 'jump';
  return 'hold';
}
/** At the very edge, stepping horizontally would leave the surface immediately. */
export function needsEdgeHop(landing:RopeLanding,dir:number,halfWidth:number):boolean {
  return dir>0 ? landing.right-landing.x<halfWidth+30 : dir<0 ? landing.x-landing.left<halfWidth+30 : false;
}
