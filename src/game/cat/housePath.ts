import { SPAWN, type Point } from './houseCatalog';
import { anchorPosition, CAT_CLEARANCE, FIXED_OBSTACLES, furnitureDefinition,
  ROOM_HALF, rotatedSize, type FurnitureInstance } from './furniturePlacement';

const STEP = .25;
function makeGrid(width: number) {
  const limits: Point = [ROOM_HALF[0] - CAT_CLEARANCE, ROOM_HALF[1] - CAT_CLEARANCE];
  const points: Point[] = [];
  const coordinates = new Map<string, number>();
  const key = (x: number, z: number) => `${x},${z}`;
  for (let x = -Math.floor(limits[0] / STEP); x <= (limits[0] + width - 8) / STEP; x++) {
    for (let z = -Math.floor(limits[1] / STEP); z <= limits[1] / STEP; z++) {
      coordinates.set(key(x, z), points.length);
      points.push([x * STEP, z * STEP]);
    }
  }
  const neighbors = points.map(([x, z]) => [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]
    .flatMap(([dx, dz]) => {
      const index = coordinates.get(key(x / STEP + dx!, z / STEP + dz!));
      return index === undefined ? [] : [index];
    }));
  return { points, limits, neighbors };
}
const grids = new Map<number, ReturnType<typeof makeGrid>>();
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function houseNavigation(layout: readonly FurnitureInstance[], width = 8) {
  if (!grids.has(width)) grids.set(width, makeGrid(width));
  const { points, limits, neighbors } = grids.get(width)!;
  const solids = [...FIXED_OBSTACLES, ...layout.flatMap(item => {
    const size = furnitureDefinition(item.productId)?.collisionBounds;
    return size ? [{ position: item.position, size: rotatedSize(size, item.turn) }] : [];
  })].map(({ position: [x, z], size: [w, d] }) => [
    [x - w / 2 - CAT_CLEARANCE, x + w / 2 + CAT_CLEARANCE],
    [z - d / 2 - CAT_CLEARANCE, z + d / 2 + CAT_CLEARANCE],
  ] as [Point, Point]);

  const inBounds = (p: Point) => p.every((value, i) => value >= -limits[i]! && value <= limits[i]! + (i === 0 ? width - 8 : 0));
  function clear(from: Point, to: Point) {
    if (!inBounds(from) || !inBounds(to)) return false;
    return solids.every(box => {
      let enter = 0;
      let exit = 1;
      for (const axis of [0, 1] as const) {
        const [low, high] = box[axis];
        const start = from[axis], delta = to[axis] - start;
        if (Math.abs(delta) < 1e-8) {
          if (start < low || start > high) return true;
          continue;
        }
        const a = (low - start) / delta, b = (high - start) / delta;
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
        if (enter > exit) return true;
      }
      return false;
    });
  }

  const passable = points.map(point => clear(point, point));
  const shortlist = (p: Point) => points.flatMap((q, i) => passable[i] && distance(p, q) <= .59 && clear(p, q) ? [i] : []);

  function path(from: Point, to: Point): Point[] | null {
    if (clear(from, to)) return [to];
    if (!clear(from, from) || !clear(to, to)) return null;
    const starts = shortlist(from);
    const goals = new Set(shortlist(to));
    if (!goals.size || !starts.length) return null;
    const score = points.map(() => Infinity);
    const previous = points.map(() => -1);
    const queue = new Set(starts);
    for (const i of starts) score[i] = distance(from, points[i]!);
    while (queue.size) {
      const best = [...queue].reduce((a, b) => score[a]! + distance(points[a]!, to) <= score[b]! + distance(points[b]!, to) ? a : b);
      if (goals.has(best)) {
        const route: Point[] = [to];
        for (let i = best; i !== -1; i = previous[i]!) route.unshift(points[i]!);
        // Keep only segment-visible corners so locomotion doesn't zigzag on the grid.
        const result: Point[] = [];
        let start = from;
        for (let i = 0; i < route.length;) {
          let j = route.length - 1;
          while (j > i && !clear(start, route[j]!)) j--;
          start = route[j]!;
          result.push(start);
          i = j + 1;
        }
        return result;
      }
      queue.delete(best);
      for (const i of neighbors[best]!) {
        if (!passable[i]) continue;
        const candidate = score[best]! + distance(points[best]!, points[i]!);
        if (candidate >= score[i]! || !clear(points[best]!, points[i]!)) continue;
        score[i] = candidate;
        previous[i] = best;
        queue.add(i);
      }
    }
    return null;
  }

  function interaction(from: Point, item: FurnitureInstance) {
    const definition = furnitureDefinition(item.productId);
    const activity = definition?.animations[0];
    if (!activity) return null;
    for (const anchor of definition.interactionAnchors) {
      const position = anchorPosition(item, anchor.offset);
      const route = path(from, position);
      if (route) return { route, position, activity, facing: anchor.facing + item.turn * Math.PI / 2 };
    }
    return null;
  }

  return { clear, path, interaction };
}

export function unreachableFurniture(layout: readonly FurnitureInstance[], width = 8) {
  const navigation = houseNavigation(layout, width);
  return layout.find(item => furnitureDefinition(item.productId)?.animations.length && !navigation.interaction(SPAWN, item));
}
