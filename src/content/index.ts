import Phaser from 'phaser';
import { campaignState } from '@/campaign/CampaignState';
import { DEPTH, GAME } from '@/config/game';
import { PACK } from '@/core/packAssets';
import { registerEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { RoomDoor } from '@/entities/RoomDoor';
import { SeasonGate } from '@/entities/SeasonGate';
import {
  CrystalSentinelPrime,
  ForgeWarden,
  FrostWarden,
  PaleKeeper,
  RootboundBeast,
} from '@/entities/enemies/Bosses';
import {
  AshSparkDrone,
  BriarthornCrawler,
  CitadelSentry,
  CrystalSentinel,
  EchoPhantom,
  Frostling,
  FurnaceBrute,
  GearboundWalker,
  HushWisp,
  OathboundKnight,
  PrismCaster,
  RootMimic,
  ShardHarrier,
  SnowStalker,
  SporeMoth,
} from '@/entities/enemies/ElaruneEnemies';
import { Walker } from '@/entities/enemies/Walker';
import {
  AncientLever,
  BreakableIceWall,
  CheckpointHearth,
  CrystalBeamHazard,
  EmberVentHazard,
  RelicPickup,
  SealedGate,
  WindUpdraft,
  spawnBiomeProp,
} from '@/entities/WorldMechanics';
import { getItemDef } from '@/items/ItemCatalog';
import type { SeasonMechanismKind } from '@/systems/SeasonResonance';
import type { CutsceneId, GateRequirement, NpcId, QuestId, SeasonMode } from '@/types';

/* ------------------------------------------- V2 Interactive World Entities */

/** Glowing memory shard / echo plinth that launches a playable flashback cutscene. */
export class MemoryTriggerEntity extends Phaser.GameObjects.Container {
  readonly triggerId: string;
  readonly cutsceneId: CutsceneId;
  readonly label: string;

  private ring: Phaser.GameObjects.Arc;
  private promptText: Phaser.GameObjects.Text;
  private activated = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    opts: { id: string; cutsceneId: CutsceneId; label?: string },
  ) {
    super(scene, x, y);
    this.triggerId = opts.id;
    this.cutsceneId = opts.cutsceneId;
    this.label = opts.label ?? `Echo Memory (${opts.cutsceneId})`;
    this.activated = campaignState.hasSeenCutscene(this.cutsceneId);

    this.ring = scene.add
      .circle(0, -10, 22, 0xc4b5fd, 0.18)
      .setStrokeStyle(2, 0xe9d5ff, 0.85);
    this.add(this.ring);

    const tex = scene.textures.exists(PACK.icons.echoRelic) ? PACK.icons.echoRelic : TEX.orb;
    const icon = scene.add.image(0, -10, tex, 0).setScale(0.95);
    this.add(icon);

    this.promptText = scene.add
      .text(0, -44, `[E] ${this.label}`, {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#f3e8ff',
        backgroundColor: '#1e1b4be0',
        padding: { x: 7, y: 3 },
        align: 'center',
      })
      .setOrigin(0.5, 1)
      .setVisible(false);
    this.add(this.promptText);

    this.setDepth(DEPTH.items + 1);
    scene.add.existing(this);

    scene.tweens.add({
      targets: icon,
      y: -16,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.refreshVisual();
  }

  setNearPlayer(near: boolean): void {
    this.promptText.setVisible(near);
    this.ring.setFillStyle(this.activated ? 0x94a3b8 : 0xc4b5fd, near ? 0.34 : 0.16);
  }

  markTriggered(): void {
    this.activated = true;
    this.refreshVisual();
  }

  refreshVisual(): void {
    const suffix = this.activated ? ' (Replay)' : '';
    this.promptText.setText(`[E] ${this.label}${suffix}`);
    this.ring.setStrokeStyle(2, this.activated ? 0x94a3b8 : 0xe9d5ff, this.activated ? 0.55 : 0.9);
  }
}

/** Interactive regional quest shrine / conduit / root node. */
export class QuestNodeEntity extends Phaser.GameObjects.Container {
  readonly nodeId: string;
  readonly questId: QuestId;
  readonly stepId: string;
  readonly label: string;
  readonly requiresMode?: SeasonMode;

  completed = false;
  private orb: Phaser.GameObjects.Arc;
  private badge: Phaser.GameObjects.Text;
  private promptText: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    opts: {
      id: string;
      questId: QuestId;
      stepId: string;
      label?: string;
      requiresMode?: SeasonMode;
    },
  ) {
    super(scene, x, y);
    this.nodeId = opts.id;
    this.questId = opts.questId;
    this.stepId = opts.stepId;
    this.label = opts.label ?? 'Resonance Shrine';
    this.requiresMode = opts.requiresMode;
    this.completed = campaignState.getFlag(`node:${this.nodeId}`);

    const baseColor =
      this.requiresMode === 'preserve'
        ? 0x67e8f9
        : this.requiresMode === 'kindle'
          ? 0xfbbf24
          : 0x93c5fd;

    this.orb = scene.add
      .circle(0, -10, 18, baseColor, 0.25)
      .setStrokeStyle(2, baseColor, 0.95);
    this.add(this.orb);

    const glyph =
      this.requiresMode === 'preserve' ? '❄️' : this.requiresMode === 'kindle' ? '🔥' : '✦';
    this.badge = scene.add
      .text(0, -10, glyph, {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#ffffff',
        stroke: '#0b1628',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.add(this.badge);

    this.promptText = scene.add
      .text(0, -40, '', {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#fef3c7',
        backgroundColor: '#0f172ae0',
        padding: { x: 7, y: 3 },
        align: 'center',
      })
      .setOrigin(0.5, 1)
      .setVisible(false);
    this.add(this.promptText);

    this.setDepth(DEPTH.items + 1);
    scene.add.existing(this);

    scene.tweens.add({
      targets: this.orb,
      scale: 1.12,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.refreshVisual();
  }

  setNearPlayer(near: boolean, currentMode: SeasonMode): void {
    if (this.completed) {
      this.promptText.setText(`✓ ${this.label}`);
      this.promptText.setColor('#86efac');
    } else if (this.requiresMode && this.requiresMode !== currentMode) {
      const needed = this.requiresMode === 'kindle' ? '🔥 KINDLE (T)' : '❄️ PRESERVE (T)';
      this.promptText.setText(`${this.label} · Needs ${needed}`);
      this.promptText.setColor('#fed7aa');
    } else {
      this.promptText.setText(`[E] ${this.label}`);
      this.promptText.setColor('#fef3c7');
    }
    this.promptText.setVisible(near);
  }

  markCompleted(): void {
    this.completed = true;
    this.refreshVisual();
  }

  refreshVisual(): void {
    if (this.completed) {
      this.orb.setFillStyle(0x34d399, 0.35).setStrokeStyle(2, 0x86efac, 1);
      this.badge.setText('✓');
    }
  }
}

/** One-time persistent world pickup (`pickup.item`) for fragments, vials, tonics, and Ember Seeds. */
export class ItemPickupEntity extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly pickupId: string;
  readonly itemId: string;
  readonly amount: number;
  collected = false;
  private glow: Phaser.GameObjects.Arc;
  private caption: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    opts: { id: string; itemId: string; amount?: number },
  ) {
    const iconKey = resolveItemTexture(scene, opts.itemId);
    super(scene, x, y - 6, iconKey, 0);

    this.pickupId = opts.id;
    this.itemId = opts.itemId;
    this.amount = Math.max(1, opts.amount ?? 1);

    const def = getItemDef(this.itemId);
    const tint =
      this.itemId === 'heart_fragment'
        ? 0xfb7185
        : this.itemId === 'bell_fragment'
          ? 0x67e8f9
          : this.itemId === 'warmth_vial'
            ? 0xffb347
            : this.itemId === 'ember_tonic'
              ? 0x7dd3fc
              : 0xd8b4fe;

    this.glow = scene.add
      .circle(x, y - 6, 17, tint, 0.22)
      .setStrokeStyle(1.5, tint, 0.8)
      .setDepth(DEPTH.items - 1);

    this.caption = scene.add
      .text(x, y - 28, def?.name ?? this.itemId, {
        fontFamily: GAME.FONT,
        fontSize: '10px',
        color: '#f8fafc',
        stroke: '#09111f',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.items + 1)
      .setAlpha(0.85);

    this.setDepth(DEPTH.items);
    this.setScale(0.95);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.body.setAllowGravity(false);
    this.body.setCircle(14, Math.max(0, this.width / 2 - 14), Math.max(0, this.height / 2 - 14));

    scene.tweens.add({
      targets: [this, this.glow],
      y: y - 12,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.once('destroy', () => {
      this.glow?.destroy();
      this.caption?.destroy();
    });
  }

  consume(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.glow.destroy();
    this.caption.destroy();
    this.destroy();
    return true;
  }
}

function resolveItemTexture(scene: Phaser.Scene, itemId: string): string {
  const map: Record<string, string> = {
    warmth_vial: PACK.icons.warmthVial,
    ember_tonic: PACK.icons.echoRelic,
    heart_fragment: PACK.icons.heartCrystal,
    bell_fragment: PACK.icons.sigilCrystal,
    warm_thread: PACK.icons.emberSeed,
    quick_wick: PACK.icons.emberSeed,
    winter_guard: PACK.icons.emberSeed,
    deep_lens: PACK.icons.emberSeed,
    root_grip: PACK.icons.emberSeed,
    coin_magnet: PACK.icons.emberSeed,
  };
  const desired = map[itemId] ?? PACK.icons.emberSeed;
  return scene.textures.exists(desired) ? desired : TEX.coin;
}

/**
 * Decodify: The Last Ember (V2) — Complete Entity Registry
 *
 * Registers every V1 starter entity (100% compatibility) plus all 15 Elarune
 * enemies, 5 multi-phase bosses, 7 story NPCs, RoomDoors, SeasonGates/Streams,
 * MemoryTriggers, QuestNodes, ItemPickups, checkpoints, levers, gates, hazards,
 * wind updrafts, and relics.
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));
registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));
registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  const charId = typeof spec.character === 'string' ? (spec.character as NpcId) : 'sella';
  return new Npc(scene, spec.x, spec.y, {
    npcId: charId,
    name: String(spec.name ?? 'Keeper'),
    role: typeof spec.role === 'string' ? spec.role : undefined,
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    character: charId,
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------------ All 7 Story NPCs */

registerEntity('npc.sella', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    npcId: 'sella',
    name: String(spec.name ?? 'Sella the Snowkeeper'),
    role: 'Snowkeeper of Frostfall',
    character: 'sella',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Your lantern still burns... then the old warmth is not gone.',
          'Press T to shift between Kindle and Preserve, and climb the Bell Tower.',
        ],
  });
});

registerEntity('npc.aerin', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    npcId: 'aerin',
    name: String(spec.name ?? 'Root-Mother Aerin'),
    role: 'Guardian of Whisperwood',
    character: 'aerin',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Winter did not kill the roots. It only made them sleep.',
          'Awaken the three living roots — and ask why the ice spared them.',
        ],
  });
});

registerEntity('npc.echo', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    npcId: 'echo',
    name: String(spec.name ?? 'The Echo'),
    role: 'Forgotten Witness of Elarune',
    character: 'echo',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'You seek spring in a locked world. Ask first why it was locked.',
          'The Heart Crystal fractured before the first snow ever fell.',
        ],
  });
});

registerEntity('npc.ivor', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    npcId: 'ivor',
    name: String(spec.name ?? 'Ivor the Mechanist'),
    role: 'Lost Mechanist of Ember Forge',
    character: 'ivor',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'People blame the cold. Fools. The cold came after the wound.',
          'Bring me Ember Crowns and I will reforge your blade for the climb ahead.',
        ],
  });
});

registerEntity('npc.tavi', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    npcId: 'tavi',
    name: String(spec.name ?? 'Tavi the Cartographer'),
    role: 'Traveling Cartographer',
    character: 'tavi',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Mapping Elarune one lantern-step at a time! Press E for regional maps.',
          'Press M or Tab to inspect every connected chamber you discover.',
        ],
  });
});

registerEntity('npc.brann', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    npcId: 'brann',
    name: String(spec.name ?? 'Brann the Ember Merchant'),
    role: 'Ember Merchant',
    character: 'brann',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Ember Crowns spend well in cold weather! Press E to browse my wares.',
          'Warmth Vials, Ember Tonics, and Ember Seeds — stock grows as realms thaw.',
        ],
  });
});

registerEntity('npc.pale_keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    npcId: 'pale_keeper',
    name: String(spec.name ?? 'The Pale Keeper'),
    role: 'Warden of the Eternal Seal',
    character: 'pale_keeper',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'You believe I ended the seasons. You have not seen what sleeps beneath them.',
          'Winter was the lock. The Engine was the door.',
        ],
  });
});

/* ------------------------------------------- All 15 Enemy Archetypes */

registerEntity('enemy.frostling', (scene, spec) => new Frostling(scene, spec.x, spec.y));
registerEntity('enemy.wisp', (scene, spec) => new HushWisp(scene, spec.x, spec.y));
registerEntity('enemy.stalker', (scene, spec) => new SnowStalker(scene, spec.x, spec.y));

registerEntity('enemy.briarthorn', (scene, spec) => new BriarthornCrawler(scene, spec.x, spec.y));
registerEntity('enemy.spore_moth', (scene, spec) => new SporeMoth(scene, spec.x, spec.y));
registerEntity('enemy.root_mimic', (scene, spec) => new RootMimic(scene, spec.x, spec.y));

registerEntity('enemy.sentinel', (scene, spec) => new CrystalSentinel(scene, spec.x, spec.y));
registerEntity('enemy.prism_caster', (scene, spec) => new PrismCaster(scene, spec.x, spec.y));
registerEntity('enemy.echo_phantom', (scene, spec) => new EchoPhantom(scene, spec.x, spec.y));

registerEntity('enemy.drone', (scene, spec) => new AshSparkDrone(scene, spec.x, spec.y));
registerEntity('enemy.gearbound', (scene, spec) => new GearboundWalker(scene, spec.x, spec.y));
registerEntity('enemy.furnace_brute', (scene, spec) => new FurnaceBrute(scene, spec.x, spec.y));

registerEntity('enemy.citadel_sentry', (scene, spec) => new CitadelSentry(scene, spec.x, spec.y));
registerEntity('enemy.shard_harrier', (scene, spec) => new ShardHarrier(scene, spec.x, spec.y));
registerEntity('enemy.oathbound_knight', (scene, spec) => new OathboundKnight(scene, spec.x, spec.y));

/* ------------------------------------------- All 5 Multi-Phase Bosses */

registerEntity(
  'boss.frost',
  (scene, spec) =>
    new FrostWarden(scene, spec.x, spec.y, typeof spec.gateId === 'string' ? spec.gateId : undefined),
);
registerEntity(
  'boss.root',
  (scene, spec) =>
    new RootboundBeast(
      scene,
      spec.x,
      spec.y,
      typeof spec.gateId === 'string' ? spec.gateId : undefined,
    ),
);
registerEntity(
  'boss.crystal',
  (scene, spec) =>
    new CrystalSentinelPrime(
      scene,
      spec.x,
      spec.y,
      typeof spec.gateId === 'string' ? spec.gateId : undefined,
    ),
);
registerEntity(
  'boss.forge',
  (scene, spec) =>
    new ForgeWarden(scene, spec.x, spec.y, typeof spec.gateId === 'string' ? spec.gateId : undefined),
);
registerEntity(
  'boss.pale',
  (scene, spec) =>
    new PaleKeeper(scene, spec.x, spec.y, typeof spec.gateId === 'string' ? spec.gateId : undefined),
);

/* ------------------------------------------- V2 Metroidvania Entities */

registerEntity('room.door', (scene, spec) => {
  return new RoomDoor(scene, spec.x, spec.y, {
    doorId: String(spec.doorId ?? `door-${Math.round(spec.x)}-${Math.round(spec.y)}`),
    targetRoomId: String(spec.targetRoomId ?? '1-1'),
    targetSpawnId: String(spec.targetSpawnId ?? 'start'),
    label: typeof spec.label === 'string' ? spec.label : undefined,
    direction:
      spec.direction === 'left' ||
      spec.direction === 'right' ||
      spec.direction === 'up' ||
      spec.direction === 'down' ||
      spec.direction === 'portal'
        ? spec.direction
        : 'portal',
    requires:
      spec.requires && typeof spec.requires === 'object'
        ? (spec.requires as GateRequirement)
        : undefined,
  });
});

registerEntity('season.gate', (scene, spec) => {
  const widthTiles = Math.max(1, Number(spec.width ?? 1));
  const heightTiles = Math.max(1, Number(spec.height ?? 3));
  // Align bottom of tall barriers/vents flush with the authored floor tile
  const centerY = spec.y - ((heightTiles - 1) * GAME.TILE_SIZE) / 2;
  const centerX = widthTiles > 1 ? spec.x + ((widthTiles - 1) * GAME.TILE_SIZE) / 2 : spec.x;
  return new SeasonGate(scene, centerX, centerY, {
    id: typeof spec.id === 'string' ? spec.id : undefined,
    mode: spec.mode === 'preserve' ? 'preserve' : 'kindle',
    kind: (typeof spec.kind === 'string' ? spec.kind : 'ice_barrier') as SeasonMechanismKind,
    widthTiles,
    heightTiles,
    text: typeof spec.text === 'string' ? spec.text : undefined,
    flagOnReveal: typeof spec.flagOnReveal === 'string' ? spec.flagOnReveal : undefined,
  });
});

registerEntity('season.stream', (scene, spec) => {
  const widthTiles = Math.max(1, Number(spec.width ?? 4));
  const heightTiles = Math.max(1, Number(spec.height ?? 1));
  // Stream gaps in authored maps span [tx-1 .. tx+2], so exact horizontal center is spec.x + 16px
  const centerX = widthTiles === 4 ? spec.x + GAME.TILE_SIZE / 2 : spec.x;
  return new SeasonGate(scene, centerX, spec.y, {
    id: typeof spec.id === 'string' ? spec.id : undefined,
    mode: 'preserve',
    kind: 'stream_bridge',
    widthTiles,
    heightTiles,
  });
});

registerEntity('memory.trigger', (scene, spec) => {
  return new MemoryTriggerEntity(scene, spec.x, spec.y, {
    id: String(spec.id ?? `mem-${Math.round(spec.x)}`),
    cutsceneId: (typeof spec.cutsceneId === 'string' ? spec.cutsceneId : 'CS02') as CutsceneId,
    label: typeof spec.label === 'string' ? spec.label : undefined,
  });
});

registerEntity('quest.node', (scene, spec) => {
  return new QuestNodeEntity(scene, spec.x, spec.y, {
    id: String(spec.id ?? `qnode-${Math.round(spec.x)}`),
    questId: (typeof spec.questId === 'string' ? spec.questId : 'frostfall_bell') as QuestId,
    stepId: String(spec.stepId ?? 'step_1'),
    label: typeof spec.label === 'string' ? spec.label : undefined,
    requiresMode:
      spec.requiresMode === 'kindle' || spec.requiresMode === 'preserve'
        ? spec.requiresMode
        : undefined,
  });
});

registerEntity('pickup.item', (scene, spec) => {
  const pickupId = String(spec.id ?? `pickup-${Math.round(spec.x)}-${Math.round(spec.y)}`);
  return new ItemPickupEntity(scene, spec.x, spec.y, {
    id: pickupId,
    itemId: String(spec.itemId ?? 'warmth_vial'),
    amount: Number(spec.amount ?? 1),
  });
});

/* ------------------------------------------------------ World Mechanics */

registerEntity(
  'checkpoint',
  (scene, spec) =>
    new CheckpointHearth(
      scene,
      spec.x,
      spec.y,
      typeof spec.label === 'string' ? spec.label : 'Checkpoint Hearth',
    ),
);

registerEntity('icewall', (scene, spec) => new BreakableIceWall(scene, spec.x, spec.y));

registerEntity(
  'lever',
  (scene, spec) => new AncientLever(scene, spec.x, spec.y, String(spec.gateId ?? 'gate-1')),
);

registerEntity(
  'gate',
  (scene, spec) =>
    new SealedGate(
      scene,
      spec.x,
      spec.y,
      String(spec.gateId ?? 'gate-1'),
      typeof spec.style === 'string' ? spec.style : 'frost',
    ),
);

registerEntity(
  'hazard.beam',
  (scene, spec) =>
    new CrystalBeamHazard(
      scene,
      spec.x,
      spec.y,
      Number(spec.length ?? 4),
      Number(spec.cycleMs ?? 2800),
      Number(spec.phase ?? 0),
    ),
);

registerEntity(
  'hazard.vent',
  (scene, spec) =>
    new EmberVentHazard(
      scene,
      spec.x,
      spec.y,
      Number(spec.height ?? 3),
      Number(spec.cycleMs ?? 2600),
      Number(spec.phase ?? 0),
    ),
);

registerEntity(
  'wind',
  (scene, spec) =>
    new WindUpdraft(scene, spec.x, spec.y, Number(spec.width ?? 2), Number(spec.height ?? 6)),
);

registerEntity(
  'relic',
  (scene, spec) =>
    new RelicPickup(scene, spec.x, spec.y, {
      id: String(spec.id ?? `relic-${Math.round(spec.x)}`),
      name: String(spec.name ?? 'Echo Relic'),
      kind: (spec.kind as 'vial' | 'echo' | 'seed' | 'sigil') ?? 'echo',
      icon:
        typeof spec.icon === 'string' && spec.icon in PACK.icons
          ? (spec.icon as keyof typeof PACK.icons)
          : 'echoRelic',
      lore: typeof spec.lore === 'string' ? spec.lore : undefined,
      gateId: typeof spec.gateId === 'string' ? spec.gateId : undefined,
    }),
);

registerEntity('prop', (scene, spec) => {
  const key =
    typeof spec.prop === 'string' && spec.prop in PACK.props
      ? (spec.prop as keyof typeof PACK.props)
      : 'snowPine';
  return spawnBiomeProp(scene, spec.x, spec.y, key);
});
