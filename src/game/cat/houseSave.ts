import { DEFAULT_FURNITURE, HOUSE_BY_ID, type HouseProduct } from './houseCatalog';
import { MAX_STOCK, migrateLayout, validateLayout, type FurnitureInstance } from './furniturePlacement';
import type { WardrobeSave } from './wardrobeSave';

export interface HouseSave {
  owned: string[];
  /** Surfaces plus the original slot map, retained for migration. */
  placed: typeof DEFAULT_FURNITURE;
  inventory: Record<string, number>;
  layout: FurnitureInstance[];
  supplies: number;
  biscuitsSold: number;
}

const starterInventory = (owned: string[]) => ({
  ...Object.fromEntries(owned.filter(id => HOUSE_BY_ID.get(id)?.kind === 'furniture').map(id => [id, 1])),
  'postal-rug': 1,
  'postal-picture': 2,
  'window-flowers': 1,
});


export function defaultHouse(): HouseSave {
  const owned = Object.values(DEFAULT_FURNITURE);
  return { owned, placed: { ...DEFAULT_FURNITURE }, inventory: starterInventory(owned),
    layout: migrateLayout(DEFAULT_FURNITURE), supplies: 0, biscuitsSold: 0 };
}

export function sanitizeHouse(input: unknown): HouseSave {
  const house = defaultHouse();
  if (!input || typeof input !== 'object') return house;
  const raw = input as Partial<HouseSave>;
  if (Array.isArray(raw.owned)) {
    const valid = raw.owned.filter(id => {
      const p = HOUSE_BY_ID.get(id);
      return p?.kind === 'furniture' || p?.kind === 'surface';
    });
    house.owned = [...new Set([...house.owned, ...valid])];
  }
  if (raw.placed && typeof raw.placed === 'object') {
    for (const slot of Object.keys(house.placed) as (keyof HouseSave['placed'])[]) {
      const id = raw.placed[slot];
      const product = HOUSE_BY_ID.get(id);
      if (product && 'slot' in product && product.slot === slot && house.owned.includes(id)) house.placed[slot] = id;
    }
  }
  house.inventory = starterInventory(house.owned);
  if (raw.inventory && typeof raw.inventory === 'object') {
    for (const [id, count] of Object.entries(raw.inventory)) {
      if (HOUSE_BY_ID.get(id)?.kind === 'furniture' && Number.isSafeInteger(count) && count > 0) {
        house.inventory[id] = Math.min(count, MAX_STOCK);
      }
    }
  }
  house.layout = Array.isArray(raw.layout) ? validateLayout(raw.layout, house.inventory) : migrateLayout(house.placed);
  const stock = HOUSE_BY_ID.get('cat-biscuits');
  if (stock?.kind !== 'supply') return house;
  house.biscuitsSold = Number.isSafeInteger(raw.biscuitsSold) ? Math.max(0, Math.min(stock.stock, raw.biscuitsSold!)) : 0;
  house.supplies = Number.isSafeInteger(raw.supplies) ? Math.max(0, Math.min(house.biscuitsSold, raw.supplies!)) : 0;
  return house;
}

export function isHouseOwned(product: HouseProduct, house: HouseSave, wardrobe: WardrobeSave) {
  if (product.kind === 'furniture') return (house.inventory[product.id] ?? 0) > 0;
  return product.kind === 'bundle' ? product.contains.every(id => wardrobe.owned.includes(id)) : house.owned.includes(product.id);
}

export function purchaseHouse(house: HouseSave, wardrobe: WardrobeSave, product: HouseProduct, completed: readonly number[]) {
  if (wardrobe.coins < product.price || (product.unlock && !completed.includes(product.unlock))) return null;
  const nextWardrobe = { ...wardrobe, coins: wardrobe.coins - product.price };
  if (product.kind === 'furniture') {
    const count = house.inventory[product.id] ?? 0;
    if (count >= MAX_STOCK) return null;
    return { house: { ...house, inventory: { ...house.inventory, [product.id]: count + 1 } }, wardrobe: nextWardrobe };
  }
  if (isHouseOwned(product, house, wardrobe)) return null;
  if (product.kind === 'bundle') {
    nextWardrobe.owned = [...new Set([...wardrobe.owned, ...product.contains])];
    return { house, wardrobe: nextWardrobe };
  }
  if (product.kind === 'supply') {
    if (house.biscuitsSold >= product.stock) return null;
    return { house: { ...house, supplies: house.supplies + 1, biscuitsSold: house.biscuitsSold + 1 }, wardrobe: nextWardrobe };
  }
  return { house: { ...house, owned: [...house.owned, product.id] }, wardrobe: nextWardrobe };
}
