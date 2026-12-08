/**
 * Merchant shop catalogs and safe atomic purchase transactions for Decodify 2.0.
 * Zero Phaser dependencies — fully unit-testable in Node.
 */
import type { CampaignSaveV2 } from '@/campaign/CampaignState';
import {
  ITEM_CATALOG,
  getItemDef,
  isBladeUpgrade,
  isConsumable,
  isEmberSeed,
  isRegionMap,
  type ItemDef,
  type ItemId,
  type MerchantId,
} from '@/items/ItemCatalog';
import { addItem, getInventoryCount } from '@/items/InventoryRules';

export type ShopFailReason =
  | 'unknown_item'
  | 'not_for_sale'
  | 'insufficient_funds'
  | 'already_owned'
  | 'stack_full'
  | 'prerequisite_missing';

export interface ShopOfferView {
  item: ItemDef;
  price: number;
  owned: boolean;
  ownedCount: number;
  maxStack: number;
  canAfford: boolean;
  canPurchase: boolean;
  reason?: ShopFailReason;
  statusLabel: string;
}

export interface PurchaseResult {
  ok: boolean;
  reason?: ShopFailReason;
  message: string;
  remainingCrowns: number;
  itemId?: ItemId;
}

export interface MerchantInfo {
  id: MerchantId;
  name: string;
  title: string;
  greeting: string;
  itemIds: readonly ItemId[];
}

export const MERCHANT_CATALOGS: Record<MerchantId, MerchantInfo> = {
  brann: {
    id: 'brann',
    name: 'Brann',
    title: 'Traveling Trader',
    greeting: 'Ember Crowns keep the hearths lit — browse my seeds and supplies.',
    itemIds: [
      'warmth_vial',
      'ember_tonic',
      'root_grip',
      'warm_thread',
      'quick_wick',
      'winter_guard',
      'deep_lens',
      'coin_magnet',
    ],
  },
  aerin: {
    id: 'aerin',
    name: 'Aerin',
    title: 'Root-Mother Apothecary',
    greeting: 'Take warmth for the frozen road ahead, lantern-bearer.',
    itemIds: ['warmth_vial', 'ember_tonic', 'warm_thread', 'root_grip'],
  },
  tavi: {
    id: 'tavi',
    name: 'Tavi',
    title: 'Cartographer of Elarune',
    greeting: 'Every buried path leaves a frost-line. Pick a region chart.',
    itemIds: [
      'map_frostfall',
      'map_whisperwood',
      'map_crystal',
      'map_forge',
      'map_citadel',
    ],
  },
  ivor: {
    id: 'ivor',
    name: 'Ivor',
    title: 'Master Forgewright',
    greeting: 'Bring Crowns and steel — I will temper your Resonance Blade.',
    itemIds: ['blade_upgrade_1', 'blade_upgrade_2', 'blade_upgrade_3'],
  },
};

export function evaluatePurchase(
  state: CampaignSaveV2,
  itemId: ItemId | string,
  merchantId?: MerchantId,
): { ok: boolean; reason?: ShopFailReason; message: string; price: number } {
  const def = getItemDef(itemId);
  if (!def) {
    return { ok: false, reason: 'unknown_item', message: `Unknown item: ${itemId}`, price: 0 };
  }
  if (def.price <= 0) {
    return {
      ok: false,
      reason: 'not_for_sale',
      message: `${def.name} cannot be purchased.`,
      price: 0,
    };
  }
  if (merchantId && !MERCHANT_CATALOGS[merchantId].itemIds.includes(def.id)) {
    return {
      ok: false,
      reason: 'not_for_sale',
      message: `${MERCHANT_CATALOGS[merchantId].name} does not carry ${def.name}.`,
      price: def.price,
    };
  }

  // Duplicate permanent purchase guards
  if (isEmberSeed(def.id) && state.ownedSeeds.includes(def.id)) {
    return {
      ok: false,
      reason: 'already_owned',
      message: `You already own ${def.name}.`,
      price: def.price,
    };
  }
  if (isRegionMap(def.id) && state.mapFragments.includes(def.id)) {
    return {
      ok: false,
      reason: 'already_owned',
      message: `You already own ${def.name}.`,
      price: def.price,
    };
  }
  if (isBladeUpgrade(def.id) && def.bladeTier) {
    if (state.bladeLevel >= def.bladeTier) {
      return {
        ok: false,
        reason: 'already_owned',
        message: `${def.name} is already forged.`,
        price: def.price,
      };
    }
    if (state.bladeLevel < def.bladeTier - 1) {
      return {
        ok: false,
        reason: 'prerequisite_missing',
        message: `Forge Blade Upgrade ${def.bladeTier - 1} first.`,
        price: def.price,
      };
    }
  }

  // Consumable stack cap guard
  if (isConsumable(def.id)) {
    const count = getInventoryCount(state, def.id);
    if (count >= def.maxStack) {
      return {
        ok: false,
        reason: 'stack_full',
        message: `${def.name} pouch is already full (${count}/${def.maxStack}).`,
        price: def.price,
      };
    }
  }

  // Affordability guard
  if (state.crowns < def.price) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      message: `Need ${def.price} Ember Crowns (have ${state.crowns}).`,
      price: def.price,
    };
  }

  return { ok: true, message: `Ready to buy ${def.name} for ${def.price} Crowns.`, price: def.price };
}

/**
 * Executes an atomic shop purchase: validates funds, prerequisites, ownership,
 * and stack caps BEFORE deducting Crowns and mutating inventory together.
 */
export function purchaseItem(
  state: CampaignSaveV2,
  itemId: ItemId | string,
  merchantId?: MerchantId,
): PurchaseResult {
  const check = evaluatePurchase(state, itemId, merchantId);
  if (!check.ok) {
    return {
      ok: false,
      reason: check.reason,
      message: check.message,
      remainingCrowns: state.crowns,
    };
  }

  const def = ITEM_CATALOG[itemId as ItemId];
  // Snapshot wallet before applying item so transaction stays atomic
  const previousCrowns = state.crowns;
  state.crowns -= def.price;

  const grant = addItem(state, def.id, 1);
  if (!grant.ok) {
    state.crowns = previousCrowns;
    return {
      ok: false,
      reason: grant.reason === 'stack_full' ? 'stack_full' : 'already_owned',
      message: grant.message,
      remainingCrowns: state.crowns,
    };
  }

  return {
    ok: true,
    itemId: def.id,
    message: `Purchased ${def.name} for ${def.price} Ember Crowns.`,
    remainingCrowns: state.crowns,
  };
}

/**
 * Returns a UI-ready list of shop offers for `merchantId` annotated with live
 * affordability, ownership, and stack status.
 */
export function getMerchantOffers(
  merchantId: MerchantId,
  state: CampaignSaveV2,
): ShopOfferView[] {
  const catalog = MERCHANT_CATALOGS[merchantId];
  return catalog.itemIds.map((id) => {
    const item = ITEM_CATALOG[id];
    const check = evaluatePurchase(state, id, merchantId);
    const ownedCount = isBladeUpgrade(id) && item.bladeTier
      ? state.bladeLevel >= item.bladeTier
        ? 1
        : 0
      : getInventoryCount(state, id);
    const owned = item.persistent && ownedCount > 0;
    const canAfford = state.crowns >= item.price;

    let statusLabel = `${item.price} Crowns`;
    if (check.reason === 'already_owned') statusLabel = 'OWNED';
    else if (check.reason === 'stack_full') statusLabel = `MAX (${ownedCount}/${item.maxStack})`;
    else if (check.reason === 'prerequisite_missing') statusLabel = 'LOCKED TIER';
    else if (!canAfford) statusLabel = `${item.price} Crowns (Need ${item.price - state.crowns})`;

    return {
      item,
      price: item.price,
      owned,
      ownedCount,
      maxStack: item.maxStack,
      canAfford,
      canPurchase: check.ok,
      reason: check.reason,
      statusLabel,
    };
  });
}

export function getMerchantInfo(merchantId: MerchantId): MerchantInfo {
  return MERCHANT_CATALOGS[merchantId];
}
