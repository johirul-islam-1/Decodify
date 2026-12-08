import { expect, test, type Page } from '@playwright/test';
const errorsFor = (page:Page) => { const errors:string[]=[]; page.on('pageerror',e=>errors.push(e.message)); return errors; };
async function boot(page:Page, chapter=1) {
  await page.goto('/');
  await page.waitForFunction(()=> (window as any).__DECODIFY__?.scene.isActive('Title'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=> (window as any).__DECODIFY__?.scene.isActive('LevelSelect'));
  if(chapter>1){await page.keyboard.press('u');await page.waitForTimeout(400);}
  await page.keyboard.press(String(chapter));
  await page.waitForFunction(()=>{const g=(window as any).__DECODIFY__;return g?.scene.isActive('Game')&&g?.scene.isActive('Hud')&&g.scene.getScene('Game').level;});
  await page.waitForTimeout(550);
  await page.keyboard.press('Escape');
  // Escape may open pause if there was no cinematic. Resume it if so.
  if(await page.evaluate(()=> (window as any).__DECODIFY__.scene.isActive('Pause')))await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
}
test('boots with original art and accepts movement input',async({page})=>{
 const errors=errorsFor(page);await boot(page);await page.keyboard.down('ArrowRight');await page.waitForTimeout(350);await page.keyboard.up('ArrowRight');expect(errors).toEqual([]);
});
test('approaching an NPC opens dialogue and freezes world, close restores it',async({page})=>{
 const errors=errorsFor(page);await boot(page);
 await page.evaluate(()=>{const g=(window as any).__DECODIFY__.scene.getScene('Game'); const n=g.groups.npcs.getChildren()[0];g.player.body.reset(n.x,n.y-20);});
 await page.waitForFunction(()=>{const game=(window as any).__DECODIFY__;return game.scene.getScene('Hud').dialoguePanel.isOpen()&&game.scene.getScene('Game').worldFrozen;});
 const snapshot=()=>page.evaluate(()=>{const g=(window as any).__DECODIFY__.scene.getScene('Game');return {player:[g.player.x,g.player.y],enemies:g.groups.enemies.getChildren().map((e:any)=>[e.x,e.y,e.hp]),paused:g.physics.world.isPaused};});
 const before=await snapshot();await page.waitForTimeout(700);expect(await snapshot()).toEqual(before);expect(before.paused).toBe(true);
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!(window as any).__DECODIFY__.scene.getScene('Game').worldFrozen);expect(errors).toEqual([]);
});
test('boss engages and live HUD health decreases on damage',async({page})=>{
 const errors=errorsFor(page);await boot(page);
 await page.evaluate(()=>{const g=(window as any).__DECODIFY__.scene.getScene('Game');const b=g.level.bosses[0];g.player.body.reset(b.x-150,b.y);});
 await page.waitForFunction(()=> (window as any).__DECODIFY__.scene.getScene('Hud').bossBar.isVisible());
 const snapshot=await page.evaluate(()=>{const game=(window as any).__DECODIFY__;const g=game.scene.getScene('Game');const b=g.level.bosses[0];const bar=game.scene.getScene('Hud').bossBar;const before=bar.hpFill.geom.width;const hp=b.hp;b.takeDamage(24,g.player.x,g.time.now,true,{armorBreaking:true});return {hp,before,after:bar.hpFill.geom.width,newHp:b.hp};});
 expect(snapshot.newHp).toBeLessThan(snapshot.hp);expect(snapshot.after).toBeLessThan(snapshot.before);expect(errors).toEqual([]);
});
test('portal cannot finish the chapter without the guardian and memory',async({page})=>{
 await boot(page);await page.evaluate(()=>{const g=(window as any).__DECODIFY__.scene.getScene('Game');g.player.body.reset(g.level.goal.x,g.level.goal.y-30);});await page.keyboard.press('e');await page.waitForTimeout(850);expect(await page.evaluate(()=>(window as any).__DECODIFY__.scene.isActive('Result'))).toBe(false);
});
for(const chapter of [2,3,4,5]) test(`judge shortcut starts chapter ${chapter}`,async({page})=>{const errors=errorsFor(page);await boot(page,chapter);expect(await page.evaluate(()=>(window as any).__DECODIFY__.scene.getScene('Game').levelDef.id)).toBe(`1-${chapter}`);expect(errors).toEqual([]);});

test('rope holds after release and right dismount lands on the upper platform', async ({page}) => {
  const errors=errorsFor(page); await boot(page);
  await page.evaluate(()=>{const g=(window as any).__DECODIFY__.scene.getScene('Game');g.scene.restart({roomId:'ff-tower'});});
  await page.waitForFunction(()=>{const g=(window as any).__DECODIFY__?.scene.getScene('Game');return g?.levelDef?.id==='ff-tower'&&g.level?.ropes?.length===2&&g.player?.body;});
  // The second tower rope has a broad landing extending to its right.
  await page.waitForTimeout(600);
  if(await page.evaluate(()=> (window as any).__DECODIFY__.scene.getScene('Game').worldFrozen)) await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!(window as any).__DECODIFY__.scene.getScene('Game').worldFrozen);
  const surface=await page.evaluate(()=>{const g=(window as any).__DECODIFY__.scene.getScene('Game');const r=g.level.ropes[1];g.player.body.reset(r.x,r.top+85);return r.top+16;});
  await page.keyboard.down('KeyW');
  await page.waitForFunction((y)=>{const g=(window as any).__DECODIFY__.scene.getScene('Game');return g.ropeClimbing&&g.player.body.bottom<=y+1;},surface);
  await page.keyboard.up('KeyW');
  const before=await page.evaluate(()=> (window as any).__DECODIFY__.scene.getScene('Game').player.y);
  await page.waitForTimeout(250);
  expect(await page.evaluate(()=> (window as any).__DECODIFY__.scene.getScene('Game').player.y)).toBeCloseTo(before,0);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(300); await page.keyboard.up('ArrowRight');
  await page.waitForFunction((y)=>{const g=(window as any).__DECODIFY__.scene.getScene('Game');return !g.ropeClimbing&&g.player.body.blocked.down&&Math.abs(g.player.body.bottom-y)<4;},surface);
  expect(errors).toEqual([]);
});

test('U toggles all realms without persisting legacy unlocks and relocks unearned stages', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('decodify.save.v1', JSON.stringify({ version: 1, unlocked: ['1-1','1-2','1-3','1-4','1-5'], best: {} }));
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__DECODIFY__?.scene.isActive('Title'));
  await page.keyboard.press('Enter');
  const waitForCards = (locks: boolean[]) => page.waitForFunction((expected) => {
    const game = (window as any).__DECODIFY__;
    if (!game?.scene.isActive('LevelSelect')) return false;
    const cards = game.scene.getScene('LevelSelect').cards;
    return JSON.stringify(cards.map((c: any) => c.locked)) === JSON.stringify(expected);
  }, locks);
  await waitForCards([false,true,true,true,true]);
  const savedBefore = await page.evaluate(() => localStorage.getItem('decodify.save.v2'));
  await page.keyboard.press('u');
  await waitForCards([false,false,false,false,false]);
  await page.keyboard.press('u');
  await waitForCards([false,true,true,true,true]);
  await page.keyboard.press('5');
  await waitForCards([false,true,true,true,true]);
  expect(await page.evaluate(() => (window as any).__DECODIFY__.scene.isActive('Game'))).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('decodify.save.v2'))).toBe(savedBefore);
  await page.keyboard.press('u');
  await waitForCards([false,false,false,false,false]);
  await page.reload();
  await page.waitForFunction(() => (window as any).__DECODIFY__?.scene.isActive('Title'));
  await page.keyboard.press('Enter');
  await waitForCards([false,true,true,true,true]);
});
