import { roomWidth, stageOf, type RoomId } from './houseProgression';
import type { Point } from './houseCatalog';
import { furnitureDefinition, type FurnitureInstance } from './furniturePlacement';

/**
 * Whole-house cutaway floor plan (D96). Pure: which rooms are unlocked, where each room's local
 * origin sits in house space, and which of its walls are internal partitions.
 *
 * Every room keeps its own local coordinates (north wall z = -3.5, west wall x = -4), so saved
 * layouts, placement rules and cat navigation stay unchanged. The scene puts the *active* room
 * at the world origin and draws the other rooms at `origin - activeOrigin`.
 *
 *   back row :  臥室 (bedroom)  │ 走廊 │  遊戲室 (playroom)
 *   front row:  客廳 (living)          │  庭院 (garden)
 *
 * The camera looks from front-right, so a full-height north/west wall would hide the room behind
 * or to the left of it. In the whole-house view those partitions are cut down (walls-down mode).
 */
export interface PlannedRoom {
  id: RoomId;
  origin: Point;
  width: number;
  /** North wall faces another room or the hallway: cut down in the whole-house view. */
  cutNorth: boolean;
  /** West wall faces another room or the hallway: cut down in the whole-house view. */
  cutWest: boolean;
}

export interface FloorPlan {
  rooms: PlannedRoom[];
  /** Hallway strip between the bedroom and the right column, in house space: [minX, maxX, minZ, maxZ]. */
  hallway: [number, number, number, number] | null;
  /** House footprint in house space, including the outer garden border: [minX, maxX, minZ, maxZ]. */
  bounds: [number, number, number, number];
}

/** Depth of one room (floor slab 7.22 + wall) plus a small gap so slabs never overlap. */
export const ROW_DEPTH = 7.3;
/** Gap between the left column (living width) and the right column. */
export const COLUMN_GAP = .3;
const ROOM_DEPTH_HALF = 3.61;
const BORDER = .6;

export function floorPlan(level: number): FloorPlan {
  const unlocked = new Set(stageOf(level).rooms);
  const living = roomWidth(level, 'living');
  const rightX = living + COLUMN_GAP;
  const has = (id: RoomId) => unlocked.has(id);
  const rooms: PlannedRoom[] = [{ id: 'living', origin: [0, 0], width: living, cutNorth: has('bedroom'), cutWest: false }];
  if (has('bedroom')) rooms.push({ id: 'bedroom', origin: [0, -ROW_DEPTH], width: roomWidth(level, 'bedroom'), cutNorth: false, cutWest: false });
  if (has('playroom')) rooms.push({ id: 'playroom', origin: [rightX, -ROW_DEPTH], width: roomWidth(level, 'playroom'), cutNorth: false, cutWest: true });
  if (has('garden')) rooms.push({ id: 'garden', origin: [rightX, 0], width: roomWidth(level, 'garden'), cutNorth: has('playroom'), cutWest: true });

  const bedroom = rooms.find(room => room.id === 'bedroom');
  // The hallway sits behind the living-room door (x = livingWidth - 4.95) and leads to the back rooms.
  const hallway: FloorPlan['hallway'] = bedroom
    ? [bedroom.width - 4 + .12, rightX - 4 - .12, -ROW_DEPTH - ROOM_DEPTH_HALF, -ROOM_DEPTH_HALF - .02]
    : null;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const room of rooms) {
    minX = Math.min(minX, room.origin[0] - 4);
    maxX = Math.max(maxX, room.origin[0] + room.width - 4);
    minZ = Math.min(minZ, room.origin[1] - ROOM_DEPTH_HALF);
    maxZ = Math.max(maxZ, room.origin[1] + ROOM_DEPTH_HALF);
  }
  if (hallway) maxX = Math.max(maxX, hallway[1]);
  return { rooms, hallway, bounds: [minX - BORDER, maxX + BORDER, minZ - BORDER, maxZ + BORDER] };
}

/** True when the house has more than one room, i.e. the whole-house view is worth showing. */
export const hasWholeHouse = (level: number) => stageOf(level).rooms.length > 1;

/** Offset that moves a room from house space into the scene, where the active room sits at the origin. */
export function sceneOffset(plan: FloorPlan, room: RoomId, active: RoomId): Point {
  const target = plan.rooms.find(entry => entry.id === room)?.origin ?? [0, 0];
  const origin = plan.rooms.find(entry => entry.id === active)?.origin ?? [0, 0];
  return [target[0] - origin[0], target[1] - origin[1]];
}

/** Wall-hung pieces on a cut-down partition would float in the air: hide them while the wall is down. */
export function visibleOnCutWalls(layout: readonly FurnitureInstance[], cutNorth: boolean, cutWest: boolean): FurnitureInstance[] {
  if (!cutNorth && !cutWest) return layout as FurnitureInstance[];
  return layout.filter(item => furnitureDefinition(item.productId)?.type !== 'Wall' || (item.turn === 0 ? !cutNorth : !cutWest));
}
