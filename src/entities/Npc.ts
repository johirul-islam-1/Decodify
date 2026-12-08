import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { NPC_DIALOGUES, type NpcServiceKind } from '@/content/story/dialogues';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';
import type { NpcId } from '@/types';

export type NpcQuestBadge = 'none' | 'available' | 'active' | 'turnin' | 'shop';

export interface NpcOptions {
  /** Stable canonical V2 NPC id (optional for backwards compatibility). */
  npcId?: NpcId;
  name: string;
  role?: string;
  lines: string[];
  /** Character id (`sella`, `ivor`, `echo`, `aerin`, `tavi`, `brann`, `pale_keeper`). */
  character?: NpcId;
  texture?: string;
  service?: NpcServiceKind;
  tint?: number;
}

const CHARACTER_FALLBACK_TEXTURE: Record<NpcId, { key: string; anim?: string; tint?: number; scale?: number }> = {
  sella: { key: PACK.npcs.sella, anim: 'npc-sella-idle' },
  aerin: { key: PACK.npcs.aerin, anim: 'npc-aerin-idle' },
  echo: { key: PACK.npcs.echo, anim: 'npc-echo-idle' },
  ivor: { key: PACK.npcs.ivor, anim: 'npc-ivor-idle' },
  tavi: { key: PACK.npcs.sella, anim: 'npc-sella-idle', tint: 0x8be9ff },
  brann: { key: PACK.npcs.ivor, anim: 'npc-ivor-idle', tint: 0xffd27d },
  pale_keeper: { key: PACK.bosses.pale, tint: 0xe6f4ff, scale: 0.72 },
};

const SERVICE_PROMPT_LABEL: Record<NpcServiceKind, string> = {
  hearth_quest: '[E] Speak · Hearth',
  shop_aerin: '[E] Speak · Remedies',
  memory_replay: '[E] Speak · Memories',
  blade_upgrade: '[E] Speak · Forge',
  shop_tavi: '[E] Speak · Maps',
  shop_brann: '[E] Speak · Shop',
  none: '[E] Speak',
};

/**
 * Story NPC entity supporting all 7 Elarune characters (Sella, Root-Mother Aerin,
 * The Echo, Ivor, Tavi, Brann, and The Pale Keeper) with animated idle loops,
 * proximity interaction prompts, quest indicators, and speech bubbles.
 *
 * Preserves `setLines()` backwards compatibility for Track E AI Lore Oracle!
 */
export class Npc extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly npcId: NpcId;
  readonly npcName: string;
  readonly npcRole: string;
  readonly npcService: NpcServiceKind;
  private lines: string[];
  private lineIndex = 0;
  private nextTalkAt = 0;
  private bubble?: Phaser.GameObjects.Text;
  private label: Phaser.GameObjects.Text;
  private promptText: Phaser.GameObjects.Text;
  private questBadge: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, options: NpcOptions) {
    const resolvedId: NpcId = options.npcId ?? options.character ?? 'sella';
    const profile = NPC_DIALOGUES[resolvedId];
    const visual = CHARACTER_FALLBACK_TEXTURE[resolvedId];

    const desired = options.texture ?? visual.key ?? TEX.npc;
    const tex = scene.textures.exists(desired) ? desired : TEX.npc;

    super(scene, x, y + GAME.TILE_SIZE / 2, tex, 0);
    this.npcId = resolvedId;
    this.npcName = options.name || profile.name;
    this.npcRole = options.role ?? profile.role;
    this.npcService = options.service ?? profile.service;
    this.lines = options.lines.length > 0 ? options.lines : ['...'];

    this.setOrigin(0.5, 1);
    if (visual.scale) this.setScale(visual.scale);
    if (options.tint !== undefined) {
      this.setTint(options.tint);
    } else if (visual.tint !== undefined) {
      this.setTint(visual.tint);
    }

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.npcs);
    this.body.setSize(48, 56);
    this.body.updateFromGameObject();
    scene.groups.npcs.add(this);

    if (visual.anim && scene.anims.exists(visual.anim)) {
      this.play(visual.anim);
    }

    this.label = scene.add
      .text(x, this.y + 4, this.npcName, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: profile.accentColor ?? '#ffe49e',
        stroke: '#09111f',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.npcs).setVisible(false);

    this.promptText = scene.add
      .text(x, this.y - this.displayHeight - 10, SERVICE_PROMPT_LABEL[this.npcService], {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#fff6d6',
        backgroundColor: '#0c1628dd',
        padding: { x: 7, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.npcs + 3)
      .setVisible(false);

    this.questBadge = scene.add
      .text(x, this.y - this.displayHeight - 28, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#09111f',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.npcs + 3)
      .setVisible(false);

    this.once('destroy', () => {
      this.label.destroy();
      this.promptText.destroy();
      this.questBadge.destroy();
      this.bubble?.destroy();
    });
  }

  /** Replace dialogue dynamically (used by Track E AI Lore Oracle & state updates). */
  setLines(lines: string[]): void {
    if (lines.length === 0) return;
    this.lines = lines;
    this.lineIndex = 0;
  }

  getLines(): string[] {
    return [...this.lines];
  }

  /** Toggle the `[E] Speak` prompt when Kio stands nearby. */
  setProximityPrompt(visible: boolean, customLabel?: string): void {
    if (!this.active) return;
    if (customLabel) this.promptText.setText(customLabel);
    this.promptText.setVisible(visible);
    this.label.setVisible(false);
  }

  /** Show floating quest/service status badge above the NPC. */
  setQuestBadge(state: NpcQuestBadge): void {
    if (!this.active) return;
    switch (state) {
      case 'available':
        this.questBadge.setText('!').setColor('#ffd166').setVisible(true);
        break;
      case 'turnin':
        this.questBadge.setText('?').setColor('#7ef2c2').setVisible(true);
        break;
      case 'active':
        this.questBadge.setText('·').setColor('#a8d8ff').setVisible(true);
        break;
      case 'shop':
        this.questBadge.setText('★').setColor('#ffad66').setVisible(true);
        break;
      case 'none':
      default:
        this.questBadge.setVisible(false);
        break;
    }
  }

  /** Show the next poetic line in an overhead speech bubble. */
  talk(time: number, force = false): void {
    if (!force && time < this.nextTalkAt) return;
    this.nextTalkAt = time + 2200;

    const line = this.lines[this.lineIndex % this.lines.length];
    this.lineIndex += 1;
    this.showBubble(line);
  }

  private showBubble(line: string): void {
    this.bubble?.destroy();

    const bubble = this.scene.add
      .text(this.x, this.y - this.displayHeight - 6, `${this.npcName}\n"${line}"`, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#eef6ff',
        backgroundColor: '#0c1628ee',
        padding: { x: 10, y: 7 },
        align: 'center',
        wordWrap: { width: 240 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.npcs + 4)
      .setAlpha(0);

    this.bubble = bubble;

    this.scene.tweens.add({
      targets: bubble,
      alpha: 1,
      y: bubble.y - 6,
      duration: 160,
      ease: 'Back.easeOut',
    });

    this.scene.time.delayedCall(4200, () => {
      if (this.bubble !== bubble) return;
      this.scene.tweens.add({
        targets: bubble,
        alpha: 0,
        duration: 240,
        onComplete: () => {
          if (this.bubble === bubble) this.bubble = undefined;
          bubble.destroy();
        },
      });
    });
  }
}
