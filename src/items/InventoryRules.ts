/**
 * Pure inventory, consumable usage, permanent key protection, and Ember Seed
 * equipment slot rules for Decodify 2.0.
 * Zero Phaser dependencies — fully unit-testable in Node.
 */
import {
  BELL_FRAGMENTS_MAX,
  BELL_FRAGMENTS_PER_UPGRADE,
  ENERGY_BASE,
  ENERGY_MAX,
  ENERGY_STEP,
  HEART_FRAGMENTS_MAX,
  HEART_FRAGMENTS_PER_UPGRADE,
  SEED_SLOTS_MAX,
  WARMTH_BASE,
  WARMTH_MAX,
  computeSeedBonuses,
  type CampaignSaveV2,
  type SeedBonuses,
} from '@/campaign/CampaignState';
import {
  getItemDef,
  isBladeUpgrade,
  isConsumable,
  isEmberSeed,
  isPermanentKey,
  isRegionMap,
  type ConsumableId,
  type EmberSeedId,
  type ItemId,
} from '@/items/ItemCatalog';

export type InventoryFailReason =
  | 'unknown_item'
  | 'invalid_quantity'
  | 'already_collected'
  | 'stack_full'
  | 'permanent_item'
  | 'unsellable'
  | 'not_consumable'
  | 'out_of_stock'
  | 'already_full'
  | 'invalid_seed'
  | 'not_owned'
  | 'already_equipped'
  | 'not_equipped'
  | 'slots_full';

export interface InventoryResult {
  ok: boolean;
  reason?: InventoryFailReason;
  message: string;
  /** Optional delta details for UI/EventBus consumers. */
  healed?: number;
  energyRestored?: number;
  upgraded?: boolean;
}

export function getInventoryCount(state: CampaignSaveV2, itemId: string): number {
  if (isPermanentKey(itemId)) {
    return state.keys.includes(itemId) ? 1 : 0;
  }
  if (isEmberSeed(itemId)) {
    return state.ownedSeeds.includes(itemId) ? 1 : 0;
  }
  if (isRegionMap(itemId)) {
    return state.mapFragments.includes(itemId) ? 1 : 0;
  }
  return Math.max(0, Math.floor(state.inventory[itemId] ?? 0));
}

/**
 * Adds an item to `state` with stack-cap enforcement and optional one-time
 * `pickupId` deduplication so world pickups can never be collected twice.
 */
export function addItem(
  state: CampaignSaveV2,
  itemId: ItemId | string,
  qty = 1,
  pickupId?: string,
): InventoryResult {
  const def = getItemDef(itemId);
  if (!def) {
    return { ok: false, reason: 'unknown_item', message: `Unknown item: ${itemId}` };
  }
  const amount = Math.floor(qty);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: 'invalid_quantity', message: 'Quantity must be positive.' };
  }
  if (pickupId && state.collectedPickups.includes(pickupId)) {
    return {
      ok: false,
      reason: 'already_collected',
      message: `${def.name} has already been collected.`,
    };
  }

  // Permanent Story Keys
  if (isPermanentKey(def.id)) {
    if (!state.keys.includes(def.id)) {
      state.keys.push(def.id);
    }
    state.inventory[def.id] = 1;
    if (pickupId) state.collectedPickups.push(pickupId);
    return { ok: true, message: `Acquired permanent key: ${def.name}.` };
  }

  // Ember Seeds (equipment)
  if (isEmberSeed(def.id)) {
    if (state.ownedSeeds.includes(def.id)) {
      return { ok: false, reason: 'stack_full', message: `Already own ${def.name}.` };
    }
    state.ownedSeeds.push(def.id);
    state.inventory[def.id] = 1;
    if (pickupId) state.collectedPickups.push(pickupId);
    return { ok: true, message: `Acquired Ember Seed: ${def.name}.` };
  }

  // Region Maps
  if (isRegionMap(def.id)) {
    if (state.mapFragments.includes(def.id)) {
      return { ok: false, reason: 'stack_full', message: `Already own ${def.name}.` };
    }
    state.mapFragments.push(def.id);
    state.inventory[def.id] = 1;
    if (pickupId) state.collectedPickups.push(pickupId);
    return { ok: true, message: `Acquired ${def.name}.` };
  }

  // Blade Upgrades
  if (isBladeUpgrade(def.id) && def.bladeTier) {
    if (state.bladeLevel >= def.bladeTier) {
      return { ok: false, reason: 'stack_full', message: `${def.name} already forged.` };
    }
    state.bladeLevel = def.bladeTier;
    state.inventory[def.id] = 1;
    if (pickupId) state.collectedPickups.push(pickupId);
    return { ok: true, upgraded: true, message: `Forged ${def.name}!` };
  }

  // Heart Fragments (3 -> +1 max Warmth up to 9)
  if (def.id === 'heart_fragment') {
    if (state.heartFragments >= HEART_FRAGMENTS_MAX) {
      return { ok: false, reason: 'stack_full', message: 'Warmth is already at maximum.' };
    }
    const prevMax = state.maxWarmth;
    state.heartFragments = Math.min(HEART_FRAGMENTS_MAX, state.heartFragments + amount);
    const nextMax = Math.min(
      WARMTH_MAX,
      WARMTH_BASE + Math.floor(state.heartFragments / HEART_FRAGMENTS_PER_UPGRADE),
    );
    const upgraded = nextMax > prevMax;
    if (upgraded) {
      state.maxWarmth = nextMax;
      state.warmth = Math.min(state.maxWarmth, state.warmth + (nextMax - prevMax));
    }
    state.inventory.heart_fragment = state.heartFragments;
    if (pickupId) state.collectedPickups.push(pickupId);
    return {
      ok: true,
      upgraded,
      message: upgraded
        ? `Heart Fragments fused! Max Warmth increased to ${state.maxWarmth}.`
        : `Collected Heart Fragment (${state.heartFragments % HEART_FRAGMENTS_PER_UPGRADE}/${HEART_FRAGMENTS_PER_UPGRADE}).`,
    };
  }

  // Bell Fragments (3 -> +20 max Energy up to 160)
  if (def.id === 'bell_fragment') {
    if (state.bellFragments >= BELL_FRAGMENTS_MAX) {
      return { ok: false, reason: 'stack_full', message: 'Ember Energy capacity is already at maximum.' };
    }
    const prevMax = state.maxEnergy;
    state.bellFragments = Math.min(BELL_FRAGMENTS_MAX, state.bellFragments + amount);
    const nextMax = Math.min(
      ENERGY_MAX,
      ENERGY_BASE + Math.floor(state.bellFragments / BELL_FRAGMENTS_PER_UPGRADE) * ENERGY_STEP,
    );
    const upgraded = nextMax > prevMax;
    if (upgraded) {
      state.maxEnergy = nextMax;
      state.energy = Math.min(state.maxEnergy, state.energy + (nextMax - prevMax));
    }
    state.inventory.bell_fragment = state.bellFragments;
    if (pickupId) state.collectedPickups.push(pickupId);
    return {
      ok: true,
      upgraded,
      message: upgraded
        ? `Bell Fragments resonated! Max Energy increased to ${state.maxEnergy}.`
        : `Collected Bell Fragment (${state.bellFragments % BELL_FRAGMENTS_PER_UPGRADE}/${BELL_FRAGMENTS_PER_UPGRADE}).`,
    };
  }

  // Ember Seed Pouch (+1 equip slot up to 4)
  if (def.id === 'seed_pouch') {
    if (state.seedSlots >= SEED_SLOTS_MAX) {
      return { ok: false, reason: 'stack_full', message: 'Ember Seed slots already at maximum.' };
    }
    state.seedSlots = Math.min(SEED_SLOTS_MAX, state.seedSlots + amount);
    state.inventory.seed_pouch = (state.inventory.seed_pouch ?? 0) + amount;
    if (pickupId) state.collectedPickups.push(pickupId);
    return {
      ok: true,
      upgraded: true,
      message: `Ember Seed capacity expanded to ${state.seedSlots} slots!`,
    };
  }

  // Echo Relics (lore)
  if (def.category === 'lore') {
    if (state.echoRelics.includes(def.id)) {
      return { ok: false, reason: 'stack_full', message: `Already recorded ${def.name}.` };
    }
    state.echoRelics.push(def.id);
    state.inventory[def.id] = 1;
    if (pickupId) state.collectedPickups.push(pickupId);
    return { ok: true, message: `Recorded lore relic: ${def.name}.` };
  }

  // Consumables (with stack cap)
  const current = state.inventory[def.id] ?? 0;
  if (current >= def.maxStack) {
    return {
      ok: false,
      reason: 'stack_full',
      message: `${def.name} pouch is full (${current}/${def.maxStack}).`,
    };
  }
  state.inventory[def.id] = Math.min(def.maxStack, current + amount);
  if (pickupId) state.collectedPickups.push(pickupId);
  return {
    ok: true,
    message: `Added ${def.name} (${state.inventory[def.id]}/${def.maxStack}).`,
  };
}

/**
 * Permanent keys and non-droppable items can NEVER be removed or dropped.
 */
export function removeItem(
  state: CampaignSaveV2,
  itemId: ItemId | string,
  qty = 1,
): InventoryResult {
  const def = getItemDef(itemId);
  if (!def) {
    return { ok: false, reason: 'unknown_item', message: `Unknown item: ${itemId}` };
  }
  if (isPermanentKey(def.id) || def.persistent || !def.droppable) {
    return {
      ok: false,
      reason: 'permanent_item',
      message: `${def.name} is permanent and cannot be dropped or removed.`,
    };
  }
  const amount = Math.floor(qty);
  const current = state.inventory[def.id] ?? 0;
  if (amount <= 0 || current < amount) {
    return { ok: false, reason: 'out_of_stock', message: `Not enough ${def.name}.` };
  }
  state.inventory[def.id] = current - amount;
  if (state.inventory[def.id] <= 0) delete state.inventory[def.id];
  return { ok: true, message: `Removed ${amount}x ${def.name}.` };
}

export function dropItem(state: CampaignSaveV2, itemId: ItemId | string): InventoryResult {
  return removeItem(state, itemId, 1);
}

/**
 * Permanent keys and progression items can NEVER be sold.
 */
export function sellItem(state: CampaignSaveV2, itemId: ItemId | string): InventoryResult {
  const def = getItemDef(itemId);
  if (!def) {
    return { ok: false, reason: 'unknown_item', message: `Unknown item: ${itemId}` };
  }
  if (isPermanentKey(def.id) || !def.sellable) {
    return {
      ok: false,
      reason: 'unsellable',
      message: `${def.name} cannot be sold.`,
    };
  }
  const current = state.inventory[def.id] ?? 0;
  if (current <= 0) {
    return { ok: false, reason: 'out_of_stock', message: `No ${def.name} to sell.` };
  }
  state.inventory[def.id] = current - 1;
  if (state.inventory[def.id] <= 0) delete state.inventory[def.id];
  const payout = Math.floor(def.price * 0.5);
  state.crowns += payout;
  return { ok: true, message: `Sold ${def.name} for ${payout} Ember Crowns.` };
}

/**
 * Uses a quick-slot consumable (`warmth_vial` or `ember_tonic`).
 * Refuses to waste vials at full Warmth or tonics at full Energy.
 */
export function useConsumable(
  state: CampaignSaveV2,
  itemId: ConsumableId | string,
): InventoryResult {
  if (!isConsumable(itemId)) {
    return {
      ok: false,
      reason: 'not_consumable',
      message: `${itemId} is not a usable consumable.`,
    };
  }
  const count = state.inventory[itemId] ?? 0;
  if (count <= 0) {
    return {
      ok: false,
      reason: 'out_of_stock',
      message: itemId === 'warmth_vial' ? 'No Warmth Vials remaining.' : 'No Ember Tonics remaining.',
    };
  }

  if (itemId === 'warmth_vial') {
    if (state.warmth >= state.maxWarmth) {
      return {
        ok: false,
        reason: 'already_full',
        message: 'Warmth is already full.',
      };
    }
    const before = state.warmth;
    state.warmth = Math.min(state.maxWarmth, state.warmth + 2);
    state.inventory.warmth_vial = count - 1;
    if (state.inventory.warmth_vial <= 0) delete state.inventory.warmth_vial;
    const healed = state.warmth - before;
    return {
      ok: true,
      healed,
      message: `Drank Warmth Vial (+${healed} Warmth).`,
    };
  }

  // ember_tonic
  if (state.energy >= state.maxEnergy) {
    return {
      ok: false,
      reason: 'already_full',
      message: 'Ember Energy is already full.',
    };
  }
  const before = state.energy;
  state.energy = Math.min(state.maxEnergy, state.energy + 30);
  state.inventory.ember_tonic = count - 1;
  if (state.inventory.ember_tonic <= 0) delete state.inventory.ember_tonic;
  const energyRestored = state.energy - before;
  return {
    ok: true,
    energyRestored,
    message: `Drank Ember Tonic (+${energyRestored} Energy).`,
  };
}

/**
 * Equips an owned Ember Seed respecting Kio's active `seedSlots` cap (2..4).
 */
export function equipSeed(state: CampaignSaveV2, seedId: EmberSeedId | string): InventoryResult {
  if (!isEmberSeed(seedId)) {
    return { ok: false, reason: 'invalid_seed', message: `Not a valid Ember Seed: ${seedId}` };
  }
  if (!state.ownedSeeds.includes(seedId)) {
    return { ok: false, reason: 'not_owned', message: `You do not own ${seedId}.` };
  }
  if (state.equippedSeeds.includes(seedId)) {
    return { ok: false, reason: 'already_equipped', message: `${seedId} is already equipped.` };
  }
  if (state.equippedSeeds.length >= state.seedSlots) {
    return {
      ok: false,
      reason: 'slots_full',
      message: `All ${state.seedSlots} Ember Seed slots are full. Unequip one first.`,
    };
  }
  state.equippedSeeds.push(seedId);
  const def = getItemDef(seedId);
  return { ok: true, message: `Equipped ${def?.name ?? seedId}.` };
}

export function unequipSeed(state: CampaignSaveV2, seedId: EmberSeedId | string): InventoryResult {
  if (!isEmberSeed(seedId)) {
    return { ok: false, reason: 'invalid_seed', message: `Not a valid Ember Seed: ${seedId}` };
  }
  const idx = state.equippedSeeds.indexOf(seedId);
  if (idx < 0) {
    return { ok: false, reason: 'not_equipped', message: `${seedId} is not equipped.` };
  }
  state.equippedSeeds.splice(idx, 1);
  const def = getItemDef(seedId);
  return { ok: true, message: `Unequipped ${def?.name ?? seedId}.` };
}

export function getEquippedSeedEffects(state: CampaignSaveV2): SeedBonuses {
  return computeSeedBonuses(state);
}
