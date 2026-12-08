/**
 * Combat 2.0 — Pure AI State Machine & Archetype Catalog for ALL 15 Elarune Enemies.
 *
 * Common FSM: idle -> patrol -> detect -> telegraph -> attack -> recover -> hurt / stagger -> dead.
 * Distinct behavior parameters, attack intents, seasonal vulnerabilities, and visual styling
 * for every enemy across Frostfall, Whisperwood, Crystal Depths, Ember Forge, and Sky Citadel.
 */

import type { BiomeThemeName, EnemyKind, SeasonMode } from '@/types';

export type EnemyState =
  | 'idle'
  | 'patrol'
  | 'detect'
  | 'telegraph'
  | 'attack'
  | 'recover'
  | 'hurt'
  | 'stagger'
  | 'dead';

export type EnemySpriteBase =
  | 'frostling'
  | 'wisp'
  | 'briarthorn'
  | 'sentinel'
  | 'drone'
  | 'gearbound';

export interface EnemyArchetypeDef {
  kind: EnemyKind;
  name: string;
  biome: BiomeThemeName;
  maxHp: number;
  maxStagger: number;
  contactDamage: number;
  attackDamage: number;
  crownsDrop: number;
  points: number;
  detectRange: number;
  attackRange: number;
  moveSpeed: number;
  flying: boolean;
  canStomp: boolean;
  armored?: boolean;
  directionalShield?: boolean;
  startsDisguised?: boolean;
  weakToSeason?: SeasonMode;
  telegraphMs: number;
  attackMs: number;
  recoverMs: number;
  staggerMs: number;
  visual: {
    baseSprite: EnemySpriteBase;
    tint: number;
    scale: number;
    accentColor: number;
  };
}

/** Complete catalog of all 15 standard enemy archetypes. */
export const ENEMY_ARCHETYPES: Record<EnemyKind, EnemyArchetypeDef> = {
  // ---- Frostfall Kingdom (3) ----
  frostling: {
    kind: 'frostling',
    name: 'Frostling',
    biome: 'frostfall',
    maxHp: 24,
    maxStagger: 30,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 5,
    points: 120,
    detectRange: 250,
    attackRange: 135,
    moveSpeed: 82,
    flying: false,
    canStomp: true,
    telegraphMs: 420,
    attackMs: 320,
    recoverMs: 560,
    staggerMs: 1100,
    visual: { baseSprite: 'frostling', tint: 0xffffff, scale: 1.0, accentColor: 0x8ceeff },
  },
  hush_wisp: {
    kind: 'hush_wisp',
    name: 'Hush Wisp',
    biome: 'frostfall',
    maxHp: 28,
    maxStagger: 28,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 6,
    points: 150,
    detectRange: 340,
    attackRange: 300,
    moveSpeed: 64,
    flying: true,
    canStomp: true,
    telegraphMs: 520,
    attackMs: 240,
    recoverMs: 1100,
    staggerMs: 1000,
    visual: { baseSprite: 'wisp', tint: 0xffffff, scale: 1.0, accentColor: 0x7be6ff },
  },
  snow_stalker: {
    kind: 'snow_stalker',
    name: 'Snow Stalker',
    biome: 'frostfall',
    maxHp: 38,
    maxStagger: 42,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 9,
    points: 185,
    detectRange: 190,
    attackRange: 155,
    moveSpeed: 108,
    flying: false,
    canStomp: true,
    startsDisguised: true,
    weakToSeason: 'kindle',
    telegraphMs: 360,
    attackMs: 360,
    recoverMs: 680,
    staggerMs: 1250,
    visual: { baseSprite: 'frostling', tint: 0xc2f0ff, scale: 1.16, accentColor: 0xd9f7ff },
  },

  // ---- Whisperwood (3) ----
  briarthorn: {
    kind: 'briarthorn',
    name: 'Briarthorn Crawler',
    biome: 'whisperwood',
    maxHp: 40,
    maxStagger: 42,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 8,
    points: 165,
    detectRange: 260,
    attackRange: 145,
    moveSpeed: 74,
    flying: false,
    canStomp: true,
    telegraphMs: 460,
    attackMs: 300,
    recoverMs: 640,
    staggerMs: 1100,
    visual: { baseSprite: 'briarthorn', tint: 0xffffff, scale: 1.0, accentColor: 0x6ef0b4 },
  },
  spore_moth: {
    kind: 'spore_moth',
    name: 'Spore Moth',
    biome: 'whisperwood',
    maxHp: 32,
    maxStagger: 32,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 8,
    points: 175,
    detectRange: 320,
    attackRange: 230,
    moveSpeed: 96,
    flying: true,
    canStomp: true,
    telegraphMs: 480,
    attackMs: 420,
    recoverMs: 920,
    staggerMs: 1050,
    visual: { baseSprite: 'wisp', tint: 0x8ef5a8, scale: 1.08, accentColor: 0xa4ff78 },
  },
  root_mimic: {
    kind: 'root_mimic',
    name: 'Root Mimic',
    biome: 'whisperwood',
    maxHp: 50,
    maxStagger: 50,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 12,
    points: 215,
    detectRange: 170,
    attackRange: 140,
    moveSpeed: 86,
    flying: false,
    canStomp: false,
    startsDisguised: true,
    weakToSeason: 'kindle',
    telegraphMs: 450,
    attackMs: 380,
    recoverMs: 760,
    staggerMs: 1300,
    visual: { baseSprite: 'briarthorn', tint: 0x7fd486, scale: 1.24, accentColor: 0x52d478 },
  },

  // ---- Crystal Depths (3) ----
  crystal_sentinel: {
    kind: 'crystal_sentinel',
    name: 'Crystal Sentinel',
    biome: 'crystal',
    maxHp: 72,
    maxStagger: 65,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 15,
    points: 250,
    detectRange: 270,
    attackRange: 110,
    moveSpeed: 54,
    flying: false,
    canStomp: false,
    directionalShield: true,
    telegraphMs: 560,
    attackMs: 320,
    recoverMs: 820,
    staggerMs: 1500,
    visual: { baseSprite: 'sentinel', tint: 0xffffff, scale: 1.08, accentColor: 0xb78cff },
  },
  prism_caster: {
    kind: 'prism_caster',
    name: 'Prism Caster',
    biome: 'crystal',
    maxHp: 45,
    maxStagger: 40,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 12,
    points: 220,
    detectRange: 380,
    attackRange: 340,
    moveSpeed: 58,
    flying: true,
    canStomp: true,
    telegraphMs: 700,
    attackMs: 280,
    recoverMs: 1150,
    staggerMs: 1150,
    visual: { baseSprite: 'wisp', tint: 0xc59bff, scale: 1.14, accentColor: 0xd9a8ff },
  },
  echo_phantom: {
    kind: 'echo_phantom',
    name: 'Echo Phantom',
    biome: 'crystal',
    maxHp: 40,
    maxStagger: 38,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 12,
    points: 230,
    detectRange: 300,
    attackRange: 185,
    moveSpeed: 118,
    flying: false,
    canStomp: true,
    telegraphMs: 440,
    attackMs: 300,
    recoverMs: 780,
    staggerMs: 1100,
    visual: { baseSprite: 'sentinel', tint: 0x8be6ff, scale: 0.96, accentColor: 0x73e8ff },
  },

  // ---- Ember Forge (3) ----
  ash_spark_drone: {
    kind: 'ash_spark_drone',
    name: 'Ash-Spark Drone',
    biome: 'forge',
    maxHp: 44,
    maxStagger: 40,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 11,
    points: 205,
    detectRange: 340,
    attackRange: 290,
    moveSpeed: 80,
    flying: true,
    canStomp: true,
    weakToSeason: 'preserve',
    telegraphMs: 560,
    attackMs: 280,
    recoverMs: 1050,
    staggerMs: 1200,
    visual: { baseSprite: 'drone', tint: 0xffffff, scale: 1.0, accentColor: 0xff8c3a },
  },
  gearbound_walker: {
    kind: 'gearbound_walker',
    name: 'Gearbound Walker',
    biome: 'forge',
    maxHp: 80,
    maxStagger: 70,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 16,
    points: 260,
    detectRange: 300,
    attackRange: 250,
    moveSpeed: 68,
    flying: false,
    canStomp: false,
    armored: true,
    telegraphMs: 620,
    attackMs: 780,
    recoverMs: 850,
    staggerMs: 1700,
    visual: { baseSprite: 'gearbound', tint: 0xffffff, scale: 1.08, accentColor: 0xffb347 },
  },
  furnace_brute: {
    kind: 'furnace_brute',
    name: 'Furnace Brute',
    biome: 'forge',
    maxHp: 95,
    maxStagger: 85,
    contactDamage: 1,
    attackDamage: 2,
    crownsDrop: 20,
    points: 310,
    detectRange: 270,
    attackRange: 145,
    moveSpeed: 50,
    flying: false,
    canStomp: false,
    armored: true,
    weakToSeason: 'preserve',
    telegraphMs: 740,
    attackMs: 360,
    recoverMs: 1020,
    staggerMs: 1650,
    visual: { baseSprite: 'gearbound', tint: 0xff6e3a, scale: 1.28, accentColor: 0xff5a1f },
  },

  // ---- Sky Citadel (3) ----
  citadel_sentry: {
    kind: 'citadel_sentry',
    name: 'Citadel Sentry',
    biome: 'citadel',
    maxHp: 80,
    maxStagger: 70,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 18,
    points: 280,
    detectRange: 290,
    attackRange: 120,
    moveSpeed: 76,
    flying: false,
    canStomp: false,
    directionalShield: true,
    telegraphMs: 460,
    attackMs: 520,
    recoverMs: 780,
    staggerMs: 1450,
    visual: { baseSprite: 'sentinel', tint: 0xd8ecff, scale: 1.14, accentColor: 0x9be8ff },
  },
  shard_harrier: {
    kind: 'shard_harrier',
    name: 'Shard Harrier',
    biome: 'citadel',
    maxHp: 60,
    maxStagger: 50,
    contactDamage: 1,
    attackDamage: 1,
    crownsDrop: 15,
    points: 255,
    detectRange: 360,
    attackRange: 280,
    moveSpeed: 120,
    flying: true,
    canStomp: true,
    telegraphMs: 500,
    attackMs: 460,
    recoverMs: 920,
    staggerMs: 1300,
    visual: { baseSprite: 'drone', tint: 0xa6e8ff, scale: 1.12, accentColor: 0xc2f2ff },
  },
  oathbound_knight: {
    kind: 'oathbound_knight',
    name: 'Oathbound Knight',
    biome: 'citadel',
    maxHp: 110,
    maxStagger: 95,
    contactDamage: 1,
    attackDamage: 2,
    crownsDrop: 24,
    points: 380,
    detectRange: 310,
    attackRange: 175,
    moveSpeed: 84,
    flying: false,
    canStomp: false,
    armored: true,
    directionalShield: true,
    telegraphMs: 540,
    attackMs: 440,
    recoverMs: 880,
    staggerMs: 1600,
    visual: { baseSprite: 'sentinel', tint: 0xffe29a, scale: 1.28, accentColor: 0xffe49e },
  },
};

export const ALL_ENEMY_KINDS: readonly EnemyKind[] = Object.keys(ENEMY_ARCHETYPES) as EnemyKind[];

export interface EnemyPerception {
  nowMs: number;
  selfX: number;
  selfY: number;
  playerX: number;
  playerY: number;
  playerAlive: boolean;
  playerSeasonMode?: SeasonMode;
  blockedLeft?: boolean;
  blockedRight?: boolean;
  ledgeAhead?: boolean;
  onGround?: boolean;
}

export type EnemyActionIntent =
  | { type: 'move'; vx: number; vy?: number }
  | { type: 'telegraph'; label: string; aimAngle?: number; targetX?: number; targetY?: number }
  | { type: 'lunge'; vx: number; vy?: number; parryable?: boolean }
  | { type: 'projectile'; vx: number; vy: number; tint: number; radius?: number; lifespanMs?: number }
  | { type: 'laser'; angle: number; speed: number; tint: number }
  | { type: 'shockwave'; speed: number; tint: number; dual?: boolean }
  | { type: 'afterimage_strike'; x: number; y: number; delayMs: number; facing: 1 | -1 }
  | { type: 'spore_cloud'; x: number; y: number }
  | { type: 'reveal' };

export interface EnemyTickResult {
  state: EnemyState;
  facing: 1 | -1;
  shielded: boolean;
  disguised: boolean;
  intents: EnemyActionIntent[];
}

/**
 * Deterministic behavior brain for one enemy instance.
 */
export class EnemyBrain {
  readonly def: EnemyArchetypeDef;
  state: EnemyState;
  facing: 1 | -1 = -1;
  shielded: boolean;
  disguised: boolean;

  private stateTimerMs = 0;
  private attackSubStep = 0;
  private attackFired = false;
  private aimX = 0;
  private aimY = 0;
  private patternCycle = 0;

  constructor(kind: EnemyKind) {
    this.def = ENEMY_ARCHETYPES[kind];
    this.disguised = Boolean(this.def.startsDisguised);
    this.shielded = Boolean(this.def.directionalShield);
    this.state = this.disguised ? 'idle' : 'patrol';
  }

  enterHurt(durationMs = 150): void {
    if (this.state === 'dead' || this.state === 'stagger') return;
    this.disguised = false;
    this.state = 'hurt';
    this.stateTimerMs = durationMs;
  }

  enterStagger(durationMs?: number): void {
    if (this.state === 'dead') return;
    this.disguised = false;
    this.shielded = false;
    this.state = 'stagger';
    this.stateTimerMs = durationMs ?? this.def.staggerMs;
  }

  breakShield(): void {
    this.shielded = false;
  }

  die(): void {
    this.state = 'dead';
    this.shielded = false;
    this.disguised = false;
  }

  /** Interrupts charging enemies (e.g. Ash-Spark Drone hit by Preserve) or exposes disguised foes (Kindle). */
  onSeasonExposure(mode: SeasonMode): boolean {
    if (this.state === 'dead') return false;
    if (this.disguised && mode === 'kindle') {
      this.disguised = false;
      this.enterStagger(900);
      return true;
    }
    if (
      this.def.weakToSeason === mode &&
      this.state === 'telegraph' &&
      (this.def.kind === 'ash_spark_drone' || this.def.kind === 'furnace_brute')
    ) {
      this.enterStagger(1000);
      return true;
    }
    return false;
  }

  tick(deltaMs: number, p: EnemyPerception): EnemyTickResult {
    const intents: EnemyActionIntent[] = [];
    if (this.state === 'dead') {
      return { state: 'dead', facing: this.facing, shielded: false, disguised: false, intents };
    }

    const dx = p.playerX - p.selfX;
    const dy = p.playerY - p.selfY;
    const dist = Math.hypot(dx, dy);
    const sameBand = Math.abs(dy) < (this.def.flying ? 260 : 88);
    const dirToPlayer: 1 | -1 = dx < 0 ? -1 : 1;

    // Hurt / Stagger timers
    if (this.state === 'hurt' || this.state === 'stagger') {
      this.stateTimerMs -= deltaMs;
      if (this.stateTimerMs <= 0) {
        this.state = p.playerAlive && dist < this.def.detectRange ? 'detect' : 'patrol';
        this.shielded = Boolean(this.def.directionalShield);
      }
      intents.push({ type: 'move', vx: 0 });
      return this.snapshot(intents);
    }

    // Disguised ambush enemies (Snow Stalker, Root Mimic)
    if (this.disguised) {
      const kindleReveal = p.playerSeasonMode === 'kindle' && dist < 165;
      if (p.playerAlive && (dist < this.def.attackRange || kindleReveal)) {
        this.disguised = false;
        this.facing = dirToPlayer;
        intents.push({ type: 'reveal' });
        this.startTelegraph(p.playerX, p.playerY, intents);
      } else {
        intents.push({ type: 'move', vx: 0 });
      }
      return this.snapshot(intents);
    }

    // Patrol & Idle
    if (this.state === 'idle' || this.state === 'patrol') {
      this.shielded = Boolean(this.def.directionalShield);
      if (p.blockedLeft) this.facing = 1;
      if (p.blockedRight) this.facing = -1;
      if (!this.def.flying && p.ledgeAhead) this.facing = this.facing === 1 ? -1 : 1;

      if (p.playerAlive && dist <= this.def.detectRange && sameBand) {
        this.state = 'detect';
        this.facing = dirToPlayer;
      } else {
        intents.push({
          type: 'move',
          vx: this.def.flying ? Math.cos(p.nowMs / 650) * this.def.moveSpeed * 0.65 : this.facing * this.def.moveSpeed,
          vy: this.def.flying ? Math.sin(p.nowMs / 440) * 32 : undefined,
        });
      }
      return this.snapshot(intents);
    }

    // Detect / Approach
    if (this.state === 'detect') {
      if (!p.playerAlive || dist > this.def.detectRange * 1.45) {
        this.state = 'patrol';
        return this.snapshot(intents);
      }
      this.facing = dirToPlayer;
      this.shielded = Boolean(this.def.directionalShield);

      if (dist <= this.def.attackRange && sameBand) {
        this.startTelegraph(p.playerX, p.playerY, intents);
        return this.snapshot(intents);
      }

      if (this.def.flying) {
        const nx = dx / Math.max(1, dist);
        const ny = (dy - 48) / Math.max(1, dist);
        intents.push({ type: 'move', vx: nx * this.def.moveSpeed, vy: ny * this.def.moveSpeed });
      } else {
        const stopAtLedge = p.ledgeAhead && this.facing === dirToPlayer;
        intents.push({
          type: 'move',
          vx: stopAtLedge ? 0 : this.facing * this.def.moveSpeed * 1.15,
        });
      }
      return this.snapshot(intents);
    }

    // Telegraph (clear fair windup before active attack)
    if (this.state === 'telegraph') {
      this.stateTimerMs -= deltaMs;
      // Track facing during early telegraph only (fair dodge window!)
      if (this.stateTimerMs > this.def.telegraphMs * 0.45) {
        this.facing = dirToPlayer;
        this.aimX = p.playerX;
        this.aimY = p.playerY;
      }
      intents.push({ type: 'move', vx: 0, vy: this.def.flying ? 0 : undefined });

      if (this.stateTimerMs <= 0) {
        this.state = 'attack';
        this.stateTimerMs = this.def.attackMs;
        this.attackFired = false;
        this.attackSubStep = 0;
        // Drop shield during offensive strike so aggressive players can punish!
        if (this.def.kind !== 'gearbound_walker') {
          this.shielded = false;
        }
      }
      return this.snapshot(intents);
    }

    // Attack execution (unique per archetype!)
    if (this.state === 'attack') {
      this.stateTimerMs -= deltaMs;
      this.executeArchetypeAttack(p, intents);

      // Gearbound Walker self-staggers when slamming into a solid wall during ram!
      if (
        this.def.kind === 'gearbound_walker' &&
        ((this.facing > 0 && p.blockedRight) || (this.facing < 0 && p.blockedLeft))
      ) {
        this.enterStagger(this.def.staggerMs);
        return this.snapshot(intents);
      }

      if (this.stateTimerMs <= 0) {
        this.state = 'recover';
        this.stateTimerMs = this.def.recoverMs;
        this.patternCycle += 1;
      }
      return this.snapshot(intents);
    }

    // Recovery punish window
    if (this.state === 'recover') {
      this.stateTimerMs -= deltaMs;
      // Briarthorn retreats briefly after lashing
      if (this.def.kind === 'briarthorn' && this.stateTimerMs > this.def.recoverMs * 0.55) {
        intents.push({ type: 'move', vx: -this.facing * this.def.moveSpeed * 1.1 });
      } else {
        intents.push({ type: 'move', vx: 0, vy: this.def.flying ? -18 : undefined });
      }
      if (this.stateTimerMs <= 0) {
        this.shielded = Boolean(this.def.directionalShield);
        this.state = p.playerAlive && dist <= this.def.detectRange ? 'detect' : 'patrol';
      }
      return this.snapshot(intents);
    }

    return this.snapshot(intents);
  }

  private startTelegraph(targetX: number, targetY: number, intents: EnemyActionIntent[]): void {
    this.state = 'telegraph';
    this.stateTimerMs = this.def.telegraphMs;
    this.aimX = targetX;
    this.aimY = targetY;
    intents.push({
      type: 'telegraph',
      label: this.def.kind,
      targetX,
      targetY,
    });
  }

  private executeArchetypeAttack(p: EnemyPerception, intents: EnemyActionIntent[]): void {
    const adx = this.aimX - p.selfX;
    const ady = this.aimY - p.selfY;
    const adist = Math.max(1, Math.hypot(adx, ady));
    const nx = adx / adist;
    const ny = ady / adist;

    switch (this.def.kind) {
      case 'frostling':
        intents.push({ type: 'lunge', vx: this.facing * 235, vy: !this.attackFired && p.onGround ? -155 : undefined, parryable: true });
        this.attackFired = true;
        break;

      case 'hush_wisp':
        intents.push({ type: 'move', vx: 0, vy: 0 });
        if (!this.attackFired) {
          this.attackFired = true;
          intents.push({ type: 'projectile', vx: nx * 180, vy: ny * 180, tint: 0x82e6ff, radius: 8 });
        }
        break;

      case 'snow_stalker':
        intents.push({ type: 'lunge', vx: this.facing * 275, vy: !this.attackFired && p.onGround ? -200 : undefined, parryable: true });
        this.attackFired = true;
        break;

      case 'briarthorn':
        intents.push({ type: 'lunge', vx: this.facing * 175, parryable: true });
        if (!this.attackFired) {
          this.attackFired = true;
          intents.push({ type: 'projectile', vx: this.facing * 240, vy: -20, tint: 0x6ef0b4, radius: 7, lifespanMs: 900 });
        }
        break;

      case 'spore_moth':
        intents.push({ type: 'lunge', vx: nx * 215, vy: ny * 185, parryable: true });
        if (!this.attackFired && this.stateTimerMs < this.def.attackMs * 0.55) {
          this.attackFired = true;
          intents.push({ type: 'spore_cloud', x: p.selfX, y: p.selfY + 10 });
        }
        break;

      case 'root_mimic':
        intents.push({ type: 'lunge', vx: this.facing * 195, vy: !this.attackFired && p.onGround ? -220 : undefined, parryable: true });
        if (!this.attackFired) {
          this.attackFired = true;
          intents.push({ type: 'projectile', vx: this.facing * 160, vy: -140, tint: 0x84f29a, radius: 7, lifespanMs: 1100 });
        }
        break;

      case 'crystal_sentinel':
        intents.push({ type: 'lunge', vx: this.facing * 165, parryable: true });
        if (!this.attackFired) {
          this.attackFired = true;
          intents.push({ type: 'shockwave', speed: 220, tint: 0xb994ff, dual: false });
        }
        break;

      case 'prism_caster':
        intents.push({ type: 'move', vx: 0, vy: 0 });
        if (!this.attackFired) {
          this.attackFired = true;
          intents.push({ type: 'laser', angle: Math.atan2(ady, adx), speed: 340, tint: 0xd9a8ff });
        }
        break;

      case 'echo_phantom':
        if (!this.attackFired) {
          this.attackFired = true;
          intents.push({ type: 'afterimage_strike', x: p.selfX, y: p.selfY, delayMs: 520, facing: this.facing });
        }
        intents.push({ type: 'lunge', vx: this.facing * 265, parryable: true });
        break;

      case 'ash_spark_drone':
        intents.push({ type: 'move', vx: 0, vy: 0 });
        if (!this.attackFired) {
          this.attackFired = true;
          const baseAng = Math.atan2(ady, adx);
          for (const spread of [-0.26, 0, 0.26]) {
            intents.push({
              type: 'projectile',
              vx: Math.cos(baseAng + spread) * 210,
              vy: Math.sin(baseAng + spread) * 210,
              tint: 0xff8c3a,
              radius: 7,
            });
          }
        }
        break;

      case 'gearbound_walker':
        intents.push({ type: 'lunge', vx: this.facing * 255, parryable: true });
        this.attackFired = true;
        break;

      case 'furnace_brute':
        intents.push({ type: 'move', vx: 0 });
        if (!this.attackFired) {
          this.attackFired = true;
          intents.push({ type: 'shockwave', speed: 235, tint: 0xff6b2b, dual: true });
        }
        break;

      case 'citadel_sentry':
        // Crisp 2-hit sword combo
        if (this.attackSubStep === 0 && this.stateTimerMs <= this.def.attackMs * 0.5) {
          this.attackSubStep = 1;
          intents.push({ type: 'projectile', vx: this.facing * 250, vy: 0, tint: 0xb8eeff, radius: 7, lifespanMs: 650 });
        }
        intents.push({ type: 'lunge', vx: this.facing * (this.attackSubStep === 1 ? 225 : 175), parryable: true });
        break;

      case 'shard_harrier':
        intents.push({ type: 'lunge', vx: nx * 275, vy: ny * 245, parryable: true });
        this.attackFired = true;
        break;

      case 'oathbound_knight':
        if (this.patternCycle % 2 === 0) {
          intents.push({ type: 'lunge', vx: this.facing * 245, parryable: true });
        } else {
          intents.push({ type: 'lunge', vx: this.facing * 120, parryable: true });
          if (!this.attackFired) {
            this.attackFired = true;
            intents.push({ type: 'shockwave', speed: 265, tint: 0xffe49e, dual: true });
          }
        }
        break;
    }
  }

  private snapshot(intents: EnemyActionIntent[]): EnemyTickResult {
    return {
      state: this.state,
      facing: this.facing,
      shielded: this.shielded,
      disguised: this.disguised,
      intents,
    };
  }
}
