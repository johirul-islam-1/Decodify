import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { audio } from '@/systems/AudioManager';
import { input } from '@/systems/InputManager';
import { approach } from '@/utils/math';
import type { PlayerSpec } from '@/content/player';

export const PLAYER_ANIM = {
  idle: 'player-idle',
  run: 'player-run',
  jump: 'player-jump',
  fall: 'player-fall',
  land: 'player-land',
  attack: 'player-attack',
  dash: 'player-dash',
  hurt: 'player-hurt',
  death: 'player-death',
  lantern: 'player-lantern',
} as const;

/**
 * Base character controller with coyote time, jump buffer, variable jump height,
 * and live-tunable physics (`~`).
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  dead = false;

  protected coyote = 0;
  protected buffer = 0;
  protected jumpCutDone = true;
  protected invulnUntil = 0;
  protected facing = 1;
  protected wasOnGround = false;
  protected dropThroughUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    const tex = scene.textures.exists(spec.texture) ? spec.texture : 'hero';
    super(scene, x, y, tex, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    this.body.setSize(spec.body.width, spec.body.height);
    this.body.setOffset(spec.body.offsetX, spec.body.offsetY);
    this.body.setCollideWorldBounds(false);
    this.play(PLAYER_ANIM.idle);
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing;
  }

  isDroppingThrough(time: number): boolean {
    return time < this.dropThroughUntil;
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down;

    if (onGround && !this.wasOnGround) {
      this.onLanded(time);
    }
    this.wasOnGround = onGround;

    // Terminal velocity is enforced here so the tuning panel can change it.
    this.body.setMaxVelocity(TUNING.maxRun * 2.5, TUNING.maxFall);

    // --- coyote time + jump buffer -------------------------------------
    this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
    if (input.consumeJump()) {
      if (onGround && input.down) {
        this.dropThroughUntil = time + 200;
        this.y += 4;
        this.buffer = 0;
      } else {
        this.buffer = TUNING.jumpBufferMs;
      }
    } else {
      this.buffer = Math.max(0, this.buffer - delta);
    }

    // --- horizontal movement -------------------------------------------
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const target = dir * TUNING.maxRun;
    const accel = onGround ? (dir !== 0 ? TUNING.runAccel : TUNING.runDecel) : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));

    if (dir !== 0) {
      this.facing = dir;
      this.setFlipX(dir < 0);
    }

    // --- jump ------------------------------------------------------------
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.body.setVelocityY(-TUNING.jumpVelocity);
        this.buffer = 0;
        this.coyote = 0;
        this.jumpCutDone = false;
        audio.playJump();
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
      }
    }

    // Release early => shorter hop. Only cut once per jump.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- footsteps + animation -------------------------------------------
    const vx = Math.abs(this.body.velocity.x);
    if (onGround && vx > 40) audio.playStep();
    this.updateAnimation(time, onGround, vx);

    // --- invulnerability blink -------------------------------------------
    this.setAlpha(this.isInvulnerable(time) ? 0.45 + 0.25 * Math.sin(time / 55) : 1);
  }

  protected onLanded(_time: number): void {
    audio.playLand();
  }

  protected updateAnimation(_time: number, onGround: boolean, vx: number): void {
    if (!onGround) {
      this.play(this.body.velocity.y < 0 ? PLAYER_ANIM.jump : PLAYER_ANIM.fall, true);
    } else if (vx > 18) {
      this.play(PLAYER_ANIM.run, true);
    } else {
      this.play(PLAYER_ANIM.idle, true);
    }
  }

  /** A stomp / pogo bounce. Refills air abilities. */
  bounce(strength = TUNING.stompBounce): void {
    this.body.setVelocityY(-strength);
    this.jumpCutDone = true;
  }

  protected tryAirJump(): boolean {
    return false;
  }

  springBounce(): void {
    this.body.setVelocityY(-TUNING.springVelocity);
    this.jumpCutDone = false;
    audio.playSpring();
  }

  /** Take a hit. Returns false when still invulnerable. */
  hurt(fromX: number, time: number): boolean {
    if (this.dead || this.isInvulnerable(time)) return false;

    this.invulnUntil = time + TUNING.invulnMs;
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    this.play(PLAYER_ANIM.hurt, true);
    audio.playHurt();

    this.setTint(0xff8a8a);
    this.scene.time.delayedCall(150, () => {
      if (this.active) this.clearTint();
    });
    return true;
  }

  /** Death animation. The scene decides when to restart. */
  kill(): void {
    if (this.dead) return;
    this.dead = true;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, -240);
    this.body.setAllowGravity(true);
    const deathKey = this.scene.anims.exists(PLAYER_ANIM.death)
      ? PLAYER_ANIM.death
      : PLAYER_ANIM.hurt;
    this.play(deathKey, true);
    audio.playDeath();
    this.setTint(0xff8a8a);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      y: this.y - 36,
      duration: 580,
      delay: 140,
    });
  }
}
