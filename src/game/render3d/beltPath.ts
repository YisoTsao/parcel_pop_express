import * as THREE from 'three';

export const BELT_GAP = .32;
export const BELT_W = .36;
export const BELT_CORNER = .55;
export const BELT_SURFACE = -.23;

export function beltHalfExtent(cells: number): number {
  return cells / 2 + .5 + BELT_GAP + BELT_W / 2;
}

export function deliveryEntry(hx: number, hz: number, side: boolean, coordinate: number): number {
  const x = hx - BELT_CORNER;
  const z = hz - BELT_CORNER;
  const corner = (Math.PI / 2) * BELT_CORNER;
  return side
    ? 2 * x + corner + THREE.MathUtils.clamp(coordinate + z, 0, 2 * z)
    : 2 * (x + z + corner) + THREE.MathUtils.clamp(x - coordinate, 0, 2 * x);
}

/** Rounded-rectangle loop around the tray, walked clockwise (as seen from above). */
export class LoopPath {
  readonly length: number;
  private readonly segs: { kind: 'line' | 'arc'; len: number; a: THREE.Vector2; b?: THREE.Vector2; c?: THREE.Vector2; a0?: number }[] = [];
  constructor(hx: number, hz: number, r: number) {
    const L = (ax: number, az: number, bx: number, bz: number) => this.segs.push({ kind: 'line', len: Math.hypot(bx - ax, bz - az), a: new THREE.Vector2(ax, az), b: new THREE.Vector2(bx, bz) });
    const A = (cx: number, cz: number, a0: number) => this.segs.push({ kind: 'arc', len: (Math.PI / 2) * r, a: new THREE.Vector2(), c: new THREE.Vector2(cx, cz), a0 });
    // top edge (far side) left -> right, then right side far -> near, ...
    L(-hx + r, -hz, hx - r, -hz);
    A(hx - r, -hz + r, -Math.PI / 2);
    L(hx, -hz + r, hx, hz - r);
    A(hx - r, hz - r, 0);
    L(hx - r, hz, -hx + r, hz);
    A(-hx + r, hz - r, Math.PI / 2);
    L(-hx, hz - r, -hx, -hz + r);
    A(-hx + r, -hz + r, Math.PI);
    this.length = this.segs.reduce((s, g) => s + g.len, 0);
    this.r = r;
  }
  private readonly r: number;
  /** Position + heading at arc length s. */
  at(s: number, out: THREE.Vector3): number {
    let d = ((s % this.length) + this.length) % this.length;
    for (const g of this.segs) {
      if (d > g.len) {
        d -= g.len;
        continue;
      }
      const t = d / g.len;
      if (g.kind === 'line') {
        out.set(g.a.x + (g.b!.x - g.a.x) * t, 0, g.a.y + (g.b!.y - g.a.y) * t);
        return Math.atan2(g.b!.x - g.a.x, g.b!.y - g.a.y);
      }
      const ang = g.a0! + t * (Math.PI / 2);
      out.set(g.c!.x + Math.cos(ang) * this.r, 0, g.c!.y + Math.sin(ang) * this.r);
      return Math.atan2(-Math.sin(ang), Math.cos(ang));
    }
    return 0;
  }
}
