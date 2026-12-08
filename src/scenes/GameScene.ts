import Phaser from 'phaser';
import { enrichNpcDialogue, requestLanternWhisper } from '@/ai/oracle';
import { musicDirector } from '@/audio/MusicDirector';
import {
  campaignState,
  computeSeedBonuses,
  HEART_FRAGMENTS_PER_UPGRADE,
  BELL_FRAGMENTS_PER_UPGRADE,
} from '@/campaign/CampaignState';
import { chapterLock, nextChapterObjective, rewardForKill } from '@/campaign/releaseRules';
import { saveV2 } from '@/campaign/SaveV2';
import { getRoomNode } from '@/campaign/rooms';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import {
  ItemPickupEntity,
  MemoryTriggerEntity,
  QuestNodeEntity,
} from '@/content/index';
import { createPlayer } from '@/content/player';
import { createBackground, type ParallaxBackdrop } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import { Boss } from '@/entities/enemies/Bosses';
import { KioPlayer } from '@/entities/KioPlayer';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { RoomDoor } from '@/entities/RoomDoor';
import type { SeasonGate } from '@/entities/SeasonGate';
import type { Spring } from '@/entities/Spring';
import type {
  AncientLever,
  BreakableIceWall,
  CheckpointHearth,
  CrystalBeamHazard,
  EmberVentHazard,
  RelicPickup,
  SealedGate,
  WindUpdraft,
} from '@/entities/WorldMechanics';
import { addItem, getInventoryCount, useConsumable } from '@/items/InventoryRules';
import { getItemDef, isEmberSeed } from '@/items/ItemCatalog';
import { getLevel, nextLevel } from '@/levels/worlds';
import {
  createCutsceneBusAdapter,
  cutsceneDirector,
} from '@/narrative/CutsceneDirector';
import {
  dialogueEngine,
  type ActiveDialogueView,
  type NarrativeEffectsSink,
  type NarrativeStateView,
} from '@/narrative/DialogueEngine';
import { memorySession } from '@/narrative/MemorySession';
import { questEngine } from '@/narrative/QuestEngine';
import type { HudScene } from '@/scenes/HudScene';
import { audio } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { resolveRopeLanding, ropeIntent, needsEdgeHop } from '@/systems/ropeTraversal';
import { roomTransitions } from '@/systems/RoomTransitions';
import { save } from '@/systems/SaveManager';
import { seasonResonance } from '@/systems/SeasonResonance';
import { TuningPanel } from '@/ui/TuningPanel';
import type {
  AbilityId,
  BiomeThemeName,
  BossId,
  ConsumableId,
  CutsceneId,
  DialogueChoice,
  KeyItemId,
  LevelDef,
  NpcId,
  QuestId,
  RunResult,
  SeasonMode,
} from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  projectiles: Phaser.Physics.Arcade.Group;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  breakables: Phaser.Physics.Arcade.StaticGroup;
  gates: Phaser.Physics.Arcade.StaticGroup;
  levers: Phaser.Physics.Arcade.StaticGroup;
  relics: Phaser.Physics.Arcade.Group;
  seasonColliders: Phaser.Physics.Arcade.StaticGroup;
  pickups: Phaser.Physics.Arcade.Group;
}

export interface GameSceneData {
  levelId?: string;
  roomId?: string;
  spawnId?: string;
  playPrologue?: boolean;
  freshCampaign?: boolean;
  bossRematch?: boolean;
  bossId?: BossId;
  judgePreview?: boolean;
}

interface BossRewardSpec {
  key: KeyItemId;
  abilities: AbilityId[];
  cutsceneId: CutsceneId;
  unlockChapter?: string;
  flag?: string;
}

const BOSS_REWARDS: Record<BossId, BossRewardSpec> = {
  frost_warden: {
    key: 'frost_sigil',
    abilities: ['dashCore', 'emberBolt'],
    cutsceneId: 'CS03',
    unlockChapter: '1-2',
    flag: 'frost_warden_defeated',
  },
  rootbound_beast: {
    key: 'root_sigil',
    abilities: ['wallJump', 'winterParry'],
    cutsceneId: 'CS05',
    unlockChapter: '1-3',
    flag: 'roots_rescued',
  },
  crystal_sentinel_prime: {
    key: 'crystal_memory_shard',
    abilities: ['echoSight', 'doubleJump', 'chargedBlade'],
    cutsceneId: 'CS07',
    unlockChapter: '1-4',
    flag: 'crystal_memory_decoded',
  },
  forge_warden: {
    key: 'forge_key',
    abilities: ['advancedLantern', 'seasonBurst'],
    cutsceneId: 'CS09',
    unlockChapter: '1-5',
    flag: 'forge_lift_repaired',
  },
  pale_keeper: {
    key: 'keeper_oath',
    abilities: [],
    cutsceneId: 'CS12',
    flag: 'pale_keeper_defeated',
  },
};

let campaignHydratedOnce = false;

/**
 * The playable Metroidvania scene for Decodify 2.0: The Last Ember.
 * Orchestrates interconnected rooms, Seasonal Resonance, Combat 2.0,
 * 15 enemy families, 5 multi-phase bosses, 7 story NPCs, quests,
 * CutsceneDirector (CS00-CS14 + flashbacks), Inventory/Shop/Map/Journal,
 * and adaptive Biome & Boss Music.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;
  dynamicHazards: Array<CrystalBeamHazard | EmberVentHazard> = [];
  windZones: WindUpdraft[] = [];

  private backdrop?: ParallaxBackdrop;
  private finished = false;
  private dying = false;
  private hitstopUntil = 0;
  private tuning?: TuningPanel;
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();
  private unsubscribers: Array<() => void> = [];
  private bossRematchMode = false;
  private rematchBossId?: BossId;
  public worldFrozen = false;
  private autoTalked = new Set<Npc>();
  private ropeClimbing = false;
  private killCount = 0;
  private lastGateToast = 0;
  private currentBiome: BiomeThemeName = 'frostfall';

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    this.unsubscribers = [];
    this.bossRematchMode = Boolean(data.bossRematch);
    this.rematchBossId = data.bossId;

    // 1. Hydrate or reset SaveV2 campaign state
    if (data.freshCampaign) {
      saveV2.reset();
      campaignState.reset();
      questEngine.reset();
      memorySession.reset();
      cutsceneDirector.resetAll();
      gameState.reset();
      campaignHydratedOnce = true;
    } else if (!campaignHydratedOnce) {
      const loaded = saveV2.load();
      campaignState.load(loaded);
      cutsceneDirector.markSeen(loaded.seenCutscenes as CutsceneId[]);
      campaignHydratedOnce = true;
    }

    if (data.judgePreview && data.levelId) {
      campaignState.enterJudgePreview(data.levelId);
    }

    const targetRoomId = data.roomId ?? data.levelId ?? gameState.currentLevelId ?? '1-1';
    const def = getLevel(targetRoomId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.hitstopUntil = 0;
    this.worldFrozen = false;
    this.autoTalked.clear();
    this.ropeClimbing = false;
    this.killCount = 0;
    this.lastGateToast = 0;
    this.time.paused = false;
    this.dynamicHazards = [];
    this.windZones = [];
    this.platformPrev.clear();

    // Clear stale transition locks & transient inputs
    roomTransitions.completeTransition(def.id, Date.now(), { emit: false });
    campaignState.setCurrentRoom(def.id, data.spawnId ?? 'start');
    seasonResonance.setMode(campaignState.state.seasonMode, Date.now(), { emit: false });

    gameState.syncFromCampaign(false);
    gameState.startLevel(def.id, Boolean(data.spawnId));
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    this.currentBiome = theme.id;
    this.backdrop = createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      projectiles: this.physics.add.group({ allowGravity: false }),
      checkpoints: this.physics.add.staticGroup(),
      breakables: this.physics.add.staticGroup(),
      gates: this.physics.add.staticGroup(),
      levers: this.physics.add.staticGroup(),
      relics: this.physics.add.group({ allowGravity: false }),
      seasonColliders: this.physics.add.staticGroup(),
      pickups: this.physics.add.group({ allowGravity: false }),
    };

    this.level = new LevelManager(this, def);
    this.level.build({ bossRematch: this.bossRematchMode });

    // Register SeasonGate colliders & ItemPickups into physics groups
    for (const sg of this.level.seasonGates) {
      this.groups.seasonColliders.add(sg.colliderRect);
    }
    for (const item of this.level.itemPickups) {
      this.groups.pickups.add(item);
    }

    // Resolve player spawn (Boss Rematch -> RoomDoor spawnId -> Checkpoint -> playerStart)
    const spawnPos = this.resolveInitialSpawn(data);
    this.player = createPlayer(this, spawnPos.x, spawnPos.y);
    this.syncPlayerLoadout();

    this.setupCamera();
    this.setupCollisions();
    this.bindBusEvents();

    // Launch HUD parallel scene and bind live Dialogue/Journal/Shop/Inventory hooks
    this.scene.launch(SCENES.HUD, { levelId: def.id, roomId: def.id });
    this.scene.bringToTop(SCENES.HUD);
    this.bindHudProviders();

    // Start biome music (soft ambient procedural Web Audio)
    musicDirector.playBiome(this.currentBiome);

    // Emit initial level/room state to HUD
    const objective =
      nextChapterObjective(def.chapterId ?? def.id, campaignState.state);

    bus.emit('level:started', {
      levelId: def.id,
      roomId: def.id,
      name: def.name,
      subtitle: def.subtitle,
      hint: def.hint,
      lives: gameState.lives,
      maxLives: gameState.maxLives,
      ember: gameState.ember,
      maxEmber: gameState.maxEmber,
      coins: gameState.coins,
      score: gameState.score,
      seasonMode: campaignState.state.seasonMode,
      crowns: campaignState.state.crowns,
      energy: gameState.ember,
      maxEnergy: gameState.maxEmber,
      objective,
    });
    this.emitInventorySnapshot();

    // Update NPC quick-lines from DialogueEngine + optional Track E AI enrichment
    this.refreshNpcDialogueAndBadges();
    for (const child of this.groups.npcs.getChildren()) {
      const npc = child as Npc;
      enrichNpcDialogue(npc, {
        levelName: def.name,
        biome: theme.id,
        deaths: gameState.deaths,
        shards: gameState.coins,
        relics: gameState.relics.length,
      });
    }

    // Auto adaptive Lantern Whisper after 2+ deaths on the same stage
    if (gameState.levelDeaths >= 2) {
      this.time.delayedCall(900, () => {
        void this.triggerLanternHint();
      });
    }

    this.bindKeys();

    // Save room visit (skipping judge preview & boss rematch)
    if (!this.bossRematchMode && !campaignState.isJudgePreview) {
      saveV2.save(campaignState.state);
    }

    // Play Opening Prologue CS00 ONLY when explicitly requested via Title "New Journey"
    // (Preserves instant playable 1-1 entry from LevelSelect for smoke.spec.ts!)
    if (data.playPrologue && !campaignState.hasSeenCutscene('CS00')) {
      this.time.delayedCall(260, () => {
        if (this.scene.isActive()) this.playCutscene('CS00');
      });
    } else if (
      def.cutsceneOnEnter &&
      def.id !== '1-1' &&
      !this.bossRematchMode &&
      !campaignState.hasSeenCutscene(def.cutsceneOnEnter)
    ) {
      const cid = def.cutsceneOnEnter;
      this.time.delayedCall(320, () => {
        if (this.scene.isActive()) this.playCutscene(cid);
      });
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      if (cutsceneDirector.isPlaying) cutsceneDirector.abort();
      this.setWorldFrozen(false);
      dialogueEngine.close();
      musicDirector.stop();
      this.scene.stop(SCENES.HUD);
      this.backdrop?.destroy();
      this.backdrop = undefined;
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    this.backdrop?.update(this.cameras.main.scrollX);

    const modal = Boolean(this.getHudScene()?.isModalOpen());
    this.setWorldFrozen(cutsceneDirector.isPlaying || modal);
    // Tick CutsceneDirector cleanly when a cinematic is active
    if (cutsceneDirector.isPlaying) {
      cutsceneDirector.update(delta);
      input.clearTransient();
      return;
    }

    // Freeze gameplay cleanly while any modal overlay (Dialogue/Shop/Bag/Map/Journal) is open
    const hud = this.getHudScene();
    if (hud?.isModalOpen()) {
      input.clearTransient();
      return;
    }

    // Brief hitstop freeze on heavy melee impacts / parries
    if (time < this.hitstopUntil) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    // Regenerate Seasonal Resonance local charge
    seasonResonance.update(delta);

    if (!this.updateRope()) this.player.update(time, delta);
    this.syncEnergyFromKio();
    this.carryRiders();
    this.updateCombat(time);
    this.updateWorldMechanics(time);
    this.updateInteractables(time);
    this.getHudScene()?.setCampaignObjective(nextChapterObjective(this.levelDef.chapterId ?? this.levelDef.id, campaignState.state));
    this.handleQuickConsumables();
    this.applyCoinMagnet(delta);

    if (this.player.y > this.level.heightPx + 120) {
      this.fallIntoPit();
    }
  }

  /** Stop physics, child AI, projectiles, gameplay tweens and timers while UI runs in Hud. */
  private setWorldFrozen(frozen: boolean): void {
    if (this.worldFrozen === frozen) return;
    this.worldFrozen = frozen;
    input.clearTransient();
    if (frozen) {
      this.physics.world.pause();
      this.time.paused = true;
      this.tweens.pauseAll();
    } else {
      this.physics.world.resume();
      this.time.paused = false;
      this.tweens.resumeAll();
    }
  }

  private updateRope(): boolean {
    const player = this.player;
    const body = player.body;
    const rope = this.level.ropes.find(r => Math.abs(player.x - r.x) <= 22 && player.y >= r.top - 36 && player.y <= r.bottom + 16);
    const dir = Number(input.right) - Number(input.left);
    // A latched player hangs when input is released. Up+side continues climbing
    // until the top is actually above the platform, instead of dropping early.
    if (!rope || player.dead || (player instanceof KioPlayer && player.isDashing)) {
      if (this.ropeClimbing) {
        this.ropeClimbing = false;
        if (!(player instanceof KioPlayer && player.isDashing)) body.setAllowGravity(true);
      }
      return false;
    }
    const feet = player.spec.body.offsetY + player.spec.body.height - player.displayOriginY;
    const landing = resolveRopeLanding(this.levelDef, this.level.tileSize, rope.x, rope.top, feet, body.halfWidth);
    const topY = landing?.y ?? rope.top - 20;
    if (!this.ropeClimbing) {
      if ((!input.up && !input.down) || dir || (input.up && player.y <= topY + 3)) return false;
      this.ropeClimbing = true;
    }
    const jump = input.consumeJump() && !input.up;
    const atTop = player.y <= topY + 4;
    const action = ropeIntent(input.up, input.down, dir, jump, atTop);
    if (action === 'exit' || action === 'jump') {
      this.ropeClimbing = false;
      if (atTop && landing) {
        const margin = body.halfWidth + 3;
        const x = Math.max(landing.left + margin, Math.min(landing.right - margin, landing.x + dir * 12));
        body.reset(x, landing.y);
      }
      body.setAllowGravity(true);
      const hop = action === 'jump' || (atTop && landing !== null && needsEdgeHop(landing, dir, body.halfWidth));
      body.setVelocity(dir * 160, hop ? -TUNING.jumpVelocity * 0.72 : 0);
      if (player instanceof KioPlayer) player.syncRopeVisuals(this.time.now, false);
      return true;
    }
    body.setAllowGravity(false);
    if (Math.abs(player.x - rope.x) > 1) body.reset(rope.x, player.y);
    if (action === 'up' && player.y <= topY + 4) {
      body.reset(rope.x, topY);
      body.setVelocity(0, 0);
    } else if (action === 'down' && player.y >= rope.bottom - 4) {
      body.reset(rope.x, rope.bottom);
      body.setVelocity(0, 0);
    } else {
      body.setVelocity(0, action === 'up' ? -155 : action === 'down' ? 155 : 0);
    }
    if (player instanceof KioPlayer) player.syncRopeVisuals(this.time.now, true);
    return true;
  }

  /** Open every Sealed Gate matching `gateId` (called by Levers, Bosses, or Sigils). */
  openGatesById(gateId: string): void {
    for (const child of [...this.groups.gates.getChildren()]) {
      const gate = child as SealedGate;
      if (gate.gateId === gateId) gate.open();
    }
  }

  /* ------------------------------------------------------------- setup */

  private getHudScene(): HudScene | null {
    if (!this.scene.isActive(SCENES.HUD)) return null;
    return this.scene.get(SCENES.HUD) as HudScene;
  }

  private resolveInitialSpawn(data: GameSceneData): { x: number; y: number } {
    if (this.bossRematchMode && this.level.bosses.length > 0) {
      const boss =
        this.level.bosses.find((b) => b.bossId === this.rematchBossId) ?? this.level.bosses[0];
      return { x: Math.max(64, boss.x - 180), y: boss.y - 12 };
    }
    if (data.spawnId && this.levelDef.spawnPoints?.[data.spawnId]) {
      const pt = this.level.resolveSpawnWorld(data.spawnId);
      return { x: pt.x, y: pt.y - 12 };
    }
    if (gameState.checkpoint && gameState.checkpoint.levelId === this.levelDef.id) {
      return { x: gameState.checkpoint.x, y: gameState.checkpoint.y };
    }
    const defaultSpawn = this.level.tileToWorld(
      this.levelDef.playerStart.x,
      this.levelDef.playerStart.y,
    );
    return { x: defaultSpawn.x, y: defaultSpawn.y - 12 };
  }

  private syncPlayerLoadout(): void {
    if (!(this.player instanceof KioPlayer)) return;
    const s = campaignState.state;
    this.player.syncCombatLoadout({
      bladeLevel: s.bladeLevel,
      seeds: s.equippedSeeds,
      seasonMode: s.seasonMode,
      maxWarmth: gameState.maxLives,
      maxEnergy: gameState.maxEmber,
      abilities: s.unlockedAbilities,
      enforceUnlocks: false,
    });
    this.player.combat.energy = gameState.ember;
    this.player.combat.warmth = gameState.lives;
  }

  private syncEnergyFromKio(): void {
    if (!(this.player instanceof KioPlayer)) return;
    const e = Math.round(this.player.combat.energy);
    const maxE = Math.round(this.player.combat.maxEnergy);
    if (e !== gameState.ember || maxE !== gameState.maxEmber) {
      gameState.ember = e;
      gameState.maxEmber = maxE;
      campaignState.state.energy = e;
      campaignState.state.maxEnergy = maxE;
    }
  }

  private emitInventorySnapshot(): void {
    const s = campaignState.state;
    bus.emit('inventory:changed', {
      vials: getInventoryCount(s, 'warmth_vial'),
      tonics: getInventoryCount(s, 'ember_tonic'),
      bladeLevel: s.bladeLevel,
      equippedSeeds: [...s.equippedSeeds],
      keys: [...s.keys],
    });
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(140, 80);
    cam.fadeIn(260, 4, 8, 16);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(
      this.player,
      this.level.oneways,
      undefined,
      () => !this.ropeClimbing && !this.player.isDroppingThrough(this.time.now),
    );
    this.physics.add.collider(this.player, this.groups.platforms);
    this.physics.add.collider(this.player, this.groups.breakables);
    this.physics.add.collider(this.player, this.groups.gates);
    this.physics.add.collider(this.player, this.groups.seasonColliders);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.gates);
    this.physics.add.collider(this.groups.enemies, this.groups.breakables);
    this.physics.add.collider(this.groups.enemies, this.groups.seasonColliders);

    this.physics.add.collider(this.groups.projectiles, this.level.solids, (proj) => {
      proj.destroy();
    });

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.pickups, (_p, object) => {
      this.handleItemPickup(object as ItemPickupEntity);
    });

    this.physics.add.overlap(this.player, this.groups.relics, (_p, object) => {
      const relic = object as RelicPickup;
      if (relic.collect(this)) {
        this.burst(relic.x, relic.y, 0xffe49e, 14);
        if (!campaignState.isJudgePreview) saveV2.save(campaignState.state);
      }
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      const cp = object as CheckpointHearth;
      if (cp.activate(this.levelDef.id)) {
        this.syncPlayerLoadout();
        this.burst(cp.x, cp.y - 24, 0xffb347, 16);
        if (!campaignState.isJudgePreview) saveV2.save(campaignState.state);
      }
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.projectiles, (_p, object) => {
      const proj = object as Phaser.Physics.Arcade.Image;
      this.handleEnemyProjectileHit(proj);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, (_p, object) => {
      const spike = object as Phaser.Physics.Arcade.Image;
      this.damagePlayerFromHazard(spike.x);
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    // Goals are intentional E interactions, never automatic completion on overlap.
  }

  private bindBusEvents(): void {
    this.unsubscribers.push(
      bus.on('dialogue:open', () => this.setWorldFrozen(true)),
      bus.on('shop:open', () => this.setWorldFrozen(true)),
      bus.on('cutscene:start', () => this.setWorldFrozen(true)),
      // Sync Seasonal Resonance domain state + pulse enemies when Kio toggles T
      bus.on('season:changed', ({ mode }) => {
        campaignState.setSeasonMode(mode);
        seasonResonance.setMode(mode, Date.now(), { emit: false });
        const now = this.time.now;
        for (const child of this.groups.enemies.getChildren()) {
          const enemy = child as Enemy;
          if (!enemy.alive) continue;
          if (Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y) < 340) {
            enemy.onSeasonPulse(mode, now);
          }
        }
      }),

      // Sync Kio's combat loadout immediately when seeds/blade/consumables change in UI
      bus.on('inventory:changed', () => {
        gameState.syncFromCampaign(false);
        this.syncPlayerLoadout();
      }),

      // Boss spawn & phase escalation music cues
      bus.on('boss:spawn', () => {
        musicDirector.playBoss(1);
      }),
      bus.on('boss:health', ({ phase }) => {
        if (phase && phase >= 2) {
          musicDirector.playBoss(phase);
        }
      }),

      // Boss defeat: grant canonical keys, abilities, crowns, quest sync, cutscene, rematch exit!
      bus.on('boss:defeated', ({ name, bossId }) => {
        musicDirector.playBiome(this.currentBiome);
        if (!bossId) return;
        this.handleBossVictory(bossId, name);
      }),
    );
  }

  private bindHudProviders(): void {
    const hud = this.scene.get(SCENES.HUD) as HudScene | undefined;
    if (!hud) return;

    const applyBindings = () => {
      hud.bindProviders({
        dialogueCallbacks: {
          onChoice: (choice: DialogueChoice) => {
            this.handleDialogueChoice(choice);
          },
          onClose: () => {
            dialogueEngine.close();
            this.refreshNpcDialogueAndBadges();
          },
        },
        journalCallbacks: {
          onReplayMemory: (cutsceneId: CutsceneId) => {
            hud.closeAllModals();
            this.playCutscene(cutsceneId, true);
          },
        },
        shopCallbacks: {
          onClose: () => {
            this.syncPlayerLoadout();
          },
        },
        inventoryCallbacks: {
          onClose: () => {
            this.syncPlayerLoadout();
          },
        },
      });
    };

    applyBindings();
    hud.events.once('create', applyBindings);
    this.events.once('shutdown', () => {
      hud.events.off('create', applyBindings);
    });
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => {
      if (cutsceneDirector.isWaitingForChoice && /^Digit[1-9]$/.test(ev.code)) cutsceneDirector.submitInputChoice(Number(ev.code.slice(-1))-1);
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (cutsceneDirector.isPlaying) {
        cutsceneDirector.skip();
        return;
      }
      const hud = this.getHudScene() as
        | (HudScene & { wasModalClosedRecently?: (ms?: number) => boolean })
        | null;
      if (hud?.isModalOpen()) {
        dialogueEngine.close();
        hud.closeAllModals();
        return;
      }
      if (hud?.wasModalClosedRecently?.(120)) {
        return;
      }
      this.pauseGame();
    });

    this.input.keyboard?.on('keydown-P', () => {
      if (!cutsceneDirector.isPlaying && !this.getHudScene()?.isModalOpen()) {
        this.pauseGame();
      }
    });

    this.input.keyboard?.on('keydown-SPACE', () => {
      if (cutsceneDirector.isPlaying) {
        if (cutsceneDirector.isWaitingForChoice) {
          cutsceneDirector.submitInputChoice(0);
        } else {
          cutsceneDirector.advanceBeat();
        }
      }
    });

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (cutsceneDirector.isPlaying) {
        if (cutsceneDirector.isWaitingForChoice) {
          cutsceneDirector.submitInputChoice(0);
        } else {
          cutsceneDirector.advanceBeat();
        }
      }
    });

    this.input.keyboard?.on('keydown-I', () => {
      if (
        !this.finished &&
        !this.dying &&
        !cutsceneDirector.isPlaying &&
        !this.getHudScene()?.isModalOpen()
      ) {
        bus.emit('ui:toggle', { panel: 'inventory' });
      }
    });

    this.input.keyboard?.on('keydown-M', () => {
      if (
        !this.finished &&
        !this.dying &&
        !cutsceneDirector.isPlaying &&
        !this.getHudScene()?.isModalOpen()
      ) {
        bus.emit('ui:toggle', { panel: 'map' });
      }
    });

    this.input.keyboard?.on('keydown-TAB', (ev: KeyboardEvent) => {
      ev.preventDefault();
      if (
        !this.finished &&
        !this.dying &&
        !cutsceneDirector.isPlaying &&
        !this.getHudScene()?.isModalOpen()
      ) {
        bus.emit('ui:toggle', { panel: 'map' });
      }
    });

    this.input.keyboard?.on('keydown-N', () => {
      if (
        !this.finished &&
        !this.dying &&
        !cutsceneDirector.isPlaying &&
        !this.getHudScene()?.isModalOpen()
      ) {
        bus.emit('ui:toggle', { panel: 'journal' });
      }
    });

    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished && !cutsceneDirector.isPlaying && !this.getHudScene()?.isModalOpen()) {
        this.scene.restart({
          levelId: this.levelDef.id,
          bossRematch: this.bossRematchMode,
          bossId: this.rematchBossId,
        });
      }
    });

    this.input.keyboard?.on('keydown-H', () => {
      if (!cutsceneDirector.isPlaying && !this.getHudScene()?.isModalOpen()) {
        void this.triggerLanternHint();
      }
    });

    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (cutsceneDirector.isPlaying) {
        cutsceneDirector.advanceBeat();
        return;
      }
      if (this.getHudScene()?.isModalOpen()) return;
      // Ignore top HUD bar clicks so pause/bag/map buttons work smoothly
      if (pointer.y > 76 && !this.finished && !this.dying) {
        input.queueAttack();
        input.setPointerAttack(true);
      }
    });

    this.input.on('pointerup', () => {
      input.setPointerAttack(false);
    });
  }

  /* --------------------------------------------------- combat & mechanics */

  private updateCombat(time: number): void {
    if (!(this.player instanceof KioPlayer)) return;
    const kio = this.player;

    // 1. Resonance Blade Slash / Crosscut Combo / Rising Arc / Pogo / Rift Cleave
    const slash = kio.activeSlash;
    if (slash) {
      const rect = slash.bounds;

      // Enemies & Bosses
      for (const child of [...this.groups.enemies.getChildren()]) {
        const enemy = child as Enemy;
        if (!enemy.alive || slash.hitIds.has(enemy)) continue;
        const eb = enemy.getBounds();
        if (!Phaser.Geom.Intersects.RectangleToRectangle(rect, eb)) continue;

        slash.hitIds.add(enemy);
        const pierce = slash.dir === 'down' || slash.pierceShield || slash.armorBreaking;
        const outcome = enemy.isBoss
          ? enemy.takeDamage(slash.damage, kio.x, time, pierce, {
              poiseDamage: slash.poiseDamage,
              armorBreaking: slash.armorBreaking,
              seasonMode: slash.seasonMode,
            })
          : enemy.takeCombatHit(slash.attackContext, time).outcome;

        if (outcome === 'hit' || outcome === 'killed') {
          audio.playHit();
          kio.registerCombatHit(outcome === 'killed');
          this.hitstopUntil =
            time + (outcome === 'killed' ? 54 : slash.moveId === 'rift_cleave' ? 50 : 34);
          this.burst(enemy.x, enemy.y, 0x8ceeff, outcome === 'killed' ? 12 : 6);
          if (!gameState.reducedMotion) this.cameras.main.shake(65, 0.0038);
          if (outcome === 'killed' && !enemy.isBoss) {
            this.rewardStandardEnemyKill(enemy);
          }
          if (slash.dir === 'down') kio.pogoBounce();
        } else if (outcome === 'blocked' && slash.dir === 'down') {
          kio.pogoBounce();
        }
      }

      // Breakable Ice Walls
      for (const child of [...this.groups.breakables.getChildren()]) {
        const wall = child as BreakableIceWall;
        if (wall.broken || slash.hitIds.has(wall)) continue;
        if (Phaser.Geom.Intersects.RectangleToRectangle(rect, wall.getBounds())) {
          slash.hitIds.add(wall);
          wall.hit(slash.armorBreaking ? 99 : Math.max(2, Math.ceil(slash.damage / 6)));
          if (slash.dir === 'down') kio.pogoBounce();
        }
      }

      // Ancient Levers
      for (const child of [...this.groups.levers.getChildren()]) {
        const lever = child as AncientLever;
        if (lever.pulled || slash.hitIds.has(lever)) continue;
        if (Phaser.Geom.Intersects.RectangleToRectangle(rect, lever.getBounds())) {
          slash.hitIds.add(lever);
          lever.pull(this);
        }
      }

      // Quest Nodes can also be struck with the lantern blade!
      for (const node of this.level.questNodes) {
        if (node.completed || slash.hitIds.has(node)) continue;
        const nb = new Phaser.Geom.Rectangle(node.x - 24, node.y - 34, 48, 48);
        if (Phaser.Geom.Intersects.RectangleToRectangle(rect, nb)) {
          slash.hitIds.add(node);
          this.tryActivateQuestNode(node);
        }
      }

      // Hollow Knight Spike Pogo!
      if (slash.dir === 'down') {
        for (const child of this.groups.hazards.getChildren()) {
          const spike = child as Phaser.Physics.Arcade.Image;
          if (slash.hitIds.has(spike)) continue;
          if (Phaser.Geom.Intersects.RectangleToRectangle(rect, spike.getBounds())) {
            slash.hitIds.add(spike);
            kio.pogoBounce();
            break;
          }
        }
      }
    }

    // 2. Ember Bolt ranged projectiles (Q)
    for (let i = kio.activeBolts.length - 1; i >= 0; i--) {
      const bolt = kio.activeBolts[i];
      if (!bolt.sprite.active) {
        kio.activeBolts.splice(i, 1);
        continue;
      }
      const bx = bolt.sprite.x;
      const by = bolt.sprite.y;

      // Destroy bolt on solid tile impact
      if (this.level.isSolidAt(bx, by)) {
        this.burst(bx, by, bolt.seasonMode === 'kindle' ? 0xffa83e : 0x67e8f9, 6);
        bolt.sprite.destroy();
        kio.activeBolts.splice(i, 1);
        continue;
      }

      const boltRect = bolt.sprite.getBounds();
      let consumed = false;

      for (const child of [...this.groups.enemies.getChildren()]) {
        const enemy = child as Enemy;
        if (!enemy.alive || bolt.hitIds.has(enemy)) continue;
        if (!Phaser.Geom.Intersects.RectangleToRectangle(boltRect, enemy.getBounds())) continue;

        bolt.hitIds.add(enemy);
        const outcome = enemy.takeDamage(bolt.damage, bx, time, true, {
          poiseDamage: bolt.poiseDamage,
          seasonMode: bolt.seasonMode,
        });
        if (outcome === 'hit' || outcome === 'killed') {
          audio.playHit();
          this.burst(enemy.x, enemy.y, bolt.seasonMode === 'kindle' ? 0xffb347 : 0x7dd3fc, 10);
          if (outcome === 'killed' && !enemy.isBoss) {
            this.rewardStandardEnemyKill(enemy);
          }
        }
        consumed = true;
        break;
      }

      if (!consumed) {
        for (const child of [...this.groups.breakables.getChildren()]) {
          const wall = child as BreakableIceWall;
          if (wall.broken) continue;
          if (Phaser.Geom.Intersects.RectangleToRectangle(boltRect, wall.getBounds())) {
            wall.hit(4);
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        bolt.sprite.destroy();
        kio.activeBolts.splice(i, 1);
      }
    }

    // 3. Season Burst radial AoE (F) — breaks shields & ice walls!
    const flare = kio.activeFlare;
    if (flare) {
      for (const child of [...this.groups.enemies.getChildren()]) {
        const enemy = child as Enemy;
        if (!enemy.alive || flare.hitIds.has(enemy)) continue;
        if (Phaser.Math.Distance.Between(flare.x, flare.y, enemy.x, enemy.y) <= flare.radius) {
          flare.hitIds.add(enemy);
          const outcome = enemy.takeDamage(flare.damage, flare.x, time, true, {
            poiseDamage: flare.poiseDamage,
            armorBreaking: true,
            seasonMode: flare.seasonMode,
          });
          if (outcome === 'hit' || outcome === 'killed') {
            this.burst(enemy.x, enemy.y, 0xffb347, 12);
            if (outcome === 'killed' && !enemy.isBoss) {
              this.rewardStandardEnemyKill(enemy);
            }
          }
        }
      }
      for (const child of [...this.groups.breakables.getChildren()]) {
        const wall = child as BreakableIceWall;
        if (wall.broken || flare.hitIds.has(wall)) continue;
        if (Phaser.Math.Distance.Between(flare.x, flare.y, wall.x, wall.y - 24) <= flare.radius) {
          flare.hitIds.add(wall);
          wall.hit(99);
        }
      }
    }
  }

  private rewardStandardEnemyKill(enemy: Enemy): void {
    gameState.addScore(enemy.points);
    if (enemy.crownsDrop > 0) gameState.addCrowns(enemy.crownsDrop);
    this.killCount++;
    const item = rewardForKill(this.killCount);
    const id = `combat:${this.levelDef.id}:${this.killCount}`;
    if (item) {
      const result = addItem(campaignState.state, item, 1, id);
      if (result.ok) {
        this.syncPlayerLoadout(); this.emitInventorySnapshot();
        bus.emit('toast', { text: `Loot · ${getItemDef(item)?.name ?? item} · Bag [I]`, durationMs: 1900 });
        audio.playRelic();
        if (!campaignState.isJudgePreview) saveV2.save(campaignState.state);
      }
    }
  }

  private updateWorldMechanics(time: number): void {
    const pBounds = this.player.getBounds();
    const actorBox = {
      x: this.player.body.x,
      y: this.player.body.y,
      width: this.player.body.width,
      height: this.player.body.height,
    };

    // Sync SeasonGates & frozen streams (deferred anti-trap occupancy check!)
    for (const sg of this.level.seasonGates) {
      sg.syncWithActor(actorBox, time);
      const hb = sg.getHitBounds();
      if (hb && Phaser.Geom.Intersects.RectangleToRectangle(pBounds, hb)) {
        this.damagePlayerFromHazard(hb.centerX);
      }
    }

    // Periodic beams & molten vents
    for (const hazard of this.dynamicHazards) {
      hazard.updateHazard(time);
      const hb = hazard.getHitBounds();
      if (hb && Phaser.Geom.Intersects.RectangleToRectangle(pBounds, hb)) {
        this.damagePlayerFromHazard(hb.centerX);
      }
    }

    // Sky Citadel Aurora Wind Updrafts
    for (const wind of this.windZones) {
      if (Phaser.Geom.Intersects.RectangleToRectangle(pBounds, wind.liftBounds)) {
        const nextVy = Math.max(-360, this.player.body.velocity.y - 48);
        this.player.body.setVelocityY(nextVy);
      }
    }
  }

  private updateInteractables(_time: number): void {
    const px = this.player.x;
    const py = this.player.y;
    const mode = campaignState.state.seasonMode;

    // Refresh proximity prompts for NPCs, RoomDoors, MemoryTriggers, QuestNodes
    let nearestNpc: Npc | null = null;
    let nearestNpcDist = 88;
    for (const child of this.groups.npcs.getChildren()) {
      const npc = child as Npc;
      const d = Phaser.Math.Distance.Between(px, py, npc.x, npc.y - 20);
      npc.setProximityPrompt(d < 88);
      if (d < nearestNpcDist) {
        nearestNpcDist = d;
        nearestNpc = npc;
      }
    }

    let nearestDoor: RoomDoor | null = null;
    let nearestDoorDist = 72;
    for (const door of this.level.roomDoors) {
      const d = Phaser.Math.Distance.Between(px, py, door.x, door.y - 24);
      door.refreshVisualState(d < 78);
      if (d < nearestDoorDist) {
        nearestDoorDist = d;
        nearestDoor = door;
      }
    }

    let nearestMemory: MemoryTriggerEntity | null = null;
    let nearestMemDist = 74;
    for (const mem of this.level.memoryTriggers) {
      const d = Phaser.Math.Distance.Between(px, py, mem.x, mem.y - 12);
      mem.setNearPlayer(d < 78);
      if (d < nearestMemDist) {
        nearestMemDist = d;
        nearestMemory = mem;
      }
    }

    let nearestNode: QuestNodeEntity | null = null;
    let nearestNodeDist = 74;
    for (const node of this.level.questNodes) {
      const d = Phaser.Math.Distance.Between(px, py, node.x, node.y - 12);
      node.setNearPlayer(d < 78, mode);
      if (d < nearestNodeDist) {
        nearestNodeDist = d;
        nearestNode = node;
      }
    }

    if (nearestMemory && nearestMemDist < 54 && !campaignState.hasSeenCutscene(nearestMemory.cutsceneId) && this.canWitnessMemory(nearestMemory.cutsceneId)) {
      nearestMemory.markTriggered();
      this.playCutscene(nearestMemory.cutsceneId);
      return;
    }
    if (this.getHudScene() && nearestNpc && nearestNpcDist < 52 && !this.autoTalked.has(nearestNpc)) {
      this.autoTalked.add(nearestNpc);
      this.openNpcDialogue(nearestNpc);
      return;
    }
    const goal = this.level.goal;
    const nearGoal = goal && Phaser.Math.Distance.Between(px, py, goal.x, goal.y - 30) < 78;
    goal?.setPrompt(Boolean(nearGoal), this.goalInstruction());
    // Explicit Interact (E) — selects the single nearest eligible target
    if (!input.consumeInteract()) return;
    if (nearGoal) { this.activateGoal(); return; }

    // 1. Levers
    for (const child of this.groups.levers.getChildren()) {
      const lever = child as AncientLever;
      if (!lever.pulled && Phaser.Math.Distance.Between(px, py, lever.x, lever.y) < 68) {
        lever.pull(this);
        return;
      }
    }

    // 2. Quest Node
    if (nearestNode && !nearestNode.completed) {
      this.tryActivateQuestNode(nearestNode);
      return;
    }

    // 3. Memory Trigger
    if (nearestMemory) {
      if (!this.canWitnessMemory(nearestMemory.cutsceneId)) { bus.emit('toast', {text: 'Balance both Engine conduits first.'}); return; }
      nearestMemory.markTriggered();
      this.playCutscene(nearestMemory.cutsceneId, true);
      return;
    }

    // 4. Story NPC (opens DialoguePanel!)
    if (nearestNpc) {
      this.autoTalked.add(nearestNpc);
      this.openNpcDialogue(nearestNpc);
      return;
    }

    // 5. Room Door (two-way room transition!)
    if (nearestDoor) {
      const from = this.levelDef.chapterId ?? this.levelDef.id;
      const to = getRoomNode(nearestDoor.targetRoomId)?.chapterId;
      if (to && to > from) {
        const lock = chapterLock(from, campaignState.state);
        if (lock) { bus.emit('toast', {text: lock}); return; }
      }
      nearestDoor.tryEnter(this.levelDef.id, (nextRoomId, targetSpawnId) => {
        if (to && to > from) {
          campaignState.markChapterCompleted(from);
          campaignState.unlockChapter(to);
          if (!campaignState.isJudgePreview) { save.unlock(to); saveV2.save(campaignState.state); }
        }
        this.scene.restart({
          levelId: nextRoomId,
          roomId: nextRoomId,
          spawnId: targetSpawnId,
        });
      });
    }
  }

  private canWitnessMemory(id: CutsceneId): boolean {
    if (id !== 'CS13') return true;
    return campaignState.getFlag('node:sc-engine-preserve') && campaignState.getFlag('node:sc-engine-kindle') && campaignState.isBossDefeated('pale_keeper');
  }

  private goalInstruction(): string {
    const id = this.levelDef.id;
    if (id === '1-5') return 'Enter the Season Engine via its gate';
    if (id !== 'sc-engine' && this.levelDef.isSubRoom) return 'Return to region';
    return chapterLock(this.levelDef.chapterId ?? id, campaignState.state) || (id === 'sc-engine' ? 'Seal the Engine' : 'Continue journey');
  }

  private activateGoal(): void {
    if (this.worldFrozen || this.finished || this.dying || roomTransitions.isTransitioning) return;
    const id = this.levelDef.id;
    if (id !== 'sc-engine' && this.levelDef.isSubRoom) {
      const hub = this.levelDef.chapterId ?? id;
      const door = this.level.roomDoors.find(d => d.targetRoomId === hub);
      if (door) door.tryEnter(id,(roomId,spawnId) => this.scene.restart({levelId:roomId,roomId,spawnId}));
      return;
    }
    if (id === '1-5') {
      const door = this.level.roomDoors.find(d => d.targetRoomId === 'sc-engine');
      if (door && campaignState.isBossDefeated('pale_keeper')) door.tryEnter(id,(roomId,spawnId) => this.scene.restart({levelId:roomId,roomId,spawnId}));
      else bus.emit('toast',{text:'Defeat the Pale Keeper first.'});
      return;
    }
    const locked = chapterLock(this.levelDef.chapterId ?? id,campaignState.state);
    if (locked) { bus.emit('toast',{text:locked,durationMs:2200}); return; }
    if (id === 'sc-engine' && !campaignState.hasSeenCutscene('CS14')) {
      this.playCutscene('CS14');
      return;
    }
    this.completeLevel();
  }

  private handleQuickConsumables(): void {
    if (input.consumeQuickVial()) {
      this.tryUseQuickConsumable('warmth_vial');
    }
    if (input.consumeQuickTonic()) {
      this.tryUseQuickConsumable('ember_tonic');
    }
  }

  private tryUseQuickConsumable(id: ConsumableId): void {
    const s = campaignState.state;
    s.warmth = gameState.lives;
    s.energy = gameState.ember;
    const res = useConsumable(s, id);
    if (!res.ok) {
      bus.emit('toast', { text: res.message, durationMs: 2200 });
      return;
    }
    if (res.healed && res.healed > 0) {
      gameState.heal(res.healed);
      audio.playHeal();
      this.burst(this.player.x, this.player.y, 0xffb347, 14);
    }
    if (res.energyRestored && res.energyRestored > 0) {
      gameState.setEnergy(s.energy, s.maxEnergy);
      if (this.player instanceof KioPlayer) {
        this.player.combat.energy = s.energy;
      }
      audio.playShard();
      this.burst(this.player.x, this.player.y, 0x67e8f9, 14);
    }
    this.emitInventorySnapshot();
    bus.emit('toast', { text: res.message, durationMs: 2400 });
    if (!campaignState.isJudgePreview) saveV2.save(s);
  }

  private applyCoinMagnet(delta: number): void {
    const bonuses = computeSeedBonuses(campaignState.state);
    if (bonuses.coinMagnetRadius <= 0) return;
    const step = (delta / 1000) * 320;
    for (const child of this.groups.coins.getChildren()) {
      const coin = child as Coin;
      if (!coin.active) continue;
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, coin.x, coin.y);
      if (dist > 4 && dist <= bonuses.coinMagnetRadius) {
        const angle = Phaser.Math.Angle.Between(coin.x, coin.y, this.player.x, this.player.y);
        coin.x += Math.cos(angle) * step;
        coin.y += Math.sin(angle) * step;
        coin.body?.reset(coin.x, coin.y);
      }
    }
  }

  /* ---------------------------------------------- narrative, quests & NPCs */

  private buildNarrativeView(): NarrativeStateView {
    const s = campaignState.state;
    return {
      flags: s.flags,
      defeatedBosses: s.defeatedBosses,
      unlockedAbilities: s.unlockedAbilities,
      keys: s.keys,
      seenCutscenes: s.seenCutscenes as CutsceneId[],
      relicsCount: Math.max(gameState.relics.length, s.echoRelics.length),
      currentBiome: this.currentBiome,
      questEngine,
    };
  }

  private buildNarrativeSink(): NarrativeEffectsSink {
    return {
      hasAppliedOneTime: (id) => campaignState.hasCollectedPickup(`story:${id}`),
      markAppliedOneTime: (id) => {
        campaignState.collectPickup(`story:${id}`);
      },
      onSetFlag: (flag, value) => {
        campaignState.setFlag(flag, value);
        if (flag === 'forge_lift_repaired') {
          this.level.roomDoors.forEach((d) => d.refreshVisualState());
        }
      },
      onGrantAbility: (abilityId: string) => {
        const ability = abilityId as AbilityId;
        if (campaignState.unlockAbility(ability)) {
          bus.emit('ability:unlocked', {
            ability,
            name: ability,
            description: 'Awakened through Elarune resonance.',
          });
        }
        this.syncPlayerLoadout();
      },
      onGrantItem: (itemId: string, amount = 1) => {
        addItem(campaignState.state, itemId, amount);
        this.emitInventorySnapshot();
      },
      onGrantCrowns: (amount: number) => {
        gameState.addCrowns(amount);
      },
      onStartQuest: (questId: QuestId) => {
        const q = questEngine.getState(questId);
        campaignState.setQuestState(questId, {
          status: q.status === 'completed' ? 'completed' : 'active',
          progress: 0,
          goal: 1,
        });
      },
      onCompleteQuest: (questId: QuestId) => {
        campaignState.setQuestState(questId, { status: 'completed', progress: 1, goal: 1 });
        audio.playQuestUpdate();
      },
      onOpenShop: (merchantId: NpcId, title: string) => {
        bus.emit('dialogue:close', {});
        bus.emit('shop:open', { merchantId, title });
      },
      onOpenUpgrade: (merchantId: NpcId, title: string) => {
        bus.emit('dialogue:close', {});
        bus.emit('shop:open', { merchantId, title });
      },
      onStartCutscene: (cutsceneId: CutsceneId) => {
        bus.emit('dialogue:close', {});
        this.playCutscene(cutsceneId, true);
      },
      onHealFull: () => {
        gameState.syncFromCampaign(true);
        bus.emit('lives:changed', { lives: gameState.lives, maxLives: gameState.maxLives });
        audio.playHeal();
      },
      onToast: (text: string) => {
        bus.emit('toast', { text });
      },
    };
  }

  private openNpcDialogue(npc: Npc): void {
    const view = dialogueEngine.startConversation(
      npc.npcId,
      this.buildNarrativeView(),
      this.buildNarrativeSink(),
    );
    this.emitDialogueView(view);
  }

  private handleDialogueChoice(choice: DialogueChoice): void {
    const stateView = this.buildNarrativeView();
    const sink = this.buildNarrativeSink();

    if (choice.id === '__continue__') {
      const next = dialogueEngine.advanceLine(stateView);
      if (next) {
        this.emitDialogueView(next);
      } else {
        bus.emit('dialogue:close', {});
      }
      return;
    }

    const res = dialogueEngine.selectChoice(choice.id, stateView, sink);
    if (res.closed || !res.view) {
      bus.emit('dialogue:close', {});
      this.refreshNpcDialogueAndBadges();
      if (!campaignState.isJudgePreview) saveV2.save(campaignState.state);
    } else {
      this.emitDialogueView(res.view);
    }
  }

  private emitDialogueView(view: ActiveDialogueView): void {
    bus.emit('dialogue:open', {
      npcId: view.npcId,
      speaker: view.speaker,
      role: view.role,
      portrait: view.portraitKey,
      text: view.text,
      nodeId: view.nodeId,
      choices: view.choices,
    });
  }

  private refreshNpcDialogueAndBadges(): void {
    const view = this.buildNarrativeView();
    for (const child of this.groups.npcs.getChildren()) {
      const npc = child as Npc;
      const lines = dialogueEngine.getQuickLines(npc.npcId, view);
      if (lines.length > 0) npc.setLines(lines);

      if (npc.npcService.startsWith('shop_') || npc.npcService === 'blade_upgrade') {
        npc.setQuestBadge('shop');
      } else {
        const hasTurnIn =
          (npc.npcId === 'sella' && questEngine.areObjectivesComplete('frostfall_bell')) ||
          (npc.npcId === 'aerin' && questEngine.areObjectivesComplete('whisperwood_roots')) ||
          (npc.npcId === 'echo' && questEngine.areObjectivesComplete('crystal_memories')) ||
          (npc.npcId === 'ivor' && questEngine.areObjectivesComplete('forge_conduits'));
        npc.setQuestBadge(hasTurnIn ? 'turnin' : 'none');
      }
    }
  }

  private tryActivateQuestNode(node: QuestNodeEntity): void {
    if (node.completed) return;
    const mode = campaignState.state.seasonMode;
    if (node.requiresMode && node.requiresMode !== mode) {
      const needed = node.requiresMode === 'kindle' ? '🔥 KINDLE' : '❄️ PRESERVE';
      bus.emit('toast', {
        text: `${node.label}: Toggle Seasonal Resonance (T) to ${needed} first!`,
        durationMs: 3000,
      });
      audio.playLever();
      return;
    }

    node.markCompleted();
    campaignState.setFlag(`node:${node.nodeId}`, true);
    campaignState.setFlag(`step:${node.questId}:${node.stepId}`, true);

    const sink = this.buildNarrativeSink();
    questEngine.startQuest(node.questId, sink);
    const objectiveId = node.questId === 'whisperwood_roots' ? 'roots_rescued' : node.questId === 'crystal_memories' ? 'memories_decoded' : node.questId === 'forge_conduits' ? 'conduits_repaired' : node.stepId;
    questEngine.recordProgress(node.questId, objectiveId, { nodeId: node.stepId }, sink);

    audio.playQuestUpdate();
    this.burst(node.x, node.y - 10, mode === 'kindle' ? 0xffb347 : 0x67e8f9, 16);
    bus.emit('toast', { text: `✦ ${node.label} resonated!`, durationMs: 3200 });

    // Special Finale check: in `sc-engine`, once both Preserve Fracture & Kindle Intact are done!
    if (
      node.questId === 'citadel_engine' &&
      campaignState.getFlag('step:citadel_engine:preserve_fracture') &&
      campaignState.getFlag('step:citadel_engine:kindle_intact')
    ) {
      campaignState.setFlag('engine_conduits_balanced', true);
      bus.emit('toast', {
        text: '✦ The Season Engine stabilizes! Approach the Core or Altar to seal Elarune.',
        durationMs: 4200,
      });
    }

    // Ember Forge 3 conduits -> auto repair lift shortcut back to Frostfall!
    if (node.questId === 'forge_conduits' && questEngine.areObjectivesComplete('forge_conduits')) {
      campaignState.setFlag('forge_lift_repaired', true);
      this.level.roomDoors.forEach((d) => d.refreshVisualState());
      bus.emit('toast', {
        text: '✦ All 3 Forge Conduits restored! The Repaired Lift to Frostfall is active.',
        durationMs: 4200,
      });
    }

    this.refreshNpcDialogueAndBadges();
    if (!campaignState.isJudgePreview) saveV2.save(campaignState.state);
  }

  private playCutscene(cutsceneId: CutsceneId, forceReplay = false): void {
    if (cutsceneDirector.isPlaying || !this.canWitnessMemory(cutsceneId)) return;
    const sink = this.buildNarrativeSink();
    const adapter = createCutsceneBusAdapter({
      camera: this.cameras.main,
      onLockInput: (locked) => this.setWorldFrozen(locked),
      onEnterMemory: (memoryId) => {
        const res = memorySession.enterMemory({
          memoryId,
          cutsceneId,
          returnRoomId: this.levelDef.id,
          returnSpawnId: campaignState.state.currentSpawnId,
          playerX: this.player.x,
          playerY: this.player.y,
          health: gameState.lives,
          maxHealth: gameState.maxLives,
          energy: gameState.ember,
          maxEnergy: gameState.maxEmber,
          seasonMode: campaignState.state.seasonMode,
          crowns: campaignState.state.crowns,
          inventory: { ...campaignState.state.inventory },
          keys: [...campaignState.state.keys],
          equippedSeeds: [...campaignState.state.equippedSeeds],
        });
        return res.snapshot;
      },
      onWaitForInput: ({cutsceneId: id, prompt, choices}) => {
        bus.emit('cutscene:beat', {cutsceneId:id, text: prompt + (choices?.length ? "\n" + choices.map((c,i)=>`${i+1}. ${c.label}`).join("  ·  ") : "") + "\n[Enter] Continue", index:1,total:1});
      },
      onReturnFromMemory: () => {
        const restored = memorySession.completeMemory();
        if (restored) {
          gameState.lives = Math.max(1, restored.health);
          gameState.ember = restored.energy;
        }
      },
      onEnd: ({ cutsceneId: endedId, aborted }) => {
        if (aborted) return;
        campaignState.markCutsceneSeen(endedId);
        if (endedId === 'CS14' && this.levelDef.id === 'sc-engine' && !chapterLock('1-5',campaignState.state)) { this.setWorldFrozen(false); this.completeLevel(); }
        musicDirector.playBiome(this.currentBiome);
        this.syncPlayerLoadout();
        this.refreshNpcDialogueAndBadges();
        this.level.roomDoors.forEach((d) => d.refreshVisualState());
        if (!campaignState.isJudgePreview) saveV2.save(campaignState.state);
      },
    });

    cutsceneDirector.play(cutsceneId, {
      forceReplay,
      sink,
      questEngine,
      memorySession,
      adapter,
    });
  }

  /* ------------------------------------------------------- interactions */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin(3);
    if (this.player instanceof KioPlayer) {
      this.player.combat.energy = Math.min(
        this.player.combat.maxEnergy,
        this.player.combat.energy + 4,
      );
      gameState.setEnergy(this.player.combat.energy, this.player.combat.maxEnergy);
    }
    this.burst(coin.x, coin.y, 0xffd27d, 6);
  }

  private handleItemPickup(pickup: ItemPickupEntity): void {
    if (!pickup.consume()) return;

    const s = campaignState.state;
    const def = getItemDef(pickup.itemId);
    audio.playRelic();
    this.burst(pickup.x, pickup.y, 0xffe49e, 16);

    if (pickup.itemId === 'heart_fragment') {
      const res = campaignState.addHeartFragment(pickup.pickupId);
      gameState.syncFromCampaign(false);
      if (res.upgraded) {
        gameState.lives = gameState.maxLives;
        bus.emit('lives:changed', { lives: gameState.lives, maxLives: gameState.maxLives });
        bus.emit('toast', {
          text: `✦ Heart Forged! Max Warmth increased to ${gameState.maxLives}!`,
          durationMs: 4200,
        });
      } else {
        const rem = HEART_FRAGMENTS_PER_UPGRADE - (s.heartFragments % HEART_FRAGMENTS_PER_UPGRADE);
        bus.emit('toast', {
          text: `✦ Heart Fragment collected (${rem} more for +1 Max Warmth)`,
          durationMs: 3200,
        });
      }
    } else if (pickup.itemId === 'bell_fragment') {
      const res = campaignState.addBellFragment(pickup.pickupId);
      gameState.syncFromCampaign(false);
      if (res.upgraded) {
        bus.emit('energy:changed', { energy: gameState.ember, maxEnergy: gameState.maxEmber });
        bus.emit('toast', {
          text: `✦ Resonance Bell Forged! Max Ember Energy increased to ${gameState.maxEmber}!`,
          durationMs: 4200,
        });
      } else {
        const rem = BELL_FRAGMENTS_PER_UPGRADE - (s.bellFragments % BELL_FRAGMENTS_PER_UPGRADE);
        bus.emit('toast', {
          text: `✦ Bell Fragment collected (${rem} more for +20 Max Energy)`,
          durationMs: 3200,
        });
      }
    } else {
      campaignState.collectPickup(pickup.pickupId);
      addItem(s, pickup.itemId, pickup.amount);
      if (isEmberSeed(pickup.itemId)) {
        bus.emit('toast', {
          text: `✦ Ember Seed Found: ${def?.name ?? pickup.itemId} — Equip in Bag [I]!`,
          durationMs: 3800,
        });
      } else {
        bus.emit('toast', {
          text: `✦ Collected ${def?.name ?? pickup.itemId} x${pickup.amount}`,
          durationMs: 2800,
        });
      }
    }

    this.syncPlayerLoadout();
    this.emitInventorySnapshot();
    if (!campaignState.isJudgePreview) saveV2.save(s);
  }

  private handleEnemy(enemy: Enemy): void {
    if (this.worldFrozen || !enemy.alive) return;

    const player = this.player;
    const stomping =
      enemy.canStomp &&
      player.body.velocity.y > 40 &&
      player.body.bottom <= enemy.body.top + 20;

    if (stomping) {
      const outcome = enemy.takeDamage(12, player.x, this.time.now, true);
      player.bounce();
      if (outcome === 'killed' && !enemy.isBoss) this.rewardStandardEnemyKill(enemy);
      if (player instanceof KioPlayer) player.registerCombatHit(outcome === 'killed');
      this.burst(enemy.x, enemy.y, 0x8ceeff, 8);
      if (!gameState.reducedMotion) this.cameras.main.shake(70, 0.0035);
      return;
    }

    // Combat 2.0 Winter Parry intercept!
    if (player instanceof KioPlayer) {
      const res = player.tryReceiveHit(
        {
          fromX: enemy.x,
          damage: enemy.contactDamage,
          isProjectile: false,
        },
        this.time.now,
      );
      if (res.parried && res.parry) {
        this.hitstopUntil = this.time.now + 60;
        enemy.onParried(
          res.parry.counterDamage,
          res.parry.counterPoise,
          player.x,
          this.time.now,
        );
        this.burst(player.x, player.y, 0x8ceeff, 14);
        if (!enemy.alive && !enemy.isBoss) this.rewardStandardEnemyKill(enemy);
        return;
      }
      if (!res.applied) return;
      this.burst(player.x, player.y, 0xff6b6b, 6);
      if (!gameState.reducedMotion) this.cameras.main.shake(100, 0.005);
      if (!gameState.loseLife(res.damageTaken)) this.dieAndRestartOrGameOver();
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 6);
    if (!gameState.reducedMotion) this.cameras.main.shake(100, 0.005);
    if (!gameState.loseLife()) this.dieAndRestartOrGameOver();
  }

  private handleEnemyProjectileHit(proj: Phaser.Physics.Arcade.Image): void {
    if (this.worldFrozen) return;
    const player = this.player;
    if (player instanceof KioPlayer) {
      const res = player.tryReceiveHit(
        {
          fromX: proj.x,
          damage: 1,
          isProjectile: true,
        },
        this.time.now,
      );
      if (res.parried) {
        this.hitstopUntil = this.time.now + 52;
        this.burst(proj.x, proj.y, 0x8ceeff, 12);
        proj.destroy();
        return;
      }
      if (!res.applied) return;
      proj.destroy();
      this.burst(player.x, player.y, 0xff6b6b, 6);
      if (!gameState.reducedMotion) this.cameras.main.shake(90, 0.005);
      if (!gameState.loseLife(res.damageTaken)) this.dieAndRestartOrGameOver();
      return;
    }

    if (player.hurt(proj.x, this.time.now)) {
      proj.destroy();
      this.burst(player.x, player.y, 0xff6b6b, 6);
      if (!gameState.reducedMotion) this.cameras.main.shake(90, 0.005);
      if (!gameState.loseLife()) this.dieAndRestartOrGameOver();
    }
  }

  private handleBossVictory(bossId: BossId, bossName: string): void {
    const reward = BOSS_REWARDS[bossId];

    // Boss Rematch mode: finish cleanly into ResultScene without mutating story flags
    if (this.bossRematchMode) {
      audio.playVictory();
      this.time.delayedCall(900, () => {
        if (!this.scene.isActive()) return;
        this.finishRun('complete', bossId);
      });
      return;
    }

    const firstDefeat = campaignState.markBossDefeated(bossId);
    if (firstDefeat && reward) {
      campaignState.grantKey(reward.key);
      for (const ab of reward.abilities) {
        campaignState.unlockAbility(ab);
      }
      if (reward.flag) campaignState.setFlag(reward.flag, true);
      // Next region only unlocks after its preceding puzzle and story gates are satisfied.
      addItem(campaignState.state, 'warmth_vial', 1);
      addItem(campaignState.state, 'ember_tonic', 1);
      const rare = ({frost_warden:'warm_thread',rootbound_beast:'root_grip',crystal_sentinel_prime:'deep_lens',forge_warden:'quick_wick',pale_keeper:'winter_guard'} as const)[bossId];
      addItem(campaignState.state, rare, 1);
      bus.emit('toast', {text: `Relic earned · ${getItemDef(rare)?.name ?? rare} · Equip in Bag [I]`});
    }

    // Award Ember Crowns into CampaignState wallet and broadcast authoritative balance
    const boss = this.level.bosses.find((b) => b.bossId === bossId);
    const crownsGain = firstDefeat ? (boss?.crownsDrop ?? 100) : 25;
    gameState.addCrowns(crownsGain);
    gameState.recordBossDefeat(bossName, bossId);

    // Sync quest engine & doors
    const sink = this.buildNarrativeSink();
    questEngine.syncFromWorld(
      {
        defeatedBosses: campaignState.state.defeatedBosses,
        flags: campaignState.state.flags,
      },
      sink,
    );

    this.syncPlayerLoadout();
    this.emitInventorySnapshot();
    this.refreshNpcDialogueAndBadges();
    this.level.roomDoors.forEach((d) => d.refreshVisualState());
    if (!campaignState.isJudgePreview) saveV2.save(campaignState.state);

    // Play the canonical boss victory cutscene (CS03, CS05, CS07, CS09, CS12)
    if (reward && !campaignState.hasSeenCutscene(reward.cutsceneId)) {
      this.time.delayedCall(850, () => {
        if (this.scene.isActive() && !this.finished) {
          this.playCutscene(reward.cutsceneId);
        }
      });
    }
  }

  private damagePlayerFromHazard(fromX: number): void {
    if (this.worldFrozen) return;
    if (!this.player.hurt(fromX, this.time.now)) return;
    this.burst(this.player.x, this.player.y, 0xff6b6b, 7);
    if (!gameState.reducedMotion) this.cameras.main.shake(110, 0.006);
    if (!gameState.loseLife()) this.dieAndRestartOrGameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0x9effc8, 8);
  }

  /* ------------------------------------------------------------- state */

  private fallIntoPit(): void {
    if (this.dying || this.finished) return;
    gameState.recordDeath();
    const alive = gameState.loseLife();
    if (!gameState.reducedMotion) this.cameras.main.shake(140, 0.008);

    if (alive && gameState.checkpoint && gameState.checkpoint.levelId === this.levelDef.id) {
      audio.playHurt();
      this.ropeClimbing = false;
      this.player.body.setAllowGravity(true);
      this.player.body.reset(gameState.checkpoint.x, gameState.checkpoint.y);
      this.burst(gameState.checkpoint.x, gameState.checkpoint.y, 0xffb347, 14);
      bus.emit('toast', { text: 'Returned to the Checkpoint Hearth.' });
      return;
    }

    this.dying = true;
    this.player.kill();
    this.time.delayedCall(720, () => {
      if (alive) {
        this.scene.restart({
          levelId: this.levelDef.id,
          bossRematch: this.bossRematchMode,
          bossId: this.rematchBossId,
        });
      } else {
        this.gameOver();
      }
    });
  }

  private dieAndRestartOrGameOver(): void {
    if (this.dying || this.finished) return;
    this.dying = true;
    gameState.recordDeath();
    campaignState.onPlayerDeath();
    this.player.kill();
    if (!gameState.reducedMotion) this.cameras.main.shake(160, 0.01);

    this.time.delayedCall(780, () => {
      this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    const chapter = this.levelDef.chapterId ?? this.levelDef.id;
    if (chapterLock(chapter,campaignState.state) || (chapter === '1-5' && this.levelDef.id !== 'sc-engine')) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;
    audio.playVictory();

    const chapterId = this.levelDef.chapterId ?? this.levelDef.id;
    const isFinalEngine = this.levelDef.id === '1-5' || this.levelDef.id === 'sc-engine';

    if (!campaignState.isJudgePreview) save.recordBest(chapterId, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });
    const next = nextLevel(chapterId);
    if (next) {
      if (!campaignState.isJudgePreview) save.unlock(next.id);
      campaignState.unlockChapter(next.id);
    }

    campaignState.markChapterCompleted(chapterId);
    if (isFinalEngine) {
      campaignState.setFlag('ending_reached', true);
      // CS14 is played by activateGoal before completion.
    }
    if (!campaignState.isJudgePreview && !this.bossRematchMode) {
      saveV2.save(campaignState.state);
    }

    bus.emit('level:complete', {
      levelId: chapterId,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    this.burst(this.player.x, this.player.y - 24, 0xffe49e, 22);
    if (!gameState.reducedMotion) this.cameras.main.flash(240, 240, 248, 255);

    this.time.delayedCall(580, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome'], rematchBossId?: BossId): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const chapterId = this.levelDef.chapterId ?? this.levelDef.id;
    const isEnding =
      outcome === 'complete' &&
      !rematchBossId &&
      (this.levelDef.id === '1-5' || this.levelDef.id === 'sc-engine');

    const result: RunResult = {
      outcome,
      levelId: chapterId,
      coins: gameState.coins,
      crowns: campaignState.state.crowns,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      relics: Math.max(gameState.relics.length, campaignState.state.echoRelics.length),
      bossesDefeated: Math.max(
        gameState.bossesDefeated.length,
        campaignState.state.defeatedBosses.length,
      ),
      elapsedMs: gameState.elapsedMs(),
      isEnding,
      rematchBossId,
      endingFlags: Object.keys(campaignState.state.flags).filter((k) => campaignState.state.flags[k]),
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  private async triggerLanternHint(): Promise<void> {
    if (this.finished || this.dying) return;
    const theme = resolveTheme(this.levelDef.theme);
    const { text } = await requestLanternWhisper({
      levelName: this.levelDef.name,
      biome: theme.id,
      deaths: gameState.levelDeaths,
      lives: gameState.lives,
      ember: gameState.ember,
    });
    if (this.scene.isActive()) {
      bus.emit('toast', { text });
    }
  }

  /* -------------------------------------------------------- platform ride */

  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private burst(x: number, y: number, tint: number, quantity: number): void {
    if (!this.textures.exists(TEX.particle)) return;
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 190, max: 350 },
      lifespan: 420,
      gravityY: 500,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}

// Re-export Boss/RoomNode helpers if needed by callers
export { Boss, getRoomNode };
