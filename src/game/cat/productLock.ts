import type { HouseProduct } from './houseCatalog';
import { TOWN_BUILDINGS, type BuildingId } from '../town/townProgression';
import { t } from '../../shared/i18n';

export type TownLevels = Partial<Record<BuildingId, number>>;

/** Why a house product cannot be bought yet (shown on its card), or null when it is on sale. */
export function productLock(product: HouseProduct, houseLevel: number, completed: readonly number[], town: TownLevels): string | null {
  if (houseLevel < (product.houseLevel ?? 1)) return t('住宅 Lv.{n} 解鎖', { n: product.houseLevel! });
  if (product.unlock && !completed.includes(product.unlock)) return t('第 {n} 關解鎖', { n: product.unlock });
  if (product.town && (town[product.town.building] ?? 0) < product.town.level) {
    return t('{name} Lv.{n} 開放', { name: TOWN_BUILDINGS[product.town.building].name, n: product.town.level });
  }
  return null;
}
