import Phaser from 'phaser';
import { campaignState } from '@/campaign/CampaignState';
import { DEPTH, GAME } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import {
  ItemPickupEntity,
  MemoryTriggerEntity,
  QuestNodeEntity,
} from '@/content/index';
import { createEntity } from '@/core/Registry';
import { tileKey } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Boss } from '@/entities/enemies/Bosses';
import type { Goal } from '@/entities/Goal';
import { RoomDoor } from '@/entities/RoomDoor';
import { SeasonGate } from '@/entities/SeasonGate';
import { Spikes } from '@/entities/Spikes';
import { Spring } from '@/entities/Spring';
import { roomTransitions } from '@/systems/RoomTransitions';
import { tileCenter } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { BiomeThemeName, BossId, LevelDef, TileKind } from '@/types';

const BOSS_TYPE_TO_ID: Record<string, BossId> = {
  'boss.frost': 'frost_warden',
  'boss.root': 'rootbound_beast',
  'boss.crystal': 'crystal_sentinel_prime',
  'boss.forge': 'forge_warden',
  'boss.pale': 'pale_keeper',
};

export interface LevelBuildOptions {
  /** Force bosses to spawn even if defeated in campaign state (Boss Rematch mode). */
  bossRematch?: boolean;
}

/**
 * Turns a level/room definition into a playable Elarune biome chamber:
 *  - draws biome-themed tileset sprites (frostfall, whisperwood, crystal, forge, citadel)
 *  - merges contiguous solid & one-way runs into clean static physics bodies
 *  - spawns all registered entities while honoring V2 one-time pickup & boss persistence
 *  - tracks RoomDoors, SeasonGates/Streams, MemoryTriggers, QuestNodes, ItemPickups, and Bosses
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly biome: BiomeThemeName;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;

  goal?: Goal;
  roomDoors: RoomDoor[] = [];
  seasonGates: SeasonGate[] = [];
  memoryTriggers: MemoryTriggerEntity[] = [];
  questNodes: QuestNodeEntity[] = [];
  itemPickups: ItemPickupEntity[] = [];
  bosses: Boss[] = [];
  ropes: Array<{x:number; top:number; bottom:number}> = [];
  preOpenedGateIds: string[] = [];

  private solidGrid = new Set<string>();
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;
    this.biome = resolveTheme(def.theme).tilePrefix;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
  }

  build(options: LevelBuildOptions = {}): void {
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects(options);

    // Open gates belonging to already-defeated bosses in normal exploration
    for (const gateId of this.preOpenedGateIds) {
      this.scene.openGatesById(gateId);
    }

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Resolves a named room `spawnId` (or falls back to `playerStart`) into pixel coordinates. */
  resolveSpawnWorld(spawnId?: string): { x: number; y: number } {
    const tilePt = roomTransitions.resolveSpawnPoint(this.def, spawnId);
    return this.tileToWorld(tilePt.x, tilePt.y);
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.solidGrid.has(`${col},${row}`);
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private resolveTileTexture(kind: 'top' | 'fill' | 'oneway'): string {
    const preferred = tileKey(this.biome, kind);
    if (this.scene.textures.exists(preferred)) return preferred;
    if (kind === 'top') return TEX.tileGrass;
    if (kind === 'fill') return TEX.tileDirt;
    return TEX.tileOneway;
  }

  private buildTiles(): void {
    const topTex = this.resolveTileTexture('top');
    const fillTex = this.resolveTileTexture('fill');
    const onewayTex = this.resolveTileTexture('oneway');

    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            this.solidGrid.add(`${x},${y}`);
            const exposedTop = this.kindAt(x, y - 1) !== 'solid';
            this.scene.add
              .image(px, py, exposedTop ? topTex : fillTex)
              .setDepth(DEPTH.tiles);
            break;
          }
          case 'oneway':
            this.scene.add.image(px, py, onewayTex).setDepth(DEPTH.oneway);
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py, this.biome));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
        }
      }
    }
  }

  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', false);
      this.buildRunsInRow(y, 'oneway', true);
    }
  }

  private buildRunsInRow(y: number, kind: TileKind, oneWay: boolean): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneways.add(rect);
      } else {
        this.solids.add(rect);
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private spawnObjects(options: LevelBuildOptions): void {
    for (const spec of this.def.objects ?? []) {
      // Honor one-time pickup persistence for V2 items & relics
      if (spec.type === 'pickup.item') {
        const pickupId = String(spec.id ?? `pickup-${Math.round(spec.x)}-${Math.round(spec.y)}`);
        if (campaignState.hasCollectedPickup(pickupId)) continue;
      } else if (spec.type === 'relic') {
        const relicId = String(spec.id ?? `relic-${Math.round(spec.x)}`);
        if (
          campaignState.hasRelic(relicId) ||
          campaignState.hasCollectedPickup(`relic:${relicId}`)
        ) {
          if (typeof spec.gateId === 'string') this.preOpenedGateIds.push(spec.gateId);
          continue;
        }
      }

      // Skip already defeated bosses unless in Boss Rematch mode
      const bossId = BOSS_TYPE_TO_ID[spec.type];
      if (bossId && !options.bossRematch && campaignState.isBossDefeated(bossId)) {
        if (typeof spec.gateId === 'string') this.preOpenedGateIds.push(spec.gateId);
        continue;
      }

      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
      };

      if (spec.type === 'rope') {
        const x = world.x, top = world.y, bottom = top + Number(spec.height ?? 10) * this.tileSize;
        this.ropes.push({x,top,bottom});
        const gfx=this.scene.add.graphics().setDepth(DEPTH.tiles+2);
        gfx.lineStyle(6,0x372521,.95).lineBetween(x,top,x,bottom);
        gfx.lineStyle(2,0xd0a06c,1).lineBetween(x-1,top,x-1,bottom);
        for(let y=top;y<bottom;y+=9) gfx.lineStyle(1,0xf5d8a4,.85).lineBetween(x-3,y,x+3,y+3);
        this.spawned.push(gfx); continue;
      }
      const object = createEntity(this.scene, world);
      if (!object) continue;
      this.spawned.push(object);

      if (spec.type === 'goal') this.goal = object as Goal;
      if (object instanceof RoomDoor) this.roomDoors.push(object);
      if (object instanceof SeasonGate) this.seasonGates.push(object);
      if (object instanceof MemoryTriggerEntity) this.memoryTriggers.push(object);
      if (object instanceof QuestNodeEntity) this.questNodes.push(object);
      if (object instanceof ItemPickupEntity) this.itemPickups.push(object);
      if (object instanceof Boss) this.bosses.push(object);
    }
  }
}
