import type { CatActivity } from './catAnimation';
import { HOUSE_BY_ID } from './houseCatalog';
import type { FurnitureInstance } from './furniturePlacement';

const utilities = [
  { slot: 'meal', activity: 'eating', rate: .018, cooldown: 46, duration: 4 },
  { slot: 'bed', activity: 'sleeping', rate: .011, cooldown: 65, duration: 13 },
  { slot: 'play', activity: 'playing', rate: .024, cooldown: 38, duration: 4 },
  { slot: 'post', activity: 'sitting', rate: .019, cooldown: 31, duration: 6 },
] as const;

type Choice = { item: FurnitureInstance; activity: CatActivity; duration: number };
export function chooseHouseActivity(layout: readonly FurnitureInstance[], now: number, completed: ReadonlyMap<CatActivity, number>): Choice | undefined {
  let best: Choice | undefined;
  let score = .31;
  for (const option of utilities) {
    const last = completed.get(option.activity);
    if (last !== undefined && now - last < option.cooldown) continue;
    const item = layout.find(entry => {
      const product = HOUSE_BY_ID.get(entry.productId);
      return product?.kind === 'furniture' && product.slot === option.slot && product.placement !== 'Rug';
    });
    const value = (now - (last ?? 0)) * option.rate;
    if (item && value > score) {
      score = value;
      best = { item, activity: option.activity, duration: option.duration };
    }
  }
  return best;
}
