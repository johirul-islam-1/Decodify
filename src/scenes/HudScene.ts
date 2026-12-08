import Phaser from 'phaser';
import { campaignState, HEART_FRAGMENTS_PER_UPGRADE, BELL_FRAGMENTS_PER_UPGRADE } from '@/campaign/CampaignState';
import { saveV2 } from '@/campaign/SaveV2';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { CUTSCENES } from '@/content/story/cutscenes';
import { ALL_QUEST_IDS, QUEST_CATALOG } from '@/content/story/quests';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import { equipSeed, getInventoryCount, unequipSeed, useConsumable } from '@/items/InventoryRules';
import type { MerchantId } from '@/items/ItemCatalog';
import { getMerchantOffers, purchaseItem } from '@/items/ShopRules';
import { getLevel } from '@/levels/worlds';
import { questEngine } from '@/narrative/QuestEngine';
import { audio } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { BossHealthBar } from '@/ui/BossHealthBar';
import { DialoguePanel, resolvePortraitTexture, type DialogueCallbacks } from '@/ui/DialoguePanel';
import { InventoryPanel, type InventoryCallbacks, type InventorySnapshot } from '@/ui/InventoryPanel';
import {
  DEFAULT_JOURNAL_LORE,
  DEFAULT_JOURNAL_MEMORIES,
  JournalPanel,
  type JournalCallbacks,
  type JournalQuestEntry,
  type JournalSnapshot,
} from '@/ui/JournalPanel';
import { MapPanel, type MapCallbacks, type MapSnapshot } from '@/ui/MapPanel';
import { ShopPanel, type ShopCallbacks, type ShopOfferView } from '@/ui/ShopPanel';
import { TouchControls } from '@/ui/TouchControls';
import type { BiomeThemeName, BossId, ConsumableId, CutsceneId, EmberSeedId, NpcId, SeasonMode } from '@/types';

export interface HudUiProviders {
  getInventorySnapshot?: () => InventorySnapshot;
  inventoryCallbacks?: InventoryCallbacks;
  getJournalSnapshot?: () => Partial<JournalSnapshot>;
  journalCallbacks?: JournalCallbacks;
  getMapSnapshot?: () => MapSnapshot;
  mapCallbacks?: MapCallbacks;
  dialogueCallbacks?: DialogueCallbacks;
  getShopState?: (merchantId: NpcId) => { crowns: number; offers: ShopOfferView[] };
  shopCallbacks?: ShopCallbacks;
}

const MAX_DISPLAY_MASKS = 9;
const ENERGY_BAR_W = 206;
const ENERGY_BAR_H = 10;

/**
 * Hollow Knight + Ori inspired HUD running parallel to GameScene:
 *  - Dynamic Warmth Masks (5..9)
 *  - Smooth 100-point (up to 160) cyan-amber Ember Energy bar with 25/30/50 cast ticks
 *  - Seasonal Resonance Active Mode badge (🔥 KINDLE vs ❄️ PRESERVE, press T)
 *  - Ember Crowns currency + Quick Consumables ([1] Vial xN, [2] Tonic xN)
 *  - Active Quest objective whisper + Room / Biome banner
 *  - Speedrun timer + Keybind hints (I Bag · M Map · H Hint)
 *  - Ornate BossHealthBar + Cinematic Letterbox/Subtitle bar
 *  - Hosted modal overlays: DialoguePanel, InventoryPanel, ShopPanel, MapPanel, JournalPanel
 */
export class HudScene extends Phaser.Scene {
  private crownsText!: Phaser.GameObjects.Text;
  private relicText!: Phaser.GameObjects.Text;
  private vialText!: Phaser.GameObjects.Text;
  private tonicText!: Phaser.GameObjects.Text;
  private biomeTitleText!: Phaser.GameObjects.Text;
  private objectiveText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;

  // Warmth Masks (up to 9)
  private maskIcons: Phaser.GameObjects.Image[] = [];

  // Ember Energy Gauge
  private energyFill!: Phaser.GameObjects.Rectangle;
  private energyShine!: Phaser.GameObjects.Rectangle;
  private energyReadout!: Phaser.GameObjects.Text;
  private energyTick25!: Phaser.GameObjects.Rectangle;
  private energyTick30!: Phaser.GameObjects.Rectangle;
  private energyTick50!: Phaser.GameObjects.Rectangle;
  private currentEnergy = 50;
  private maxEnergy = 100;
  private displayedEnergyRatio = 0.5;

  // Seasonal Resonance Badge
  private seasonBadgeBg!: Phaser.GameObjects.Rectangle;
  private seasonBadgeText!: Phaser.GameObjects.Text;
  private seasonMode: SeasonMode = 'kindle';

  // Quick consumables & currency cache
  private crowns = 0;
  private vials = 1;
  private tonics = 1;
  private currentRoomId = '1-1';
  private visitedRooms = new Set<string>(['1-1']);
  private defeatedBosses = new Set<BossId>();

  // Ornate Boss Bar
  private bossBar!: BossHealthBar;

  // Cinematic Letterbox + Subtitles
  private cinemaContainer!: Phaser.GameObjects.Container;
  private cinemaTopBar!: Phaser.GameObjects.Rectangle;
  private cinemaBottomBar!: Phaser.GameObjects.Rectangle;
  private cinemaMemoryTint!: Phaser.GameObjects.Rectangle;
  private cinemaPortraitFrame!: Phaser.GameObjects.Rectangle;
  private cinemaPortrait?: Phaser.GameObjects.Image;
  private cinemaTitleText!: Phaser.GameObjects.Text;
  private cinemaSpeakerText!: Phaser.GameObjects.Text;
  private cinemaSubtitleText!: Phaser.GameObjects.Text;
  private cinemaProgressText!: Phaser.GameObjects.Text;
  private cinemaSkipText!: Phaser.GameObjects.Text;
  private cinemaActive = false;
  private cinemaFullLine = '';
  private cinemaChars = 0;
  private cinemaSpeed = 56;
  private reducedMotion = false;

  // Modal UI Panels
  public dialoguePanel!: DialoguePanel;
  public inventoryPanel!: InventoryPanel;
  public shopPanel!: ShopPanel;
  public mapPanel!: MapPanel;
  public journalPanel!: JournalPanel;
  private providers: HudUiProviders = {};
  private lastModalClosedAt = 0;

  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  /** Called by GameScene to bind live CampaignState / Dialogue / Quest / Shop providers. */
  public bindProviders(providers: HudUiProviders): void {
    this.providers = { ...this.providers, ...providers };
  }

  public setCampaignObjective(text:string):void {
    if (this.objectiveText && this.objectiveText.text !== text) this.objectiveText.setText(text);
  }

  public isModalOpen(): boolean {
    return (
      this.dialoguePanel?.isOpen() ||
      this.inventoryPanel?.isOpen() ||
      this.shopPanel?.isOpen() ||
      this.mapPanel?.isOpen() ||
      this.journalPanel?.isOpen() ||
      false
    );
  }

  public wasModalClosedRecently(ms = 120): boolean {
    return this.lastModalClosedAt > 0 && performance.now() - this.lastModalClosedAt <= ms;
  }

  public closeAllModals(): void {
    const hadOpen = this.isModalOpen();
    this.dialoguePanel?.close(false);
    this.inventoryPanel?.close(false);
    this.shopPanel?.close(false);
    this.mapPanel?.close(false);
    this.journalPanel?.close(false);
    if (hadOpen) this.lastModalClosedAt = performance.now();
  }

  create(data: { levelId?: string; roomId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId ?? '1-1';
    this.currentRoomId = data.roomId ?? campaignState.state.currentRoomId ?? this.levelId;
    this.visitedRooms = new Set<string>([...campaignState.state.visitedRooms, this.currentRoomId]);
    this.defeatedBosses = new Set<BossId>(campaignState.state.defeatedBosses);
    this.maskIcons = [];
    this.crowns = Math.max(gameState.coins, campaignState.state.crowns);
    this.vials = getInventoryCount(campaignState.state, 'warmth_vial');
    this.tonics = getInventoryCount(campaignState.state, 'ember_tonic');
    this.seasonMode = campaignState.state.seasonMode ?? 'kindle';
    this.maxEnergy = Math.max(100, campaignState.state.maxEnergy);
    this.currentEnergy =
      gameState.maxEmber <= 10
        ? campaignState.state.energy
        : gameState.ember;
    this.displayedEnergyRatio = Phaser.Math.Clamp(this.currentEnergy / Math.max(1, this.maxEnergy), 0, 1);
    this.reducedMotion = this.readReducedMotionSetting();

    const level = getLevel(this.levelId);
    const theme = resolveTheme(level?.theme);

    // Top HUD glass bar
    this.add
      .rectangle(0, 0, GAME.WIDTH, 74, 0x060c18, 0.64)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add
      .rectangle(0, 74, GAME.WIDTH, 1, 0x8cc9ff, 0.22)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.buildWarmthAndEnergy();
    this.buildSeasonAndEconomy();
    this.buildCenterObjective(level?.name ?? this.levelId, level?.subtitle ?? 'Realm of Elarune', theme.titleColor);
    this.buildRightControls();
    this.buildToast();
    this.buildCinematicBar();

    this.bossBar = new BossHealthBar(this);
    this.dialoguePanel = new DialoguePanel(this);
    this.inventoryPanel = new InventoryPanel(this);
    this.shopPanel = new ShopPanel(this);
    this.mapPanel = new MapPanel(this);
    this.journalPanel = new JournalPanel(this);

    this.refreshStats();
    this.applySeasonBadge(this.seasonMode, false);

    if (level) {
      this.showAreaBanner(level.name, level.subtitle ?? 'Realm of Elarune', theme.titleColor);
    }

    this.bindEvents();

    if (level?.hint) {
      this.time.delayedCall(650, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.bossBar?.destroy();
      this.dialoguePanel?.destroy();
      this.inventoryPanel?.destroy();
      this.shopPanel?.destroy();
      this.mapPanel?.destroy();
      this.journalPanel?.destroy();
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(_time: number, delta: number): void {
    const ms = gameState.elapsedMs();
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const tenths = Math.floor((ms % 1000) / 100);
    this.timerText.setText(
      `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`,
    );

    // Smooth Ember Energy bar interpolation
    const targetRatio = Phaser.Math.Clamp(this.currentEnergy / Math.max(1, this.maxEnergy), 0, 1);
    if (Math.abs(targetRatio - this.displayedEnergyRatio) > 0.002) {
      const rate = Math.min(1, (delta / 1000) * 10);
      this.displayedEnergyRatio += (targetRatio - this.displayedEnergyRatio) * rate;
      const w = Math.round(ENERGY_BAR_W * this.displayedEnergyRatio);
      this.energyFill.width = w;
      this.energyShine.width = w;
    }

    this.bossBar?.update(delta);
    this.dialoguePanel?.update(delta);

    // Typewriter on cinematic subtitles
    if (this.cinemaActive && this.cinemaChars < this.cinemaFullLine.length) {
      this.cinemaChars = Math.min(
        this.cinemaFullLine.length,
        this.cinemaChars + (delta / 1000) * this.cinemaSpeed,
      );
      this.cinemaSubtitleText.setText(this.cinemaFullLine.slice(0, Math.floor(this.cinemaChars)));
    }
  }

  private buildWarmthAndEnergy(): void {
    // Dynamic Warmth Masks (supports 5..9 cleanly)
    const fullMask = this.textures.exists(PACK.hud.maskFull) ? PACK.hud.maskFull : TEX.coin;
    for (let i = 0; i < MAX_DISPLAY_MASKS; i++) {
      const icon = this.add
        .image(22 + i * 23, 20, fullMask)
        .setScale(0.84)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud)
        .setVisible(false);
      this.maskIcons.push(icon);
    }

    // 100-point (up to 160) smooth segmented Ember Energy bar
    const bx = 16;
    const by = 45;
    this.add
      .rectangle(bx, by, ENERGY_BAR_W, ENERGY_BAR_H, 0x121d31, 0.96)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0x6ba7d4, 0.65)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.energyFill = this.add
      .rectangle(bx + 1, by, Math.round(ENERGY_BAR_W * 0.5), ENERGY_BAR_H - 2, 0x5be3ff, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.energyShine = this.add
      .rectangle(bx + 1, by - 2, Math.round(ENERGY_BAR_W * 0.5), 2, 0xffffff, 0.32)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);

    // Threshold markers at 25 (Bolt), 30 (Heal), 50 (Burst)
    this.energyTick25 = this.add
      .rectangle(bx + ENERGY_BAR_W * 0.25, by, 1.5, ENERGY_BAR_H + 2, 0xffd27d, 0.9)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
    this.energyTick30 = this.add
      .rectangle(bx + ENERGY_BAR_W * 0.3, by, 1.5, ENERGY_BAR_H + 2, 0x8ef5c8, 0.9)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
    this.energyTick50 = this.add
      .rectangle(bx + ENERGY_BAR_W * 0.5, by, 2, ENERGY_BAR_H + 3, 0xff9f59, 0.95)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);

    this.energyReadout = this.add
      .text(bx + ENERGY_BAR_W + 7, by, '50/100', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#a8ecff',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.add
      .text(bx, 62, '', {
        fontFamily: GAME.MONO,
        fontSize: '9px',
        color: '#b8d0e8',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
  }

  private buildSeasonAndEconomy(): void {
    // Seasonal Resonance Active Mode Badge
    this.seasonBadgeBg = this.add
      .rectangle(292, 20, 122, 24, 0x3b1f10, 0.92)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1.5, 0xffa84c, 0.9)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.seasonBadgeText = this.add
      .text(353, 20, '🔥 KINDLE [T]', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffd88a',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);

    // Ember Crowns + Echo Relics + Quick Consumables ([1] Vial, [2] Tonic)
    const shardKey = this.textures.exists(PACK.hud.shard) ? PACK.hud.shard : TEX.coin;
    this.add.image(298, 50, shardKey).setScale(0.76).setScrollFactor(0).setDepth(DEPTH.hud);
    this.crownsText = this.add
      .text(312, 50, '0', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd670',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const relicKey = this.textures.exists(PACK.icons.echoRelic) ? PACK.icons.echoRelic : TEX.coin;
    this.add.image(366, 50, relicKey).setScale(0.56).setScrollFactor(0).setDepth(DEPTH.hud);
    this.relicText = this.add
      .text(379, 50, '0', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#d4b8ff',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.vialText = this.add
      .text(422, 20, '[1] Vial x1', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#ffbfa8',
        backgroundColor: '#1b1424cc',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.tonicText = this.add
      .text(422, 50, '[2] Tonic x1', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#9ceeff',
        backgroundColor: '#102030cc',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
  }

  private buildCenterObjective(title: string, subtitle: string, titleColor: string): void {
    const cx = GAME.WIDTH * 0.655;
    this.biomeTitleText = this.add
      .text(cx, 15, title.toUpperCase(), {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: titleColor,
        stroke: '#060c18',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.objectiveText = this.add
      .text(cx, 36, subtitle, {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#cfe3f8',
        wordWrap: { width: 232 },
        align: 'center',
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
  }

  private buildRightControls(): void {
    this.timerText = this.add
      .text(GAME.WIDTH - 84, 20, '00:00.0', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#dbe7ff',
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 14, 54, 'I Bag · M Map · N Log', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#9cb8d6',
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.muteText = this.add
      .text(GAME.WIDTH - 54, 20, audio.isMuted ? '🔇' : '♪', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffe49e',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        audio.toggleMute();
        this.muteText.setText(audio.isMuted ? '🔇' : '♪');
      });

    this.add
      .text(GAME.WIDTH - 22, 20, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());
  }

  private buildToast(): void {
    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 108, '', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#f2f8ff',
        backgroundColor: '#091224e0',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 680 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 6)
      .setAlpha(0);
  }

  private buildCinematicBar(): void {
    this.cinemaMemoryTint = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x162448, 0.24)
      .setOrigin(0)
      .setVisible(false);

    this.cinemaTopBar = this.add.rectangle(0, 0, GAME.WIDTH, 76, 0x04070f, 0.98).setOrigin(0);
    this.cinemaBottomBar = this.add
      .rectangle(0, GAME.HEIGHT - 122, GAME.WIDTH, 122, 0x04070f, 0.98)
      .setOrigin(0);

    const goldLineTop = this.add.rectangle(0, 76, GAME.WIDTH, 1.5, 0xd8a85a, 0.55).setOrigin(0);
    const goldLineBot = this.add
      .rectangle(0, GAME.HEIGHT - 122, GAME.WIDTH, 1.5, 0xd8a85a, 0.55)
      .setOrigin(0);

    this.cinemaTitleText = this.add
      .text(24, 38, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd88a',
      })
      .setOrigin(0, 0.5);

    this.cinemaProgressText = this.add
      .text(GAME.WIDTH - 24, 38, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b4cbe4',
      })
      .setOrigin(1, 0.5);

    this.cinemaPortraitFrame = this.add
      .rectangle(68, GAME.HEIGHT - 61, 76, 76, 0x101c31, 0.96)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x9bd2ff, 0.65);

    this.cinemaSpeakerText = this.add
      .text(122, GAME.HEIGHT - 104, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffe29a',
      })
      .setOrigin(0, 0);

    this.cinemaSubtitleText = this.add
      .text(122, GAME.HEIGHT - 78, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#eef6ff',
        lineSpacing: 4,
        wordWrap: { width: GAME.WIDTH - 160 },
      })
      .setOrigin(0, 0);

    this.cinemaSkipText = this.add
      .text(GAME.WIDTH - 24, GAME.HEIGHT - 18, '[SPACE] Next  ·  [ESC] Skip', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9db7d4',
      })
      .setOrigin(1, 0.5);

    this.cinemaContainer = this.add
      .container(0, 0, [
        this.cinemaMemoryTint,
        this.cinemaTopBar,
        this.cinemaBottomBar,
        goldLineTop,
        goldLineBot,
        this.cinemaTitleText,
        this.cinemaProgressText,
        this.cinemaPortraitFrame,
        this.cinemaSpeakerText,
        this.cinemaSubtitleText,
        this.cinemaSkipText,
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 8)
      .setVisible(false);
  }

  private bindEvents(): void {
    this.unsubscribers.push(
      bus.on('coins:changed', ({ coins }) => {
        this.crowns = coins;
        this.refreshStats();
      }),
      bus.on('crowns:changed', ({ crowns }) => {
        this.crowns = crowns;
        this.refreshStats();
      }),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('ember:changed', ({ ember, maxEmber }) => {
        if (maxEmber <= 10) {
          this.maxEnergy = 100;
          this.currentEnergy = Math.round((ember / Math.max(1, maxEmber)) * 100);
        } else {
          this.maxEnergy = maxEmber;
          this.currentEnergy = ember;
        }
        this.refreshEnergy();
      }),
      bus.on('energy:changed', ({ energy, maxEnergy }) => {
        this.currentEnergy = energy;
        this.maxEnergy = Math.max(1, maxEnergy);
        this.refreshEnergy();
      }),
      bus.on('season:changed', ({ mode }) => {
        this.applySeasonBadge(mode, true);
      }),
      bus.on('inventory:changed', ({ vials, tonics }) => {
        this.vials = vials;
        this.tonics = tonics;
        this.refreshStats();
        if (this.inventoryPanel.isOpen()) {
          this.inventoryPanel.refresh();
        }
      }),
      bus.on('relic:collected', () => this.refreshStats()),
      bus.on('ability:unlocked', ({ name, description }) => {
        this.showToast(`✦ Ability Unlocked: ${name} — ${description}`, 4600);
      }),
      bus.on('quest:updated', ({ title, objective, status, progress, target }) => {
        const suffix = target && target > 1 ? ` (${progress ?? 0}/${target})` : '';
        this.objectiveText.setText(
          status === 'completed' ? `✓ ${title} Complete` : `${objective}${suffix}`,
        );
        this.showToast(
          status === 'completed' ? `✦ Quest Complete: ${title}` : `✦ Objective: ${objective}${suffix}`,
          3600,
        );
      }),
      bus.on('room:entered', ({ roomId, name, subtitle }) => {
        this.currentRoomId = roomId;
        this.visitedRooms.add(roomId);
        this.biomeTitleText.setText(name.toUpperCase());
        if (subtitle) this.objectiveText.setText(subtitle);
        this.showAreaBanner(name, subtitle ?? 'Elarune', '#e8f5ff');
      }),
      bus.on('level:started', (p) => {
        this.levelId = p.levelId;
        this.currentRoomId = p.roomId ?? p.levelId;
        this.visitedRooms.add(this.currentRoomId);
        if (p.seasonMode) this.applySeasonBadge(p.seasonMode, false);
        if (p.crowns !== undefined) this.crowns = p.crowns;
        if (p.energy !== undefined && p.maxEnergy !== undefined) {
          this.currentEnergy = p.energy;
          this.maxEnergy = p.maxEnergy;
        }
        this.biomeTitleText.setText(p.name.toUpperCase());
        if (p.objective) this.objectiveText.setText(p.objective);
        else if (p.subtitle) this.objectiveText.setText(p.subtitle);
        this.refreshStats();
      }),
      bus.on('toast', ({ text, durationMs }) => {
        if (text) this.showToast(text, durationMs);
      }),
      bus.on('boss:spawn', (p) => {
        this.bossBar.show({
          name: p.name,
          title: p.title,
          hp: p.hp,
          maxHp: p.maxHp,
          phases: p.phases,
          bossId: p.bossId,
        });
      }),
      bus.on('boss:health', (p) => {
        this.bossBar.updateHealth({
          hp: p.hp,
          maxHp: p.maxHp,
          phase: p.phase,
          stagger: p.stagger,
          maxStagger: p.maxStagger,
        });
      }),
      bus.on('combat:stagger', ({ isBoss, durationMs }) => {
        if (isBoss) this.bossBar.flashStagger(durationMs);
      }),
      bus.on('boss:defeated', ({ bossId }) => {
        if (bossId) this.defeatedBosses.add(bossId);
        this.bossBar.hide();
      }),
      bus.on('cutscene:start', ({ cutsceneId, title, skippable }) => {
        this.startCinematic(cutsceneId, title, skippable);
      }),
      bus.on('cutscene:beat', (beat) => {
        this.showCinematicBeat(beat);
      }),
      bus.on('cutscene:end', () => {
        this.endCinematic();
      }),
      bus.on('dialogue:open', (payload) => {
        this.inventoryPanel?.close(false);
        this.shopPanel?.close(false);
        this.mapPanel?.close(false);
        this.journalPanel?.close(false);
        this.dialoguePanel.open(payload, {
          onChoice: (choice, p) => this.providers.dialogueCallbacks?.onChoice?.(choice, p),
          onClose: (npcId) => {
            this.lastModalClosedAt = performance.now();
            this.providers.dialogueCallbacks?.onClose?.(npcId);
          },
        });
      }),
      bus.on('dialogue:close', () => {
        if (this.dialoguePanel.isOpen()) this.lastModalClosedAt = performance.now();
        this.dialoguePanel.close(false);
      }),
      bus.on('shop:open', ({ merchantId, title }) => {
        this.closeAllModals();
        const getShopState = this.providers.getShopState ?? ((mId: NpcId) => this.buildLiveShopState(mId));
        const live = getShopState(merchantId);
        this.shopPanel.open(
          {
            merchantId,
            title,
            crowns: live.crowns,
            offers: live.offers,
          },
          {
            onPurchase: (offerId, mId) =>
              this.providers.shopCallbacks?.onPurchase
                ? this.providers.shopCallbacks.onPurchase(offerId, mId)
                : this.executeLivePurchase(offerId, mId),
            onClose: (mId) => {
              this.lastModalClosedAt = performance.now();
              this.providers.shopCallbacks?.onClose?.(mId);
            },
            getState: getShopState,
          },
        );
      }),
      bus.on('shop:close', () => {
        if (this.shopPanel.isOpen()) this.lastModalClosedAt = performance.now();
        this.shopPanel.close(false);
      }),
      bus.on('ui:toggle', ({ panel, open }) => {
        this.handlePanelToggle(panel, open);
      }),
      bus.on('settings:changed', ({ reducedMotion, muted, textSpeed }) => {
        if (reducedMotion !== undefined) this.reducedMotion = reducedMotion;
        if (muted !== undefined) this.muteText.setText(muted ? '🔇' : '♪');
        if (textSpeed !== undefined) {
          this.dialoguePanel.setTextSpeed(textSpeed);
          this.cinemaSpeed = Math.max(28, Math.min(180, 56 * textSpeed));
        }
      }),
    );
  }

  private handlePanelToggle(
    panel: 'inventory' | 'map' | 'journal' | 'shop' | 'dialogue',
    forceOpen?: boolean,
  ): void {
    if (panel === 'inventory') {
      const shouldOpen = forceOpen ?? !this.inventoryPanel.isOpen();
      this.closeAllModals();
      if (shouldOpen) {
        const getSnap = this.providers.getInventorySnapshot ?? (() => this.buildLiveInventorySnapshot());
        this.inventoryPanel.open(getSnap(), {
          onUseConsumable:
            this.providers.inventoryCallbacks?.onUseConsumable ?? ((id) => this.useLiveConsumable(id)),
          onToggleSeed:
            this.providers.inventoryCallbacks?.onToggleSeed ?? ((id) => this.toggleLiveSeed(id)),
          onClose: () => {
            this.lastModalClosedAt = performance.now();
            this.providers.inventoryCallbacks?.onClose?.();
          },
          getSnapshot: getSnap,
          onOpenJournal: () => this.handlePanelToggle('journal', true),
          onOpenMap: () => this.handlePanelToggle('map', true),
        });
      }
      return;
    }

    if (panel === 'map') {
      const shouldOpen = forceOpen ?? !this.mapPanel.isOpen();
      this.closeAllModals();
      if (shouldOpen) {
        const snap = this.providers.getMapSnapshot?.() ?? this.buildLiveMapSnapshot();
        this.mapPanel.open(snap, {
          ...this.providers.mapCallbacks,
          onClose: () => {
            this.lastModalClosedAt = performance.now();
            this.providers.mapCallbacks?.onClose?.();
          },
          onOpenInventory: () => this.handlePanelToggle('inventory', true),
        });
      }
      return;
    }

    if (panel === 'journal') {
      const shouldOpen = forceOpen ?? !this.journalPanel.isOpen();
      this.closeAllModals();
      if (shouldOpen) {
        const snap = this.providers.getJournalSnapshot?.() ?? this.buildLiveJournalSnapshot();
        this.journalPanel.open(snap, {
          ...this.providers.journalCallbacks,
          onClose: () => {
            this.lastModalClosedAt = performance.now();
            this.providers.journalCallbacks?.onClose?.();
          },
          onSwitchToInventory: () => this.handlePanelToggle('inventory', true),
        });
      }
    }
  }

  private buildLiveInventorySnapshot(): InventorySnapshot {
    const s = campaignState.state;
    return {
      crowns: s.crowns,
      lives: Math.min(gameState.maxLives, gameState.lives),
      maxLives: Math.max(gameState.maxLives, s.maxWarmth),
      energy: this.currentEnergy,
      maxEnergy: Math.max(this.maxEnergy, s.maxEnergy),
      bladeLevel: s.bladeLevel,
      vials: getInventoryCount(s, 'warmth_vial'),
      maxVials: 3,
      tonics: getInventoryCount(s, 'ember_tonic'),
      maxTonics: 2,
      heartFragments: s.heartFragments % HEART_FRAGMENTS_PER_UPGRADE,
      bellFragments: s.bellFragments % BELL_FRAGMENTS_PER_UPGRADE,
      relicCount: Math.max(gameState.relics.length, s.echoRelics.length),
      keys: [...s.keys],
      ownedSeeds: [...s.ownedSeeds],
      equippedSeeds: [...s.equippedSeeds],
      maxSeedSlots: s.seedSlots,
      abilities: [...s.unlockedAbilities],
    };
  }

  private useLiveConsumable(id: ConsumableId): { ok: boolean; message?: string } {
    const s = campaignState.state;
    // Keep domain warmth/energy in sync with live HUD before applying
    s.warmth = gameState.lives;
    s.energy = this.currentEnergy;
    const res = useConsumable(s, id);
    if (!res.ok) return { ok: false, message: res.message };

    if (res.healed && res.healed > 0) {
      gameState.heal(res.healed);
    }
    if (res.energyRestored && res.energyRestored > 0) {
      this.currentEnergy = s.energy;
      bus.emit('energy:changed', { energy: s.energy, maxEnergy: s.maxEnergy });
    }
    this.emitInventoryChanged();
    saveV2.save(s);
    return { ok: true, message: res.message };
  }

  private toggleLiveSeed(id: EmberSeedId): { ok: boolean; message?: string } {
    const s = campaignState.state;
    const res = s.equippedSeeds.includes(id) ? unequipSeed(s, id) : equipSeed(s, id);
    if (res.ok) {
      this.emitInventoryChanged();
      saveV2.save(s);
    }
    return { ok: res.ok, message: res.message };
  }

  private buildLiveShopState(merchantId: NpcId): { crowns: number; offers: ShopOfferView[] } {
    const mId: MerchantId =
      merchantId === 'brann' || merchantId === 'aerin' || merchantId === 'tavi' || merchantId === 'ivor'
        ? merchantId
        : 'brann';
    const s = campaignState.state;
    const domainOffers = getMerchantOffers(mId, s);
    const offers: ShopOfferView[] = domainOffers.map((o) => {
      const cat: ShopOfferView['category'] =
        o.item.category === 'consumable'
          ? 'consumable'
          : o.item.category === 'equipment'
            ? 'seed'
            : o.item.category === 'map'
              ? 'map'
              : o.item.bladeTier
                ? 'blade'
                : 'upgrade';
      return {
        id: o.item.id,
        name: o.item.name,
        price: o.price,
        description: o.item.description,
        category: cat,
        iconKey: this.resolveShopIconKey(o.item.id, cat),
        owned: o.owned,
        maxed: o.reason === 'stack_full',
        lockedReason: o.reason === 'prerequisite_missing' ? 'Forge previous tier first' : undefined,
        stockText:
          cat === 'consumable' ? `${o.ownedCount} / ${o.maxStack} carried` : undefined,
      };
    });
    return { crowns: s.crowns, offers };
  }

  private executeLivePurchase(offerId: string, merchantId: NpcId): {
    ok: boolean;
    message?: string;
    crowns?: number;
    offers?: ShopOfferView[];
  } {
    const mId: MerchantId =
      merchantId === 'brann' || merchantId === 'aerin' || merchantId === 'tavi' || merchantId === 'ivor'
        ? merchantId
        : 'brann';
    const s = campaignState.state;
    const res = purchaseItem(s, offerId, mId);
    if (res.ok) {
      audio.playShopBuy();
      this.crowns = s.crowns;
      bus.emit('crowns:changed', { crowns: s.crowns });
      this.emitInventoryChanged();
      saveV2.save(s);
    }
    const nextState = this.buildLiveShopState(merchantId);
    return {
      ok: res.ok,
      message: res.message,
      crowns: nextState.crowns,
      offers: nextState.offers,
    };
  }

  private buildLiveMapSnapshot(): MapSnapshot {
    const s = campaignState.state;
    const revealedBiomes: BiomeThemeName[] = [];
    const mapLookup: Array<[string, BiomeThemeName]> = [
      ['map_frostfall', 'frostfall'],
      ['map_whisperwood', 'whisperwood'],
      ['map_crystal', 'crystal'],
      ['map_forge', 'forge'],
      ['map_citadel', 'citadel'],
    ];
    for (const [frag, biome] of mapLookup) {
      if (s.mapFragments.includes(frag)) revealedBiomes.push(biome);
    }
    return {
      currentRoomId: this.currentRoomId || s.currentRoomId,
      visitedRooms: [...new Set([...s.visitedRooms, ...this.visitedRooms])],
      revealedBiomes,
      defeatedBosses: [...new Set([...s.defeatedBosses, ...this.defeatedBosses])],
    };
  }

  private buildLiveJournalSnapshot(): JournalSnapshot {
    const s = campaignState.state;
    const regionMap: Record<string, string> = {
      '1-1': 'Frostfall Kingdom',
      '1-2': 'Whisperwood',
      '1-3': 'Crystal Depths',
      '1-4': 'Ember Forge',
      '1-5': 'Sky Citadel',
    };
    const giverMap: Record<NpcId, string> = {
      sella: 'Sella',
      aerin: 'Root-Mother Aerin',
      echo: 'The Echo',
      ivor: 'Ivor',
      tavi: 'Tavi',
      brann: 'Brann',
      pale_keeper: 'The Pale Keeper',
    };

    const quests: JournalQuestEntry[] = ALL_QUEST_IDS.map((qId) => {
      const def = QUEST_CATALOG[qId];
      const qState = questEngine.getState(qId);
      const firstIncomplete = def.objectives.find((o) => !qState.objectives[o.id]?.completed);
      const activeObj = firstIncomplete ?? def.objectives[def.objectives.length - 1];
      const objState = activeObj ? qState.objectives[activeObj.id] : undefined;
      return {
        id: qId,
        title: def.title,
        region: regionMap[def.chapterId] ?? 'All Realms',
        giver: giverMap[def.giverNpcId] ?? def.giverNpcId,
        objective: activeObj?.description ?? def.summary,
        status:
          qState.status === 'completed'
            ? 'completed'
            : qState.status === 'active'
              ? 'active'
              : 'locked',
        progress: objState?.count ?? 0,
        target: objState?.target ?? 1,
      };
    });

    const memories = DEFAULT_JOURNAL_MEMORIES.map((mem) => {
      const def = CUTSCENES[mem.cutsceneId];
      return {
        ...mem,
        title: def ? `${mem.cutsceneId} · ${def.title}` : mem.title,
        seen: mem.seen || s.seenCutscenes.includes(mem.cutsceneId),
      };
    });

    const lore = DEFAULT_JOURNAL_LORE.map((entry) => ({
      ...entry,
      discovered:
        entry.discovered ||
        Boolean(s.flags[entry.id]) ||
        s.echoRelics.includes(entry.id) ||
        (entry.region === 'Whisperwood' && s.visitedRooms.includes('1-2')) ||
        (entry.region === 'Crystal Depths' && s.visitedRooms.includes('1-3')) ||
        (entry.region === 'Sky Citadel' && s.visitedRooms.includes('1-5')),
    }));

    return { quests, lore, memories };
  }

  private resolveShopIconKey(itemId: string, cat: ShopOfferView['category']): string {
    if (itemId === 'warmth_vial') return PACK.icons.warmthVial;
    if (itemId === 'ember_tonic') return PACK.icons.lantern;
    if (cat === 'map') return PACK.icons.map;
    if (cat === 'blade') return PACK.icons.blade;
    return PACK.icons.emberSeed;
  }

  private emitInventoryChanged(): void {
    const s = campaignState.state;
    this.vials = getInventoryCount(s, 'warmth_vial');
    this.tonics = getInventoryCount(s, 'ember_tonic');
    bus.emit('inventory:changed', {
      vials: this.vials,
      tonics: this.tonics,
      bladeLevel: s.bladeLevel,
      equippedSeeds: [...s.equippedSeeds],
      keys: [...s.keys],
    });
  }

  private refreshStats(): void {
    this.crownsText.setText(`${this.crowns}`);
    this.relicText.setText(`${gameState.relics.length}`);
    this.vialText.setText(`[1] Vial x${this.vials}`).setAlpha(this.vials > 0 ? 1 : 0.45);
    this.tonicText.setText(`[2] Tonic x${this.tonics}`).setAlpha(this.tonics > 0 ? 1 : 0.45);

    const fullMask = this.textures.exists(PACK.hud.maskFull) ? PACK.hud.maskFull : TEX.coin;
    const emptyMask = this.textures.exists(PACK.hud.maskEmpty) ? PACK.hud.maskEmpty : TEX.coin;
    const maxMasks = Math.min(MAX_DISPLAY_MASKS, Math.max(1, gameState.maxLives));
    const spacing = maxMasks > 6 ? 21 : 24;
    const scale = maxMasks > 7 ? 0.74 : 0.84;

    this.maskIcons.forEach((img, i) => {
      const visible = i < maxMasks;
      img.setVisible(visible);
      if (!visible) return;
      img.setPosition(22 + i * spacing, 20).setScale(scale);
      const lit = i < gameState.lives;
      img.setTexture(lit ? fullMask : emptyMask);
      img.setAlpha(lit ? 1 : 0.55);
    });

    this.refreshEnergy();
  }

  private refreshEnergy(): void {
    const ratio = Phaser.Math.Clamp(this.currentEnergy / Math.max(1, this.maxEnergy), 0, 1);
    const barColor =
      this.currentEnergy >= 50 ? 0xffb347 : this.currentEnergy >= 25 ? 0x62e6ff : 0x4580a8;
    this.energyFill.setFillStyle(barColor, 1);
    this.energyReadout.setText(`${Math.round(this.currentEnergy)}/${this.maxEnergy}`);

    const bx = 16;
    this.energyTick25.setX(bx + ENERGY_BAR_W * Math.min(1, 25 / Math.max(1, this.maxEnergy)));
    this.energyTick30.setX(bx + ENERGY_BAR_W * Math.min(1, 30 / Math.max(1, this.maxEnergy)));
    this.energyTick50.setX(bx + ENERGY_BAR_W * Math.min(1, 50 / Math.max(1, this.maxEnergy)));

    if (this.reducedMotion) {
      this.displayedEnergyRatio = ratio;
      const w = Math.round(ENERGY_BAR_W * ratio);
      this.energyFill.width = w;
      this.energyShine.width = w;
    }
  }

  private applySeasonBadge(mode: SeasonMode, animate: boolean): void {
    this.seasonMode = mode;
    const isKindle = mode === 'kindle';
    this.seasonBadgeBg
      .setFillStyle(isKindle ? 0x42200e : 0x0e2a42, 0.94)
      .setStrokeStyle(1.5, isKindle ? 0xffa84c : 0x6ce5ff, 0.95);
    this.seasonBadgeText
      .setText(isKindle ? '🔥 KINDLE [T]' : '❄️ PRESERVE [T]')
      .setColor(isKindle ? '#ffd88a' : '#a8f0ff');

    if (animate && !this.reducedMotion) {
      this.tweens.killTweensOf([this.seasonBadgeBg, this.seasonBadgeText]);
      this.seasonBadgeBg.setScale(1.1);
      this.seasonBadgeText.setScale(1.1);
      this.tweens.add({
        targets: [this.seasonBadgeBg, this.seasonBadgeText],
        scale: 1,
        duration: 210,
        ease: 'Back.easeOut',
      });
    }
  }

  private startCinematic(cutsceneId: CutsceneId, title?: string, skippable = true): void {
    this.closeAllModals();
    this.cinemaActive = true;
    this.cinemaTitleText.setText((title ?? `MEMORY ${cutsceneId}`).toUpperCase());
    this.cinemaSkipText.setVisible(skippable);
    this.cinemaContainer.setVisible(true).setAlpha(0);
    this.tweens.killTweensOf(this.cinemaContainer);
    this.tweens.add({
      targets: this.cinemaContainer,
      alpha: 1,
      duration: this.reducedMotion ? 80 : 280,
    });
  }

  private showCinematicBeat(beat: {
    cutsceneId: CutsceneId;
    speaker?: string;
    portrait?: string;
    text: string;
    index: number;
    total: number;
    isMemory?: boolean;
  }): void {
    if (!this.cinemaActive) {
      this.startCinematic(beat.cutsceneId);
    }
    this.cinemaMemoryTint.setVisible(Boolean(beat.isMemory));
    this.cinemaSpeakerText.setText(beat.speaker ?? 'ELARUNE CHRONICLE');
    const totalBeats = Math.max(1, beat.total);
    const beatNum = Math.min(totalBeats, Math.max(1, beat.index));
    this.cinemaProgressText.setText(`${beatNum} / ${totalBeats}`);
    this.cinemaFullLine = beat.text;
    this.cinemaChars = this.reducedMotion ? beat.text.length : 0;
    this.cinemaSubtitleText.setText(this.reducedMotion ? beat.text : '');

    if (this.cinemaPortrait) {
      this.cinemaPortrait.destroy();
      this.cinemaPortrait = undefined;
    }
    const npcGuess = beat.speaker?.toLowerCase().replace(/[^a-z_]/g, '');
    const tex = resolvePortraitTexture(this, npcGuess, beat.portrait);
    if (tex) {
      const img = this.add.image(68, GAME.HEIGHT - 61, tex, 0).setOrigin(0.5);
      const maxDim = Math.max(img.width || 64, img.height || 64);
      img.setScale(Math.min(1.15, 64 / maxDim));
      this.cinemaPortrait = img;
      this.cinemaContainer.add(img);
    }
  }

  private endCinematic(): void {
    if (!this.cinemaActive) return;
    this.cinemaActive = false;
    this.tweens.killTweensOf(this.cinemaContainer);
    this.tweens.add({
      targets: this.cinemaContainer,
      alpha: 0,
      duration: this.reducedMotion ? 60 : 240,
      onComplete: () => {
        if (!this.cinemaActive) this.cinemaContainer.setVisible(false);
      },
    });
  }

  private showAreaBanner(title: string, subtitle: string, color: string): void {
    const cx = GAME.WIDTH / 2;
    const cy = 148;
    const ruleTop = this.add.rectangle(cx, cy - 28, 320, 1, 0xffffff, 0.45).setDepth(DEPTH.hud + 3);
    const ruleBot = this.add.rectangle(cx, cy + 32, 240, 1, 0xffffff, 0.35).setDepth(DEPTH.hud + 3);
    const titleTxt = this.add
      .text(cx, cy - 8, title.toUpperCase(), {
        fontFamily: GAME.FONT,
        fontSize: '28px',
        fontStyle: 'bold',
        color,
        stroke: '#070d18',
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud + 3);
    const subTxt = this.add
      .text(cx, cy + 18, subtitle, {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#e6f3ff',
        stroke: '#070d18',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud + 3);

    const group = [ruleTop, ruleBot, titleTxt, subTxt];
    group.forEach((o) => o.setAlpha(0));

    this.tweens.add({
      targets: group,
      alpha: 1,
      duration: this.reducedMotion ? 120 : 380,
      onComplete: () => {
        this.time.delayedCall(1900, () => {
          this.tweens.add({
            targets: group,
            alpha: 0,
            duration: this.reducedMotion ? 120 : 520,
            onComplete: () => group.forEach((o) => o.destroy()),
          });
        });
      },
    });
  }

  private showToast(text: string, durationMs = 4000): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 160,
      onComplete: () => {
        this.time.delayedCall(durationMs, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 360 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.closeAllModals();
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }

  private readReducedMotionSetting(): boolean {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('decodify.reducedMotion') === '1';
    } catch {
      return false;
    }
  }
}
