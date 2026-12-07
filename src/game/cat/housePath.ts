import { FURNITURE_SLOTS, ROOMS, type Point } from './houseCatalog';

const radius = .29;
const blocking = [
  ...FURNITURE_SLOTS.map(slot => ROOMS[slot]),
  { position: [3.35, -1.13] as Point, size: [.49, .49] as Point },
  { position: [3.53, .18] as Point, size: [.48, .48] as Point },
];
const solids = blocking.map(({ position: [x, z], size: [w, d] }) => {
  return { left: x - w / 2 - radius, right: x + w / 2 + radius, back: z - d / 2 - radius, front: z + d / 2 + radius };
});
const clearance = .025;
const corners = solids.flatMap(({ left, right, back, front }): Point[] => [
  [left - clearance, back - clearance], [right + clearance, back - clearance],
  [left - clearance, front + clearance], [right + clearance, front + clearance],
]).filter(([x, z]) => Math.abs(x) < 3.67 && Math.abs(z) < 3.17);

export function walkableSegment(from: Point, to: Point) {
  return solids.every(box => {
    let enter = 0;
    let exit = 1;
    const axes = [[box.left, box.right], [box.back, box.front]] as const;
    for (const axis of [0, 1] as const) {
      const start = from[axis];
      const delta = to[axis] - start;
      const [min, max] = axes[axis];
      if (Math.abs(delta) < .00001) {
        if (start < min || start > max) return true;
        continue;
      }
      const a = (min - start) / delta;
      const b = (max - start) / delta;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (enter > exit) return true;
    }
    return false;
  });
}

/** Visibility graph around the inflated furniture footprints. */
export function housePath(from: Point, to: Point): Point[] | null {
  if (walkableSegment(from, to)) return [to];
  const nodes = [from, to, ...corners];
  const distance = nodes.map(() => Infinity);
  const previous = nodes.map(() => -1);
  const open = new Set(nodes.keys());
  distance[0] = 0;
  while (open.size) {
    const current = [...open].reduce((best, next) => distance[next]! < distance[best]! ? next : best);
    if (!Number.isFinite(distance[current])) return null;
    if (current === 1) {
      const result: Point[] = [];
      for (let node = current; node !== 0; node = previous[node]!) result.unshift(nodes[node]!);
      return result;
    }
    open.delete(current);
    const a = nodes[current]!;
    for (const next of open) {
      const b = nodes[next]!;
      const cost = distance[current]! + Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (cost >= distance[next]! || !walkableSegment(a, b)) continue;
      distance[next] = cost;
      previous[next] = current;
    }
  }
  return null;
}
