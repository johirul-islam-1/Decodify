import {
  campaignState,
  computeSeedBonuses,
  ENERGY_BASE,
  WARMTH_BASE,
  WARMTH_MAX,
} from '@/campaign/CampaignState';
import { bus } from '@/core/EventBus';
import type { BossId } from '@/types';

/**
 * Run state that survives scene restarts and room transitions.
 *
 * Preserves 100% V1 compatibility (for `elarune.test.ts` and starter hooks)
 * while seamlessly syncing with Decodify 2.0 `campaignState` (5..9 Warmth,
 * 100..160 Ember Energy, Ember Crowns, reduced motion) when `syncFromCampaign()`
 * is active in V2 scenes.
 */
class GameState {
  maxLives = 4;
  lives = 4;
  maxEmber = 4;
  ember = 2;

  /** Ember Crowns / Shards collected across the run. */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the V1 level best). */
  levelCoins = 0;
  currentLevelId = '';

  /** Echo Relics & story sigils found during the run. */
  relics: string[] = [];
  bossesDefeated: string[] = [];

  /** Death counters for adaptive AI Lantern hints & reactive NPC dialogue. */
  deaths = 0;
  levelDeaths = 0;

  /** Active Checkpoint Hearth inside the current room/level. */
  checkpoint: { levelId: string; x: number; y: number } | null = null;

  /** Speedrun timer anchor. */
  runStartMs = 0;

  /** Accessibility assist toggle (+2 Warmth Masks). */
  assistMode = false;

  /** Reduced motion toggle (disables heavy shakes & flashes). */
  reducedMotion = false;

  /** True once GameScene binds V2 CampaignState scaling (5..9 Warmth, 100..160 Energy). */
  private v2Mode = false;

  /** Pulls authoritative V2 stats from CampaignState into runtime GameState. */
  syncFromCampaign(restoreFullWarmth = false): void {
    this.v2Mode = true;
    const s = campaignState.state;
    const bonuses = computeSeedBonuses(s);
    this.assistMode = Boolean(s.settings.assistMode);
    this.reducedMotion = Boolean(s.settings.reducedMotion);

    const effectiveMax = Math.min(
      WARMTH_MAX,
      Math.max(WARMTH_BASE, s.maxWarmth) + bonuses.bonusWarmth + (this.assistMode ? 2 : 0),
    );
    this.maxLives = effectiveMax;
    this.lives = restoreFullWarmth
      ? effectiveMax
      : Math.max(1, Math.min(effectiveMax, s.warmth || effectiveMax));
    s.warmth = this.lives;

    this.maxEmber = Math.max(ENERGY_BASE, s.maxEnergy);
    this.ember = Math.max(0, Math.min(this.maxEmber, s.energy));
    this.coins = s.crowns;
    this.relics = [...new Set([...this.relics, ...s.echoRelics])];
    this.bossesDefeated = [...new Set([...this.bossesDefeated, ...s.defeatedBosses])];
  }

  startRun(levelId: string): void {
    this.v2Mode = false;
    this.maxLives = this.assistMode ? 6 : 4;
    this.lives = this.maxLives;
    this.maxEmber = 4;
    this.ember = 2;
    this.coins = 0;
    this.score = 0;
    this.relics = [];
    this.bossesDefeated = [];
    this.deaths = 0;
    this.runStartMs = Date.now();
    this.startLevel(levelId);
  }

  /** Entering a new level/room keeps run totals and refreshes per-room state. */
  startLevel(levelId: string, preserveCheckpoint = false): void {
    const switching = this.currentLevelId !== levelId;
    this.currentLevelId = levelId;
    this.levelCoins = 0;

    if (this.v2Mode) {
      this.syncFromCampaign(false);
      if (switching) {
        this.levelDeaths = 0;
        if (!preserveCheckpoint) this.checkpoint = null;
        this.lives = Math.max(1, Math.min(this.maxLives, this.lives));
        this.ember = Math.max(this.ember, 40);
        campaignState.state.energy = this.ember;
      }
    } else if (switching) {
      this.levelDeaths = 0;
      if (!preserveCheckpoint) this.checkpoint = null;
      this.maxLives = this.assistMode ? 6 : 4;
      this.lives = Math.max(this.lives, this.maxLives);
      this.ember = Math.max(this.ember, 2);
    }

    if (!this.runStartMs) this.runStartMs = Date.now();
  }

  addCoin(amount = 1): void {
    const delta = Math.max(0, Math.floor(amount));
    if (delta <= 0) return;
    if (this.v2Mode) {
      campaignState.addCrowns(delta);
      this.coins = campaignState.state.crowns;
    } else {
      this.coins += delta;
    }
    this.levelCoins += delta;
    this.addScore(10 * delta);
    bus.emit('coins:changed', { coins: this.coins });
    bus.emit('crowns:changed', { crowns: this.coins, delta });
  }

  addCrowns(amount: number): number {
    const delta = Math.max(0, Math.floor(amount));
    if (delta > 0) {
      campaignState.addCrowns(delta);
      this.coins = campaignState.state.crowns;
      bus.emit('coins:changed', { coins: this.coins });
      bus.emit('crowns:changed', { crowns: this.coins, delta });
    }
    return this.coins;
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  setEnergy(energy: number, maxEnergy = this.maxEmber): void {
    this.v2Mode = true;
    this.maxEmber = Math.max(ENERGY_BASE, Math.round(maxEnergy));
    this.ember = Math.max(0, Math.min(this.maxEmber, Math.round(energy)));
    campaignState.state.maxEnergy = this.maxEmber;
    campaignState.state.energy = this.ember;
    bus.emit('energy:changed', { energy: this.ember, maxEnergy: this.maxEmber });
  }

  addEmber(amount = 1): void {
    const next = Math.min(this.maxEmber, this.ember + amount);
    if (next === this.ember) return;
    this.ember = next;
    if (this.v2Mode) {
      campaignState.state.energy = this.ember;
      bus.emit('energy:changed', { energy: this.ember, maxEnergy: this.maxEmber });
    }
    bus.emit('ember:changed', { ember: this.ember, maxEmber: this.maxEmber });
  }

  spendEmber(cost = 1): boolean {
    if (this.ember < cost) return false;
    this.ember -= cost;
    if (this.v2Mode) {
      campaignState.state.energy = this.ember;
      bus.emit('energy:changed', { energy: this.ember, maxEnergy: this.maxEmber });
    }
    bus.emit('ember:changed', { ember: this.ember, maxEmber: this.maxEmber });
    return true;
  }

  heal(amount = 1): boolean {
    if (this.lives >= this.maxLives) return false;
    this.lives = Math.min(this.maxLives, this.lives + amount);
    if (this.v2Mode) campaignState.state.warmth = this.lives;
    bus.emit('lives:changed', { lives: this.lives, maxLives: this.maxLives });
    return true;
  }

  /** Returns true when the player still has warmth masks left. */
  loseLife(amount = 1): boolean {
    this.lives = Math.max(0, this.lives - Math.max(1, Math.round(amount)));
    if (this.v2Mode) campaignState.state.warmth = this.lives;
    bus.emit('lives:changed', { lives: this.lives, maxLives: this.maxLives });
    return this.lives > 0;
  }

  recordDeath(): void {
    this.deaths += 1;
    this.levelDeaths += 1;
  }

  setCheckpoint(levelId: string, x: number, y: number): void {
    this.checkpoint = { levelId, x, y };
    if (this.v2Mode) {
      campaignState.setCheckpoint(levelId, 'hearth', x, y);
      this.syncFromCampaign(true);
      this.ember = Math.max(this.ember, Math.floor(this.maxEmber * 0.6));
      campaignState.state.energy = this.ember;
      bus.emit('energy:changed', { energy: this.ember, maxEnergy: this.maxEmber });
    } else {
      this.lives = this.maxLives;
      this.ember = Math.max(this.ember, 2);
      bus.emit('ember:changed', { ember: this.ember, maxEmber: this.maxEmber });
    }
    bus.emit('lives:changed', { lives: this.lives, maxLives: this.maxLives });
  }

  addRelic(id: string): boolean {
    if (this.relics.includes(id)) return false;
    this.relics.push(id);
    if (this.v2Mode) {
      campaignState.grantRelic(id, `relic:${id}`);
    }
    return true;
  }

  recordBossDefeat(name: string, bossId?: BossId): void {
    if (!this.bossesDefeated.includes(name)) {
      this.bossesDefeated.push(name);
    }
    if (bossId) {
      campaignState.markBossDefeated(bossId);
    }
  }

  toggleAssistMode(): boolean {
    this.assistMode = !this.assistMode;
    campaignState.state.settings.assistMode = this.assistMode;
    if (this.v2Mode) {
      this.syncFromCampaign(false);
      if (this.assistMode) {
        this.lives = this.maxLives;
        campaignState.state.warmth = this.lives;
      }
    } else {
      this.maxLives = this.assistMode ? 6 : 4;
      this.lives = Math.min(this.maxLives, Math.max(this.lives, this.assistMode ? 6 : 4));
    }
    bus.emit('lives:changed', { lives: this.lives, maxLives: this.maxLives });
    bus.emit('settings:changed', { assistMode: this.assistMode });
    return this.assistMode;
  }

  toggleReducedMotion(): boolean {
    this.reducedMotion = !this.reducedMotion;
    campaignState.state.settings.reducedMotion = this.reducedMotion;
    try {
      localStorage.setItem('decodify.reducedMotion', this.reducedMotion ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    bus.emit('settings:changed', { reducedMotion: this.reducedMotion });
    return this.reducedMotion;
  }

  elapsedMs(): number {
    return this.runStartMs > 0 ? Math.max(0, Date.now() - this.runStartMs) : 0;
  }

  reset(): void {
    this.v2Mode = false;
    this.maxLives = this.assistMode ? 6 : 4;
    this.lives = this.maxLives;
    this.maxEmber = 4;
    this.ember = 2;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.relics = [];
    this.bossesDefeated = [];
    this.deaths = 0;
    this.levelDeaths = 0;
    this.checkpoint = null;
    this.runStartMs = 0;
  }
}

export const gameState = new GameState();
