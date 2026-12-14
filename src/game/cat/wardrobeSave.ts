import { cleanLook, DEFAULT_LOOK, ITEMS_BY_ID, STARTER_ITEMS, type Loadout } from './catalog';
import { itemLock } from './series';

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

export interface WardrobeSave {
  coins: number;
  owned: string[];
  equipped: Loadout;
  collection: SavedLook[];
}

export function defaultWardrobe(): WardrobeSave {
  return { coins: 120, owned: [...STARTER_ITEMS], equipped: DEFAULT_LOOK, collection: [] };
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
  const refund = Array.isArray(raw.owned) ? [...new Set(raw.owned)].reduce<number>((sum, id) =>
    sum + (typeof id === 'string' && Object.hasOwn(RETIRED_ITEMS, id) ? RETIRED_ITEMS[id]! : 0), 0) : 0;
  return {
    coins: (typeof raw.coins === 'number' && Number.isSafeInteger(raw.coins) && raw.coins >= 0 ? raw.coins : defaultWardrobe().coins) + refund,
    owned: [...owned],
    equipped: raw.equipped === undefined ? DEFAULT_LOOK : cleanLook(raw.equipped, owned),
    collection: [...collection.values()],
  };
}

export function purchase(wardrobe: WardrobeSave, id: string, completed: readonly number[] = [], now = new Date()): WardrobeSave | null {
  const item = ITEMS_BY_ID.get(id);
  if (!item || wardrobe.owned.includes(id) || wardrobe.coins < item.price || itemLock(item, completed, now)) return null;
  return { ...wardrobe, coins: wardrobe.coins - item.price, owned: [...wardrobe.owned, id] };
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
