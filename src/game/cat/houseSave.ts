import { HOUSE_STAGES, roomWidth, stageOf, type RoomId } from './houseProgression';
import { DEFAULT_FURNITURE, HOUSE_BY_ID, type HouseProduct } from './houseCatalog';
import { MAX_STOCK, migrateLayout, validateLayout, type FurnitureInstance } from './furniturePlacement';
import type { WardrobeSave } from './wardrobeSave';

export interface RoomState {
  layout: FurnitureInstance[];
  placed: typeof DEFAULT_FURNITURE;
}
export interface HouseSave extends RoomState {
  version: 5;
  level: number;
  activeRoom: RoomId;
  otherRooms: Partial<Record<RoomId, RoomState>>;

  owned: string[];
  inventory: Record<string, number>;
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
  return { version: 5, level: 1, activeRoom: 'living', otherRooms: {}, owned, placed: { ...DEFAULT_FURNITURE }, inventory: starterInventory(owned),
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
  house.inventory = starterInventory(house.owned);
  if (raw.inventory && typeof raw.inventory === 'object') {
    for (const [id, count] of Object.entries(raw.inventory)) {
      if (HOUSE_BY_ID.get(id)?.kind === 'furniture' && Number.isSafeInteger(count) && count > 0) {
        house.inventory[id] = Math.min(count, MAX_STOCK);
      }
    }
  }
  if (raw.version === 5 && Number.isInteger(raw.level) && HOUSE_STAGES[(raw.level ?? 0) - 1]?.released) house.level = raw.level!;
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
  house.supplies = Number.isSafeInteger(raw.supplies) ? Math.max(0, Math.min(house.biscuitsSold, raw.supplies!)) : 0;
  return house;
}

export function isHouseOwned(product: HouseProduct, house: HouseSave, wardrobe: WardrobeSave) {
  if (product.kind === 'furniture') return (house.inventory[product.id] ?? 0) > 0;
  return product.kind === 'bundle' ? product.contains.every(id => wardrobe.owned.includes(id)) : house.owned.includes(product.id);
}

export function purchaseHouse(house: HouseSave, wardrobe: WardrobeSave, product: HouseProduct, completed: readonly number[]) {
  if (house.level < (product.houseLevel ?? 1) || wardrobe.coins < product.price || (product.unlock && !completed.includes(product.unlock))) return null;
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

export function expandHouse(house: HouseSave, wardrobe: WardrobeSave, deliveries: readonly number[], expectedLevel: number) {
  const next = HOUSE_STAGES[house.level];
  if (expectedLevel !== house.level || !next?.released || new Set(deliveries).size < next.deliveries || wardrobe.coins < next.price) return null;
  const otherRooms = { ...house.otherRooms };
  for (const room of next.rooms) {
    if (room !== house.activeRoom && !otherRooms[room]) otherRooms[room] = { layout: [], placed: { ...DEFAULT_FURNITURE } };
  }
  return { house: { ...house, level: house.level + 1, otherRooms }, wardrobe: { ...wardrobe, coins: wardrobe.coins - next.price } };
}
