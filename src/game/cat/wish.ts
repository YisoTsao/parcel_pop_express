import type { SaveData } from '../../shared/storage';
import { ITEMS_BY_ID, type Item } from './catalog';
import { HOUSE_BY_ID, houseThumbnail } from './houseCatalog';
import { isHouseOwned } from './houseSave';
import { itemLock } from './series';
import { COLLECTIBLES, priceFor } from './shopEconomy';

/**
 * The pinned wishlist product as a delivery goal (QA 2026-12-31): the request board, the level note and the result
 * panel all read it from here. No new currency or reward: it only shows coins against a price.
 */
export interface Wish {
  id: string;
  name: string;
  thumbnail: string;
  price: number;
  coins: number;
  /** Coins still missing (0 = can be bought now). */
  gap: number;
}

type Source = Pick<SaveData, 'wardrobe' | 'house'>;

export function currentWish(save: Source): Wish | null {
  const id = save.wardrobe.wishlist;
  const item = id ? ITEMS_BY_ID.get(id) : undefined;
  const product = id && !item ? HOUSE_BY_ID.get(id) : undefined;
  if (!item && !product) return null;
  const owned = item ? save.wardrobe.owned.includes(item.id) : product!.kind !== 'furniture' && isHouseOwned(product!, save.house, save.wardrobe);
  if (owned) return null;
  const price = item ? item.price : priceFor(product!, save.wardrobe.owned);
  const coins = save.wardrobe.coins;
  return { id: id!, name: (item ?? product)!.name, thumbnail: item ? item.thumbnail! : houseThumbnail(product!.id), price, coins, gap: Math.max(0, price - coins) };
}

/** A typical first clear pays 30 + about 3 leftover moves × 10. */
export const COINS_PER_DELIVERY = 60;
export const deliveriesLeft = (gap: number) => Math.ceil(gap / COINS_PER_DELIVERY);

/** What to save for when nothing is pinned: the cheapest thing on sale the player can't afford yet, an outfit first. */
export function suggestWish(save: Source & { completedLevelIds: readonly number[] }, now = new Date()): Item | null {
  const { owned, coins } = save.wardrobe;
  const goals = COLLECTIBLES.filter(item => item.price > coins && !owned.includes(item.id) && !itemLock(item, save.completedLevelIds, now))
    .sort((a, b) => a.price - b.price);
  return goals.find(item => item.slot === 'outfit' && item.price <= goals[0]!.price + COINS_PER_DELIVERY) ?? goals[0] ?? null;
}
