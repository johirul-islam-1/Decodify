import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { PACK } from '@/core/packAssets';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Ancient Portal Stone (level transition node).
 * Bottom-anchored on the tile floor so `goal.x, goal.y - 30` always overlaps cleanly.
 */
export class Goal extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  private prompt: Phaser.GameObjects.Text;
  private vortex?: Phaser.GameObjects.Sprite;

  constructor(scene: GameScene, x: number, y: number) {
    const tex = scene.textures.exists(PACK.props.portalStone)
      ? PACK.props.portalStone
      : TEX.goal;
    super(scene, x, y + GAME.TILE_SIZE / 2, tex);
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(48, 72);
    this.body.updateFromGameObject();

    if (scene.textures.exists(PACK.vfx.portal) && scene.anims.exists('vfx-portal')) {
      this.vortex = scene.add
        .sprite(x, this.y - 34, PACK.vfx.portal, 0)
        .setDepth(DEPTH.items + 1)
        .setScale(0.75)
        .setAlpha(0.85);
      this.vortex.play('vfx-portal');
      this.once('destroy', () => this.vortex?.destroy());
    }

    this.prompt = scene.add.text(x, this.y - 82, '', {fontFamily:GAME.FONT,fontSize:'13px',color:'#fff3d2',backgroundColor:'#091224ee',padding:{x:8,y:5},wordWrap:{width:210},align:'center'}).setOrigin(.5,1).setDepth(DEPTH.effects+5).setVisible(false);
    this.once('destroy',()=>this.prompt.destroy());
    scene.tweens.add({
      targets: this,
      scaleX: 1.03,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
  setPrompt(near:boolean, label:string):void { this.prompt.setText(`[E] ${label}`).setVisible(near); }
}
