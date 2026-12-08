import { describe, expect, it } from 'vitest';
import { resolveRopeLanding, ropeIntent, needsEdgeHop } from '@/systems/ropeTraversal';
import type { LevelDef } from '@/types';
const rooms = import.meta.glob<LevelDef>('../../src/levels/rooms/*.json', { eager: true, import: 'default' });
const tile=32, feet=30;
describe('rope traversal',()=>{
  it('lands above the top platform with the full body supported in every rope room',()=>{
    let count=0;
    for(const room of Object.values(rooms)) for(const obj of room.objects??[]) {
      if(obj.type!=='rope') continue;
      const x=obj.x*tile+16, top=obj.y*tile+16;
      const landing=resolveRopeLanding(room,tile,x,top,feet,10);
      expect(landing,`${room.id} ${obj.x},${obj.y}`).not.toBeNull();
      if(!landing) continue;
      expect(landing.y+feet).toBeLessThan(landing.surfaceY);
      expect(landing.x-10).toBeGreaterThanOrEqual(landing.left);
      expect(landing.x+10).toBeLessThanOrEqual(landing.right);
      count++;
    }
    expect(count).toBeGreaterThan(15);
  });
  it('uses a short hop rather than a drop when dismounting toward a platform edge',()=>{
    const ledge={x:400,y:128,surfaceY:160,left:160,right:416};
    expect(needsEdgeHop(ledge,1,10)).toBe(true);
    expect(needsEdgeHop(ledge,-1,10)).toBe(false);
    expect(needsEdgeHop(ledge,0,10)).toBe(false);
  });
  it('holds a rope without input, climbs with diagonal input and dismounts at the top',()=>{
    expect(ropeIntent(false,false,0,false,false)).toBe('hold');
    expect(ropeIntent(true,false,1,false,false)).toBe('up');
    expect(ropeIntent(true,false,1,false,true)).toBe('exit');
    expect(ropeIntent(false,false,1,false,true)).toBe('exit');
    expect(ropeIntent(false,false,-1,true,false)).toBe('jump');
    expect(ropeIntent(false,true,0,false,true)).toBe('down');
  });
});
