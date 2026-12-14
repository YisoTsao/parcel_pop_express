import type { HouseProduct } from './houseCatalog';
import { TOWN_BUILDINGS, type BuildingId } from '../town/townProgression';
import { t } from '../../shared/i18n';
import { itemLock } from './series';

export type TownLevels = Partial<Record<BuildingId, number>>;

/** Why a house product cannot be bought yet (shown on its card), or null when it is on sale. */
export function productLock(product: HouseProduct, houseLevel: number, completed: readonly number[], town: TownLevels, now = new Date()): string | null {
  if (houseLevel < (product.houseLevel ?? 1)) return t('住宅 Lv.{n} 解鎖', { n: product.houseLevel! });
  const lock = itemLock(product, completed, now);
  if (lock) return lock;
  if (product.town && (town[product.town.building] ?? 0) < product.town.level) {
    return t('{name} Lv.{n} 開放', { name: TOWN_BUILDINGS[product.town.building].name, n: product.town.level });
  }
  return null;
}
