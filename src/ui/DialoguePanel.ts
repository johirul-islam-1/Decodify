import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import type { DialogueChoice, GameEvents, NpcId } from '@/types';

export type DialogueOpenPayload = GameEvents['dialogue:open'];

export interface DialogueCallbacks {
  onChoice?: (choice: DialogueChoice, payload: DialogueOpenPayload) => void;
  onClose?: (npcId?: NpcId) => void;
}

interface ChoiceButtonRef {
  choice: DialogueChoice;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  baseColor: number;
  hoverColor: number;
}

/** Resolve a portrait texture key for any Elarune NPC or hero speaker. */
export function resolvePortraitTexture(
  scene: Phaser.Scene,
  npcId?: string,
  explicitKey?: string,
): string | null {
  if (explicitKey && scene.textures.exists(explicitKey)) return explicitKey;
  const map: Record<string, string> = {
    sella: PACK.npcs.sella,
    aerin: PACK.npcs.aerin,
    echo: PACK.npcs.echo,
    ivor: PACK.npcs.ivor,
    pale_keeper: PACK.bosses.pale,
    tavi: PACK.icons.map,
    brann: PACK.icons.lantern,
    kio: PACK.kio,
  };
  const key = npcId ? map[npcId] : undefined;
  if (key && scene.textures.exists(key)) return key;
  return scene.textures.exists(PACK.icons.lantern) ? PACK.icons.lantern : null;
}

/**
 * Atmospheric narrative dialogue box with character portrait, speaker & role header,
 * typewriter text with instant-skip, and keyboard + mouse navigable branching buttons.
 */
export class DialoguePanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private panelBg: Phaser.GameObjects.Rectangle;
  private portraitBg: Phaser.GameObjects.Rectangle;
  private portraitImage?: Phaser.GameObjects.Image;
  private speakerText: Phaser.GameObjects.Text;
  private roleText: Phaser.GameObjects.Text;
  private bodyText: Phaser.GameObjects.Text;
  private hintText: Phaser.GameObjects.Text;
  private choiceContainer: Phaser.GameObjects.Container;

  private buttons: ChoiceButtonRef[] = [];
  private selectedIndex = 0;
  private openState = false;
  private openedAt = 0;
  private currentPayload?: DialogueOpenPayload;
  private callbacks: DialogueCallbacks = {};

  private fullText = '';
  private revealedChars = 0;
  private typewriterDone = true;
  private charsPerSec = 52;

  private keyHandler?: (event: KeyboardEvent) => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    const panelW = 864;
    const panelH = 178;
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT - 102;

    this.panelBg = scene.add
      .rectangle(0, 0, panelW, panelH, 0x070e1c, 0.94)
      .setOrigin(0.5)
      .setStrokeStyle(2, 0xd9a857, 0.78)
      .setInteractive();

    const innerRule = scene.add
      .rectangle(0, 0, panelW - 10, panelH - 10, 0x000000, 0)
      .setOrigin(0.5)
      .setStrokeStyle(1, 0x7ac7ff, 0.22);

    this.portraitBg = scene.add
      .rectangle(-panelW / 2 + 64, -10, 92, 92, 0x101c31, 0.95)
      .setOrigin(0.5)
      .setStrokeStyle(2, 0x89c9f5, 0.5);

    this.speakerText = scene.add
      .text(-panelW / 2 + 126, -panelH / 2 + 18, '', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#ffe29a',
        stroke: '#050a14',
        strokeThickness: 4,
      })
      .setOrigin(0, 0);

    this.roleText = scene.add
      .text(-panelW / 2 + 126, -panelH / 2 + 42, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#93c8f5',
      })
      .setOrigin(0, 0);

    this.bodyText = scene.add
      .text(-panelW / 2 + 126, -panelH / 2 + 64, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#eef6ff',
        lineSpacing: 5,
        wordWrap: { width: panelW - 154 },
      })
      .setOrigin(0, 0);

    this.hintText = scene.add
      .text(panelW / 2 - 48, -panelH / 2 + 20, '←/→ Choose · ENTER Confirm', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#8ba8c9',
      })
      .setOrigin(1, 0);

    const closeButton = scene.add.text(panelW / 2 - 23, -panelH / 2 + 17, "×", {fontSize:"25px", color:"#ffe5aa"}).setOrigin(0.5,0).setInteractive({useHandCursor:true}).on("pointerdown",()=>this.close(true));
    this.choiceContainer = scene.add.container(0, panelH / 2 - 28);

    this.container = scene.add
      .container(cx, cy, [
        this.panelBg,
        innerRule,
        this.portraitBg,
        this.speakerText,
        this.roleText,
        this.bodyText,
        this.hintText,
        closeButton,
        this.choiceContainer,
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 12)
      .setVisible(false);

    this.panelBg.on('pointerdown', () => {
      if (!this.openState) return;
      if (!this.typewriterDone) {
        this.finishTypewriter();
      }
    });

    this.keyHandler = (event: KeyboardEvent) => this.handleKey(event);
    scene.input.keyboard?.on('keydown', this.keyHandler);
  }

  open(payload: DialogueOpenPayload, callbacks: DialogueCallbacks = {}): void {
    this.currentPayload = payload;
    this.callbacks = callbacks;
    this.openState = true;
    this.openedAt = performance.now();

    this.speakerText.setText(payload.speaker);
    this.roleText.setText(payload.role.toUpperCase());

    // Portrait setup
    if (this.portraitImage) {
      this.portraitImage.destroy();
      this.portraitImage = undefined;
    }
    const tex = resolvePortraitTexture(this.scene, payload.npcId, payload.portrait);
    if (tex) {
      const img = this.scene.add.image(-864 / 2 + 64, -10, tex, 0).setOrigin(0.5);
      const maxDim = Math.max(img.width || 64, img.height || 64);
      const scale = Math.min(1.35, 76 / maxDim);
      img.setScale(scale);
      if (payload.npcId === 'tavi') img.setTint(0x9ceeff);
      if (payload.npcId === 'brann') img.setTint(0xffcc77);
      this.portraitImage = img;
      this.container.add(img);
    }

    // Typewriter start
    this.fullText = payload.text;
    this.revealedChars = 0;
    this.typewriterDone = this.fullText.length === 0;
    this.bodyText.setText(this.typewriterDone ? this.fullText : '');

    // Build action buttons
    const choices: DialogueChoice[] =
      payload.choices && payload.choices.length > 0
        ? payload.choices
        : [{ id: 'close', label: 'Continue', action: 'close' }];
    this.rebuildChoices(choices);

    this.container.setVisible(true).setAlpha(0);
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      alpha: 1,
      duration: 160,
      ease: 'Sine.easeOut',
    });
  }

  close(emitEvent = false): void {
    if (!this.openState) return;
    const npcId = this.currentPayload?.npcId;
    this.openState = false;
    this.container.setVisible(false);
    this.callbacks.onClose?.(npcId);
    if (emitEvent) {
      bus.emit('dialogue:close', { npcId });
    }
  }

  isOpen(): boolean {
    return this.openState;
  }

  setTextSpeed(multiplier: number): void {
    this.charsPerSec = Math.max(24, Math.min(180, 52 * multiplier));
  }

  update(delta: number): void {
    if (!this.openState || this.typewriterDone) return;
    this.revealedChars += (delta / 1000) * this.charsPerSec;
    if (this.revealedChars >= this.fullText.length) {
      this.finishTypewriter();
    } else {
      this.bodyText.setText(this.fullText.slice(0, Math.floor(this.revealedChars)));
    }
  }

  destroy(): void {
    if (this.keyHandler) {
      this.scene.input.keyboard?.off('keydown', this.keyHandler);
      this.keyHandler = undefined;
    }
    this.container.destroy(true);
  }

  private finishTypewriter(): void {
    this.typewriterDone = true;
    this.revealedChars = this.fullText.length;
    this.bodyText.setText(this.fullText);
  }

  private rebuildChoices(choices: DialogueChoice[]): void {
    this.choiceContainer.removeAll(true);
    this.buttons = [];
    this.selectedIndex = 0;

    const count = choices.length;
    const maxTotalWidth = 710;
    const gap = 10;
    const btnWidth = Math.min(168, Math.floor((maxTotalWidth - gap * (count - 1)) / Math.max(1, count)));
    const totalW = count * btnWidth + (count - 1) * gap;
    const startX = 54 - totalW / 2 + btnWidth / 2;

    choices.forEach((choice, idx) => {
      const x = startX + idx * (btnWidth + gap);
      const palette = this.paletteFor(choice.action);
      const bg = this.scene.add
        .rectangle(x, 0, btnWidth, 32, choice.disabled ? 0x18202c : palette.base, 0.96)
        .setOrigin(0.5)
        .setStrokeStyle(1.5, palette.stroke, choice.disabled ? 0.25 : 0.72);

      const label = this.scene.add
        .text(x, 0, choice.label, {
          fontFamily: GAME.FONT,
          fontSize: '12px',
          fontStyle: 'bold',
          color: choice.disabled ? '#6f7e94' : '#f4f9ff',
        })
        .setOrigin(0.5);

      if (!choice.disabled) {
        bg.setInteractive({ useHandCursor: true });
        bg.on('pointerover', () => this.select(idx));
        bg.on('pointerdown', () => {
          this.select(idx);
          this.activateSelected();
        });
      }

      this.choiceContainer.add([bg, label]);
      this.buttons.push({
        choice,
        bg,
        label,
        baseColor: palette.base,
        hoverColor: palette.hover,
      });
    });

    const firstEnabled = this.buttons.findIndex((b) => !b.choice.disabled);
    this.select(firstEnabled >= 0 ? firstEnabled : 0);
  }

  private paletteFor(action?: DialogueChoice['action']): { base: number; hover: number; stroke: number } {
    switch (action) {
      case 'quest':
        return { base: 0x3b2c12, hover: 0x574018, stroke: 0xffcf6e };
      case 'shop':
      case 'upgrade':
        return { base: 0x16342a, hover: 0x204d3e, stroke: 0x73ebc0 };
      case 'memory':
        return { base: 0x221b42, hover: 0x342a63, stroke: 0xb99cff };
      case 'advance':
        return { base: 0x182d47, hover: 0x244266, stroke: 0x82d2ff };
      default:
        return { base: 0x1a2232, hover: 0x29354d, stroke: 0x859cb8 };
    }
  }

  private select(index: number): void {
    if (this.buttons.length === 0) return;
    this.selectedIndex = (index + this.buttons.length) % this.buttons.length;
    this.buttons.forEach((btn, i) => {
      if (btn.choice.disabled) return;
      const active = i === this.selectedIndex;
      btn.bg.setFillStyle(active ? btn.hoverColor : btn.baseColor, 0.98);
      btn.bg.setStrokeStyle(active ? 2.5 : 1.5, active ? 0xffe08a : 0x7aa3cc, active ? 1 : 0.65);
    });
  }

  private activateSelected(): void {
    if (!this.typewriterDone) {
      this.finishTypewriter();
      return;
    }
    const ref = this.buttons[this.selectedIndex];
    if (!ref || ref.choice.disabled || !this.currentPayload) return;
    const choice = ref.choice;
    const payload = this.currentPayload;

    if (choice.action === 'close') {
      this.close(true);
      this.callbacks.onChoice?.(choice, payload);
      return;
    }
    this.callbacks.onChoice?.(choice, payload);
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.openState || performance.now() - this.openedAt < 80) return;
    switch (event.code) {
      case 'ArrowLeft':
      case 'KeyA':
      case 'ArrowUp':
      case 'KeyW':
        this.moveSelection(-1);
        break;
      case 'ArrowRight':
      case 'KeyD':
      case 'ArrowDown':
      case 'KeyS':
        this.moveSelection(1);
        break;
      case 'Enter':
      case 'Space':
      case 'KeyE':
        this.activateSelected();
        break;
      case 'Escape':
        this.close(true);
        break;
    }
  }

  private moveSelection(delta: number): void {
    if (this.buttons.length === 0) return;
    let next = this.selectedIndex;
    for (let step = 0; step < this.buttons.length; step++) {
      next = (next + delta + this.buttons.length) % this.buttons.length;
      if (!this.buttons[next].choice.disabled) {
        this.select(next);
        return;
      }
    }
  }
}
