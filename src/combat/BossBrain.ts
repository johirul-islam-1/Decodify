/**
 * Combat 2.0 — Pure Multi-Phase Boss AI Engine for ALL 5 Elarune Bosses.
 *
 * Framework-free deterministic boss state machine with:
 *  - Percentage-based phase thresholds (2-phase & 3-phase)
 *  - Fair telegraph -> active -> recovery punish loops
 *  - Anti-repeat pattern selection
 *  - Poise / Stagger system with stun-chain protection
 *  - Ember Crowns & unique Key / Ability rewards
 */

import type { AbilityId, BossId, KeyItemId } from '@/types';

export type BossPhaseState =
  | 'dormant'
  | 'idle'
  | 'telegraph'
  | 'attack'
  | 'recover'
  | 'stagger'
  | 'phase_transition'
  | 'defeated';

export type BossPatternId =
  // Frost Warden (4)
  | 'frost_lunge'
  | 'twin_ice_wave'
  | 'overhead_icicles'
  | 'frost_slam_combo'
  // Rootbound Beast (5)
  | 'vine_sweep'
  | 'root_spike_eruption'
  | 'leap_slam'
  | 'spore_burst'
  | 'thorny_charge'
  // Crystal Sentinel Prime (5)
  | 'prism_beam_volley'
  | 'reflective_shield_stance'
  | 'radial_shard_scatter'
  | 'mirror_dash'
  | 'shatter_nova'
  // Forge Warden (6)
  | 'molten_hammer_slam'
  | 'sweeping_flame_arc'
  | 'piston_quake'
  | 'cinder_barrage'
  | 'overheat_charge'
  | 'crucible_ring'
  // Pale Keeper (7)
  | 'frost_lance'
  | 'ice_wave'
  | 'teleport_lunge'
  | 'falling_shards'
  | 'frost_ring'
  | 'memory_echoes'
  | 'eternal_winter';

export interface BossPatternDef {
  id: BossPatternId;
  name: string;
  minPhase: 1 | 2 | 3;
  telegraphMs: number;
  activeMs: number;
  recoverMs: number;
  damage: 1 | 2;
  parryable?: boolean;
  grantsShield?: boolean;
}

export interface BossBlueprint {
  id: BossId;
  name: string;
  title: string;
  maxHp: number;
  maxStagger: number;
  staggerMs: number;
  /** HP ratio thresholds triggering phase 2 (and phase 3 for 3-phase bosses). */
  phaseThresholds: readonly number[];
  maxPhases: 2 | 3;
  crownsReward: number;
  points: number;
  rewardKey: KeyItemId;
  rewardAbility?: AbilityId;
  extraAbility?: AbilityId;
  defeatLine: string;
  phaseLines: Partial<Record<2 | 3, string>>;
  tintAttack: number;
  patterns: readonly BossPatternDef[];
}

export const BOSS_BLUEPRINTS: Record<BossId, BossBlueprint> = {
  frost_warden: {
    id: 'frost_warden',
    name: 'The Frost Warden',
    title: 'Frozen Oathkeeper of Frostfall',
    maxHp: 240,
    maxStagger: 95,
    staggerMs: 2100,
    phaseThresholds: [0.6],
    maxPhases: 2,
    crownsReward: 90,
    points: 800,
    rewardKey: 'frost_sigil',
    rewardAbility: 'dashCore',
    defeatLine: 'Warmth... still endures beyond the gate.',
    phaseLines: {
      2: 'The Frost Warden braces his oath — frost surges across the stone!',
    },
    tintAttack: 0x73d2ff,
    patterns: [
      { id: 'frost_lunge', name: 'Frost Lunge', minPhase: 1, telegraphMs: 520, activeMs: 420, recoverMs: 650, damage: 1, parryable: true },
      { id: 'twin_ice_wave', name: 'Twin Ice Wave', minPhase: 1, telegraphMs: 620, activeMs: 360, recoverMs: 740, damage: 1 },
      { id: 'overhead_icicles', name: 'Overhead Icicles', minPhase: 1, telegraphMs: 680, activeMs: 520, recoverMs: 720, damage: 1 },
      { id: 'frost_slam_combo', name: 'Frost Slam Combo', minPhase: 2, telegraphMs: 540, activeMs: 780, recoverMs: 850, damage: 2, parryable: true },
    ],
  },

  rootbound_beast: {
    id: 'rootbound_beast',
    name: 'Rootbound Beast',
    title: 'Awakened Heart of Whisperwood',
    maxHp: 340,
    maxStagger: 115,
    staggerMs: 2100,
    phaseThresholds: [0.5],
    maxPhases: 2,
    crownsReward: 110,
    points: 1000,
    rewardKey: 'root_sigil',
    rewardAbility: 'wallJump',
    defeatLine: 'Beneath the snow, the roots still wait for truth.',
    phaseLines: {
      2: 'Ancient thorns erupt — the Rootbound Beast enters frenzy!',
    },
    tintAttack: 0x6ef0b4,
    patterns: [
      { id: 'vine_sweep', name: 'Vine Sweep', minPhase: 1, telegraphMs: 480, activeMs: 380, recoverMs: 620, damage: 1, parryable: true },
      { id: 'root_spike_eruption', name: 'Root Spike Eruption', minPhase: 1, telegraphMs: 700, activeMs: 420, recoverMs: 760, damage: 1 },
      { id: 'leap_slam', name: 'Leap Slam', minPhase: 1, telegraphMs: 560, activeMs: 580, recoverMs: 820, damage: 1, parryable: true },
      { id: 'spore_burst', name: 'Spore Burst', minPhase: 1, telegraphMs: 580, activeMs: 400, recoverMs: 740, damage: 1 },
      { id: 'thorny_charge', name: 'Thorny Charge', minPhase: 2, telegraphMs: 540, activeMs: 640, recoverMs: 880, damage: 2, parryable: true },
    ],
  },

  crystal_sentinel_prime: {
    id: 'crystal_sentinel_prime',
    name: 'Crystal Sentinel Prime',
    title: 'Memory Gatekeeper of the Depths',
    maxHp: 460,
    maxStagger: 130,
    staggerMs: 2200,
    phaseThresholds: [0.55],
    maxPhases: 2,
    crownsReward: 130,
    points: 1250,
    rewardKey: 'crystal_memory_shard',
    rewardAbility: 'doubleJump',
    extraAbility: 'echoSight',
    defeatLine: 'The fracture came before the frost. Remember.',
    phaseLines: {
      2: 'Prismatic resonance spikes — mirrors fracture across the vault!',
    },
    tintAttack: 0xb78cff,
    patterns: [
      { id: 'prism_beam_volley', name: 'Prism Beam Volley', minPhase: 1, telegraphMs: 560, activeMs: 620, recoverMs: 700, damage: 1 },
      { id: 'reflective_shield_stance', name: 'Reflective Shield Stance', minPhase: 1, telegraphMs: 360, activeMs: 1150, recoverMs: 550, damage: 1, grantsShield: true },
      { id: 'radial_shard_scatter', name: 'Radial Shard Scatter', minPhase: 1, telegraphMs: 600, activeMs: 420, recoverMs: 740, damage: 1 },
      { id: 'mirror_dash', name: 'Mirror Dash', minPhase: 1, telegraphMs: 480, activeMs: 460, recoverMs: 720, damage: 1, parryable: true },
      { id: 'shatter_nova', name: 'Shatter Nova', minPhase: 2, telegraphMs: 700, activeMs: 540, recoverMs: 920, damage: 2 },
    ],
  },

  forge_warden: {
    id: 'forge_warden',
    name: 'Forge Warden',
    title: 'Relic Automaton of the Ember Forge',
    maxHp: 620,
    maxStagger: 150,
    staggerMs: 2300,
    phaseThresholds: [0.7, 0.35],
    maxPhases: 3,
    crownsReward: 150,
    points: 1550,
    rewardKey: 'forge_key',
    rewardAbility: 'seasonBurst',
    defeatLine: 'Reignite in sequence... never all at once.',
    phaseLines: {
      2: 'Furnace pressure rising — Forge Warden enters Overheat Phase!',
      3: 'CRITICAL CORE — Crucible Ring unleashed! Use Preserve or dodge cleanly!',
    },
    tintAttack: 0xff8c42,
    patterns: [
      { id: 'molten_hammer_slam', name: 'Molten Hammer Slam', minPhase: 1, telegraphMs: 620, activeMs: 420, recoverMs: 740, damage: 1 },
      { id: 'sweeping_flame_arc', name: 'Sweeping Flame Arc', minPhase: 1, telegraphMs: 520, activeMs: 460, recoverMs: 680, damage: 1, parryable: true },
      { id: 'piston_quake', name: 'Piston Quake', minPhase: 1, telegraphMs: 720, activeMs: 520, recoverMs: 820, damage: 1 },
      { id: 'cinder_barrage', name: 'Cinder Barrage', minPhase: 1, telegraphMs: 580, activeMs: 500, recoverMs: 720, damage: 1 },
      { id: 'overheat_charge', name: 'Overheat Charge', minPhase: 2, telegraphMs: 560, activeMs: 660, recoverMs: 880, damage: 2, parryable: true },
      { id: 'crucible_ring', name: 'Crucible Ring', minPhase: 3, telegraphMs: 740, activeMs: 580, recoverMs: 960, damage: 2 },
    ],
  },

  pale_keeper: {
    id: 'pale_keeper',
    name: 'The Pale Keeper',
    title: 'Last Winter Guardian of Elarune',
    maxHp: 780,
    maxStagger: 170,
    staggerMs: 2400,
    phaseThresholds: [0.7, 0.35],
    maxPhases: 3,
    crownsReward: 200,
    points: 2500,
    rewardKey: 'keeper_oath',
    defeatLine: 'Winter was the lock... The Engine was the door. Hold only a measured flame.',
    phaseLines: {
      2: 'The Pale Keeper: "Flame without wisdom will awaken what frost still binds."',
      3: 'The Pale Keeper: "Then endure Eternal Winter — seek the ember sanctuaries!"',
    },
    tintAttack: 0xcfe7ff,
    patterns: [
      { id: 'frost_lance', name: 'Frost Lance', minPhase: 1, telegraphMs: 460, activeMs: 380, recoverMs: 580, damage: 1, parryable: true },
      { id: 'ice_wave', name: 'Ice Wave', minPhase: 1, telegraphMs: 540, activeMs: 400, recoverMs: 640, damage: 1 },
      { id: 'teleport_lunge', name: 'Teleport Lunge', minPhase: 1, telegraphMs: 520, activeMs: 440, recoverMs: 680, damage: 1, parryable: true },
      { id: 'falling_shards', name: 'Falling Shards', minPhase: 1, telegraphMs: 680, activeMs: 560, recoverMs: 700, damage: 1 },
      { id: 'frost_ring', name: 'Frost Ring', minPhase: 1, telegraphMs: 560, activeMs: 420, recoverMs: 680, damage: 1 },
      { id: 'memory_echoes', name: 'Memory Echoes', minPhase: 2, telegraphMs: 620, activeMs: 760, recoverMs: 820, damage: 2 },
      { id: 'eternal_winter', name: 'Eternal Winter', minPhase: 3, telegraphMs: 900, activeMs: 1400, recoverMs: 1050, damage: 2 },
    ],
  },
};

export const ALL_BOSS_IDS: readonly BossId[] = Object.keys(BOSS_BLUEPRINTS) as BossId[];

export interface BossEvent {
  type:
    | 'engaged'
    | 'phase_changed'
    | 'pattern_telegraph'
    | 'pattern_execute'
    | 'pattern_recover'
    | 'staggered'
    | 'stagger_recovered'
    | 'defeated';
  phase: number;
  pattern?: BossPatternDef;
  line?: string;
}

/**
 * Pure deterministic Boss AI brain.
 */
export class BossBrain {
  readonly blueprint: BossBlueprint;
  hp: number;
  maxHp: number;
  stagger = 0;
  maxStagger: number;
  phase = 1;
  state: BossPhaseState = 'dormant';
  shielded = false;
  currentPattern: BossPatternDef | null = null;

  private stateTimerMs = 0;
  private staggerImmunityMs = 0;
  private lastPatternId: BossPatternId | null = null;
  private selectorCursor = 0;

  constructor(bossId: BossId, seedOffset = 0) {
    this.blueprint = BOSS_BLUEPRINTS[bossId];
    this.hp = this.blueprint.maxHp;
    this.maxHp = this.blueprint.maxHp;
    this.maxStagger = this.blueprint.maxStagger;
    this.selectorCursor = Math.abs(seedOffset);
  }

  get hpRatio(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  get isStaggered(): boolean {
    return this.state === 'stagger';
  }

  get isStaggerImmune(): boolean {
    return this.staggerImmunityMs > 0;
  }

  engage(): BossEvent[] {
    if (this.state !== 'dormant') return [];
    this.state = 'idle';
    this.stateTimerMs = 650;
    return [{ type: 'engaged', phase: this.phase }];
  }

  /** Compute what phase the boss should be in for a given HP value. */
  computePhaseForHp(hp: number): number {
    const ratio = this.maxHp > 0 ? hp / this.maxHp : 0;
    let phase = 1;
    for (const threshold of this.blueprint.phaseThresholds) {
      if (ratio <= threshold) phase += 1;
    }
    return Math.min(this.blueprint.maxPhases, phase);
  }

  /**
   * Apply damage & poise to the boss; returns phase change, stagger, or defeat events.
   */
  applyDamage(
    damage: number,
    poiseDamage = 0,
    armorBreaking = false,
  ): { events: BossEvent[]; actualDamage: number; shieldBroken: boolean; defeated: boolean } {
    const events: BossEvent[] = [];
    if (this.state === 'defeated') {
      return { events, actualDamage: 0, shieldBroken: false, defeated: true };
    }

    const shieldBroken = this.shielded && armorBreaking;
    if (shieldBroken) {
      this.shielded = false;
    }

    const mult = this.state === 'stagger' ? 1.25 : 1;
    const actualDamage = Math.max(1, Math.round(damage * mult));
    this.hp = Math.max(0, this.hp - actualDamage);

    if (this.hp <= 0) {
      this.state = 'defeated';
      this.shielded = false;
      this.currentPattern = null;
      events.push({ type: 'defeated', phase: this.phase, line: this.blueprint.defeatLine });
      return { events, actualDamage, shieldBroken, defeated: true };
    }

    // Check phase threshold crossings
    const targetPhase = this.computePhaseForHp(this.hp);
    if (targetPhase > this.phase) {
      this.phase = targetPhase;
      this.shielded = false;
      this.currentPattern = null;
      this.state = 'phase_transition';
      this.stateTimerMs = 950;
      const line = this.blueprint.phaseLines[this.phase as 2 | 3];
      events.push({ type: 'phase_changed', phase: this.phase, line });
      return { events, actualDamage, shieldBroken, defeated: false };
    }

    // Poise / stagger buildup with stun-chain protection
    if (this.state !== 'stagger' && this.staggerImmunityMs <= 0 && poiseDamage > 0) {
      this.stagger += poiseDamage + (shieldBroken ? 35 : 0);
      if (this.stagger >= this.maxStagger) {
        this.stagger = this.maxStagger;
        this.shielded = false;
        this.currentPattern = null;
        this.state = 'stagger';
        this.stateTimerMs = this.blueprint.staggerMs;
        events.push({ type: 'staggered', phase: this.phase });
      }
    }

    return { events, actualDamage, shieldBroken, defeated: false };
  }

  /** Advance boss timers and emit state transitions for the Phaser entity to execute. */
  tick(deltaMs: number): BossEvent[] {
    const events: BossEvent[] = [];
    if (this.state === 'dormant' || this.state === 'defeated') return events;

    if (this.staggerImmunityMs > 0) {
      this.staggerImmunityMs = Math.max(0, this.staggerImmunityMs - deltaMs);
    }

    // Slow poise decay during neutral/idle if not staggered
    if (this.state === 'idle' && this.stagger > 0) {
      this.stagger = Math.max(0, this.stagger - deltaMs * 0.004);
    }

    this.stateTimerMs -= deltaMs;
    if (this.stateTimerMs > 0) return events;

    switch (this.state) {
      case 'phase_transition':
        this.state = 'idle';
        this.stateTimerMs = 420;
        break;

      case 'stagger':
        this.stagger = 0;
        this.staggerImmunityMs = 3200; // Prevents infinite stun chaining
        this.state = 'idle';
        this.stateTimerMs = 380;
        events.push({ type: 'stagger_recovered', phase: this.phase });
        break;

      case 'idle': {
        const next = this.pickNextPattern();
        this.currentPattern = next;
        this.lastPatternId = next.id;
        this.state = 'telegraph';
        // Slight tempo acceleration in higher phases while staying fair
        const tempo = this.phase === 3 ? 0.84 : this.phase === 2 ? 0.92 : 1.0;
        this.stateTimerMs = Math.max(320, Math.round(next.telegraphMs * tempo));
        events.push({ type: 'pattern_telegraph', phase: this.phase, pattern: next });
        break;
      }

      case 'telegraph':
        if (this.currentPattern) {
          this.state = 'attack';
          this.stateTimerMs = this.currentPattern.activeMs;
          this.shielded = Boolean(this.currentPattern.grantsShield);
          events.push({
            type: 'pattern_execute',
            phase: this.phase,
            pattern: this.currentPattern,
          });
        } else {
          this.state = 'idle';
          this.stateTimerMs = 300;
        }
        break;

      case 'attack':
        this.shielded = false;
        this.state = 'recover';
        this.stateTimerMs = this.currentPattern
          ? Math.max(420, Math.round(this.currentPattern.recoverMs * (this.phase === 3 ? 0.86 : 1)))
          : 600;
        events.push({
          type: 'pattern_recover',
          phase: this.phase,
          pattern: this.currentPattern ?? undefined,
        });
        break;

      case 'recover':
        this.currentPattern = null;
        this.state = 'idle';
        this.stateTimerMs = this.phase === 3 ? 260 : this.phase === 2 ? 340 : 440;
        break;
    }

    return events;
  }

  /** Deterministically pick next eligible pattern without repeating the previous pattern back-to-back. */
  pickNextPattern(): BossPatternDef {
    const eligible = this.blueprint.patterns.filter((p) => p.minPhase <= this.phase);
    const nonRepeating = eligible.filter((p) => p.id !== this.lastPatternId);
    const pool = nonRepeating.length > 0 ? nonRepeating : eligible;

    // On entering a new phase, prioritize showcasing a newly unlocked signature pattern first!
    const newlyUnlocked = pool.filter((p) => p.minPhase === this.phase);
    if (newlyUnlocked.length > 0 && this.selectorCursor % 3 === 0) {
      const chosen = newlyUnlocked[this.selectorCursor % newlyUnlocked.length];
      this.selectorCursor += 1;
      return chosen;
    }

    const chosen = pool[this.selectorCursor % pool.length];
    this.selectorCursor += 1;
    return chosen;
  }
}
