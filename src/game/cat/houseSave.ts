import { DEFAULT_FURNITURE, HOUSE_BY_ID, type HouseProduct } from './houseCatalog';
import type { WardrobeSave } from './wardrobeSave';

export interface HouseSave {
  owned: string[];
  placed: typeof DEFAULT_FURNITURE;
  supplies: number;
  biscuitsSold: number;
}

export const defaultHouse = (): HouseSave => ({ owned: Object.values(DEFAULT_FURNITURE), placed: { ...DEFAULT_FURNITURE }, supplies: 0, biscuitsSold: 0 });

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
  const stock = HOUSE_BY_ID.get('cat-biscuits');
  if (stock?.kind !== 'supply') return house;
  house.biscuitsSold = Number.isSafeInteger(raw.biscuitsSold) ? Math.max(0, Math.min(stock.stock, raw.biscuitsSold!)) : 0;
  house.supplies = Number.isSafeInteger(raw.supplies) ? Math.max(0, Math.min(house.biscuitsSold, raw.supplies!)) : 0;
  return house;
}

export function isHouseOwned(product: HouseProduct, house: HouseSave, wardrobe: WardrobeSave) {
  return product.kind === 'bundle' ? product.contains.every(id => wardrobe.owned.includes(id)) : house.owned.includes(product.id);
}

export function purchaseHouse(house: HouseSave, wardrobe: WardrobeSave, product: HouseProduct, completed: readonly number[]) {
  if (wardrobe.coins < product.price || isHouseOwned(product, house, wardrobe) || (product.unlock && !completed.includes(product.unlock))) return null;
  const nextWardrobe = { ...wardrobe, coins: wardrobe.coins - product.price };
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
