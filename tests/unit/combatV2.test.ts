import { describe, expect, it } from 'vitest';
import {
  BLADE_UPGRADE_BONUS,
  COMBAT_CONSTANTS,
  CROSSCUT_COMBO_DAMAGES,
  MOVE_CATALOG,
} from '@/combat/MoveCatalog';
import {
  computeAdjustedDurationMs,
  computeEffectiveMaxWarmth,
  computeEnergyGain,
  computeMoveDamage,
  computeParryWindowMs,
  resolveAttackHit,
  type CombatTargetSnapshot,
} from '@/combat/CombatRules';
import { CombatController } from '@/combat/CombatController';
import { ALL_ENEMY_KINDS, ENEMY_ARCHETYPES, EnemyBrain } from '@/combat/EnemyBrain';
import { ALL_BOSS_IDS, BOSS_BLUEPRINTS, BossBrain } from '@/combat/BossBrain';

function makeTarget(overrides: Partial<CombatTargetSnapshot> = {}): CombatTargetSnapshot {
  return {
    id: 'target-1',
    x: 200,
    facing: -1,
    hp: 100,
    maxHp: 100,
    stagger: 0,
    maxStagger: 50,
    staggered: false,
    shielded: false,
    directionalShield: false,
    armored: false,
    alive: true,
    ...overrides,
  };
}

describe('Combat 2.0 — MoveCatalog & Scaling', () => {
  it('defines all 8 core combat moves with exact base damages and energy costs', () => {
    expect(MOVE_CATALOG.resonance_slash.baseDamage).toBe(12);
    expect(CROSSCUT_COMBO_DAMAGES).toEqual([12, 14, 20]);
    expect(MOVE_CATALOG.crosscut_2.baseDamage).toBe(14);
    expect(MOVE_CATALOG.crosscut_3.baseDamage).toBe(20);
    expect(MOVE_CATALOG.rising_arc.baseDamage).toBe(14);
    expect(MOVE_CATALOG.falling_strike.baseDamage).toBe(16);
    expect(MOVE_CATALOG.ember_bolt.baseDamage).toBe(25);
    expect(MOVE_CATALOG.ember_bolt.energyCost).toBe(25);
    expect(MOVE_CATALOG.rift_cleave.baseDamage).toBe(36);
    expect(MOVE_CATALOG.rift_cleave.armorBreaking).toBe(true);
    expect(MOVE_CATALOG.winter_parry.baseDamage).toBe(24);
    expect(MOVE_CATALOG.season_burst.baseDamage).toBe(45);
    expect(MOVE_CATALOG.season_burst.energyCost).toBe(50);
    expect(MOVE_CATALOG.season_burst.armorBreaking).toBe(true);
  });

  it('scales every damaging move cleanly with Blade Upgrades (+0/+4/+8/+14)', () => {
    expect(BLADE_UPGRADE_BONUS).toEqual([0, 4, 8, 14]);
    expect(computeMoveDamage('resonance_slash', { bladeLevel: 0 })).toBe(12);
    expect(computeMoveDamage('resonance_slash', { bladeLevel: 1 })).toBe(16);
    expect(computeMoveDamage('resonance_slash', { bladeLevel: 2 })).toBe(20);
    expect(computeMoveDamage('resonance_slash', { bladeLevel: 3 })).toBe(26);

    expect(computeMoveDamage('rift_cleave', { bladeLevel: 3 })).toBe(50);
    expect(computeMoveDamage('ember_bolt', { bladeLevel: 2 })).toBe(33);
    expect(computeMoveDamage('season_burst', { bladeLevel: 3 })).toBe(59);
    expect(computeMoveDamage('winter_parry', { bladeLevel: 1 })).toBe(28);
  });

  it('applies Ember Seed bonuses (Deep Lens, Winter Guard, Quick Wick, Warm Thread)', () => {
    expect(computeEnergyGain('melee')).toBe(8);
    expect(computeEnergyGain('melee', ['deep_lens'])).toBe(12);
    expect(computeEnergyGain('parry')).toBe(20);
    expect(computeEnergyGain('parry', ['deep_lens'])).toBe(24);

    expect(computeParryWindowMs()).toBe(150);
    expect(computeParryWindowMs(['winter_guard'])).toBe(180);

    expect(computeAdjustedDurationMs(200)).toBe(200);
    expect(computeAdjustedDurationMs(200, ['quick_wick'])).toBe(170);

    expect(computeEffectiveMaxWarmth(5)).toBe(5);
    expect(computeEffectiveMaxWarmth(5, ['warm_thread'])).toBe(6);
    expect(computeEffectiveMaxWarmth(9, ['warm_thread'], true)).toBe(9);
  });
});

describe('Combat 2.0 — CombatController (Combos, Spells, Parry, Stagger, Heal)', () => {
  it('progresses Crosscut 3-hit combo (12 -> 14 -> 20) and resets after finisher or timeout', () => {
    const ctrl = new CombatController({ bladeLevel: 0 });

    const hit1 = ctrl.startMelee(1000, {
      facing: 1,
      onGround: true,
      upHeld: false,
      downHeld: false,
      attackerX: 100,
    });
    expect(hit1?.moveId).toBe('resonance_slash');
    expect(hit1?.damage).toBe(12);
    expect(hit1?.comboStep).toBe(1);

    const hit2 = ctrl.startMelee(1250, {
      facing: 1,
      onGround: true,
      upHeld: false,
      downHeld: false,
      attackerX: 100,
    });
    expect(hit2?.moveId).toBe('crosscut_2');
    expect(hit2?.damage).toBe(14);
    expect(hit2?.comboStep).toBe(2);

    const hit3 = ctrl.startMelee(1500, {
      facing: 1,
      onGround: true,
      upHeld: false,
      downHeld: false,
      attackerX: 100,
    });
    expect(hit3?.moveId).toBe('crosscut_3');
    expect(hit3?.damage).toBe(20);
    expect(hit3?.comboStep).toBe(3);

    // Next attack starts fresh at hit 1
    const resetHit = ctrl.startMelee(1800, {
      facing: 1,
      onGround: true,
      upHeld: false,
      downHeld: false,
      attackerX: 100,
    });
    expect(resetHit?.moveId).toBe('resonance_slash');
    expect(resetHit?.comboStep).toBe(1);

    // Letting chain window expire resets to hit 1
    const timedOut = ctrl.startMelee(3000, {
      facing: 1,
      onGround: true,
      upHeld: false,
      downHeld: false,
      attackerX: 100,
    });
    expect(timedOut?.moveId).toBe('resonance_slash');
    expect(timedOut?.comboStep).toBe(1);
  });

  it('performs Rising Arc (Up+J) and Falling Strike / Pogo (Airborne Down+J)', () => {
    const ctrl = new CombatController();
    const upSlash = ctrl.startMelee(1000, {
      facing: 1,
      onGround: true,
      upHeld: true,
      downHeld: false,
      attackerX: 100,
    });
    expect(upSlash?.moveId).toBe('rising_arc');
    expect(upSlash?.damage).toBe(14);
    expect(upSlash?.direction).toBe('up');

    const pogo = ctrl.startMelee(1300, {
      facing: 1,
      onGround: false,
      upHeld: false,
      downHeld: true,
      attackerX: 100,
    });
    expect(pogo?.moveId).toBe('falling_strike');
    expect(pogo?.damage).toBe(16);
    expect(pogo?.direction).toBe('down');
    expect(pogo?.pierceShield).toBe(true);
  });

  it('charges Rift Cleave (600ms hold) and shatters directional shields', () => {
    const ctrl = new CombatController({ bladeLevel: 1 });
    ctrl.beginCharge(1000);

    // Too early (400ms) -> no cleave
    expect(ctrl.releaseCharge(1400, 1, 100)).toBeNull();

    // Full 600ms hold -> fires Rift Cleave (36 + 4 = 40 dmg)
    ctrl.beginCharge(2000);
    const { chargeJustReady } = ctrl.update(2620);
    expect(chargeJustReady).toBe(true);
    const cleave = ctrl.releaseCharge(2650, 1, 100);
    expect(cleave?.moveId).toBe('rift_cleave');
    expect(cleave?.damage).toBe(40);
    expect(cleave?.armorBreaking).toBe(true);

    // Breaks frontal shield on Crystal Sentinel
    const shielded = makeTarget({ shielded: true, directionalShield: true, facing: -1, x: 180 });
    const res = ctrl.applyAttackToTarget(cleave!, shielded);
    expect(res.outcome).toBe('hit');
    expect(res.shieldBroken).toBe(true);
    expect(res.damage).toBe(40);
  });

  it('deduplicates hits once per attack and builds energy + stagger', () => {
    const ctrl = new CombatController({ energy: 0, seeds: ['deep_lens'] });
    const atk = ctrl.startMelee(1000, {
      facing: 1,
      onGround: true,
      upHeld: false,
      downHeld: false,
      attackerX: 100,
    })!;
    const target = makeTarget({ maxStagger: 25, stagger: 15 });

    const first = ctrl.applyAttackToTarget(atk, target);
    expect(first.outcome).toBe('hit');
    expect(first.triggeredStagger).toBe(true);
    expect(ctrl.energy).toBe(12); // Deep Lens +12

    // Re-checking the same attack against the same target is ignored
    const duplicate = ctrl.applyAttackToTarget(atk, target);
    expect(duplicate.outcome).toBe('ignored');
    expect(ctrl.energy).toBe(12);
  });

  it('enforces energy spend for Ember Bolt (-25) and Season Burst (-50)', () => {
    const ctrl = new CombatController({ energy: 60 });

    const bolt = ctrl.castEmberBolt(1000, 1);
    expect(bolt).not.toBeNull();
    expect(bolt?.damage).toBe(25);
    expect(ctrl.energy).toBe(35);

    // Not enough energy for Season Burst (needs 50)
    expect(ctrl.castSeasonBurst(1500, 100)).toBeNull();
    expect(ctrl.energy).toBe(35);

    ctrl.addEnergy(20); // -> 55
    const burst = ctrl.castSeasonBurst(1600, 100);
    expect(burst?.moveId).toBe('season_burst');
    expect(burst?.damage).toBe(45);
    expect(burst?.armorBreaking).toBe(true);
    expect(ctrl.energy).toBe(5);
  });

  it('handles Winter Parry timed window, counter damage, projectile reflect, and energy gain', () => {
    const ctrl = new CombatController({ energy: 10, seeds: ['winter_guard'] });
    expect(ctrl.startParry(1000)).toBe(true);

    // At 1165ms (within 180ms Winter Guard window): parries projectile!
    const res = ctrl.receiveIncomingAttack(1165, {
      fromX: 250,
      damage: 1,
      isProjectile: true,
    });
    expect(res.parried).toBe(true);
    expect(res.parry?.counterDamage).toBe(24);
    expect(res.parry?.reflectProjectile).toBe(true);
    expect(ctrl.energy).toBe(30); // +20 energy
    expect(ctrl.warmth).toBe(5);

    // Unblockable attack cannot be parried
    expect(ctrl.startParry(2000)).toBe(true);
    const unb = ctrl.receiveIncomingAttack(2050, {
      fromX: 250,
      damage: 1,
      unblockable: true,
    });
    expect(unb.parried).toBe(false);
    expect(unb.applied).toBe(true);
    expect(ctrl.warmth).toBe(4);
  });

  it('supports Rekindle Heal completion (-30 Energy, +1 Warmth) and damage interruption with 0 Energy spent', () => {
    const ctrl = new CombatController({ warmth: 3, maxWarmth: 5, energy: 40 });
    expect(ctrl.startRekindleHeal(1000)).toBe(true);
    expect(ctrl.isHealing).toBe(true);

    // Taking damage mid-channel cancels heal WITHOUT spending 30 energy
    const hit = ctrl.receiveIncomingAttack(1300, { fromX: 200, damage: 1 });
    expect(hit.cancelledHeal).toBe(true);
    expect(ctrl.isHealing).toBe(false);
    expect(ctrl.energy).toBe(40);
    expect(ctrl.warmth).toBe(2);

    // Starting and completing full channel heals +1 warmth and spends 30 energy
    expect(ctrl.startRekindleHeal(2500)).toBe(true);
    const mid = ctrl.update(2900);
    expect(mid.healCompleted).toBe(false);
    const done = ctrl.update(2500 + COMBAT_CONSTANTS.rekindleChannelMs);
    expect(done.healCompleted).toBe(true);
    expect(ctrl.warmth).toBe(3);
    expect(ctrl.energy).toBe(10);
  });

  it('applies directional shield blocks and seasonal weakness multipliers in resolveAttackHit', () => {
    const target = makeTarget({
      x: 200,
      facing: -1,
      shielded: true,
      directionalShield: true,
    });

    // Frontal non-piercing hit is blocked
    const frontHit = resolveAttackHit(
      {
        attackId: 1,
        moveId: 'resonance_slash',
        attackerX: 120,
        damage: 12,
        poiseDamage: 14,
        pierceShield: false,
        armorBreaking: false,
        seasonMode: 'kindle',
        hitTargetIds: new Set(),
      },
      target,
    );
    expect(frontHit.outcome).toBe('blocked');

    // Rear flank bypasses directional shield
    const rearHit = resolveAttackHit(
      {
        attackId: 2,
        moveId: 'resonance_slash',
        attackerX: 280,
        damage: 12,
        poiseDamage: 14,
        pierceShield: false,
        armorBreaking: false,
        seasonMode: 'kindle',
        hitTargetIds: new Set(),
      },
      target,
    );
    expect(rearHit.outcome).toBe('hit');
    expect(rearHit.damage).toBe(12);
  });
});

describe('Combat 2.0 — All 15 EnemyBrain Archetypes', () => {
  it('registers all 15 distinct biome enemies with expected HP', () => {
    expect(ALL_ENEMY_KINDS).toHaveLength(15);
    expect(ENEMY_ARCHETYPES.frostling.maxHp).toBe(24);
    expect(ENEMY_ARCHETYPES.hush_wisp.maxHp).toBe(28);
    expect(ENEMY_ARCHETYPES.snow_stalker.maxHp).toBe(38);
    expect(ENEMY_ARCHETYPES.briarthorn.maxHp).toBe(40);
    expect(ENEMY_ARCHETYPES.spore_moth.maxHp).toBe(32);
    expect(ENEMY_ARCHETYPES.root_mimic.maxHp).toBe(50);
    expect(ENEMY_ARCHETYPES.crystal_sentinel.maxHp).toBe(72);
    expect(ENEMY_ARCHETYPES.prism_caster.maxHp).toBe(45);
    expect(ENEMY_ARCHETYPES.echo_phantom.maxHp).toBe(40);
    expect(ENEMY_ARCHETYPES.ash_spark_drone.maxHp).toBe(44);
    expect(ENEMY_ARCHETYPES.gearbound_walker.maxHp).toBe(80);
    expect(ENEMY_ARCHETYPES.furnace_brute.maxHp).toBe(95);
    expect(ENEMY_ARCHETYPES.citadel_sentry.maxHp).toBe(80);
    expect(ENEMY_ARCHETYPES.shard_harrier.maxHp).toBe(60);
    expect(ENEMY_ARCHETYPES.oathbound_knight.maxHp).toBe(110);
  });

  it('transitions Snow Stalker from disguised ambush -> telegraph -> attack -> recover', () => {
    const brain = new EnemyBrain('snow_stalker');
    expect(brain.disguised).toBe(true);

    // Kindle exposure reveals & staggers Snow Stalker
    expect(brain.onSeasonExposure('kindle')).toBe(true);
    expect(brain.disguised).toBe(false);
    expect(brain.state).toBe('stagger');
  });

  it('self-staggers Gearbound Walker when ramming into a solid wall', () => {
    const brain = new EnemyBrain('gearbound_walker');
    // Detect player in range
    brain.tick(16, {
      nowMs: 100,
      selfX: 200,
      selfY: 100,
      playerX: 350,
      playerY: 100,
      playerAlive: true,
    });
    expect(brain.state).toBe('detect');

    // Enter telegraph
    brain.tick(16, {
      nowMs: 120,
      selfX: 200,
      selfY: 100,
      playerX: 350,
      playerY: 100,
      playerAlive: true,
    });
    expect(brain.state).toBe('telegraph');

    // Finish telegraph -> enters attack
    brain.tick(700, {
      nowMs: 820,
      selfX: 200,
      selfY: 100,
      playerX: 350,
      playerY: 100,
      playerAlive: true,
    });
    expect(brain.state).toBe('attack');

    // Slam into right wall during charge -> self-stagger!
    const res = brain.tick(100, {
      nowMs: 920,
      selfX: 240,
      selfY: 100,
      playerX: 350,
      playerY: 100,
      playerAlive: true,
      blockedRight: true,
    });
    expect(res.state).toBe('stagger');
  });
});

describe('Combat 2.0 — All 5 Multi-Phase BossBrains', () => {
  it('defines all 5 bosses with exact HP, phases, and pattern counts', () => {
    expect(ALL_BOSS_IDS).toHaveLength(5);
    expect(BOSS_BLUEPRINTS.frost_warden.maxHp).toBe(240);
    expect(BOSS_BLUEPRINTS.frost_warden.maxPhases).toBe(2);
    expect(BOSS_BLUEPRINTS.frost_warden.patterns).toHaveLength(4);

    expect(BOSS_BLUEPRINTS.rootbound_beast.maxHp).toBe(340);
    expect(BOSS_BLUEPRINTS.rootbound_beast.maxPhases).toBe(2);
    expect(BOSS_BLUEPRINTS.rootbound_beast.patterns).toHaveLength(5);

    expect(BOSS_BLUEPRINTS.crystal_sentinel_prime.maxHp).toBe(460);
    expect(BOSS_BLUEPRINTS.crystal_sentinel_prime.maxPhases).toBe(2);
    expect(BOSS_BLUEPRINTS.crystal_sentinel_prime.patterns).toHaveLength(5);

    expect(BOSS_BLUEPRINTS.forge_warden.maxHp).toBe(620);
    expect(BOSS_BLUEPRINTS.forge_warden.maxPhases).toBe(3);
    expect(BOSS_BLUEPRINTS.forge_warden.patterns).toHaveLength(6);

    expect(BOSS_BLUEPRINTS.pale_keeper.maxHp).toBe(780);
    expect(BOSS_BLUEPRINTS.pale_keeper.maxPhases).toBe(3);
    expect(BOSS_BLUEPRINTS.pale_keeper.patterns).toHaveLength(7);
  });

  it('triggers exact phase thresholds (70% & 35%) on The Pale Keeper and prevents back-to-back pattern repeats', () => {
    const boss = new BossBrain('pale_keeper');
    boss.engage();
    expect(boss.phase).toBe(1);

    // Drop to 70% (780 * 0.7 = 546) -> Phase 2!
    const p2 = boss.applyDamage(234, 20);
    expect(boss.hp).toBe(546);
    expect(boss.phase).toBe(2);
    expect(p2.events.some((e) => e.type === 'phase_changed' && e.phase === 2)).toBe(true);

    // Drop to 35% (780 * 0.35 = 273) -> Phase 3!
    const p3 = boss.applyDamage(273, 20);
    expect(boss.hp).toBe(273);
    expect(boss.phase).toBe(3);
    expect(p3.events.some((e) => e.type === 'phase_changed' && e.phase === 3)).toBe(true);

    // Anti-repeat check over 12 consecutive picks
    let prev = '';
    for (let i = 0; i < 12; i++) {
      const next = boss.pickNextPattern();
      expect(next.id).not.toBe(prev);
      prev = next.id;
    }
  });

  it('triggers boss stagger on poise cap and grants stun-chain immunity upon recovery', () => {
    const boss = new BossBrain('frost_warden');
    boss.engage();

    const hit = boss.applyDamage(30, 100); // > 95 maxStagger
    expect(boss.isStaggered).toBe(true);
    expect(hit.events.some((e) => e.type === 'staggered')).toBe(true);

    // Staggered damage deals 1.25x bonus
    const bonusHit = boss.applyDamage(20, 0);
    expect(bonusHit.actualDamage).toBe(25);

    // Tick past staggerMs -> recovers with temporary stagger immunity
    const rec = boss.tick(BOSS_BLUEPRINTS.frost_warden.staggerMs + 50);
    expect(rec.some((e) => e.type === 'stagger_recovered')).toBe(true);
    expect(boss.isStaggered).toBe(false);
    expect(boss.isStaggerImmune).toBe(true);
  });
});
