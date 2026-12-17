import { cleanLook, DEFAULT_LOOK, ITEMS_BY_ID, STARTER_ITEMS, type Loadout } from './catalog';
import { itemLock } from './series';
import { completeSets, SET_REWARD } from './shopEconomy';

export const COINS_PER_MOVE = 10;
/** D84: replays still pay, but less than pushing ahead. */
export const REPLAY_COINS_PER_MOVE = 5;
export const FIRST_CLEAR_BONUS = 30;
export const MAX_COLLECTION = 12;
/**
 * Items taken off sale, with what they cost (D122: fur colours removed). A save that still lists one gets the
 * coins back; the id itself drops out with every other unknown id, so the refund happens once.
 */
export const RETIRED_ITEMS: Readonly<Record<string, number>> = { 'caramel-tabby': 70, 'ginger-tabby': 95 };

export interface WinReward {
  firstClear: boolean;
  base: number;
  perMove: number;
  moves: number;
  total: number;
}

/** Coins for a win (D84): first clear `30 + moves × 10`, replay `moves × 5`. */
export function winReward(firstClear: boolean, remainingMoves: number): WinReward {
  const moves = Math.max(0, Math.floor(remainingMoves));
  const base = firstClear ? FIRST_CLEAR_BONUS : 0;
  const perMove = firstClear ? COINS_PER_MOVE : REPLAY_COINS_PER_MOVE;
  return { firstClear, base, perMove, moves, total: base + moves * perMove };
}
export const MAX_LOOK_NAME = 20;

export interface SavedLook {
  name: string;
  slots: Loadout;
}

/** Forest Store visit state (shop spec §5.1, §5.4). */
export interface ShopState {
  /** The store was opened at least once (the home entry drops its New mark). */
  visited: boolean;
  /** The first-visit guide was finished or skipped. */
  guideDone: boolean;
  /** In-stock product count per category when the player last opened it: more now means a New mark. */
  seen: Record<string, number>;
}

export interface WardrobeSave {
  coins: number;
  owned: string[];
  equipped: Loadout;
  collection: SavedLook[];
  /** Outfit sets whose completion reward was paid (once each). */
  setRewards: string[];
  /** The one product pinned as a savings goal (shop spec §6.2). */
  wishlist: string | null;
  shop: ShopState;
}

export function defaultWardrobe(): WardrobeSave {
  return { coins: 120, owned: [...STARTER_ITEMS], equipped: DEFAULT_LOOK, collection: [], setRewards: [], wishlist: null,
    shop: { visited: false, guideDone: false, seen: {} } };
}

function sanitizeShop(raw: unknown, veteran: boolean): ShopState {
  const o = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {};
  const seen: Record<string, number> = {};
  if (typeof o.seen === 'object' && o.seen !== null) {
    for (const [key, value] of Object.entries(o.seen)) if (/^[a-z]{1,16}$/.test(key) && Number.isSafeInteger(value) && (value as number) >= 0) seen[key] = value as number;
  }
  // Saves from before the guide existed: anyone who already bought something knows the store.
  return {
    visited: typeof o.visited === 'boolean' ? o.visited : veteran,
    guideDone: typeof o.guideDone === 'boolean' ? o.guideDone : veteran,
    seen,
  };
}

export function sanitizeWardrobe(input: unknown): WardrobeSave {
  if (typeof input !== 'object' || input === null) return defaultWardrobe();
  const raw = input as Record<string, unknown>;
  const validOwned = Array.isArray(raw.owned) ? raw.owned.filter(
    (id): id is string => typeof id === 'string' && ITEMS_BY_ID.has(id),
  ) : [];
  const owned = new Set([...STARTER_ITEMS, ...validOwned]);
  const collection = new Map<string, SavedLook>();
  if (Array.isArray(raw.collection)) {
    for (const entry of raw.collection) {
      if (!entry || typeof entry.name !== 'string' || !entry.name.trim()) continue;
      const name = entry.name.trim().slice(0, MAX_LOOK_NAME);
      collection.set(name, { name, slots: cleanLook(entry.slots, owned) });
      if (collection.size === MAX_COLLECTION) break;
    }
  }
  const ownedList = [...owned];
  const veteran = ownedList.some(id => (ITEMS_BY_ID.get(id)?.price ?? 0) > 0);
  // Saves from before set rewards: sets already complete count as rewarded (no surprise coins on load).
  const setRewards = Array.isArray(raw.setRewards)
    ? [...new Set(raw.setRewards.filter((id): id is string => typeof id === 'string' && completeSets(ownedList).includes(id)))]
    : completeSets(ownedList);
  const wishlist = typeof raw.wishlist === 'string' && raw.wishlist.length <= 40 && /^[a-z0-9-]+$/.test(raw.wishlist) ? raw.wishlist : null;
  const refund = Array.isArray(raw.owned) ? [...new Set(raw.owned)].reduce<number>((sum, id) =>
    sum + (typeof id === 'string' && Object.hasOwn(RETIRED_ITEMS, id) ? RETIRED_ITEMS[id]! : 0), 0) : 0;
  return {
    coins: (typeof raw.coins === 'number' && Number.isSafeInteger(raw.coins) && raw.coins >= 0 ? raw.coins : defaultWardrobe().coins) + refund,
    owned: ownedList,
    equipped: raw.equipped === undefined ? DEFAULT_LOOK : cleanLook(raw.equipped, owned),
    collection: [...collection.values()],
    setRewards,
    wishlist,
    shop: sanitizeShop(raw.shop, veteran),
  };
}

export function purchase(wardrobe: WardrobeSave, id: string, completed: readonly number[] = [], now = new Date()): WardrobeSave | null {
  const item = ITEMS_BY_ID.get(id);
  if (!item || wardrobe.owned.includes(id) || wardrobe.coins < item.price || itemLock(item, completed, now)) return null;
  return { ...wardrobe, coins: wardrobe.coins - item.price, owned: [...wardrobe.owned, id] };
}

/** Sets this wardrobe has just completed and not yet been paid for: credits SET_REWARD each (once, recorded). */
export function claimSetRewards(wardrobe: WardrobeSave): { wardrobe: WardrobeSave; sets: string[] } {
  const sets = completeSets(wardrobe.owned).filter(id => !wardrobe.setRewards.includes(id));
  if (!sets.length) return { wardrobe, sets };
  return { sets, wardrobe: {
    ...wardrobe,
    coins: Math.min(Number.MAX_SAFE_INTEGER, wardrobe.coins + sets.length * SET_REWARD),
    setRewards: [...wardrobe.setRewards, ...sets],
  } };
}

/** First free "造型 N" name for a quick save. */
export function nextLookName(collection: readonly SavedLook[], base: string): string {
  for (let n = 1; ; n++) {
    const name = `${base} ${n}`.slice(0, MAX_LOOK_NAME);
    if (!collection.some(look => look.name === name)) return name;
  }
}

export function commitLook(wardrobe: WardrobeSave, look: Loadout, name?: string): WardrobeSave | null {
  const equipped = cleanLook(look, new Set(wardrobe.owned));
  if (Object.values(equipped).length !== Object.values(look).length) return null;
  if (name === undefined) return { ...wardrobe, equipped };
  const trimmed = name.trim().slice(0, MAX_LOOK_NAME);
  if (!trimmed) return null;
  const collection = wardrobe.collection.filter(entry => entry.name !== trimmed);
  if (collection.length >= MAX_COLLECTION) return null;
  return { ...wardrobe, collection: [...collection, { name: trimmed, slots: equipped }] };
}
