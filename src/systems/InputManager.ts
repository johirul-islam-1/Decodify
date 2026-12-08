/**
 * Unified V2 Input Manager for Decodify: The Last Ember.
 *
 * Preserves 100% of starter controls while adding full Combat 2.0 & Metroidvania bindings:
 *  - Move: A / D, Left / Right
 *  - Jump / Double-Jump / Wall-Jump: Space, Z, W, Up
 *  - Drop-through / Down-Pogo aim: S, Down
 *  - Melee / 3-hit Combo / Up-Slash / Down-Pogo / Hold (0.6s) for Rift Cleave: J, X, or Mouse Click
 *  - Ember Dash: Shift, K, C
 *  - Ember Bolt (-25 Energy): Q
 *  - Winter Parry: L
 *  - Season Burst (-50 Energy): F
 *  - Rekindle Heal (-30 Energy, interruptible channel): V
 *  - Toggle Seasonal Resonance (Kindle / Preserve): T
 *  - Quick Consumables: Digit1 (Warmth Vial), Digit2 (Ember Tonic)
 *  - Interact: E | Map: Tab / M | Inventory: I | Hint: H
 */

const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
const UP_KEYS = ['ArrowUp', 'KeyW'];
const DOWN_KEYS = ['ArrowDown', 'KeyS'];
const JUMP_KEYS = ['Space', 'KeyZ', 'KeyW', 'ArrowUp'];
const ATTACK_KEYS = ['KeyX', 'KeyJ'];
const DASH_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyK', 'KeyC'];
const BOLT_KEYS = ['KeyQ'];
const PARRY_KEYS = ['KeyL'];
const BURST_KEYS = ['KeyF'];
const HEAL_KEYS = ['KeyV'];
const RESONANCE_KEYS = ['KeyT'];
const QUICK_1_KEYS = ['Digit1'];
const QUICK_2_KEYS = ['Digit2'];
const INTERACT_KEYS = ['KeyE'];
const MAP_KEYS = ['Tab', 'KeyM'];
const INVENTORY_KEYS = ['KeyI'];
const HINT_KEYS = ['KeyH'];

const TRACKED_KEYS = new Set([
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...UP_KEYS,
  ...DOWN_KEYS,
  ...JUMP_KEYS,
  ...ATTACK_KEYS,
  ...DASH_KEYS,
  ...BOLT_KEYS,
  ...PARRY_KEYS,
  ...BURST_KEYS,
  ...HEAL_KEYS,
  ...RESONANCE_KEYS,
  ...QUICK_1_KEYS,
  ...QUICK_2_KEYS,
  ...INTERACT_KEYS,
  ...MAP_KEYS,
  ...INVENTORY_KEYS,
  ...HINT_KEYS,
]);

class InputManager {
  private held = new Set<string>();
  private jumpQueued = false;
  private attackQueued = false;
  private attackReleased = false;
  private dashQueued = false;
  private boltQueued = false;
  private parryQueued = false;
  private burstQueued = false;
  private healQueued = false;
  private resonanceQueued = false;
  private quickVialQueued = false;
  private quickTonicQueued = false;
  private interactQueued = false;
  private mapQueued = false;
  private inventoryQueued = false;
  private hintQueued = false;

  private pointerAttackDown = false;
  private touch = { left: false, right: false, jump: false, attack: false, dash: false };

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!TRACKED_KEYS.has(event.code)) return;
    if (event.repeat) return;

    this.held.add(event.code);
    if (JUMP_KEYS.includes(event.code)) this.jumpQueued = true;
    if (ATTACK_KEYS.includes(event.code)) this.attackQueued = true;
    if (DASH_KEYS.includes(event.code)) this.dashQueued = true;
    if (BOLT_KEYS.includes(event.code)) this.boltQueued = true;
    if (PARRY_KEYS.includes(event.code)) this.parryQueued = true;
    if (BURST_KEYS.includes(event.code)) this.burstQueued = true;
    if (HEAL_KEYS.includes(event.code)) this.healQueued = true;
    if (RESONANCE_KEYS.includes(event.code)) this.resonanceQueued = true;
    if (QUICK_1_KEYS.includes(event.code)) this.quickVialQueued = true;
    if (QUICK_2_KEYS.includes(event.code)) this.quickTonicQueued = true;
    if (INTERACT_KEYS.includes(event.code)) this.interactQueued = true;
    if (MAP_KEYS.includes(event.code)) this.mapQueued = true;
    if (INVENTORY_KEYS.includes(event.code)) this.inventoryQueued = true;
    if (HINT_KEYS.includes(event.code)) this.hintQueued = true;
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (!TRACKED_KEYS.has(event.code)) return;
    const wasHeld = this.held.delete(event.code);
    if (wasHeld && ATTACK_KEYS.includes(event.code) && !this.attackHeld) {
      this.attackReleased = true;
    }
  };

  private onBlur = (): void => {
    this.held.clear();
    this.pointerAttackDown = false;
    this.touch.left =
      this.touch.right =
      this.touch.jump =
      this.touch.attack =
      this.touch.dash =
        false;
    this.clearTransient();
  };

  get left(): boolean {
    return this.touch.left || LEFT_KEYS.some((k) => this.held.has(k));
  }

  get right(): boolean {
    return this.touch.right || RIGHT_KEYS.some((k) => this.held.has(k));
  }

  get up(): boolean {
    return UP_KEYS.some((k) => this.held.has(k));
  }

  get down(): boolean {
    return DOWN_KEYS.some((k) => this.held.has(k));
  }

  /** True while a jump button is held — used for variable jump height. */
  get jumpHeld(): boolean {
    return this.touch.jump || JUMP_KEYS.some((k) => this.held.has(k));
  }

  /** True while an attack key, pointer button, or touch attack is held (Rift Cleave charging). */
  get attackHeld(): boolean {
    return this.touch.attack || this.pointerAttackDown || ATTACK_KEYS.some((k) => this.held.has(k));
  }

  /** True while V (Rekindle Heal) is held. */
  get healHeld(): boolean {
    return HEAL_KEYS.some((k) => this.held.has(k));
  }

  consumeJump(): boolean {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  consumeAttack(): boolean {
    if (!this.attackQueued) return false;
    this.attackQueued = false;
    return true;
  }

  consumeAttackRelease(): boolean {
    if (!this.attackReleased) return false;
    this.attackReleased = false;
    return true;
  }

  queueAttack(): void {
    this.attackQueued = true;
  }

  /** Called by GameScene pointerdown/pointerup so mouse hold can charge Rift Cleave too. */
  setPointerAttack(down: boolean): void {
    if (down) {
      if (!this.pointerAttackDown) {
        this.attackQueued = true;
      }
      this.pointerAttackDown = true;
    } else if (this.pointerAttackDown) {
      this.pointerAttackDown = false;
      if (!this.attackHeld) {
        this.attackReleased = true;
      }
    }
  }

  consumeDash(): boolean {
    if (!this.dashQueued) return false;
    this.dashQueued = false;
    return true;
  }

  consumeBolt(): boolean {
    if (!this.boltQueued) return false;
    this.boltQueued = false;
    return true;
  }

  consumeParry(): boolean {
    if (!this.parryQueued) return false;
    this.parryQueued = false;
    return true;
  }

  consumeBurst(): boolean {
    if (!this.burstQueued) return false;
    this.burstQueued = false;
    return true;
  }

  /** V1 compatibility alias for Season Burst (F). */
  consumeFlare(): boolean {
    return this.consumeBurst();
  }

  consumeHeal(): boolean {
    if (!this.healQueued) return false;
    this.healQueued = false;
    return true;
  }

  consumeResonanceToggle(): boolean {
    if (!this.resonanceQueued) return false;
    this.resonanceQueued = false;
    return true;
  }

  consumeQuickVial(): boolean {
    if (!this.quickVialQueued) return false;
    this.quickVialQueued = false;
    return true;
  }

  consumeQuickTonic(): boolean {
    if (!this.quickTonicQueued) return false;
    this.quickTonicQueued = false;
    return true;
  }

  consumeInteract(): boolean {
    if (!this.interactQueued) return false;
    this.interactQueued = false;
    return true;
  }

  consumeMap(): boolean {
    if (!this.mapQueued) return false;
    this.mapQueued = false;
    return true;
  }

  consumeInventory(): boolean {
    if (!this.inventoryQueued) return false;
    this.inventoryQueued = false;
    return true;
  }

  consumeHint(): boolean {
    if (!this.hintQueued) return false;
    this.hintQueued = false;
    return true;
  }

  /** Called by on-screen touch buttons. */
  setTouch(action: 'left' | 'right' | 'jump' | 'attack' | 'dash', down: boolean): void {
    const prev = this.touch[action];
    this.touch[action] = down;
    if (action === 'jump' && down) this.jumpQueued = true;
    if (action === 'attack' && down) this.attackQueued = true;
    if (action === 'attack' && !down && prev && !this.attackHeld) this.attackReleased = true;
    if (action === 'dash' && down) this.dashQueued = true;
  }

  /** Drop transient state between levels, rooms, or cutscenes so held keys never leak. */
  clearTransient(): void {
    this.jumpQueued = false;
    this.attackQueued = false;
    this.attackReleased = false;
    this.dashQueued = false;
    this.boltQueued = false;
    this.parryQueued = false;
    this.burstQueued = false;
    this.healQueued = false;
    this.resonanceQueued = false;
    this.quickVialQueued = false;
    this.quickTonicQueued = false;
    this.interactQueued = false;
    this.mapQueued = false;
    this.inventoryQueued = false;
    this.hintQueued = false;
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export const input = new InputManager();
