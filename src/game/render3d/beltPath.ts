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

function roundedRectPath(path: THREE.Path, hx: number, hz: number, r: number): void {
  const rr = Math.min(r, hx, hz);
  path.moveTo(-hx + rr, -hz);
  path.lineTo(hx - rr, -hz);
  path.absarc(hx - rr, -hz + rr, rr, -Math.PI / 2, 0, false);
  path.lineTo(hx, hz - rr);
  path.absarc(hx - rr, hz - rr, rr, 0, Math.PI / 2, false);
  path.lineTo(-hx + rr, hz);
  path.absarc(-hx + rr, hz - rr, rr, Math.PI / 2, Math.PI, false);
  path.lineTo(-hx, -hz + rr);
  path.absarc(-hx + rr, -hz + rr, rr, Math.PI, Math.PI * 1.5, false);
}

/**
 * One-piece rounded slab (inner = null) or ring lying on y in [0, height]: a single extrusion,
 * so corners have no seams. `bevel` rounds the top and bottom edges.
 */
export function roundedSlab(
  outer: { hx: number; hz: number; r: number },
  inner: { hx: number; hz: number; r: number } | null,
  height: number,
  bevel = 0,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  roundedRectPath(shape, outer.hx - bevel, outer.hz - bevel, outer.r - bevel);
  if (inner) {
    const hole = new THREE.Path();
    roundedRectPath(hole, inner.hx + bevel, inner.hz + bevel, inner.r + bevel);
    shape.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // shape lies in xy, extruded along +z: stand it on the ground (xy -> xz, z -> y)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  return geo;
}

/** Flat belt ribbon following the loop (u = arc length / tile, v across), corners included. */
export function loopRibbon(path: LoopPath, width: number, tile: number, step = 0.05): THREE.BufferGeometry {
  const n = Math.ceil(path.length / step);
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * path.length;
    const heading = path.at(i === n ? 0 : s, p);
    // forward is (sin h, cos h); the across axis is perpendicular to it
    const ax = Math.cos(heading) * (width / 2);
    const az = -Math.sin(heading) * (width / 2);
    pos.push(p.x - ax, 0, p.z - az, p.x + ax, 0, p.z + az);
    uv.push(s / tile, 0, s / tile, 1);
    if (i < n) {
      const k = i * 2;
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
