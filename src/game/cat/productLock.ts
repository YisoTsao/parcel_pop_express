import type { HouseProduct } from './houseCatalog';
import { TOWN_BUILDINGS, type BuildingId } from '../town/townProgression';

export type TownLevels = Partial<Record<BuildingId, number>>;

/** Why a house product cannot be bought yet (shown on its card), or null when it is on sale. */
export function productLock(product: HouseProduct, houseLevel: number, completed: readonly number[], town: TownLevels): string | null {
  if (houseLevel < (product.houseLevel ?? 1)) return `住宅 Lv.${product.houseLevel} 解鎖`;
  if (product.unlock && !completed.includes(product.unlock)) return `第 ${product.unlock} 關解鎖`;
  if (product.town && (town[product.town.building] ?? 0) < product.town.level) {
    return `${TOWN_BUILDINGS[product.town.building].name} Lv.${product.town.level} 開放`;
  }
  return null;
}
