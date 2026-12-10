import { MATERIALS, payBuild, rushNeeded, stampBalance, type BuildCost, type Material, type Progression } from '../cat/materials';
import type { Construction } from '../cat/houseSave';
import type { WardrobeSave } from '../cat/wardrobeSave';
import { BUILDING_IDS, TOWN_BUILDINGS, TOWN_HOUSE_LEVEL, maxBuildingLevel, stageAfter, type BuildingId } from './townProgression';

/**
 * Town save and build transactions (docs/TOWN_EXPANSION_SPEC.md §5–6). Pure TypeScript. The house
 * and the town share one construction slot (§5.3): nothing can be ordered while either is building.
 */
export interface TownConstruction extends Construction {
  building: BuildingId;
}
export interface TownSave {
  version: 1;
  /** Built level per building; missing = not built. */
  levels: Partial<Record<BuildingId, number>>;
  construction: TownConstruction | null;
  /** Local date (YYYY-MM-DD) of each building's last daily reward claim (T2). */
  lastClaim: Partial<Record<BuildingId, string>>;
}

export const defaultTown = (): TownSave => ({ version: 1, levels: {}, construction: null, lastClaim: {} });

export const buildingLevel = (town: TownSave, id: BuildingId) => town.levels[id] ?? 0;
export const townUnlocked = (houseLevel: number) => houseLevel >= TOWN_HOUSE_LEVEL;

function requirementMet(town: TownSave, houseLevel: number, id: BuildingId, level: number) {
  if (level > 0) return buildingLevel(town, id) >= 1; // Lv.2+ only needs the building itself
  const { building, level: need } = TOWN_BUILDINGS[id].requires;
  return building === 'house' ? houseLevel >= need : buildingLevel(town, building) >= need;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Bad or impossible data → safe values. Buildings whose prerequisite is missing are dropped (in table order). */
export function sanitizeTown(input: unknown, houseLevel: number): TownSave {
  const town = defaultTown();
  if (!input || typeof input !== 'object') return town;
  const raw = input as Partial<TownSave>;
  if (raw.version !== 1) return town;
  for (const id of BUILDING_IDS) {
    const level = raw.levels?.[id];
    if (!Number.isInteger(level) || level! < 1) continue;
    if (!requirementMet(town, houseLevel, id, 0)) continue;
    town.levels[id] = Math.min(level!, maxBuildingLevel(id));
  }
  const build = raw.construction;
  if (build && (BUILDING_IDS as readonly string[]).includes(build.building)) {
    const current = buildingLevel(town, build.building);
    const stage = stageAfter(build.building, current);
    if (stage && TOWN_BUILDINGS[build.building].released && requirementMet(town, houseLevel, build.building, current)
      && build.level === current + 1 && build.total === stage.buildDeliveries
      && Number.isInteger(build.remaining) && build.remaining >= 0 && build.remaining <= build.total) {
      town.construction = { building: build.building, level: build.level, remaining: build.remaining, total: build.total };
    }
  }
  if (raw.lastClaim && typeof raw.lastClaim === 'object') {
    for (const id of BUILDING_IDS) {
      const date = raw.lastClaim[id];
      if (typeof date === 'string' && DATE.test(date) && buildingLevel(town, id) > 0) town.lastClaim[id] = date;
    }
  }
  return town;
}

/** Everything a building's gates read from the save. */
export interface TownSource {
  town: TownSave;
  house: { level: number; construction: Construction | null };
  wardrobe: WardrobeSave;
  progression: Progression;
  stars: Record<string, number>;
  completedLevelIds: readonly number[];
}

/** Campaign stars only (daily-order stars are keyed by date and not counted). */
export function totalStars(stars: Record<string, number>) {
  let total = 0;
  for (const [key, value] of Object.entries(stars)) if (/^\d+$/.test(key)) total += value;
  return total;
}

export const buildingCost = (id: BuildingId, level: number): BuildCost | null => {
  const stage = stageAfter(id, level);
  return stage ? { coins: stage.price, stamps: stage.stamps, materials: stage.materials } : null;
};

export interface BuildingStatus {
  id: BuildingId;
  name: string;
  /** Level this order would reach. */
  level: number;
  note: string;
  cost: BuildCost;
  requires: { met: boolean; building: BuildingId | 'house'; level: number };
  stars: { have: number; need: number; met: boolean };
  dailies: { have: number; need: number; met: boolean };
  milestone: { level: number; met: boolean };
  coins: { have: number; need: number; met: boolean };
  stampsNeed: { have: number; need: number; met: boolean };
  materials: Record<Material, { have: number; need: number }>;
  rush: { have: number; need: number; met: boolean };
  /** This building is the one under construction. */
  construction: TownConstruction | null;
  /** Something (house or another building) occupies the shared construction slot. */
  slotBusy: boolean;
  ready: boolean;
}

/** Status of a building's next stage; null when it is maxed, unreleased or the town is still locked. */
export function buildingStatus(save: TownSource, id: BuildingId): BuildingStatus | null {
  const def = TOWN_BUILDINGS[id];
  const current = buildingLevel(save.town, id);
  const stage = stageAfter(id, current);
  const cost = buildingCost(id, current);
  if (!def.released || !stage || !cost || !townUnlocked(save.house.level)) return null;
  const stampsHave = stampBalance(save);
  const starsHave = totalStars(save.stars);
  const dailiesHave = save.progression.dailyStamps;
  const materials = {} as Record<Material, { have: number; need: number }>;
  for (const m of MATERIALS) materials[m] = { have: save.progression.materials[m], need: cost.materials };
  const rushNeed = rushNeeded(save.progression, cost);
  const requires = current > 0 ? { building: id, level: 1 } : def.requires;
  const own = save.town.construction?.building === id ? save.town.construction : null;
  const status: BuildingStatus = {
    id, name: def.name, level: current + 1, note: stage.note, cost,
    requires: { ...requires, met: requirementMet(save.town, save.house.level, id, current) },
    stars: { have: starsHave, need: stage.stars, met: starsHave >= stage.stars },
    dailies: { have: dailiesHave, need: stage.dailies, met: dailiesHave >= stage.dailies },
    milestone: { level: stage.milestone, met: stage.milestone === 0 || save.completedLevelIds.includes(stage.milestone) },
    coins: { have: save.wardrobe.coins, need: cost.coins, met: save.wardrobe.coins >= cost.coins },
    stampsNeed: { have: stampsHave, need: cost.stamps, met: stampsHave >= cost.stamps },
    materials,
    rush: { have: save.progression.rush, need: rushNeed, met: save.progression.rush >= rushNeed },
    construction: own,
    slotBusy: !!save.town.construction || !!save.house.construction,
    ready: false,
  };
  status.ready = !status.slotBusy && status.requires.met && status.stars.met && status.dailies.met && status.milestone.met
    && status.coins.met && status.stampsNeed.met && status.rush.met;
  return status;
}

/**
 * Order a building's next stage. One transaction: coins, materials (rush stamps fill gaps) and stamps
 * are all debited, or nothing is (null). `expectedLevel` guards against double taps.
 */
export function orderBuilding(save: TownSource, id: BuildingId, expectedLevel: number) {
  const status = buildingStatus(save, id);
  if (!status?.ready || status.level !== expectedLevel) return null;
  const progression = payBuild(save.progression, status.stampsNeed.have, status.cost);
  if (!progression) return null;
  const total = stageAfter(id, status.level - 1)!.buildDeliveries;
  const town: TownSave = { ...save.town, construction: { building: id, level: status.level, remaining: total, total } };
  return { town, progression, wardrobe: { ...save.wardrobe, coins: save.wardrobe.coins - status.cost.coins } };
}

/** One delivered level moves the town's builders one step. */
export function advanceTownConstruction(town: TownSave): TownSave {
  const build = town.construction;
  if (!build || build.remaining === 0) return town;
  return { ...town, construction: { ...build, remaining: build.remaining - 1 } };
}

/** Unveil a finished building stage; null while building or with nothing to unveil. */
export function finishTownConstruction(town: TownSave): TownSave | null {
  const build = town.construction;
  if (!build || build.remaining > 0 || build.level !== buildingLevel(town, build.building) + 1) return null;
  return { ...town, levels: { ...town.levels, [build.building]: build.level }, construction: null };
}

/** The next building the town is working towards: under construction, else the first that can still grow. */
export function nextTownGoal(town: TownSave): BuildingId | null {
  if (town.construction) return town.construction.building;
  return BUILDING_IDS.find(id => buildingLevel(town, id) === 0)
    ?? BUILDING_IDS.find(id => buildingLevel(town, id) < maxBuildingLevel(id)) ?? null;
}

// ---- Building functions (spec §4). Daily rewards compare local date strings; no timers. ----

/** Biscuits the bakery gives per day at its level (0 when not built). */
export const bakeryGift = (town: TownSave) => buildingLevel(town, 'bakery');

export const canClaimBakery = (town: TownSave, today: string) => bakeryGift(town) > 0 && town.lastClaim.bakery !== today;

/** Today's bakery biscuits go into the cat's supplies (fed from the house's meal area). */
export function claimBakery<H extends { supplies: number; biscuitsGifted: number }>(town: TownSave, house: H, today: string) {
  if (!canClaimBakery(town, today)) return null;
  const gift = bakeryGift(town);
  return {
    town: { ...town, lastClaim: { ...town.lastClaim, bakery: today } },
    house: { ...house, supplies: house.supplies + gift, biscuitsGifted: house.biscuitsGifted + gift },
    gift,
  };
}

/** Deterministic day hash (same date → same pick on every device). */
function dayHash(date: string) {
  let h = 2166136261;
  for (const ch of date) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** 驛站委託: today's re-delivery, one of the campaign levels already delivered. Null until the depot is open. */
export function depotLevelFor(town: TownSave, completedLevelIds: readonly number[], today: string): number | null {
  if (buildingLevel(town, 'depot') === 0) return null;
  const done = [...new Set(completedLevelIds)].sort((a, b) => a - b);
  return done.length ? done[dayHash(today) % done.length]! : null;
}

export const depotDoneToday = (town: TownSave, today: string) => town.lastClaim.depot === today;

/** Reward for today's depot order: Lv.1 one rush stamp; Lv.2 two rush stamps and two of each material. */
export const depotReward = (town: TownSave) => buildingLevel(town, 'depot') >= 2 ? { rush: 2, materials: 2 } : { rush: 1, materials: 0 };

/**
 * Called once per delivered campaign level: if it is today's depot order and not yet rewarded, returns
 * the updated town and the bonus; otherwise null.
 */
export function deliverDepotOrder(town: TownSave, completedLevelIds: readonly number[], levelId: number, today: string) {
  if (depotDoneToday(town, today) || depotLevelFor(town, completedLevelIds, today) !== levelId) return null;
  return { town: { ...town, lastClaim: { ...town.lastClaim, depot: today } }, bonus: depotReward(town) };
}

export const PARK_BACKDROPS = ['summer', 'spring', 'autumn', 'winter'] as const;
export type ParkBackdrop = (typeof PARK_BACKDROPS)[number];
/** Park Lv.1 has the summer meadow; Lv.2 adds the seasonal sets. */
export const parkBackdrops = (town: TownSave): readonly ParkBackdrop[] =>
  buildingLevel(town, 'park') >= 2 ? PARK_BACKDROPS : buildingLevel(town, 'park') === 1 ? ['summer'] : [];

/** Night lights over the whole town map need the lighthouse at Lv.2. */
export const nightUnlocked = (town: TownSave) => buildingLevel(town, 'lighthouse') >= 2;
