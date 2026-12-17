/**
 * Miniature prop kit (docs/ENVIRONMENT_SPEC.md): small handcrafted-toy props built from
 * shared bevelled primitives, for the menu diorama and the sorting-station scene.
 *
 * One Kit per scene caches geometry by size and material by (colour, finish), so dozens of
 * fence posts or stones share a handful of GPU resources. Finishes follow ART_DIRECTION
 * §材質: matte painted wood, kraft card, soft enamel metal, fabric, terracotta, glass.
 * Visual only; nothing here touches rules.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeCanvas, toTexture, vrand } from './handcraft';
import { getLocale } from '../../shared/i18n';
import { BRAND_NAME, BRAND_NAME_ZH } from '../../shared/brand';

export type Finish = 'wood' | 'paint' | 'card' | 'metal' | 'fabric' | 'clay' | 'stone' | 'leaf' | 'glass' | 'glow';

const FINISH: Record<Finish, { roughness: number; metalness: number }> = {
  wood: { roughness: 0.78, metalness: 0 },
  paint: { roughness: 0.58, metalness: 0 },
  card: { roughness: 0.88, metalness: 0 },
  metal: { roughness: 0.42, metalness: 0.35 },
  fabric: { roughness: 0.95, metalness: 0 },
  clay: { roughness: 0.9, metalness: 0 },
  stone: { roughness: 0.92, metalness: 0 },
  leaf: { roughness: 0.8, metalness: 0 },
  glass: { roughness: 0.15, metalness: 0 },
  glow: { roughness: 1, metalness: 0 },
};

export const PAL = {
  forest: '#2F5E50',
  forestDk: '#244D43',
  cream: '#F6E7C8',
  red: '#C65D42',
  blue: '#648B9B',
  gold: '#E4AD48',
  cocoa: '#5E4636',
  sage: '#91A783',
  kraft: '#C9A06A',
  kraftDk: '#A77C4A',
  wood: '#B57E4C',
  woodDk: '#8A5C37',
  woodLt: '#CFA272',
  stone: '#CFC5B4',
  iron: '#4A4A48',
  white: '#FFF8EA',
};

export class Kit {
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  private readonly mats = new Map<string, THREE.Material>();
  private readonly extra: { dispose(): void }[] = [];
  castShadow = true;

  mat(color: string, finish: Finish = 'paint', key = ''): THREE.Material {
    const id = `${color}|${finish}|${key}`;
    let m = this.mats.get(id);
    if (!m) {
      const f = FINISH[finish];
      m =
        finish === 'glow'
          ? new THREE.MeshBasicMaterial({ color, toneMapped: false })
          : new THREE.MeshStandardMaterial({ color, roughness: f.roughness, metalness: f.metalness, transparent: finish === 'glass', opacity: finish === 'glass' ? 0.55 : 1 });
      this.mats.set(id, m);
    }
    return m;
  }

  /** Register a material/texture built elsewhere so dispose() frees it. */
  own<T extends { dispose(): void }>(x: T): T {
    this.extra.push(x);
    return x;
  }

  private geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geos.get(key);
    if (!g) {
      g = make();
      this.geos.set(key, g);
    }
    return g;
  }

  mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = this.castShadow;
    m.receiveShadow = true;
    return m;
  }

  /** Bevelled box; y is the box centre. */
  box(w: number, h: number, d: number, color: string, finish: Finish = 'paint', r = 0.04): THREE.Mesh {
    const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const g = this.geo(`b${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${rr.toFixed(3)}`, () =>
      rr > 0.004 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d),
    );
    return this.mesh(g, this.mat(color, finish));
  }

  cyl(rt: number, rb: number, h: number, color: string, finish: Finish = 'paint', seg = 14): THREE.Mesh {
    const g = this.geo(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
    return this.mesh(g, this.mat(color, finish));
  }

  ball(r: number, color: string, finish: Finish = 'leaf', sx = 1, sy = 1, sz = 1): THREE.Mesh {
    const g = this.geo(`s${r}`, () => new THREE.IcosahedronGeometry(r, 2));
    const m = this.mesh(g, this.mat(color, finish));
    m.scale.set(sx, sy, sz);
    return m;
  }

  /** Flat plane with a canvas texture (signs, labels, posters). Faces +z. */
  decal(w: number, h: number, tex: THREE.Texture, opts: { transparent?: boolean; roughness?: number } = {}): THREE.Mesh {
    const g = this.geo(`p${w}|${h}`, () => new THREE.PlaneGeometry(w, h));
    const m = this.own(new THREE.MeshStandardMaterial({ map: tex, roughness: opts.roughness ?? 0.8, transparent: opts.transparent ?? false }));
    this.own(tex);
    const mesh = this.mesh(g, m);
    mesh.castShadow = false;
    return mesh;
  }

  dispose(): void {
    for (const g of this.geos.values()) g.dispose();
    for (const m of this.mats.values()) m.dispose();
    for (const x of this.extra) x.dispose();
    this.geos.clear();
    this.mats.clear();
  }
}

/**
 * Bake a static prop group into one mesh per material (draw-call budget, PERFORMANCE_BUDGET
 * §場景). Meshes whose material is listed in `keep` (animated or unique decals) stay as is.
 * Returns the baked group; the merged geometries are owned by `kit`.
 */
export function bakeStatic(root: THREE.Group, kit: Kit, keep: (m: THREE.Mesh) => boolean = () => false): THREE.Group {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean }>();
  const kept: THREE.Object3D[] = [];
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    if (keep(o)) {
      kept.push(o);
      return;
    }
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2));
    }
    g = g.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
    const b = buckets.get(o.material) ?? { geos: [], cast: false };
    b.geos.push(g);
    b.cast ||= o.castShadow;
    buckets.set(o.material, b);
  });
  const out = new THREE.Group();
  out.name = `${root.name}Baked`;
  out.position.copy(root.position);
  out.quaternion.copy(root.quaternion);
  out.scale.copy(root.scale);
  for (const [mat, { geos, cast }] of buckets) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    kit.own(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  for (const o of kept) {
    o.updateMatrixWorld(true);
    m4.multiplyMatrices(inv, o.matrixWorld).decompose(o.position, o.quaternion, o.scale);
    out.add(o);
  }
  return out;
}

function group(name: string, ...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  if (children.length) g.add(...children);
  return g;
}

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0): T {
  o.position.set(x, y, z);
  o.rotation.y = ry;
  return o;
}

// ------------------------------------------------------------------ painted signs

const HAN = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const LATIN = '"Arial Rounded MT Bold", "Nunito", "Trebuchet MS", sans-serif';

function pawPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.18, s * 0.42, s * 0.34, 0, 0, Math.PI * 2);
  for (const [dx, dy, r] of [[-0.5, -0.22, 0.17], [-0.19, -0.5, 0.18], [0.19, -0.5, 0.18], [0.5, -0.22, 0.17]] as const) {
    ctx.moveTo(cx + dx * s + r * s, cy + dy * s);
    ctx.ellipse(cx + dx * s, cy + dy * s, r * s, r * s * 1.25, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}

/** Brand shop sign: forest board, cream lettering, wooden rim (painted canvas). Built in the current language. */
export function brandSignTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(1024, 384);
  const rnd = vrand(31);
  // wooden frame
  ctx.fillStyle = '#8A5C37';
  ctx.beginPath();
  ctx.roundRect(0, 0, 1024, 384, 60);
  ctx.fill();
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(60,35,18,${0.08 + rnd() * 0.1})`;
    ctx.lineWidth = 2;
    const y = rnd() * 384;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(300, y + rnd() * 10 - 5, 700, y + rnd() * 10 - 5, 1024, y);
    ctx.stroke();
  }
  // forest panel
  ctx.fillStyle = '#244D43';
  ctx.beginPath();
  ctx.roundRect(26, 26, 972, 332, 42);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246,231,200,0.55)';
  ctx.setLineDash([16, 12]);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(44, 44, 936, 296, 30);
  ctx.stroke();
  ctx.setLineDash([]);
  // D109: paws flank the name so the lettering sits dead centre on the panel
  ctx.fillStyle = '#E4AD48';
  pawPath(ctx, 120, 196, 40);
  pawPath(ctx, 904, 196, 40);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // one brand (CRAZYGAMES_FIX_SPEC §3.2), lettered in the UI language
  ctx.fillStyle = '#F6E7C8';
  if (getLocale() === 'en') {
    ctx.font = `900 96px ${LATIN}`;
    ctx.fillText(BRAND_NAME.toUpperCase(), 512, 200, 680);
  } else {
    ctx.font = `900 128px ${HAN}`;
    ctx.fillText(BRAND_NAME_ZH, 512, 198, 680);
  }
  return toTexture(cv, { aniso: 8 });
}

/** Paw badge for awnings, truck doors and banners. */
export function pawBadgeTexture(fg = '#F6E7C8', bg = '#244D43'): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = fg;
  pawPath(ctx, 128, 140, 80);
  return toTexture(cv);
}

// ------------------------------------------------------------------ props

export function mailbox(k: Kit): THREE.Group {
  const red = PAL.red;
  const body = at(k.box(0.62, 0.78, 0.5, red, 'metal', 0.09), 0, 1.05, 0);
  const dome = k.cyl(0.31, 0.31, 0.5, red, 'metal', 20);
  dome.rotation.x = Math.PI / 2;
  dome.scale.set(1, 1, 0.55);
  at(dome, 0, 1.45, 0);
  const slot = at(k.box(0.36, 0.05, 0.04, PAL.iron, 'metal', 0.01), 0, 1.22, 0.26);
  const plate = at(k.box(0.3, 0.22, 0.03, PAL.white, 'paint', 0.01), 0, 0.98, 0.26);
  const post = at(k.box(0.22, 0.66, 0.22, '#A2452F', 'metal', 0.04), 0, 0.33, 0);
  const foot = at(k.box(0.5, 0.08, 0.42, PAL.iron, 'metal', 0.03), 0, 0.04, 0);
  return group('Mailbox', body, dome, slot, plate, post, foot);
}

export function lampPost(k: Kit, glow = true): THREE.Group {
  const pole = at(k.cyl(0.05, 0.07, 2.6, PAL.iron, 'metal', 10), 0, 1.3, 0);
  const base = at(k.cyl(0.16, 0.2, 0.22, PAL.iron, 'metal', 10), 0, 0.11, 0);
  const cap = at(k.cyl(0.05, 0.24, 0.16, PAL.iron, 'metal', 6), 0, 3.12, 0);
  const lantern = at(k.box(0.3, 0.38, 0.3, glow ? '#FFE3A3' : '#F1E2BE', glow ? 'glow' : 'glass', 0.03), 0, 2.85, 0);
  const frame = at(k.box(0.36, 0.06, 0.36, PAL.iron, 'metal', 0.02), 0, 2.63, 0);
  return group('LampPost', pole, base, lantern, frame, cap);
}

export function wallLantern(k: Kit): THREE.Group {
  const arm = at(k.box(0.06, 0.06, 0.3, PAL.iron, 'metal', 0.01), 0, 0.2, 0.15);
  const lamp = at(k.box(0.2, 0.26, 0.2, '#FFE3A3', 'glow', 0.03), 0, 0.02, 0.3);
  const hood = at(k.cyl(0.04, 0.17, 0.12, PAL.iron, 'metal', 6), 0, 0.2, 0.3);
  return group('WallLantern', arm, lamp, hood);
}

/** A straight wooden picket fence run along +x, `n` bays of 0.9. */
export function fence(k: Kit, n: number): THREE.Group {
  const g = group('Fence');
  for (let i = 0; i <= n; i++) {
    g.add(at(k.box(0.14, 0.78, 0.14, PAL.wood, 'wood', 0.03), i * 0.9, 0.39, 0));
    g.add(at(k.box(0.16, 0.06, 0.16, PAL.woodDk, 'wood', 0.02), i * 0.9, 0.8, 0));
  }
  for (const y of [0.3, 0.6]) g.add(at(k.box(n * 0.9 + 0.1, 0.09, 0.06, PAL.woodLt, 'wood', 0.02), (n * 0.9) / 2, y, 0.06));
  return g;
}

/** Irregular stepping stones scattered along a path from `a` to `b` (x/z), width `w`. */
export function stonePath(k: Kit, a: [number, number], b: [number, number], w: number, seed = 7): THREE.Group {
  const g = group('StonePath');
  const rnd = vrand(seed);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const side = [-dir[1]!, dir[0]!] as const;
  const tones = ['#D4CABA', '#C9BEAC', '#DCD3C3', '#BFB4A2', '#D0C6B2'];
  for (let t = 0.25; t < len; t += 0.52) {
    const across = Math.max(1, Math.round(w / 0.55));
    for (let j = 0; j < across; j++) {
      const off = (j - (across - 1) / 2) * 0.55 + (rnd() - 0.5) * 0.12;
      const along = t + (rnd() - 0.5) * 0.12 + (j % 2) * 0.22;
      const r = 0.2 + rnd() * 0.07;
      const s = k.cyl(r, r * 1.05, 0.07, tones[Math.floor(rnd() * tones.length)]!, 'stone', 9);
      s.scale.set(1 + rnd() * 0.35, 1, 0.8 + rnd() * 0.3);
      s.rotation.y = rnd() * Math.PI;
      s.castShadow = false;
      at(s, a[0] + dir[0]! * along + side[0] * off, 0.035, a[1] + dir[1]! * along + side[1] * off, s.rotation.y);
      g.add(s);
    }
  }
  return g;
}

/** Kraft parcel with a tape band and a small cream label. */
export function parcel(k: Kit, s = 0.5, tone = PAL.kraft): THREE.Group {
  const body = at(k.box(s, s * 0.78, s * 0.86, tone, 'card', s * 0.06), 0, s * 0.39, 0);
  const tape = at(k.box(s * 0.2, s * 0.79, s * 0.87, '#E2C48D', 'card', s * 0.03), 0, s * 0.39, 0);
  const label = at(k.box(s * 0.34, s * 0.2, 0.01, PAL.white, 'card', 0.004), s * 0.2, s * 0.42, s * 0.435);
  return group('Parcel', body, tape, label);
}

export function handCart(k: Kit): THREE.Group {
  const deck = at(k.box(1.3, 0.1, 0.8, PAL.forest, 'paint', 0.03), 0, 0.32, 0);
  const g = group('HandCart', deck);
  for (const x of [-0.5, 0.5])
    for (const z of [-0.36, 0.36]) {
      const w = k.cyl(0.14, 0.14, 0.08, '#2D2B2A', 'fabric', 14);
      w.rotation.x = Math.PI / 2;
      g.add(at(w, x, 0.14, z));
      g.add(at(k.cyl(0.05, 0.05, 0.1, PAL.iron, 'metal', 8), x, 0.14, z));
    }
  const handle = at(k.box(0.06, 0.8, 0.06, PAL.forest, 'paint', 0.02), -0.66, 0.72, -0.33);
  const handle2 = at(k.box(0.06, 0.8, 0.06, PAL.forest, 'paint', 0.02), -0.66, 0.72, 0.33);
  const bar = at(k.box(0.07, 0.07, 0.74, PAL.forest, 'paint', 0.02), -0.66, 1.1, 0);
  g.add(handle, handle2, bar, at(parcel(k, 0.56), 0.22, 0.37, 0.05, 0.1), at(parcel(k, 0.44, PAL.kraftDk), -0.3, 0.37, -0.1, -0.2), at(parcel(k, 0.38), 0.25, 0.81, 0, 0.35));
  return g;
}

const LEAF = ['#5F8C55', '#6E9A5C', '#7DA466', '#557F4C'];

/** One flat 5-petal flower (daisy / cosmos) facing up, tilted a little. */
function blossom(k: Kit, petal: string, heart: string, size: number, tilt: number, ry: number): THREE.Group {
  const g = group('Blossom');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p = k.ball(size, petal, 'fabric', 1.25, 0.38, 0.75);
    p.position.set(Math.cos(a) * size * 1.05, 0, Math.sin(a) * size * 1.05);
    p.rotation.y = -a;
    g.add(p);
  }
  g.add(at(k.ball(size * 0.62, heart, 'paint', 1, 0.7, 1), 0, size * 0.18, 0));
  g.rotation.set(tilt, ry, 0);
  return g;
}

/** Low leafy mound with daisy-like blossoms on short stems (D108: replaces the "balls on a blob" look). */
export function flowerClump(k: Kit, seed: number, tone = PAL.white): THREE.Group {
  const rnd = vrand(seed);
  const g = group('Flowers');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rnd();
    g.add(at(k.ball(0.17, LEAF[i % 4]!, 'leaf', 1.5, 0.55, 0.9), Math.cos(a) * 0.15, 0.08, Math.sin(a) * 0.15, -a));
  }
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.06 + rnd() * 0.2;
    const h = 0.16 + rnd() * 0.12;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    g.add(at(k.cyl(0.012, 0.012, h, '#4F7A47', 'leaf', 5), x, h / 2 + 0.05, z));
    g.add(at(blossom(k, tone, PAL.gold, 0.045, (rnd() - 0.5) * 0.5, rnd() * 6), x, h + 0.06, z));
  }
  return g;
}

/** Tulips: strap leaves and cupped heads on tall stems. */
export function tulipPatch(k: Kit, seed: number, tones: readonly string[] = ['#D9534F', '#F2A541', '#E58FB0']): THREE.Group {
  const rnd = vrand(seed);
  const g = group('Tulips');
  for (let i = 0; i < 6; i++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 0.28;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = 0.32 + rnd() * 0.14;
    const leaf = k.ball(0.06, LEAF[i % 4]!, 'leaf', 0.45, 2.6, 0.9);
    leaf.rotation.set((rnd() - 0.5) * 0.6, rnd() * 3, (rnd() - 0.5) * 0.6);
    g.add(at(leaf, x + 0.04, 0.14, z));
    g.add(at(k.cyl(0.013, 0.015, h, '#4F7A47', 'leaf', 5), x, h / 2, z));
    g.add(at(k.ball(0.065, tones[i % tones.length]!, 'fabric', 0.9, 1.35, 0.9), x, h + 0.04, z));
  }
  return g;
}

/** Lavender: a grassy tuft with slender purple spikes. */
export function lavender(k: Kit, seed: number): THREE.Group {
  const rnd = vrand(seed);
  const g = group('Lavender');
  g.add(at(k.ball(0.2, '#7E9B6E', 'leaf', 1.2, 0.5, 1.2), 0, 0.08, 0));
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 0.18;
    const lean = (rnd() - 0.5) * 0.4;
    const spike = group('Spike');
    spike.add(at(k.cyl(0.008, 0.01, 0.34, '#6E8C5F', 'leaf', 4), 0, 0.17, 0));
    for (let j = 0; j < 4; j++) spike.add(at(k.ball(0.026, j % 2 ? '#8E79C4' : '#A48DD6', 'fabric', 1, 1.5, 1), 0, 0.3 + j * 0.045, 0));
    spike.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r);
    spike.rotation.set(lean, 0, (rnd() - 0.5) * 0.4);
    g.add(spike);
  }
  return g;
}

/** Two or three sunflowers with big leaves, heads turned toward the camera (+z). */
export function sunflowers(k: Kit, seed: number): THREE.Group {
  const rnd = vrand(seed);
  const g = group('Sunflowers');
  const n = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.22 + (rnd() - 0.5) * 0.06;
    const z = (rnd() - 0.5) * 0.15;
    const h = 0.75 + rnd() * 0.3;
    g.add(at(k.cyl(0.018, 0.022, h, '#5C8A45', 'leaf', 6), x, h / 2, z));
    for (const side of [-1, 1]) {
      const leaf = k.ball(0.08, '#6E9A5C', 'leaf', 1.6, 0.35, 1);
      leaf.rotation.z = side * 0.5;
      g.add(at(leaf, x + side * 0.1, h * 0.45 + side * 0.05, z));
    }
    const head = group('Head');
    for (let p = 0; p < 12; p++) {
      const a = (p / 12) * Math.PI * 2;
      const petal = k.ball(0.05, '#F2C230', 'fabric', 1.5, 0.6, 0.3);
      petal.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0);
      petal.rotation.z = a;
      head.add(petal);
    }
    head.add(at(k.ball(0.075, '#6B4425', 'card', 1, 1, 0.45), 0, 0, 0.01));
    head.position.set(x, h + 0.02, z + 0.03);
    head.rotation.x = -0.25;
    g.add(head);
  }
  return g;
}

/** Fern / tall grass tuft: long leaves arching out from the middle. */
export function fern(k: Kit, seed: number, s = 1): THREE.Group {
  const rnd = vrand(seed);
  const g = group('Fern');
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.4;
    const blade = k.ball(0.07 * s, LEAF[i % 4]!, 'leaf', 0.55, 0.25, 3.4);
    blade.position.set(Math.cos(a) * 0.14 * s, 0.13 * s + rnd() * 0.05, Math.sin(a) * 0.14 * s);
    blade.rotation.set(0, -a + Math.PI / 2, 0);
    blade.rotateX(-0.55 - rnd() * 0.3);
    g.add(blade);
  }
  return g;
}

/** A little ring of red-capped mushrooms with white spots. */
export function mushrooms(k: Kit, seed: number): THREE.Group {
  const rnd = vrand(seed);
  const g = group('Mushrooms');
  for (let i = 0; i < 3; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.06 + rnd() * 0.12;
    const s = 0.7 + rnd() * 0.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    g.add(at(k.cyl(0.03 * s, 0.035 * s, 0.1 * s, '#F4E8D2', 'clay', 8), x, 0.05 * s, z));
    g.add(at(k.ball(0.075 * s, '#C9503E', 'paint', 1, 0.6, 1), x, 0.1 * s, z));
    for (let d = 0; d < 3; d++) {
      const b = rnd() * Math.PI * 2;
      g.add(at(k.ball(0.014 * s, PAL.white, 'paint'), x + Math.cos(b) * 0.04 * s, 0.135 * s, z + Math.sin(b) * 0.04 * s));
    }
  }
  return g;
}

export function flowerPot(k: Kit, seed: number, tone = PAL.white): THREE.Group {
  const pot = at(k.cyl(0.26, 0.2, 0.4, '#B5654A', 'clay', 14), 0, 0.2, 0);
  const rim = at(k.cyl(0.29, 0.29, 0.08, '#C2725A', 'clay', 14), 0, 0.4, 0);
  const plants = at(flowerClump(k, seed, tone), 0, 0.36, 0);
  return group('FlowerPot', pot, rim, plants);
}

export function bush(k: Kit, seed: number, s = 1): THREE.Group {
  const rnd = vrand(seed);
  const g = group('Bush');
  const tones = ['#5F8C55', '#6E9A5C', '#7DA466', '#557F4C'];
  for (let i = 0; i < 4; i++) {
    const b = k.ball(0.36 * s, tones[i % 4]!, 'leaf', 1, 0.85, 1);
    g.add(at(b, (rnd() - 0.5) * 0.6 * s, 0.26 * s + rnd() * 0.18 * s, (rnd() - 0.5) * 0.5 * s));
  }
  return g;
}

/** Open wooden loading shed with a striped roof and stacked parcels (ART_001 right). */
export function loadingShed(k: Kit): THREE.Group {
  const g = group('LoadingShed');
  for (const x of [0, 2.4]) for (const z of [-1.4, 1.4]) g.add(at(k.box(0.16, 2.3, 0.16, PAL.wood, 'wood', 0.03), x, 1.15, z));
  g.add(at(k.box(2.6, 0.14, 0.18, PAL.woodDk, 'wood', 0.03), 1.2, 2.3, 1.4));
  g.add(at(k.box(2.6, 0.14, 0.18, PAL.woodDk, 'wood', 0.03), 1.2, 2.3, -1.4));
  for (let i = 0; i < 7; i++) {
    const s = k.box(0.42, 0.06, 3.4, i % 2 ? PAL.cream : PAL.forest, 'paint', 0.02);
    s.rotation.z = -0.32;
    g.add(at(s, 0.1 + i * 0.4, 2.62 - i * 0.13, 0));
  }
  g.add(at(k.box(2.5, 0.16, 2.9, PAL.woodLt, 'wood', 0.03), 1.2, 0.08, 0));
  const stacks: readonly (readonly [number, number, number, number])[] = [
    [0.55, 0.16, -0.8, 0.7], [0.55, 0.16, 0, 0.7], [1.3, 0.16, -0.7, 0.62], [0.55, 0.71, -0.75, 0.6], [1.35, 0.16, 0.25, 0.66], [0.6, 0.71, 0.05, 0.56], [1.3, 0.66, -0.6, 0.52], [0.6, 1.17, -0.55, 0.5], [1.75, 0.16, 0.9, 0.6],
  ];
  stacks.forEach(([x, y, z, s], i) => g.add(at(parcel(k, s, i % 3 ? PAL.kraft : PAL.kraftDk), x, y, z, (i % 3) * 0.12 - 0.1)));
  return g;
}

// ------------------------------------------------------------------ sorting station (ART_002)

/** Station master's work desk with lamp, bell, mug, clipboard and a paw banner. */
export function workDesk(k: Kit, bannerTex: THREE.Texture | null): THREE.Group {
  const g = group('WorkDesk');
  g.add(at(k.box(2.4, 0.14, 1.1, PAL.woodLt, 'wood', 0.04), 0, 1.02, 0));
  g.add(at(k.box(2.3, 0.9, 0.98, PAL.wood, 'wood', 0.04), 0, 0.5, -0.02));
  g.add(at(k.box(1.0, 0.7, 0.02, PAL.woodDk, 'wood', 0.01), -0.55, 0.52, 0.48));
  g.add(at(k.box(0.12, 0.05, 0.04, PAL.gold, 'metal', 0.01), -0.55, 0.62, 0.5));
  if (bannerTex) {
    const banner = at(k.decal(0.7, 0.86, bannerTex), 0.55, 0.52, 0.5);
    g.add(banner);
  }
  // desk lamp (arm leaning toward the papers)
  const lamp = group('DeskLamp', at(k.cyl(0.16, 0.18, 0.06, PAL.forest, 'metal', 16), 0, 0.03, 0), at(k.cyl(0.03, 0.03, 0.6, PAL.forest, 'metal', 8), 0, 0.33, 0));
  const head = group('Head', at(k.cyl(0.06, 0.2, 0.22, PAL.forest, 'metal', 16), 0, 0, 0), at(k.ball(0.08, '#FFE3A3', 'glow'), 0, -0.08, 0));
  head.position.set(0.12, 0.62, 0.05);
  head.rotation.z = -0.7;
  lamp.add(head);
  g.add(at(lamp, 0.85, 1.09, -0.25));
  // bell, mug, papers, clipboard
  g.add(at(k.cyl(0.13, 0.15, 0.03, PAL.cocoa, 'wood', 14), -0.85, 1.105, 0.2));
  g.add(at(k.ball(0.11, PAL.gold, 'metal', 1, 0.85, 1), -0.85, 1.18, 0.2));
  g.add(at(k.cyl(0.09, 0.08, 0.17, PAL.white, 'clay', 14), 0.42, 1.175, 0.25));
  const paper = at(k.box(0.5, 0.01, 0.36, PAL.white, 'card', 0.002), -0.25, 1.1, 0.2);
  paper.rotation.y = 0.18;
  g.add(paper);
  const clip = at(k.box(0.36, 0.02, 0.48, PAL.kraft, 'wood', 0.01), 0.05, 1.1, -0.05);
  clip.rotation.y = -0.3;
  g.add(clip);
  // small parcels on the corner
  g.add(at(parcel(k, 0.42), -0.95, 1.09, -0.28, 0.25));
  return g;
}

/** Wall shelf with parcels and a pot of trailing ivy. */
export function wallShelf(k: Kit, w = 2.2, seed = 3): THREE.Group {
  const rnd = vrand(seed);
  const g = group('WallShelf');
  g.add(at(k.box(w, 0.08, 0.42, PAL.woodLt, 'wood', 0.02), 0, 0, 0));
  for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) g.add(at(k.box(0.06, 0.26, 0.3, PAL.woodDk, 'wood', 0.01), x, -0.16, -0.05));
  let x = -w / 2 + 0.3;
  while (x < w / 2 - 0.3) {
    const s = 0.3 + rnd() * 0.18;
    if (rnd() > 0.72) {
      g.add(at(flowerPot(k, Math.floor(rnd() * 99), '#7DA466'), x, 0.04, 0, 0));
      x += 0.55;
    } else {
      g.add(at(parcel(k, s, rnd() > 0.5 ? PAL.kraft : '#D8B583'), x + s / 2, 0.04, 0, (rnd() - 0.5) * 0.3));
      x += s + 0.06;
    }
  }
  return g;
}

export function pendantLamp(k: Kit, drop = 1.4): THREE.Group {
  const cord = at(k.cyl(0.015, 0.015, drop, '#2D2B2A', 'fabric', 5), 0, -drop / 2, 0);
  const shade = at(k.cyl(0.08, 0.42, 0.3, PAL.forest, 'metal', 18), 0, -drop - 0.1, 0);
  const bulb = at(k.ball(0.12, '#FFE7B0', 'glow'), 0, -drop - 0.24, 0);
  return group('PendantLamp', cord, shade, bulb);
}

/** Window with a cream frame and a bright garden view behind the glass. */
export function windowFrame(k: Kit, w: number, h: number, viewTex: THREE.Texture): THREE.Group {
  const g = group('Window');
  g.add(at(k.decal(w, h, viewTex), 0, 0, 0.01));
  const f = 0.12;
  g.add(at(k.box(w + f * 2, f, 0.14, PAL.cream, 'paint', 0.02), 0, h / 2 + f / 2, 0.04));
  g.add(at(k.box(w + f * 2 + 0.2, f, 0.3, PAL.woodLt, 'wood', 0.02), 0, -h / 2 - f / 2, 0.1));
  g.add(at(k.box(f, h, 0.14, PAL.cream, 'paint', 0.02), -w / 2 - f / 2, 0, 0.04));
  g.add(at(k.box(f, h, 0.14, PAL.cream, 'paint', 0.02), w / 2 + f / 2, 0, 0.04));
  g.add(at(k.box(0.06, h, 0.08, PAL.cream, 'paint', 0.01), 0, 0, 0.05));
  g.add(at(k.box(w, 0.06, 0.08, PAL.cream, 'paint', 0.01), 0, 0, 0.05));
  return g;
}

/** Garden view painted for windows: sky gradient, soft trees, light rays. */
export function gardenViewTexture(seed = 5): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(256, 256);
  const rnd = vrand(seed);
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#CFE8EE');
  sky.addColorStop(0.55, '#F4EBC8');
  sky.addColorStop(1, '#BFD49A');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = ['#9DBF7E', '#86AE6C', '#AFCB8C'][i % 3]!;
    ctx.beginPath();
    ctx.arc(rnd() * 256, 150 + rnd() * 60, 30 + rnd() * 40, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,250,225,0.35)';
  ctx.fillRect(0, 0, 256, 256);
  return toTexture(cv);
}

/** Red postal banner with a paw and wave mark (hangs on the desk / rafters). */
export function bannerTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(256, 320);
  ctx.fillStyle = '#C65D42';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(256, 0);
  ctx.lineTo(256, 270);
  ctx.lineTo(128, 320);
  ctx.lineTo(0, 270);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#E4AD48';
  ctx.lineWidth = 8;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(16, 16, 224, 236);
  ctx.setLineDash([]);
  ctx.fillStyle = '#F6E7C8';
  pawPath(ctx, 104, 150, 62);
  ctx.strokeStyle = '#F6E7C8';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  for (const y of [118, 150, 182]) {
    ctx.beginPath();
    ctx.moveTo(158, y);
    ctx.quadraticCurveTo(178, y - 14, 198, y);
    ctx.quadraticCurveTo(212, y + 10, 226, y - 2);
    ctx.stroke();
  }
  return toTexture(cv);
}

/** Wooden plank wall texture (vertical boards) for the station's back wall. */
export function plankWallTexture(base = '#D9B88A', seed = 11): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(512, 512);
  const rnd = vrand(seed);
  const n = 6;
  const w = 512 / n;
  for (let i = 0; i < n; i++) {
    const c = new THREE.Color(base).offsetHSL(0, (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.05);
    ctx.fillStyle = `#${c.getHexString()}`;
    ctx.fillRect(i * w, 0, w, 512);
    for (let gI = 0; gI < 6; gI++) {
      ctx.strokeStyle = `rgba(110,70,35,${0.05 + rnd() * 0.06})`;
      ctx.lineWidth = 1 + rnd() * 1.5;
      const x = i * w + 6 + rnd() * (w - 12);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= 512; y += 32) ctx.lineTo(x + Math.sin(y * 0.012 + gI) * 2.5, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(80,50,28,0.28)';
    ctx.fillRect(i * w - 1.5, 0, 3, 512);
  }
  return toTexture(cv, { repeat: true });
}
