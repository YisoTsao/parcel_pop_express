import { localizeFields } from '../../shared/i18n';
/**
 * Forest town after house Lv.6 (docs/TOWN_EXPANSION_SPEC.md, DECISIONS D97). Pure TypeScript:
 * the building table only. Gates are total stars + daily orders delivered, because the
 * campaign map ends at level 100 and house Lv.6 already uses that milestone.
 */
export const BUILDING_IDS = ['bakery', 'depot', 'park', 'florist', 'lighthouse'] as const;
export type BuildingId = (typeof BUILDING_IDS)[number];

export interface BuildingStage {
  /** Total campaign stars (replays can add more, max 300). */
  stars: number;
  /** Daily orders delivered (first clears, `progression.dailyStamps`). */
  dailies: number;
  /** Reserved for a future chapter 4: a campaign level that must be delivered first (0 = none). */
  milestone: number;
  price: number;
  /** Amount of each of the four materials (rush stamps cover shortfalls). */
  materials: number;
  stamps: number;
  /** Wins needed after ordering before the builders finish (no real-time timers). */
  buildDeliveries: number;
  /** What this stage adds, shown in the building panel. */
  note: string;
}

export interface BuildingDefinition {
  id: BuildingId;
  name: string;
  /** Opening (Lv.1) needs this building at this level first; 'house' means house level. */
  requires: { building: BuildingId | 'house'; level: number };
  stages: readonly BuildingStage[];
  released: boolean;
}

/** Lv.2 derives from Lv.1 (spec §5.2): ×1.5 coins, ×1.2 materials and stamps, +10 stars, +2 dailies. */
const upgrade = (open: BuildingStage, note: string): BuildingStage => ({
  stars: open.stars + 10,
  dailies: open.dailies + 2,
  milestone: 0,
  price: Math.round(open.price * 1.5),
  materials: Math.round(open.materials * 1.2),
  stamps: Math.round(open.stamps * 1.2),
  buildDeliveries: open.buildDeliveries,
  note,
});

const building = (id: BuildingId, name: string, requires: BuildingDefinition['requires'],
  open: Omit<BuildingStage, 'milestone'>, upgradeNote: string): BuildingDefinition => {
  const first = { ...open, milestone: 0 };
  const stages = [first, upgrade(first, upgradeNote)].map(stage => localizeFields(stage, ['note']));
  return localizeFields({ id, name, requires, stages, released: true }, ['name']);
};

/** The house level that opens the town (the last house stage). */
export const TOWN_HOUSE_LEVEL = 6;

export const TOWN_BUILDINGS: Record<BuildingId, BuildingDefinition> = {
  bakery: building('bakery', '麵包坊', { building: 'house', level: TOWN_HOUSE_LEVEL },
    { stars: 0, dailies: 0, price: 600, materials: 20, stamps: 20, buildDeliveries: 3, note: '每天可領一份貓掌餅乾' },
    '每天可領兩份貓掌餅乾'),
  depot: building('depot', '包裹驛站', { building: 'bakery', level: 1 },
    { stars: 200, dailies: 3, price: 800, materials: 26, stamps: 25, buildDeliveries: 3, note: '委託板多一張「驛站委託」' },
    '驛站委託獎勵加倍'),
  park: building('park', '森林公園', { building: 'depot', level: 1 },
    { stars: 220, dailies: 7, price: 1000, materials: 32, stamps: 30, buildDeliveries: 4, note: '帶橘貓出門拍照' },
    '新增季節布景'),
  florist: building('florist', '花店溫室', { building: 'park', level: 1 },
    { stars: 240, dailies: 12, price: 1200, materials: 38, stamps: 35, buildDeliveries: 4, note: '百貨新增植栽系列' },
    '庭院可擺大型花架'),
  lighthouse: building('lighthouse', '觀星燈塔', { building: 'florist', level: 1 },
    { stars: 260, dailies: 18, price: 1500, materials: 44, stamps: 40, buildDeliveries: 5, note: '收藏展示' },
    '夜間整個小鎮亮燈'),
};

export const maxBuildingLevel = (id: BuildingId) => TOWN_BUILDINGS[id].stages.length;
/** Stage that takes a building from `level` to `level + 1` (undefined when maxed). */
export const stageAfter = (id: BuildingId, level: number) => TOWN_BUILDINGS[id].stages[level];
