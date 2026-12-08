import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PACK } from '@/core/packAssets';
import { resolvePortraitTexture } from '@/ui/DialoguePanel';
import type { NpcId } from '@/types';

export interface ShopOfferView {
  id: string;
  name: string;
  price: number;
  description: string;
  category: 'consumable' | 'seed' | 'map' | 'blade' | 'upgrade';
  iconKey?: string;
  owned?: boolean;
  maxed?: boolean;
  lockedReason?: string;
  stockText?: string; // e.g. "1 / 3 carried"
}

export interface ShopOpenOptions {
  merchantId: NpcId;
  title?: string;
  greeting?: string;
  crowns: number;
  offers?: ShopOfferView[];
}

export interface ShopPurchaseResult {
  ok: boolean;
  message?: string;
  crowns?: number;
  offers?: ShopOfferView[];
}

export interface ShopCallbacks {
  onPurchase?: (offerId: string, merchantId: NpcId) => ShopPurchaseResult;
  onClose?: (merchantId?: NpcId) => void;
  getState?: (merchantId: NpcId) => { crowns: number; offers: ShopOfferView[] };
}

export const MERCHANT_PROFILES: Record<
  string,
  { title: string; role: string; greeting: string; offers: ShopOfferView[] }
> = {
  brann: {
    title: "BRANN'S EMBER WARES",
    role: 'Traveling Merchant',
    greeting: '"Crowns warm the hands, traveler. Take what keeps your flame alive."',
    offers: [
      { id: 'warmth_vial', name: 'Warmth Vial', price: 20, category: 'consumable', iconKey: PACK.icons.warmthVial, description: 'Quick-slot [1] restorative. Heals +2 Warmth Masks (cap 3).' },
      { id: 'ember_tonic', name: 'Ember Tonic', price: 30, category: 'consumable', iconKey: PACK.icons.lantern, description: 'Quick-slot [2] draught. Restores +30 Ember Energy (cap 2).' },
      { id: 'warm_thread', name: 'Ember Seed: Warm Thread', price: 65, category: 'seed', iconKey: PACK.icons.emberSeed, description: 'Passive charm: +1 temporary Warmth Mask capacity while equipped.' },
      { id: 'quick_wick', name: 'Ember Seed: Quick Wick', price: 75, category: 'seed', iconKey: PACK.icons.emberSeed, description: 'Passive charm: -15% cast & melee recovery speed.' },
      { id: 'coin_magnet', name: 'Ember Seed: Coin Magnet', price: 55, category: 'seed', iconKey: PACK.icons.emberSeed, description: 'Passive charm: pulls nearby Ember Crowns & shards to Kio.' },
      { id: 'deep_lens', name: 'Ember Seed: Deep Lens', price: 85, category: 'seed', iconKey: PACK.icons.emberSeed, description: 'Passive charm: +4 extra Ember Energy per melee strike.' },
    ],
  },
  aerin: {
    title: "AERIN'S LIVING GROVE",
    role: 'Root-Mother Apothecary',
    greeting: '"The sap remembers warmth. Carry these carefully beneath the canopy."',
    offers: [
      { id: 'warmth_vial', name: 'Warmth Vial', price: 20, category: 'consumable', iconKey: PACK.icons.warmthVial, description: 'Quick-slot [1] restorative. Heals +2 Warmth Masks (cap 3).' },
      { id: 'ember_tonic', name: 'Ember Tonic', price: 30, category: 'consumable', iconKey: PACK.icons.lantern, description: 'Quick-slot [2] draught. Restores +30 Ember Energy (cap 2).' },
      { id: 'root_grip', name: 'Ember Seed: Root Grip', price: 70, category: 'seed', iconKey: PACK.icons.emberSeed, description: 'Passive charm: steadier wall-cling and stronger pogo lift.' },
      { id: 'winter_guard', name: 'Ember Seed: Winter Guard', price: 90, category: 'seed', iconKey: PACK.icons.emberSeed, description: 'Passive charm: +35ms Winter Parry timing window.' },
    ],
  },
  tavi: {
    title: "TAVI'S CARTOGRAPHY FOLIO",
    role: 'Wandering Cartographer',
    greeting: '"Every frozen bridge hides an older road. Buy a chart to reveal secret doors!"',
    offers: [
      { id: 'map_frostfall', name: 'Region Map: Frostfall Kingdom', price: 45, category: 'map', iconKey: PACK.icons.map, description: 'Reveals Frostfall sub-rooms, Bell Tower crypt, and gate hints.' },
      { id: 'map_whisperwood', name: 'Region Map: Whisperwood', price: 45, category: 'map', iconKey: PACK.icons.map, description: 'Reveals Whisperwood canopy paths, roots, and Frostfall shortcut.' },
      { id: 'map_crystal', name: 'Region Map: Crystal Depths', price: 45, category: 'map', iconKey: PACK.icons.map, description: 'Reveals Crystal Archive vaults and hidden Echo Sight passages.' },
      { id: 'map_forge', name: 'Region Map: Ember Forge', price: 45, category: 'map', iconKey: PACK.icons.map, description: 'Reveals Forge conduits, ore vaults, and repaired lift shaft.' },
      { id: 'map_citadel', name: 'Region Map: Sky Citadel', price: 45, category: 'map', iconKey: PACK.icons.map, description: 'Reveals Observatory, Pale Keeper sanctum, and Season Engine.' },
    ],
  },
  ivor: {
    title: "IVOR'S BLADE WORKSHOP",
    role: 'Master Artificer',
    greeting: '"I broke more than metal once. Let me temper your blade so you finish what I could not."',
    offers: [
      { id: 'blade_upgrade_1', name: 'Blade Reforge I · Tempered Edge', price: 100, category: 'blade', iconKey: PACK.icons.blade, description: 'Reforges Resonance Blade to Level I (1.2x damage / +4 base dmg).' },
      { id: 'blade_upgrade_2', name: 'Blade Reforge II · Resonant Edge', price: 180, category: 'blade', iconKey: PACK.icons.blade, description: 'Reforges Resonance Blade to Level II (1.4x damage / +8 base dmg).' },
      { id: 'blade_upgrade_3', name: 'Blade Reforge III · Dawnforged Edge', price: 260, category: 'blade', iconKey: PACK.icons.blade, description: 'Reforges Resonance Blade to Level III (1.6x damage / +14 base dmg).' },
    ],
  },
};

/**
 * Clean merchant & Blade Upgrade Workshop interface for Brann, Aerin, Tavi, and Ivor.
 * Supports keyboard + mouse navigation, affordability checks, owned/maxed states,
 * and instant purchase/upgrade visual feedback.
 */
export class ShopPanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private listContainer: Phaser.GameObjects.Container;
  private detailContainer: Phaser.GameObjects.Container;
  private titleText: Phaser.GameObjects.Text;
  private greetingText: Phaser.GameObjects.Text;
  private crownsText: Phaser.GameObjects.Text;
  private feedbackText: Phaser.GameObjects.Text;
  private portraitImage?: Phaser.GameObjects.Image;

  private openState = false;
  private openedAt = 0;
  private merchantId: NpcId = 'brann';
  private crowns = 0;
  private offers: ShopOfferView[] = [];
  private selectedIndex = 0;
  private callbacks: ShopCallbacks = {};
  private keyHandler?: (event: KeyboardEvent) => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    const backdrop = scene.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x040812, 0.78)
      .setOrigin(0)
      .setInteractive();

    const panelW = 840;
    const panelH = 456;
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;

    const panelBg = scene.add
      .rectangle(cx, cy, panelW, panelH, 0x091324, 0.97)
      .setOrigin(0.5)
      .setStrokeStyle(2, 0xe5b25d, 0.85);

    const portraitFrame = scene.add
      .rectangle(cx - panelW / 2 + 54, cy - panelH / 2 + 48, 66, 66, 0x112038, 0.96)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x89c9f5, 0.65);

    this.titleText = scene.add
      .text(cx - panelW / 2 + 100, cy - panelH / 2 + 18, '', {
        fontFamily: GAME.FONT,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#ffe5a3',
      })
      .setOrigin(0, 0);

    this.greetingText = scene.add
      .text(cx - panelW / 2 + 100, cy - panelH / 2 + 46, '', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        fontStyle: 'italic',
        color: '#c4ddf5',
        wordWrap: { width: 470 },
      })
      .setOrigin(0, 0);

    this.crownsText = scene.add
      .text(cx + panelW / 2 - 96, cy - panelH / 2 + 24, '', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffd27d',
      })
      .setOrigin(1, 0);

    const closeBtn = scene.add
      .text(cx + panelW / 2 - 20, cy - panelH / 2 + 22, '✕ ESC', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#d4e2f4',
        backgroundColor: '#1a2840',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.close(true));

    this.listContainer = scene.add.container(cx - panelW / 2 + 22, cy - panelH / 2 + 98);
    this.detailContainer = scene.add.container(cx + 128, cy - panelH / 2 + 98);

    this.feedbackText = scene.add
      .text(cx, cy + panelH / 2 - 38, '', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#8cf5ca',
      })
      .setOrigin(0.5);

    const footer = scene.add
      .text(cx, cy + panelH / 2 - 16, '↑/↓ Select Offer   ·   ENTER / Click Purchase   ·   ESC Leave Shop', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9db7d4',
      })
      .setOrigin(0.5);

    this.container = scene.add
      .container(0, 0, [
        backdrop,
        panelBg,
        portraitFrame,
        this.titleText,
        this.greetingText,
        this.crownsText,
        closeBtn,
        this.listContainer,
        this.detailContainer,
        this.feedbackText,
        footer,
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 17)
      .setVisible(false);

    this.keyHandler = (event: KeyboardEvent) => this.handleKey(event);
    scene.input.keyboard?.on('keydown', this.keyHandler);
  }

  open(opts: ShopOpenOptions, callbacks: ShopCallbacks = {}): void {
    this.merchantId = opts.merchantId;
    this.callbacks = callbacks;
    const profile = MERCHANT_PROFILES[opts.merchantId] ?? MERCHANT_PROFILES.brann;
    const live = callbacks.getState?.(opts.merchantId);

    this.crowns = live?.crowns ?? opts.crowns;
    this.offers = live?.offers ?? opts.offers ?? profile.offers.map((o) => ({ ...o }));
    this.selectedIndex = 0;
    this.openState = true;
    this.openedAt = performance.now();

    this.titleText.setText((opts.title || profile.title).toUpperCase());
    this.greetingText.setText(opts.greeting ?? profile.greeting);
    this.feedbackText.setText('');

    if (this.portraitImage) {
      this.portraitImage.destroy();
      this.portraitImage = undefined;
    }
    const tex = resolvePortraitTexture(this.scene, opts.merchantId);
    if (tex) {
      const cx = GAME.WIDTH / 2;
      const cy = GAME.HEIGHT / 2;
      const img = this.scene.add.image(cx - 840 / 2 + 54, cy - 456 / 2 + 48, tex, 0).setOrigin(0.5);
      const maxDim = Math.max(img.width || 64, img.height || 64);
      img.setScale(Math.min(1.1, 56 / maxDim));
      this.portraitImage = img;
      this.container.add(img);
    }

    this.container.setVisible(true);
    this.render();
  }

  close(emitEvent = false): void {
    if (!this.openState) return;
    const mId = this.merchantId;
    this.openState = false;
    this.container.setVisible(false);
    this.callbacks.onClose?.(mId);
    if (emitEvent) {
      bus.emit('shop:close', { merchantId: mId });
    }
  }

  isOpen(): boolean {
    return this.openState;
  }

  destroy(): void {
    if (this.keyHandler) {
      this.scene.input.keyboard?.off('keydown', this.keyHandler);
      this.keyHandler = undefined;
    }
    this.container.destroy(true);
  }

  private render(): void {
    this.crownsText.setText(`✦ ${this.crowns} Crowns`);
    this.listContainer.removeAll(true);
    this.detailContainer.removeAll(true);

    const rowW = 492;
    const rowH = 48;

    this.offers.forEach((offer, idx) => {
      const y = idx * (rowH + 6);
      const selected = idx === this.selectedIndex;
      const affordable = this.crowns >= offer.price;
      const unavailable = Boolean(offer.owned || offer.maxed || offer.lockedReason);

      const bg = this.scene.add
        .rectangle(
          rowW / 2,
          y + rowH / 2,
          rowW,
          rowH,
          selected ? 0x1c324e : 0x101d32,
          0.96,
        )
        .setOrigin(0.5)
        .setStrokeStyle(
          selected ? 2 : 1.5,
          selected ? 0xffe08a : unavailable ? 0x304157 : affordable ? 0x4e799e : 0x5c363e,
          selected ? 1 : 0.65,
        )
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          this.selectedIndex = idx;
          this.render();
        })
        .on('pointerdown', () => {
          this.selectedIndex = idx;
          this.attemptPurchase();
        });

      this.listContainer.add(bg);

      const iconKey = offer.iconKey ?? PACK.icons.emberSeed;
      if (this.scene.textures.exists(iconKey)) {
        this.listContainer.add(
          this.scene.add
            .image(26, y + rowH / 2, iconKey)
            .setScale(0.9)
            .setAlpha(unavailable ? 0.45 : 1),
        );
      }

      this.listContainer.add(
        this.scene.add.text(52, y + 7, offer.name, {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          fontStyle: 'bold',
          color: unavailable ? '#8ea0b5' : '#f4fbff',
        }),
      );

      const subLine = offer.stockText
        ? offer.stockText
        : offer.lockedReason
          ? offer.lockedReason
          : offer.category.toUpperCase();
      this.listContainer.add(
        this.scene.add.text(52, y + 26, subLine, {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          color: offer.lockedReason ? '#e59c9c' : '#96b7d8',
        }),
      );

      const badgeText = offer.owned
        ? 'OWNED'
        : offer.maxed
          ? 'MAXED'
          : offer.lockedReason
            ? 'LOCKED'
            : `✦ ${offer.price}`;
      const badgeColor = offer.owned || offer.maxed
        ? '#7ef2c2'
        : offer.lockedReason
          ? '#a88c8c'
          : affordable
            ? '#ffd27d'
            : '#ff9a9a';

      this.listContainer.add(
        this.scene.add
          .text(rowW - 14, y + rowH / 2, badgeText, {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            fontStyle: 'bold',
            color: badgeColor,
          })
          .setOrigin(1, 0.5),
      );
    });

    this.renderDetailPane();
  }

  private renderDetailPane(): void {
    const offer = this.offers[this.selectedIndex];
    const paneW = 270;
    const paneH = 294;

    const card = this.scene.add
      .rectangle(paneW / 2, paneH / 2, paneW, paneH, 0x0d192b, 0.96)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, 0x5c7fa8, 0.65);
    this.detailContainer.add(card);

    if (!offer) return;

    const iconKey = offer.iconKey ?? PACK.icons.emberSeed;
    if (this.scene.textures.exists(iconKey)) {
      this.detailContainer.add(
        this.scene.add.image(paneW / 2, 46, iconKey).setScale(1.6),
      );
    }

    this.detailContainer.add(
      this.scene.add
        .text(paneW / 2, 92, offer.name, {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#ffe5a3',
          align: 'center',
          wordWrap: { width: paneW - 28 },
        })
        .setOrigin(0.5, 0),
    );

    this.detailContainer.add(
      this.scene.add
        .text(paneW / 2, 134, offer.description, {
          fontFamily: GAME.FONT,
          fontSize: '13px',
          color: '#d9ebff',
          align: 'center',
          lineSpacing: 5,
          wordWrap: { width: paneW - 28 },
        })
        .setOrigin(0.5, 0),
    );

    const canBuy = !offer.owned && !offer.maxed && !offer.lockedReason && this.crowns >= offer.price;
    const actionLabel = offer.owned
      ? 'Already Owned'
      : offer.maxed
        ? 'At Maximum'
        : offer.lockedReason
          ? 'Locked'
          : this.crowns < offer.price
            ? `Need ✦ ${offer.price}`
            : offer.category === 'blade'
              ? `Reforge  ✦ ${offer.price}`
              : `Purchase  ✦ ${offer.price}`;

    const btnBg = this.scene.add
      .rectangle(paneW / 2, paneH - 36, paneW - 36, 40, canBuy ? 0x227858 : 0x1d2838, 1)
      .setOrigin(0.5)
      .setStrokeStyle(2, canBuy ? 0x8ef5cc : 0x455870, 0.85);

    const btnText = this.scene.add
      .text(paneW / 2, paneH - 36, actionLabel, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: canBuy ? '#ffffff' : '#8da0b8',
      })
      .setOrigin(0.5);

    if (canBuy) {
      btnBg.setInteractive({ useHandCursor: true });
      btnBg.on('pointerover', () => btnBg.setFillStyle(0x2c9970, 1));
      btnBg.on('pointerout', () => btnBg.setFillStyle(0x227858, 1));
      btnBg.on('pointerdown', () => this.attemptPurchase());
    }

    this.detailContainer.add([btnBg, btnText]);
  }

  private attemptPurchase(): void {
    const offer = this.offers[this.selectedIndex];
    if (!offer) return;
    if (offer.owned || offer.maxed) {
      this.setFeedback('Already acquired.', '#ffd27d');
      return;
    }
    if (offer.lockedReason) {
      this.setFeedback(offer.lockedReason, '#ffb3b3');
      return;
    }
    if (this.crowns < offer.price) {
      this.setFeedback(`Not enough Ember Crowns (need ${offer.price}, have ${this.crowns}).`, '#ff9c9c');
      return;
    }

    if (this.callbacks.onPurchase) {
      const res = this.callbacks.onPurchase(offer.id, this.merchantId);
      if (res.crowns !== undefined) this.crowns = res.crowns;
      if (res.offers) this.offers = res.offers;
      else if (this.callbacks.getState) {
        const refreshed = this.callbacks.getState(this.merchantId);
        this.crowns = refreshed.crowns;
        this.offers = refreshed.offers;
      }
      this.setFeedback(
        res.message ?? (res.ok ? `Acquired ${offer.name}!` : 'Purchase could not be completed.'),
        res.ok ? '#8ef5cb' : '#ff9c9c',
      );
      this.render();
      return;
    }

    // Local preview fallback
    this.crowns -= offer.price;
    if (offer.category !== 'consumable') offer.owned = true;
    this.setFeedback(`Acquired ${offer.name}!`, '#8ef5cb');
    this.render();
  }

  private setFeedback(msg: string, color: string): void {
    this.feedbackText.setText(msg).setColor(color);
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.openState || performance.now() - this.openedAt < 80) return;
    switch (event.code) {
      case 'Escape':
        this.close(true);
        break;
      case 'ArrowUp':
      case 'KeyW':
        if (this.offers.length > 0) {
          this.selectedIndex = (this.selectedIndex - 1 + this.offers.length) % this.offers.length;
          this.render();
        }
        break;
      case 'ArrowDown':
      case 'KeyS':
        if (this.offers.length > 0) {
          this.selectedIndex = (this.selectedIndex + 1) % this.offers.length;
          this.render();
        }
        break;
      case 'Enter':
      case 'Space':
        this.attemptPurchase();
        break;
    }
  }
}
