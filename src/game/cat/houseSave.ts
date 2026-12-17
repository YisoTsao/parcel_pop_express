import { HOUSE_STAGES, roomWidth, stageOf, type RoomId } from './houseProgression';
import { DEFAULT_FURNITURE, HOUSE_BY_ID, type HouseProduct } from './houseCatalog';
import { MAX_STOCK, migrateLayout, validateLayout, type FurnitureInstance } from './furniturePlacement';
import type { WardrobeSave } from './wardrobeSave';
import { productLock, type TownLevels } from './productLock';
import { priceFor } from './shopEconomy';
import { MATERIALS, payBuild, rushNeeded, stampBalance, type BuildCost, type Material, type Progression } from './materials';

export interface RoomState {
  layout: FurnitureInstance[];
  placed: typeof DEFAULT_FURNITURE;
}
export interface Construction {
  level: number;
  remaining: number;
  total: number;
}
export interface HouseSave extends RoomState {
  version: 5;
  level: number;
  activeRoom: RoomId;
  otherRooms: Partial<Record<RoomId, RoomState>>;
  /** D86: a paid stage under construction; each delivered level lowers `remaining`, then the player unveils it. */
  construction: Construction | null;

  owned: string[];
  inventory: Record<string, number>;
  supplies: number;
  biscuitsSold: number;
  /** D99: biscuits given by the town bakery (lets `supplies` exceed the shop's sold stock). */
  biscuitsGifted: number;
}

const MAX_GIFTED = 99_999;

const starterInventory = (owned: string[]) => ({
  ...Object.fromEntries(owned.filter(id => HOUSE_BY_ID.get(id)?.kind === 'furniture').map(id => [id, 1])),
  'postal-rug': 1,
  'postal-picture': 2,
  'window-flowers': 1,
});


export function defaultHouse(): HouseSave {
  const owned = Object.values(DEFAULT_FURNITURE);
  return { version: 5, level: 1, activeRoom: 'living', otherRooms: {}, construction: null, owned, placed: { ...DEFAULT_FURNITURE }, inventory: starterInventory(owned),
    layout: migrateLayout(DEFAULT_FURNITURE), supplies: 0, biscuitsSold: 0, biscuitsGifted: 0 };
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
  house.inventory = starterInventory(house.owned);
  if (raw.inventory && typeof raw.inventory === 'object') {
    for (const [id, count] of Object.entries(raw.inventory)) {
      if (HOUSE_BY_ID.get(id)?.kind === 'furniture' && Number.isSafeInteger(count) && count > 0) {
        house.inventory[id] = Math.min(count, MAX_STOCK);
      }
    }
  }
  if (raw.version === 5 && Number.isInteger(raw.level) && HOUSE_STAGES[(raw.level ?? 0) - 1]?.released) house.level = raw.level!;
  const build = raw.construction;
  const target = HOUSE_STAGES[house.level];
  if (build && target?.released && build.level === house.level + 1 && build.total === target.buildDeliveries
    && Number.isInteger(build.remaining) && build.remaining >= 0 && build.remaining <= build.total) {
    house.construction = { level: build.level, remaining: build.remaining, total: build.total };
  }
  const stage = stageOf(house.level);
  if (raw.activeRoom && stage.rooms.includes(raw.activeRoom)) house.activeRoom = raw.activeRoom;
  const remaining = { ...house.inventory };
  const ids = new Set<string>();
  for (const room of stage.rooms) {
    const active = room === house.activeRoom;
    const source = active ? raw : raw.otherRooms?.[room];
    const placed = { ...DEFAULT_FURNITURE };
    for (const slot of Object.keys(placed) as (keyof typeof placed)[]) {
      const id = source?.placed?.[slot];
      const product = id && HOUSE_BY_ID.get(id);
      if (id && product && 'slot' in product && product.slot === slot && house.owned.includes(id)) placed[slot] = id;
    }
    const input = source?.layout ?? (active && raw.version !== 5 ? migrateLayout(placed) : []);
    const layout = validateLayout(Array.isArray(input) ? input.filter(item => !ids.has(item?.id)) : [], remaining, roomWidth(house.level, room), stage.capacity);
    for (const item of layout) { ids.add(item.id); remaining[item.productId]!--; }
    if (active) Object.assign(house, { placed, layout });
    else house.otherRooms[room] = { placed, layout };
  }
  const stock = HOUSE_BY_ID.get('cat-biscuits');
  if (stock?.kind !== 'supply') return house;
  house.biscuitsSold = Number.isSafeInteger(raw.biscuitsSold) ? Math.max(0, Math.min(stock.stock, raw.biscuitsSold!)) : 0;
  house.biscuitsGifted = Number.isSafeInteger(raw.biscuitsGifted) ? Math.max(0, Math.min(MAX_GIFTED, raw.biscuitsGifted!)) : 0;
  house.supplies = Number.isSafeInteger(raw.supplies) ? Math.max(0, Math.min(house.biscuitsSold + house.biscuitsGifted, raw.supplies!)) : 0;
  return house;
}

export function isHouseOwned(product: HouseProduct, house: HouseSave, wardrobe: WardrobeSave) {
  if (product.kind === 'furniture') return (house.inventory[product.id] ?? 0) > 0;
  return product.kind === 'bundle' ? product.contains.every(id => wardrobe.owned.includes(id)) : house.owned.includes(product.id);
}

export function purchaseHouse(house: HouseSave, wardrobe: WardrobeSave, product: HouseProduct, completed: readonly number[], town: TownLevels = {}) {
  // Sets credit the pieces already owned (shop spec §4.2), so they are charged their offer price.
  const price = priceFor(product, wardrobe.owned);
  if (productLock(product, house.level, completed, town) || wardrobe.coins < price) return null;
  const nextWardrobe = { ...wardrobe, coins: wardrobe.coins - price };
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

export function availableRoomInventory(house: HouseSave) {
  const stock = { ...house.inventory };
  for (const room of Object.values(house.otherRooms)) {
    for (const item of room.layout) stock[item.productId]!--;
  }
  return stock;
}

export function switchRoom(house: HouseSave, id: RoomId): HouseSave | null {
  const next = house.otherRooms[id];
  if (!stageOf(house.level).rooms.includes(id) || !next) return null;
  const otherRooms = { ...house.otherRooms, [house.activeRoom]: { layout: house.layout, placed: house.placed } };
  delete otherRooms[id];
  return { ...house, activeRoom: id, otherRooms, ...next };
}

export const stageCost = (level: number): BuildCost | null => {
  const next = HOUSE_STAGES[level];
  return next ? { coins: next.price, stamps: next.stamps, materials: next.materials } : null;
};

const milestoneMet = (level: number, completed: readonly number[]) => {
  const next = HOUSE_STAGES[level];
  return !!next && (next.milestone === 0 || completed.includes(next.milestone));
};

/**
 * Order the next stage (D86). One transaction: coins, materials (rush stamps fill gaps) and stamps
 * are all debited, or nothing is. The builders then need `buildDeliveries` more wins.
 */
export function expandHouse(house: HouseSave, wardrobe: WardrobeSave, progression: Progression, stamps: number, completed: readonly number[], expectedLevel: number) {
  const next = HOUSE_STAGES[house.level];
  const cost = stageCost(house.level);
  if (expectedLevel !== house.level || house.construction || !next?.released || !cost || !milestoneMet(house.level, completed) || wardrobe.coins < next.price) return null;
  const paid = payBuild(progression, stamps, cost);
  if (!paid) return null;
  const construction = { level: house.level + 1, remaining: next.buildDeliveries, total: next.buildDeliveries };
  return { house: { ...house, construction }, wardrobe: { ...wardrobe, coins: wardrobe.coins - next.price }, progression: paid };
}

/** A delivered level moves the builders one step on. */
export function advanceConstruction(house: HouseSave): HouseSave {
  const build = house.construction;
  if (!build || build.remaining === 0) return house;
  return { ...house, construction: { ...build, remaining: build.remaining - 1 } };
}

/** Unveil a finished stage: new level and empty rooms for anything it adds. */
export function finishConstruction(house: HouseSave): HouseSave | null {
  const build = house.construction;
  const next = HOUSE_STAGES[house.level];
  if (!build || build.remaining > 0 || !next || build.level !== house.level + 1) return null;
  const otherRooms = { ...house.otherRooms };
  for (const room of next.rooms) {
    if (room !== house.activeRoom && !otherRooms[room]) otherRooms[room] = { layout: [], placed: { ...DEFAULT_FURNITURE } };
  }
  return { ...house, level: build.level, otherRooms, construction: null };
}

export interface ExpansionStatus {
  level: number;
  name: string;
  cost: BuildCost;
  /** Campaign level that must be delivered first (map milestone). */
  milestone: { level: number; met: boolean };
  construction: Construction | null;
  coins: { have: number; need: number; met: boolean };
  stamps: { have: number; need: number; met: boolean };
  materials: Record<Material, { have: number; need: number }>;
  rush: { have: number; need: number; met: boolean };
  /** Material units covered (stock + usable rush) out of the total needed. */
  materialProgress: { have: number; need: number };
  ready: boolean;
}

/** Everything the result screen and the overview show about the next released stage; null when none is open. */
export function expansionStatus(save: { house: HouseSave; wardrobe: WardrobeSave; progression: Progression; stars: Record<string, number>; completedLevelIds: readonly number[] }): ExpansionStatus | null {
  const next = HOUSE_STAGES[save.house.level];
  const cost = stageCost(save.house.level);
  if (!next?.released || !cost) return null;
  const stampsHave = stampBalance(save);
  const materials = {} as Record<Material, { have: number; need: number }>;
  for (const id of MATERIALS) materials[id] = { have: save.progression.materials[id], need: cost.materials };
  const rushNeed = rushNeeded(save.progression, cost);
  const covered = MATERIALS.reduce((sum, id) => sum + Math.min(cost.materials, save.progression.materials[id]), 0) + Math.min(save.progression.rush, rushNeed);
  const status = {
    level: save.house.level + 1,
    name: next.name,
    cost,
    milestone: { level: next.milestone, met: milestoneMet(save.house.level, save.completedLevelIds) },
    construction: save.house.construction,
    coins: { have: save.wardrobe.coins, need: cost.coins, met: save.wardrobe.coins >= cost.coins },
    stamps: { have: stampsHave, need: cost.stamps, met: stampsHave >= cost.stamps },
    materials,
    rush: { have: save.progression.rush, need: rushNeed, met: save.progression.rush >= rushNeed },
    materialProgress: { have: covered, need: cost.materials * MATERIALS.length },
    ready: false,
  };
  status.ready = !status.construction && status.milestone.met && status.coins.met && status.stamps.met && status.rush.met;
  return status;
}
