import { DEFAULT_FURNITURE, FURNITURE_SLOTS, HOUSE_BY_ID, ROOMS, SPAWN, type Point } from './houseCatalog';
import { t } from '../../shared/i18n';

export type PlacementType = 'Floor' | 'Wall' | 'Surface' | 'Rug' | 'Hanging';
export type Turn = 0 | 1 | 2 | 3;
export interface FurnitureInstance {
  id: string;
  productId: string;
  position: Point;
  turn: Turn;
  mount?: string;
}
export interface FurnitureDefinition {
  type: PlacementType;
  footprint: Point;
  collisionBounds: Point | null;
  interactionAnchors: { offset: Point; facing: number }[];
  animations: (typeof ROOMS)[keyof typeof ROOMS]['activity'][];
  surfaceAnchors: { height: number; size: Point }[];
}
export const GRID = .25;
export const ROOM_HALF: Point = [4, 3.5];
export const MAX_INSTANCES = 64;
export const MAX_STOCK = 32;
export const CAT_CLEARANCE = .29;
export const FIXED_OBSTACLES = [
  { position: [3.35, -1.13] as Point, size: [.49, .49] as Point },
  { position: [3.53, .18] as Point, size: [.48, .48] as Point },
];

export function furnitureDefinition(id: string): FurnitureDefinition | undefined {
  const product = HOUSE_BY_ID.get(id);
  if (product?.kind !== 'furniture') return undefined;
  if (product.placement) {
    const sizes: Record<Exclude<PlacementType, 'Floor'>, Point> = {
      Rug: [3.35, 2.48], Wall: [.78, .19], Surface: [.48, .48], Hanging: [.74, .74],
    };
    return { type: product.placement, footprint: sizes[product.placement], collisionBounds: null,
      interactionAnchors: [], animations: [], surfaceAnchors: [] };
  }
  const room = ROOMS[product.slot];
  const [w, d] = room.size;
  const primary: Point = [room.anchor[0] - room.position[0], room.anchor[1] - room.position[1]];
  const options: Point[] = [primary, [0, d / 2 + .43], [0, -d / 2 - .43], [w / 2 + .43, 0], [-w / 2 - .43, 0]];
  return {
    type: 'Floor',
    footprint: room.size,
    collisionBounds: room.size,
    interactionAnchors: options.map(offset => ({ offset, facing: Math.atan2(-offset[0], -offset[1]) })),
    animations: [id === 'reading-settee' ? 'sitting' : room.activity],
    surfaceAnchors: product.slot === 'post' && !product.town ? [{ height: 1.97, size: [1.32, .63] }] :
      product.slot === 'wardrobe' ? [{ height: 2.18, size: [1.24, .69] }] : [],
  };
}

export const snapPoint = ([x, z]: Point): Point => [Math.round(x / GRID) * GRID, Math.round(z / GRID) * GRID];
export const rotatePoint = ([x, z]: Point, turn: Turn): Point => {
  switch (turn) {
    case 1: return [z, -x];
    case 2: return [-x, -z];
    case 3: return [-z, x];
    default: return [x, z];
  }
};
export const rotatedSize = ([w, d]: Point, turn: Turn): Point => turn % 2 ? [d, w] : [w, d];
export const nextTurn = (turn: Turn): Turn => ((turn + 1) % 4) as Turn;
export const anchorPosition = (item: FurnitureInstance, offset: Point): Point => {
  const [x, z] = rotatePoint(offset, item.turn);
  return [item.position[0] + x, item.position[1] + z];
};

function overlaps(a: Point, as: Point, b: Point, bs: Point) {
  return Math.abs(a[0] - b[0]) < (as[0] + bs[0]) / 2 - .00001 &&
    Math.abs(a[1] - b[1]) < (as[1] + bs[1]) / 2 - .00001;
}

export function surfaceHosts(item: FurnitureInstance, layout: readonly FurnitureInstance[]) {
  const size = furnitureDefinition(item.productId)?.footprint;
  if (!size) return [];
  return layout.filter(parent => furnitureDefinition(parent.productId)?.surfaceAnchors.some(anchor =>
    size.every((dimension, index) => dimension <= anchor.size[index]!),
  ));
}

export function renderPlacement(item: FurnitureInstance, layout: readonly FurnitureInstance[]) {
  const type = furnitureDefinition(item.productId)?.type;
  const host = type === 'Surface' ? layout.find(entry => entry.id === item.mount) : undefined;
  const height = type === 'Wall' ? 2.62 : type === 'Hanging' ? 2.95 :
    host ? furnitureDefinition(host.productId)!.surfaceAnchors[0]!.height : 0;
  return { ...item, position: host?.position ?? item.position, height };
}

export function snapPlacement(item: FurnitureInstance, point: Point, layout: readonly FurnitureInstance[]): FurnitureInstance {
  const type = furnitureDefinition(item.productId)?.type;
  const [x, z] = snapPoint(point);
  if (type === 'Wall') return Math.abs(x + 4) < Math.abs(z + 3.5) ?
    { ...item, position: [-4, z], turn: 1 } : { ...item, position: [x, -3.5], turn: 0 };
  if (type === 'Surface') {
    const nearest = surfaceHosts(item, layout)
      .map(host => ({ host, distance: Math.hypot(host.position[0] - x, host.position[1] - z) }))
      .sort((a, b) => a.distance - b.distance)[0];
    return nearest && nearest.distance < 1.6 ? { ...item, position: [...nearest.host.position], mount: nearest.host.id } :
      { ...item, position: [x, z], mount: undefined };
  }
  return { ...item, position: [x, z] };
}

export function attachedLayout(layout: readonly FurnitureInstance[]) {
  return layout.map(item => item.mount ? { ...item, position: renderPlacement(item, layout).position } : item);
}

export function placementError(item: FurnitureInstance, layout: readonly FurnitureInstance[], width = 8): string | null {
  const definition = furnitureDefinition(item.productId);
  if (!definition) return t('目前無法擺放此類家具');
  if (!item.position.every(Number.isFinite) || item.position.some((axis, index) => Math.abs(axis - snapPoint(item.position)[index]!) > .0001)) return t('請將家具對齊格線');
  const size = rotatedSize(definition.footprint, item.turn);
  if (definition.type === 'Surface') {
    const host = surfaceHosts(item, layout).find(entry => entry.id === item.mount);
    if (!host || !host.position.every((axis, i) => axis === item.position[i])) return t('請先選取可擺放的櫃頂');
    if (layout.some(other => other.id !== item.id && other.mount === item.mount)) return t('此處櫃頂已有裝飾');
    return null;
  }
  if (definition.type === 'Wall') {
    const [x, z] = item.position;
    const north = item.turn === 0 && z === -3.5 && x - size[0] / 2 > -4 && x + size[0] / 2 < width - 4;
    const west = item.turn === 1 && x === -4 && Math.abs(z) + size[1] / 2 < 3.5;
    if (north && width > 8 && Math.abs(x - (width - 4.95)) < .59 + size[0] / 2) return t('請避開房門');
    if (!north && !west) return t('請掛在北牆或西牆');
    if (north && x + size[0] / 2 > -2.6 && x - size[0] / 2 < .26) return t('請避開窗戶');
    if (west && Math.abs(z - 1.86) < .72) return t('請避開牆上的固定層架');
  } else if (item.position.some((axis, index) => axis - size[index]! / 2 < -ROOM_HALF[index]! + .025 || axis + size[index]! / 2 > (index === 0 ? width - 4 : ROOM_HALF[1]) - .025)) return t('超出房間邊界');
  if (width > 8 && definition.type === 'Floor' && overlaps(item.position, size, [width - 4.95, -3.25], [1.17,.5])) return t('請保留房門通道');
  if (definition.type === 'Floor' && overlaps(item.position, size, SPAWN, [.67, .67])) return t('請保留橘貓的入口');
  if (definition.type === 'Floor' && FIXED_OBSTACLES.some(other => overlaps(item.position, size, other.position, other.size))) return t('此處已有固定裝飾');
  if (layout.some(other => {
    if (other.id === item.id) return false;
    const otherDef = furnitureDefinition(other.productId);
    return otherDef?.type === definition.type && overlaps(item.position, size, other.position, rotatedSize(otherDef.footprint, other.turn));
  })) return t('此處放不下，與其他家具重疊');
  return null;
}

export function availablePosition(item: FurnitureInstance, layout: readonly FurnitureInstance[], width = 8) {
  if (!placementError(item, layout, width)) return item;
  const type = furnitureDefinition(item.productId)?.type;
  if (type === 'Surface') {
    for (const host of surfaceHosts(item, layout)) {
      const candidate = { ...item, mount: host.id, position: host.position };
      if (!placementError(candidate, layout, width)) return candidate;
    }
    return null;
  }
  const [x, z] = item.position;
  const cells: Point[] = [];
  for (let x = -4; x <= width - 4; x += GRID) for (let z = -3.5; z <= 3.5; z += GRID) cells.push([x,z]);
  const closest = cells.sort((a, b) =>
    (a[0] - x) ** 2 + (a[1] - z) ** 2 - (b[0] - x) ** 2 - (b[1] - z) ** 2,
  ).map(position => snapPlacement(item, position, layout)).find(candidate => !placementError(candidate, layout, width));
  return closest ?? null;
}

export function preferredPosition(productId: string): Point {
  const product = HOUSE_BY_ID.get(productId);
  if (product?.kind !== 'furniture') return [.25, .5];
  switch (product.placement) {
    case 'Wall': return [1, -3.5];
    case 'Hanging': return [1.25, -.75];
    case 'Surface': return [1, -2.5];
    case 'Rug': return [.25, .5];
    default: return snapPoint(ROOMS[product.slot].position);
  }
}

export function migrateLayout(placed: typeof DEFAULT_FURNITURE): FurnitureInstance[] {
  const items: FurnitureInstance[] = [];
  for (const slot of FURNITURE_SLOTS) {
    const productId = placed[slot];
    const item = availablePosition({ id: `starter-${slot}`, productId, position: preferredPosition(productId), turn: 0 }, items);
    if (item) items.push(item);
  }
  items.push({ id: 'starter-rug', productId: 'postal-rug', position: preferredPosition('postal-rug'), turn: 0 });
  for (const [id, position, turn] of [
    ['north-picture', [1, -3.5], 0], ['west-picture', [-4, -1], 1],
  ] as [string, Point, Turn][]) items.push({ id, productId: 'postal-picture', position, turn });
  const pot = availablePosition({ id: 'starter-flowers', productId: 'window-flowers', position: [0, 0], turn: 0 }, items);
  if (pot) items.push(pot);
  return items;
}

export function countPlaced(layout: readonly FurnitureInstance[], productId: string) {
  return layout.filter(item => item.productId === productId).length;
}

export function validateLayout(input: unknown, inventory: Record<string, number>, width = 8, capacity = MAX_INSTANCES): FurnitureInstance[] {
  if (!Array.isArray(input)) return [];
  const items: FurnitureInstance[] = [];
  const entries = input.slice(0, capacity).filter(item => item && typeof item === 'object');
  const sorted = [...entries.filter(item => typeof item.mount !== 'string'), ...entries.filter(item => typeof item.mount === 'string')];
  for (const item of sorted) {
    if (typeof item.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(item.id) ||
        typeof item.productId !== 'string' || !Array.isArray(item.position) || item.position.length !== 2 ||
        !Number.isInteger(item.turn) || item.turn < 0 || item.turn > 3 ||
        countPlaced(items, item.productId) >= (inventory[item.productId] ?? 0) || items.some(other => other.id === item.id)) continue;
    const candidate: FurnitureInstance = { id: item.id, productId: item.productId, position: [item.position[0], item.position[1]], turn: item.turn };
    if (furnitureDefinition(item.productId)?.type === 'Surface' && typeof item.mount === 'string') candidate.mount = item.mount;
    if (!placementError(candidate, items, width)) items.push(candidate);
  }
  return items;
}
