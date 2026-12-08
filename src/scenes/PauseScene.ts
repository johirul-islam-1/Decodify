import Phaser from 'phaser';
import { isAiLiveEnabled, setAiLiveEnabled } from '@/ai/oracle';
import { campaignState } from '@/campaign/CampaignState';
import { saveV2 } from '@/campaign/SaveV2';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { audio } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { Button } from '@/ui/Button';

const REDUCED_MOTION_KEY = 'decodify.reducedMotion';

export function isReducedMotionEnabled(): boolean {
  if (campaignState.state.settings.reducedMotion) return true;
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(REDUCED_MOTION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setReducedMotionEnabled(enabled: boolean): void {
  campaignState.state.settings.reducedMotion = enabled;
  saveV2.save(campaignState.state);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(REDUCED_MOTION_KEY, enabled ? '1' : '0');
    }
  } catch {
    // Ignore storage errors
  }
  bus.emit('settings:changed', { reducedMotion: enabled });
}

/**
 * Pause overlay with quick jumps to Inventory (I), World Map (M), Journal (J),
 * Assist Mode, Reduced Motion accessibility toggle, Audio Mute (N), and Quit (Q).
 */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    const reducedMotion = isReducedMotionEnabled();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x050912, 0.8)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 62, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '44px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1628',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Row 1: Primary Resume
    new Button(this, GAME.WIDTH / 2, 134, 'Resume Journey', {
      primary: true,
      width: 300,
      height: 44,
      onClick: () => this.resume(),
    });

    // Row 2: Quick Modal Panels (Inventory, Map, Journal)
    new Button(this, GAME.WIDTH / 2 - 196, 192, 'Inventory [I]', {
      width: 184,
      height: 40,
      onClick: () => this.resumeAndOpen('inventory'),
    });
    new Button(this, GAME.WIDTH / 2, 192, 'World Map [M]', {
      width: 184,
      height: 40,
      onClick: () => this.resumeAndOpen('map'),
    });
    new Button(this, GAME.WIDTH / 2 + 196, 192, 'Journal [J]', {
      width: 184,
      height: 40,
      onClick: () => this.resumeAndOpen('journal'),
    });

    // Row 3: Accessibility toggles (Assist Mode & Reduced Motion)
    new Button(
      this,
      GAME.WIDTH / 2 - 154,
      250,
      `Assist Mode: ${gameState.assistMode ? 'ON (+Masks)' : 'OFF'}`,
      {
        width: 294,
        height: 40,
        onClick: () => {
          const enabled = gameState.toggleAssistMode();
          bus.emit('settings:changed', { assistMode: enabled });
          this.scene.restart({ levelId: this.levelId });
        },
      },
    );
    new Button(
      this,
      GAME.WIDTH / 2 + 154,
      250,
      `Reduced Motion: ${reducedMotion ? 'ON' : 'OFF'}`,
      {
        width: 294,
        height: 40,
        onClick: () => {
          setReducedMotionEnabled(!reducedMotion);
          this.scene.restart({ levelId: this.levelId });
        },
      },
    );

    // Row 4: Audio Mute & AI Oracle
    new Button(
      this,
      GAME.WIDTH / 2 - 154,
      306,
      `Audio [N]: ${audio.isMuted ? 'MUTED' : 'ON'}`,
      {
        width: 294,
        height: 40,
        onClick: () => {
          audio.toggleMute();
          bus.emit('settings:changed', { muted: audio.isMuted });
          this.scene.restart({ levelId: this.levelId });
        },
      },
    );
    new Button(
      this,
      GAME.WIDTH / 2 + 154,
      306,
      `AI Oracle [O]: ${isAiLiveEnabled() ? 'AUTO' : 'OFFLINE'}`,
      {
        width: 294,
        height: 40,
        onClick: () => {
          setAiLiveEnabled(!isAiLiveEnabled());
          this.scene.restart({ levelId: this.levelId });
        },
      },
    );

    // Row 5: Restart & Quit
    new Button(this, GAME.WIDTH / 2 - 154, 366, 'Restart Stage [R]', {
      width: 294,
      height: 42,
      onClick: () => this.restart(),
    });
    new Button(this, GAME.WIDTH / 2 + 154, 366, 'Quit to Realms [Q]', {
      width: 294,
      height: 42,
      onClick: () => this.quit(),
    });

    this.add
      .text(
        GAME.WIDTH / 2,
        444,
        'ESC/P Resume  ·  I Bag  ·  M Map  ·  J Journal  ·  N Mute  ·  R Restart  ·  Q Quit',
        {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#c9d6e8',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-I', () => this.resumeAndOpen('inventory'));
    this.input.keyboard?.on('keydown-M', () => this.resumeAndOpen('map'));
    this.input.keyboard?.on('keydown-J', () => this.resumeAndOpen('journal'));
    this.input.keyboard?.on('keydown-N', () => {
      audio.toggleMute();
      bus.emit('settings:changed', { muted: audio.isMuted });
      this.scene.restart({ levelId: this.levelId });
    });
    this.input.keyboard?.on('keydown-O', () => {
      setAiLiveEnabled(!isAiLiveEnabled());
      this.scene.restart({ levelId: this.levelId });
    });
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private resumeAndOpen(panel: 'inventory' | 'map' | 'journal'): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
    bus.emit('ui:toggle', { panel, open: true });
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
