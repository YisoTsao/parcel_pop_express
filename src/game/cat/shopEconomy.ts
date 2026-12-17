import { ITEMS, ITEMS_BY_ID, type Item } from './catalog';
import { HOUSE_PRODUCTS, type HouseProduct } from './houseCatalog';
import { itemLock } from './series';

/**
 * Forest Store economy rules (docs/PARCEL_POP_EXPRESS_SHOP_WARDROBE_OPTIMIZATION_SPEC.md §4.2, §5.4).
 * Pure: the store, the shop screen and the tests all read the same numbers from here.
 */

/** Outfit sets cost 85% of their parts, rounded to a multiple of 5 (spec §4.2: 8–9 折). */
export const SET_DISCOUNT = 0.85;
/** One-time coins for owning every piece of a paid outfit set, however it was bought (spec §5.4). */
export const SET_REWARD = 40;

export type Bundle = Extract<HouseProduct, { kind: 'bundle' }>;
export const BUNDLES = HOUSE_PRODUCTS.filter((product): product is Bundle => product.kind === 'bundle');

export const roundTo5 = (value: number) => Math.round(value / 5) * 5;
export const partsOf = (bundle: Bundle) => bundle.contains.map(id => ITEMS_BY_ID.get(id)!);
export const partsTotal = (bundle: Bundle) => partsOf(bundle).reduce((sum, item) => sum + item.price, 0);
/** The list price a set should carry (the manifest is checked against this in tests). */
export const setListPrice = (bundle: Bundle) => roundTo5(partsTotal(bundle) * SET_DISCOUNT);

export interface SetOffer {
  /** What the player pays now: list price minus the credit for pieces already owned. */
  price: number;
  list: number;
  credit: number;
  owned: number;
  total: number;
  parts: { item: Item; owned: boolean }[];
}

/**
 * Price of a set for this wardrobe. Owned pieces are credited at their share of the set price
 * (by their own list prices), so a set is never dearer than the pieces still missing.
 */
export function setOffer(bundle: Bundle, owned: readonly string[]): SetOffer {
  const parts = partsOf(bundle).map(item => ({ item, owned: owned.includes(item.id) }));
  const total = partsTotal(bundle);
  const ownedValue = parts.reduce((sum, part) => sum + (part.owned ? part.item.price : 0), 0);
  const credit = total > 0 ? Math.round(bundle.price * ownedValue / total) : 0;
  return { price: Math.max(0, bundle.price - credit), list: bundle.price, credit, owned: parts.filter(part => part.owned).length, total: parts.length, parts };
}

/** Coins a house product costs this wardrobe right now. */
export const priceFor = (product: HouseProduct, owned: readonly string[]) =>
  product.kind === 'bundle' ? setOffer(product, owned).price : product.price;

/** Paid sets whose every piece is owned. */
export const completeSets = (owned: readonly string[]) =>
  BUNDLES.filter(bundle => bundle.price > 0 && bundle.contains.every(id => owned.includes(id))).map(bundle => bundle.id);

/** Clothing the shop sells (the starter parcel prop and shoes are not catalogue items). */
export const COLLECTIBLES = ITEMS.filter(item => item.id !== 'delivery-parcel' && item.slot !== 'shoes');
export type CollectionGroup = 'clothes' | 'headwear' | 'accessories';
export const collectionGroup = (item: Item): CollectionGroup =>
  item.slot === 'outfit' ? 'clothes' : item.slot === 'head' ? 'headwear' : 'accessories';

export interface CollectionProgress {
  groups: Record<CollectionGroup | 'sets', { owned: number; total: number }>;
  owned: number;
  total: number;
  /** 0–100, rounded down so 100 means everything. */
  percent: number;
}

export function collectionProgress(owned: readonly string[]): CollectionProgress {
  const groups: CollectionProgress['groups'] = {
    clothes: { owned: 0, total: 0 }, headwear: { owned: 0, total: 0 }, accessories: { owned: 0, total: 0 }, sets: { owned: 0, total: 0 },
  };
  for (const item of COLLECTIBLES) {
    const group = groups[collectionGroup(item)];
    group.total++;
    if (owned.includes(item.id)) group.owned++;
  }
  const paidSets = BUNDLES.filter(bundle => bundle.price > 0);
  groups.sets = { owned: completeSets(owned).length, total: paidSets.length };
  const have = COLLECTIBLES.filter(item => owned.includes(item.id)).length;
  return { groups, owned: have, total: COLLECTIBLES.length, percent: Math.floor(have / COLLECTIBLES.length * 100) };
}

/**
 * The first purchase the shop guide suggests (spec §5.1): an item on sale and affordable, preferring the
 * 40–65 coin band, cheapest first. Null when nothing is affordable (the guide then points back to the levels).
 */
export function recommendFirstBuy(owned: readonly string[], coins: number, completed: readonly number[], now = new Date()): Item | null {
  const onSale = COLLECTIBLES.filter(item => item.price > 0 && item.price <= coins && !owned.includes(item.id) && !itemLock(item, completed, now))
    .sort((a, b) => a.price - b.price);
  // An outfit changes the whole silhouette, so the first purchase is most visible when it is one.
  const band = onSale.filter(item => item.price >= 40 && item.price <= 65);
  return band.find(item => item.slot === 'outfit') ?? band[0] ?? onSale[0] ?? null;
}
