/**
 * Stage scenery behind and around the tray (presentation only, never read by rules).
 *
 * Three parallax layers, all in the same Kraft & Ink language as the board:
 *  - back:  wall + shelves / containers / racks (InstancedMesh), window
 *  - mid:   floor, decorative belt loop around the tray with riding parcels, truck dock,
 *           cat bed, window light patch, floating motes (dust or snow)
 *  - front: hanging lamps and foreground stacks at the screen edges
 * Only back and front move with tilt/pointer parallax; the mid layer (and the board) never
 * moves, so input mapping and DOM anchors stay exact.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ChapterTheme } from '../../shared/theme';
import { INK, PAPER, hash01, inkRoundRect, makeCanvas, outlineMaterial, paperGrain, shade, toTexture, toon, vrand, wobblyLine } from './handcraft';
import { propsLayout } from './props';

export const FLOOR_Y = -0.52;
const BELT_GAP = 0.32; // tray rim -> belt inner edge
const BELT_W = 0.36;
/** Background ink is lighter so the back layer recedes (aerial perspective, print style). */
const FADED_INK = '#7A6555';

interface Palette {
  wall: string;
  wallInk: string;
  floor: string;
  floorInk: string;
  lane: string;
  rack: string;
  shelfBoxes: string[];
  lampShade: string;
  mote: string;
  shaft: string;
}

const PALETTES: Record<ChapterTheme, Palette> = {
  warehouse: {
    wall: '#C99B63',
    wallInk: 'rgba(58,42,34,0.55)',
    floor: '#BCA98C',
    floorInk: 'rgba(58,42,34,0.18)',
    lane: '#F0B83C',
    rack: '#6E5A4C',
    shelfBoxes: ['#CFA772', '#D9B784', '#B98552', '#E3C79A', '#C4935E'],
    lampShade: '#5E8C6A',
    mote: '#FFF6DC',
    shaft: '#FFF1CF',
  },
  dock: {
    wall: '#DCEBEF',
    wallInk: 'rgba(58,42,34,0.45)',
    floor: '#B88D5C',
    floorInk: 'rgba(58,42,34,0.3)',
    lane: '#F0B83C',
    rack: '#4E5560',
    shelfBoxes: ['#C9553E', '#4A86C5', '#5FA97C', '#E0A93C', '#7E8C99'],
    lampShade: '#3E4B5A',
    mote: '#FFFFFF',
    shaft: '#FFF8E6',
  },
  freezer: {
    wall: '#D9E7EF',
    wallInk: 'rgba(40,60,80,0.45)',
    floor: '#AFC0CB',
    floorInk: 'rgba(40,60,80,0.22)',
    lane: '#7FB8D8',
    rack: '#8C9AA6',
    shelfBoxes: ['#CFEFFF', '#E6F6FF', '#B8DDF0', '#D9C29A', '#CFEFFF'],
    lampShade: '#6E7C88',
    mote: '#FFFFFF',
    shaft: '#F4FBFF',
  },
};

// ------------------------------------------------------------ textures

function wallTexture(theme: ChapterTheme, p: Palette): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const [cv, ctx] = makeCanvas(W, H);
  const rnd = vrand(theme.length * 101);
  if (theme === 'dock') {
    // sky / far shore / sea, flat printed bands with inked waves
    paperGrain(ctx, W, H, p.wall, 401, 1.1);
    ctx.fillStyle = '#9DB7A2';
    ctx.beginPath();
    ctx.moveTo(0, 250);
    for (let x = 0; x <= W; x += 32) ctx.lineTo(x, 236 - Math.sin(x * 0.02) * 14 - rnd() * 6);
    ctx.lineTo(W, 270);
    ctx.lineTo(0, 270);
    ctx.fill();
    ctx.fillStyle = '#6FA3B8';
    ctx.fillRect(0, 262, W, H - 262);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    for (let y = 290; y < H; y += 26) {
      for (let x = (y % 52) - 20; x < W; x += 90) {
        wobblyLine(ctx, [[x, y], [x + 18, y - 6], [x + 36, y]], rnd, 1);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    wobblyLine(ctx, [[0, 263], [W, 263]], rnd, 1.5);
    ctx.stroke();
    return toTexture(cv, { repeat: true });
  }
  paperGrain(ctx, W, H, p.wall, 400 + theme.length, 1.2);
  ctx.lineCap = 'round';
  if (theme === 'warehouse') {
    // vertical planks with inked seams and a few nail heads
    for (let x = 0; x <= W; x += 64) {
      ctx.strokeStyle = p.wallInk;
      ctx.lineWidth = 3;
      wobblyLine(ctx, [[x + rnd() * 2, 0], [x + rnd() * 2, H]], rnd, 1.6);
      ctx.stroke();
      ctx.fillStyle = shade(p.wall, 0.12);
      ctx.fillRect(x + 6, 0, 3, H);
      for (const y of [60, 300]) {
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(x + 32 + rnd() * 4, y + rnd() * 6, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // grain streaks
    ctx.strokeStyle = 'rgba(90,55,25,0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      wobblyLine(ctx, [[x, y], [x + rnd() * 4, y + 30 + rnd() * 50]], rnd, 1);
      ctx.stroke();
    }
  } else {
    // freezer: insulated panels with seams + rivets + frost bloom at the bottom
    for (let x = 0; x <= W; x += 128) {
      ctx.strokeStyle = p.wallInk;
      ctx.lineWidth = 4;
      wobblyLine(ctx, [[x, 0], [x, H]], rnd, 1.2);
      ctx.stroke();
      for (let y = 20; y < H; y += 64) {
        ctx.fillStyle = 'rgba(40,60,80,0.5)';
        ctx.beginPath();
        ctx.arc(x + 10, y, 3, 0, Math.PI * 2);
        ctx.arc(x + 118, y + 32, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      const x = rnd() * W;
      const y = H - rnd() * 90;
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x + 5, y);
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x, y + 5);
      ctx.stroke();
    }
  }
  return toTexture(cv, { repeat: true });
}

function floorTexture(theme: ChapterTheme, p: Palette): THREE.CanvasTexture {
  const S = 512;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(theme.length * 37);
  paperGrain(ctx, S, S, p.floor, 500 + theme.length, 1.3);
  ctx.lineCap = 'round';
  if (theme === 'dock') {
    for (let y = 0; y < S; y += 64) {
      ctx.strokeStyle = p.floorInk;
      ctx.lineWidth = 3;
      wobblyLine(ctx, [[0, y], [S, y]], rnd, 1.5);
      ctx.stroke();
      const off = (y / 64) % 2 ? 0 : 128;
      for (let x = off; x < S; x += 256) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 64);
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.fillRect(x + 10, y + 14, 3, 3);
        ctx.fillRect(x + 10, y + 46, 3, 3);
      }
    }
  } else if (theme === 'freezer') {
    // tread plate
    ctx.strokeStyle = p.floorInk;
    ctx.lineWidth = 4;
    for (let y = 16; y < S; y += 32)
      for (let x = (y / 32) % 2 ? 0 : 16; x < S; x += 32) {
        const a = (y / 32) % 2 ? 0.7 : -0.7;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(a) * 7, y - Math.sin(a) * 7);
        ctx.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7);
        ctx.stroke();
      }
  } else {
    // concrete slabs with saw-cut joints and scuffs
    ctx.strokeStyle = p.floorInk;
    ctx.lineWidth = 2.5;
    for (const k of [0, S / 2]) {
      wobblyLine(ctx, [[k, 0], [k, S]], rnd, 1.5);
      ctx.stroke();
      wobblyLine(ctx, [[0, k], [S, k]], rnd, 1.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(58,42,34,0.12)';
    for (let i = 0; i < 30; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      wobblyLine(ctx, [[x, y], [x + 20 + rnd() * 40, y + (rnd() - 0.5) * 10]], rnd, 2);
      ctx.stroke();
    }
  }
  return toTexture(cv, { repeat: true });
}

function windowTexture(theme: ChapterTheme): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(256, 192);
  const rnd = vrand(77 + theme.length);
  ctx.fillStyle = theme === 'freezer' ? '#EEF8FF' : '#FFF4D6';
  ctx.fillRect(8, 8, 240, 176);
  // hard-edged sun streaks (flat, not glowing)
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(40, 184);
  ctx.lineTo(110, 8);
  ctx.lineTo(140, 8);
  ctx.lineTo(70, 184);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  for (const x of [88, 168]) {
    wobblyLine(ctx, [[x, 8], [x, 184]], rnd, 1.5);
    ctx.stroke();
  }
  wobblyLine(ctx, [[8, 96], [248, 96]], rnd, 1.5);
  ctx.stroke();
  inkRoundRect(ctx, 6, 6, 244, 180, 6, rnd, 9);
  return toTexture(cv);
}

function hazardTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(256, 32);
  ctx.fillStyle = '#F0B83C';
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = INK;
  for (let x = -32; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 16, 32);
    ctx.fill();
  }
  return toTexture(cv, { repeat: true });
}

function loopBeltTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(128, 64);
  const rnd = vrand(9);
  ctx.fillStyle = '#77727A';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = 'rgba(20,16,24,0.45)';
  ctx.lineWidth = 4;
  for (let x = 8; x < 128; x += 16) {
    wobblyLine(ctx, [[x, 6], [x, 58]], rnd, 1);
    ctx.stroke();
  }
  ctx.fillStyle = '#E9DFC8';
  for (let x = 0; x < 128; x += 64) ctx.fillRect(x + 28, 28, 10, 8);
  return toTexture(cv, { repeat: true });
}

function tapeBoxTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(128);
  const rnd = vrand(5);
  paperGrain(ctx, 128, 128, '#ffffff', 61, 1.4);
  ctx.fillStyle = 'rgba(210,180,130,0.85)';
  ctx.fillRect(52, 0, 24, 128);
  ctx.strokeStyle = 'rgba(58,42,34,0.35)';
  ctx.lineWidth = 2;
  wobblyLine(ctx, [[52, 0], [52, 128]], rnd, 1);
  ctx.stroke();
  wobblyLine(ctx, [[76, 0], [76, 128]], rnd, 1);
  ctx.stroke();
  return toTexture(cv);
}

function containerTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(256, 128);
  const rnd = vrand(14);
  paperGrain(ctx, 256, 128, '#ffffff', 62, 1.2);
  ctx.strokeStyle = 'rgba(40,30,30,0.35)';
  ctx.lineWidth = 4;
  for (let x = 8; x < 256; x += 14) {
    wobblyLine(ctx, [[x, 6], [x, 122]], rnd, 1);
    ctx.stroke();
  }
  return toTexture(cv);
}

// ------------------------------------------------------------ belt loop path

/** Rounded-rectangle loop around the tray, walked clockwise (as seen from above). */
class LoopPath {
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

// ------------------------------------------------------------ view

export interface SceneryOptions {
  theme: ChapterTheme;
  width: number;
  height: number;
  aspect: number;
  motes: number;
  beltParcels: number;
  shelfDetail: number;
  shadows: boolean;
}

const tmp = new THREE.Object3D();
const tmpV = new THREE.Vector3();
const tmpC = new THREE.Color();

export class SceneryView {
  readonly root = new THREE.Group();
  readonly back = new THREE.Group();
  readonly mid = new THREE.Group();
  readonly front = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private readonly beltTex: THREE.Texture[] = [];
  private readonly lamps: THREE.Group[] = [];
  private loop: LoopPath | null = null;
  private riders: THREE.InstancedMesh | null = null;
  private riderOutline: THREE.InstancedMesh | null = null;
  private riderCount = 0;
  private motes: THREE.InstancedMesh | null = null;
  private readonly moteSeed: Float32Array;
  private clock = 0;
  private reduced = false;
  private px = 0;
  private py = 0;
  private beltSpeed = 0.45;
  private beltBoost = 0;
  private readonly snow: boolean;
  private readonly moteBox: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };

  constructor(private readonly o: SceneryOptions) {
    const p = PALETTES[o.theme];
    this.snow = o.theme === 'freezer';
    this.root.add(this.back, this.mid, this.front);
    const W = o.width;
    const H = o.height;
    const wallZ = -(H / 2 + (o.theme === 'dock' ? 5.2 : 3.6));
    this.buildFloor(p);
    this.buildWall(p, wallZ);
    if (o.theme === 'dock') this.buildContainers(p, wallZ);
    else this.buildShelves(p, wallZ);
    if (o.theme !== 'dock') this.buildWindow(wallZ);
    this.buildBeltLoop(W, H, p);
    this.buildDockAndBed(W, H, o.aspect);
    this.buildLamps(W, H, p, wallZ);
    this.buildForeground(W, H, p);
    this.moteBox = this.snow
      ? { x0: -12, x1: 12, y0: -0.4, y1: 9, z0: wallZ + 0.5, z1: H / 2 + 6 }
      : { x0: -4.5, x1: 1.5, y0: 0.2, y1: 6.5, z0: wallZ + 0.4, z1: wallZ + 4.5 };
    this.moteSeed = new Float32Array(Math.max(1, o.motes) * 4);
    this.buildMotes(p, o.motes);
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private buildFloor(p: Palette): void {
    const tex = this.track(floorTexture(this.o.theme, p));
    tex.repeat.set(20, 20);
    const geo = this.track(new THREE.PlaneGeometry(80, 80));
    geo.rotateX(-Math.PI / 2);
    const mat = this.track(toon('#ffffff', { map: tex }));
    const floor = new THREE.Mesh(geo, mat);
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = this.o.shadows;
    this.mid.add(floor);
  }

  private buildWall(p: Palette, z: number): void {
    const tex = this.track(wallTexture(this.o.theme, p));
    const dock = this.o.theme === 'dock';
    tex.repeat.set(dock ? 4 : 14, dock ? 1 : 3);
    const geo = this.track(new THREE.PlaneGeometry(64, dock ? 16 : 13));
    const mat = this.track(new THREE.MeshBasicMaterial({ map: tex }));
    const wall = new THREE.Mesh(geo, mat);
    wall.position.set(0, FLOOR_Y + (dock ? 8 : 6.5) - (dock ? 3.2 : 0), z);
    this.back.add(wall);
    if (!dock) {
      // skirting board: an inked strip where wall meets floor
      const sk = this.track(new THREE.BoxGeometry(64, 0.34, 0.12));
      const skm = this.track(toon(shade(p.wall, -0.35)));
      const s = new THREE.Mesh(sk, skm);
      s.position.set(0, FLOOR_Y + 0.17, z + 0.06);
      this.back.add(s);
    } else {
      // pier edge: a timber beam between deck and water
      const beam = this.track(new THREE.BoxGeometry(64, 0.5, 0.5));
      const bm = this.track(toon('#7A5634'));
      const b = new THREE.Mesh(beam, bm);
      b.position.set(0, FLOOR_Y - 0.1, z + 0.25);
      this.back.add(b);
    }
  }

  /** Back-wall racking with kraft boxes (warehouse) or ice blocks (freezer): two InstancedMeshes. */
  private buildShelves(p: Palette, wallZ: number): void {
    const bays = Math.round(9 * this.o.shelfDetail) | 0;
    const bayW = 2.6;
    const levels = [0.0, 1.25, 2.5, 3.75];
    const rackMat = this.track(toon(shade(p.rack, 0.25)));
    const ol = this.track(outlineMaterial(0.014, FADED_INK));
    const upGeo = this.track(new THREE.BoxGeometry(0.12, 4.6, 0.12));
    const boardGeo = this.track(new THREE.BoxGeometry(bayW, 0.08, 0.9));
    const nUp = (bays + 1) * 2;
    const ups = new THREE.InstancedMesh(upGeo, rackMat, nUp);
    const upsO = new THREE.InstancedMesh(upGeo, ol, nUp);
    const boards = new THREE.InstancedMesh(boardGeo, rackMat, bays * levels.length);
    const z = wallZ + 0.6;
    let k = 0;
    for (let b = 0; b <= bays; b++) {
      const x = (b - bays / 2) * bayW;
      for (const dz of [-0.4, 0.4]) {
        tmp.position.set(x, FLOOR_Y + 2.3, z + dz);
        tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(1);
        tmp.updateMatrix();
        ups.setMatrixAt(k, tmp.matrix);
        upsO.setMatrixAt(k++, tmp.matrix);
      }
    }
    k = 0;
    for (let b = 0; b < bays; b++)
      for (const y of levels) {
        tmp.position.set((b + 0.5 - bays / 2) * bayW, FLOOR_Y + y + 0.25, z);
        tmp.updateMatrix();
        boards.setMatrixAt(k++, tmp.matrix);
      }
    // stock on the shelves
    const boxTex = this.o.theme === 'freezer' ? null : this.track(tapeBoxTexture());
    // far background: plain boxes (12 triangles each), the ink hull still reads as hand-drawn
    const stockGeo = this.track(new THREE.BoxGeometry(0.62, 0.5, 0.6));
    const stockMat = this.track(toon('#ffffff', boxTex ? { map: boxTex } : {}));
    const rnd = vrand(this.o.theme.length * 13);
    const slots: THREE.Matrix4[] = [];
    const colors: string[] = [];
    for (let b = 0; b < bays; b++)
      for (const y of levels) {
        const x0 = (b - bays / 2) * bayW + 0.25;
        let x = x0;
        while (x < x0 + bayW - 0.75) {
          if (rnd() < 0.2) {
            x += 0.5;
            continue;
          }
          const s = 0.75 + rnd() * 0.45;
          tmp.position.set(x + 0.35 * s, FLOOR_Y + y + 0.29 + 0.25 * s, z + (rnd() - 0.5) * 0.15);
          tmp.rotation.set(0, (rnd() - 0.5) * 0.25, 0);
          tmp.scale.set(s, s * (0.8 + rnd() * 0.5), s);
          tmp.updateMatrix();
          slots.push(tmp.matrix.clone());
          colors.push(shade(p.shelfBoxes[Math.floor(rnd() * p.shelfBoxes.length)]!, 0.22));
          x += 0.7 * s + 0.06;
          // stacked second box sometimes
          if (rnd() < 0.3 && y < 3.7) {
            tmp.position.y += 0.5 * s;
            tmp.scale.multiplyScalar(0.8);
            tmp.rotation.y += 0.2;
            tmp.updateMatrix();
            slots.push(tmp.matrix.clone());
            colors.push(shade(p.shelfBoxes[Math.floor(rnd() * p.shelfBoxes.length)]!, 0.22));
          }
        }
      }
    const stock = new THREE.InstancedMesh(stockGeo, stockMat, slots.length);
    const stockO = new THREE.InstancedMesh(stockGeo, ol, slots.length);
    slots.forEach((m, i) => {
      stock.setMatrixAt(i, m);
      stockO.setMatrixAt(i, m);
      stock.setColorAt(i, tmpC.set(colors[i]!));
    });
    for (const m of [ups, upsO, boards, stock, stockO]) {
      m.frustumCulled = false;
      this.back.add(m);
      this.disposables.push(m);
    }
  }

  /** Dock: stacked shipping containers and a gantry crane silhouette. */
  private buildContainers(p: Palette, wallZ: number): void {
    const tex = this.track(containerTexture());
    const geo = this.track(new THREE.BoxGeometry(2.4, 1.05, 1.0));
    const mat = this.track(toon('#ffffff', { map: tex }));
    const ol = this.track(outlineMaterial(0.018, FADED_INK));
    const rnd = vrand(808);
    const ms: THREE.Matrix4[] = [];
    const cs: string[] = [];
    const n = Math.round(10 * this.o.shelfDetail);
    for (let i = 0; i < n; i++) {
      const x = (i - n / 2) * 2.55 + (rnd() - 0.5) * 0.3;
      const h = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < h; k++) {
        tmp.position.set(x, FLOOR_Y + 0.53 + k * 1.06, wallZ + 1.1 + (rnd() - 0.5) * 0.2);
        tmp.rotation.set(0, (rnd() - 0.5) * 0.04, 0);
        tmp.scale.setScalar(1);
        tmp.updateMatrix();
        ms.push(tmp.matrix.clone());
        cs.push(shade(p.shelfBoxes[Math.floor(rnd() * p.shelfBoxes.length)]!, 0.2));
      }
    }
    const box = new THREE.InstancedMesh(geo, mat, ms.length);
    const boxO = new THREE.InstancedMesh(geo, ol, ms.length);
    ms.forEach((m, i) => {
      box.setMatrixAt(i, m);
      boxO.setMatrixAt(i, m);
      box.setColorAt(i, tmpC.set(cs[i]!));
    });
    // crane: two legs + beam
    const crane = new THREE.Group();
    const cm = this.track(toon('#E0A93C'));
    const leg = this.track(new THREE.BoxGeometry(0.28, 6.5, 0.28));
    const beam = this.track(new THREE.BoxGeometry(6.4, 0.34, 0.34));
    for (const x of [-2.9, 2.9]) {
      const l = new THREE.Mesh(leg, cm);
      l.add(new THREE.Mesh(leg, ol));
      l.position.set(x, FLOOR_Y + 3.25, 0);
      crane.add(l);
    }
    const bm = new THREE.Mesh(beam, cm);
    bm.add(new THREE.Mesh(beam, ol));
    bm.position.set(0, FLOOR_Y + 6.4, 0);
    crane.add(bm);
    crane.position.set(-5.5, 0, wallZ + 2.4);
    for (const m of [box, boxO]) {
      m.frustumCulled = false;
      this.back.add(m);
      this.disposables.push(m);
    }
    this.back.add(crane);
  }

  private buildWindow(wallZ: number): void {
    const tex = this.track(windowTexture(this.o.theme));
    const geo = this.track(new THREE.PlaneGeometry(3.2, 2.4));
    const mat = this.track(new THREE.MeshBasicMaterial({ map: tex }));
    const win = new THREE.Mesh(geo, mat);
    win.position.set(-2.2, FLOOR_Y + 5.6, wallZ + 0.02);
    this.back.add(win);
    // the light patch the window throws on the floor: flat, hard-edged, translucent paper colour
    const shaft = new THREE.Shape();
    shaft.moveTo(-1.6, 0);
    shaft.lineTo(1.6, 0);
    shaft.lineTo(2.6, 4.2);
    shaft.lineTo(-0.8, 4.2);
    shaft.closePath();
    const sg = this.track(new THREE.ShapeGeometry(shaft));
    sg.rotateX(Math.PI / 2);
    const sm = this.track(new THREE.MeshBasicMaterial({ color: PALETTES[this.o.theme].shaft, transparent: true, opacity: 0.32, depthWrite: false }));
    const s = new THREE.Mesh(sg, sm);
    s.position.set(-2.4, FLOOR_Y + 0.005, wallZ + 0.4);
    this.mid.add(s);
  }

  /** Decorative belt loop around the tray + painted safety lane, with parcels riding it. */
  private buildBeltLoop(W: number, H: number, p: Palette): void {
    const hx = W / 2 + 0.5 + BELT_GAP + BELT_W / 2;
    const hz = H / 2 + 0.5 + BELT_GAP + BELT_W / 2;
    const r = 0.55;
    const y = FLOOR_Y + 0.16;
    const g = new THREE.Group();
    const frameMat = this.track(toon('#A9A3A0'));
    const ol = this.track(outlineMaterial(0.018));
    const tex = loopBeltTexture();
    const straight = (len: number, x: number, z: number, rotY: number) => {
      const t = this.track(tex.clone());
      t.repeat.set(len / 0.9, 1);
      t.needsUpdate = true;
      this.beltTex.push(t);
      const geo = this.track(new THREE.PlaneGeometry(len, BELT_W));
      geo.rotateX(-Math.PI / 2);
      const mat = this.track(new THREE.MeshBasicMaterial({ map: t }));
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y + 0.13, z);
      m.rotation.y = rotY;
      const bed = this.track(new THREE.BoxGeometry(len, 0.26, BELT_W + 0.12));
      const b = new THREE.Mesh(bed, frameMat);
      b.add(new THREE.Mesh(bed, ol));
      b.position.set(x, y, z);
      b.rotation.y = rotY;
      g.add(b, m);
    };
    tex.dispose();
    const lx = 2 * (hx - r);
    const lz = 2 * (hz - r);
    // texture u runs along +x of each plane; rotations make the loop clockwise from above
    straight(lx, 0, -hz, 0);
    straight(lz, hx, 0, -Math.PI / 2);
    straight(lx, 0, hz, Math.PI);
    straight(lz, -hx, 0, Math.PI / 2);
    // corner turntables
    const discGeo = this.track(new THREE.CylinderGeometry(r + BELT_W / 2, r + BELT_W / 2, 0.26, 20, 1, false, 0, Math.PI / 2));
    const discMat = this.track(toon('#77727A'));
    for (const [cx, cz, a] of [
      [hx - r, -hz + r, Math.PI / 2],
      [hx - r, hz - r, 0],
      [-hx + r, hz - r, -Math.PI / 2],
      [-hx + r, -hz + r, Math.PI],
    ] as const) {
      const d = new THREE.Mesh(discGeo, discMat);
      d.add(new THREE.Mesh(discGeo, ol));
      d.position.set(cx, y, cz);
      d.rotation.y = a;
      g.add(d);
    }
    this.mid.add(g);
    // painted safety lane outside the belt (dashed, flat)
    const laneGeo = this.track(new THREE.PlaneGeometry(0.5, 0.09));
    laneGeo.rotateX(-Math.PI / 2);
    const laneMat = this.track(new THREE.MeshBasicMaterial({ color: p.lane }));
    const lane = new LoopPath(hx + 0.55, hz + 0.55, r + 0.55);
    const dashes = Math.floor(lane.length / 0.9);
    const lm = new THREE.InstancedMesh(laneGeo, laneMat, dashes);
    for (let i = 0; i < dashes; i++) {
      const head = lane.at(i * 0.9, tmpV);
      tmp.position.set(tmpV.x, FLOOR_Y + 0.004, tmpV.z);
      tmp.rotation.set(0, head - Math.PI / 2, 0);
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      lm.setMatrixAt(i, tmp.matrix);
    }
    lm.frustumCulled = false;
    this.mid.add(lm);
    this.disposables.push(lm);
    // riders
    this.loop = new LoopPath(hx, hz, r);
    const n = this.o.beltParcels;
    if (n > 0) {
      const rg = this.track(new RoundedBoxGeometry(0.34, 0.24, 0.3, 2, 0.04));
      const rt = this.track(tapeBoxTexture());
      const rm = this.track(toon('#ffffff', { map: rt }));
      this.riders = new THREE.InstancedMesh(rg, rm, n);
      this.riderOutline = new THREE.InstancedMesh(rg, ol, n);
      for (let i = 0; i < n; i++) this.riders.setColorAt(i, tmpC.set(p.shelfBoxes[i % p.shelfBoxes.length]!));
      this.riderCount = n;
      for (const m of [this.riders, this.riderOutline]) {
        m.frustumCulled = false;
        this.mid.add(m);
        this.disposables.push(m);
      }
    }
  }

  /** Loading dock slab under the truck and a basket bed under the cat. */
  private buildDockAndBed(W: number, H: number, aspect: number): void {
    const l = propsLayout(W, H, aspect);
    const portrait = aspect < 1.05;
    const ol = this.track(outlineMaterial(0.025));
    const slabGeo = this.track(new THREE.BoxGeometry(portrait ? 4.0 : 3.9, -FLOOR_Y, portrait ? 1.7 : 1.7));
    const slabMat = this.track(toon(this.o.theme === 'freezer' ? '#C9D6DE' : '#CBBFAE'));
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.add(new THREE.Mesh(slabGeo, ol));
    slab.position.set(l.truck.x - 0.1, FLOOR_Y / 2, l.truck.z);
    slab.receiveShadow = this.o.shadows;
    this.mid.add(slab);
    // hazard edge on the side that faces the camera + rubber bumpers
    const hz = this.track(hazardTexture());
    hz.repeat.set(6, 1);
    const edgeGeo = this.track(new THREE.PlaneGeometry(portrait ? 4.0 : 3.9, 0.18));
    const edgeMat = this.track(new THREE.MeshBasicMaterial({ map: hz, polygonOffset: true, polygonOffsetFactor: -2 }));
    const edge = new THREE.Mesh(edgeGeo, edgeMat);
    edge.position.set(l.truck.x - 0.1, -0.11, l.truck.z + 0.851);
    this.mid.add(edge);
    const bGeo = this.track(new RoundedBoxGeometry(0.34, 0.3, 0.16, 2, 0.04));
    const bMat = this.track(toon('#3B3340'));
    for (const dx of [-1.4, 1.2]) {
      const b = new THREE.Mesh(bGeo, bMat);
      b.add(new THREE.Mesh(bGeo, ol));
      b.position.set(l.truck.x + dx, -0.22, l.truck.z + 0.9);
      this.mid.add(b);
    }
    // cat basket (torus rim + cushion) where the cat sits
    const rimGeo = this.track(new THREE.TorusGeometry(0.36, 0.07, 8, 22));
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = this.track(toon('#B98552'));
    const cushGeo = this.track(new THREE.CylinderGeometry(0.36, 0.33, 0.1, 22));
    const cushMat = this.track(toon(this.o.theme === 'freezer' ? '#9CC7DE' : '#E2654B'));
    const bed = new THREE.Group();
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.add(new THREE.Mesh(rimGeo, ol));
    rim.position.y = 0.09;
    const cush = new THREE.Mesh(cushGeo, cushMat);
    cush.add(new THREE.Mesh(cushGeo, ol));
    cush.position.y = 0.05;
    bed.add(cush, rim);
    bed.position.set(l.cat.x, l.cat.y - 0.06, l.cat.z + 0.02);
    bed.scale.set(1.25, 1, 1.05);
    this.mid.add(bed);
  }

  private buildLamps(W: number, H: number, p: Palette, wallZ: number): void {
    const ol = this.track(outlineMaterial(0.02));
    const shade_ = this.track(toon(p.lampShade));
    const bulb = this.track(new THREE.MeshBasicMaterial({ color: '#FFF4D2' }));
    const cord = this.track(new THREE.MeshBasicMaterial({ color: INK }));
    const shadeGeo = this.track(new THREE.CylinderGeometry(0.14, 0.62, 0.5, 18, 1, true));
    const capGeo = this.track(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12));
    const bulbGeo = this.track(new THREE.SphereGeometry(0.16, 12, 8));
    const cordGeo = this.track(new THREE.CylinderGeometry(0.015, 0.015, 6, 4));
    // hung just above the far rim, between the HUD and the tray (front layer)
    const z = -(H / 2 + 1.7);
    void wallZ;
    for (const x of [-(W / 2) + 0.6, W / 2 - 1.9]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, FLOOR_Y + 3.6 + 6, z);
      const c = new THREE.Mesh(cordGeo, cord);
      c.position.y = -3;
      const lamp = new THREE.Group();
      lamp.position.y = -6;
      const s = new THREE.Mesh(shadeGeo, shade_);
      s.add(new THREE.Mesh(shadeGeo, ol));
      const cap = new THREE.Mesh(capGeo, shade_);
      cap.position.y = 0.28;
      const b = new THREE.Mesh(bulbGeo, bulb);
      b.position.y = -0.18;
      lamp.add(s, cap, b);
      pivot.add(c, lamp);
      pivot.userData.phase = x;
      this.lamps.push(pivot);
      this.front.add(pivot);
    }
  }

  /** Edge-of-screen props in front of the tray: box stacks (warehouse), bollards (dock), ice (freezer). */
  private buildForeground(W: number, H: number, p: Palette): void {
    const ol = this.track(outlineMaterial(0.025));
    const xs = [-(W / 2 + 2.7), W / 2 + 2.8];
    const z = H / 2 + 0.9;
    if (this.o.theme === 'dock') {
      const bg = this.track(new THREE.CylinderGeometry(0.28, 0.34, 0.7, 14));
      const tg = this.track(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 14));
      const bm = this.track(toon('#3B3340'));
      const ring = this.track(new THREE.TorusGeometry(0.42, 0.11, 8, 20));
      const rm = this.track(toon('#E2654B'));
      xs.forEach((x, i) => {
        const b = new THREE.Mesh(bg, bm);
        b.add(new THREE.Mesh(bg, ol));
        b.position.set(x, FLOOR_Y + 0.35, z);
        const t = new THREE.Mesh(tg, bm);
        t.add(new THREE.Mesh(tg, ol));
        t.position.set(x, FLOOR_Y + 0.74, z);
        this.front.add(b, t);
        if (i === 0) {
          const r = new THREE.Mesh(ring, rm);
          r.add(new THREE.Mesh(ring, ol));
          r.rotation.x = -Math.PI / 2;
          r.position.set(x + 1.0, FLOOR_Y + 0.12, z + 0.6);
          this.front.add(r);
        }
      });
      return;
    }
    const geo = this.track(new RoundedBoxGeometry(1, 0.8, 1, 2, 0.06));
    const tex = this.track(tapeBoxTexture());
    const ice = this.o.theme === 'freezer';
    const mat = this.track(toon(ice ? '#D8F1FF' : '#ffffff', ice ? {} : { map: tex }));
    const palGeo = this.track(new THREE.BoxGeometry(1.5, 0.16, 1.3));
    const palMat = this.track(toon('#B98552'));
    const rnd = vrand(31);
    xs.forEach((x) => {
      const pal = new THREE.Mesh(palGeo, palMat);
      pal.add(new THREE.Mesh(palGeo, ol));
      pal.position.set(x, FLOOR_Y + 0.08, z);
      this.front.add(pal);
      for (let k = 0; k < 3; k++) {
        const m = new THREE.Mesh(geo, mat);
        m.add(new THREE.Mesh(geo, ol));
        const s = k === 2 ? 0.7 : 1;
        m.scale.setScalar(s);
        m.position.set(x + (k === 1 ? 0.15 : (rnd() - 0.5) * 0.3) - (k === 2 ? 0.2 : 0), FLOOR_Y + 0.56 + k * 0.78 - (k === 2 ? 0.12 : 0), z + (rnd() - 0.5) * 0.2);
        m.rotation.y = (rnd() - 0.5) * 0.4;
        if (!ice) (m.material as THREE.MeshToonMaterial).color.set('#ffffff');
        this.front.add(m);
      }
    });
    void p;
  }

  private buildMotes(p: Palette, n: number): void {
    if (n <= 0) return;
    const geo = this.track(new THREE.OctahedronGeometry(this.snow ? 0.05 : 0.03, 0));
    const mat = this.track(new THREE.MeshBasicMaterial({ color: p.mote, transparent: true, opacity: this.snow ? 0.95 : 0.8, depthWrite: false }));
    this.motes = new THREE.InstancedMesh(geo, mat, n);
    this.motes.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      this.moteSeed[i * 4] = hash01(i * 3 + 1);
      this.moteSeed[i * 4 + 1] = hash01(i * 7 + 2);
      this.moteSeed[i * 4 + 2] = hash01(i * 11 + 3);
      this.moteSeed[i * 4 + 3] = hash01(i * 13 + 4);
    }
    this.mid.add(this.motes);
    this.disposables.push(this.motes);
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
  }

  /** A truck/delivery moment speeds the belt for a beat. */
  boostBelt(seconds = 0.8): void {
    this.beltBoost = Math.max(this.beltBoost, seconds);
  }

  update(dt: number, tiltX: number, tiltY: number): void {
    const rm = this.reduced;
    this.clock += rm ? 0 : dt;
    // parallax: background drifts against the tilt, foreground with it (board layer is fixed)
    const k = Math.min(1, dt * 4);
    this.px += ((rm ? 0 : tiltX) - this.px) * k;
    this.py += ((rm ? 0 : tiltY) - this.py) * k;
    this.back.position.set(-this.px * 0.45, -this.py * 0.2, 0);
    this.front.position.set(this.px * 0.6, this.py * 0.25, 0);
    // belt
    this.beltBoost = Math.max(0, this.beltBoost - dt);
    const speed = rm ? 0 : this.beltSpeed * (1 + (this.beltBoost > 0 ? 2.5 : 0));
    for (const t of this.beltTex) t.offset.x -= (speed * dt) / 0.9;
    if (this.loop && this.riders && this.riderOutline) {
      const L = this.loop.length;
      for (let i = 0; i < this.riderCount; i++) {
        const head = this.loop.at((i / this.riderCount) * L + this.clock * this.beltSpeed + (this.beltBoost > 0 ? 0 : 0), tmpV);
        tmp.position.set(tmpV.x, FLOOR_Y + 0.42 + 0.12, tmpV.z);
        tmp.rotation.set(0, head + hash01(i) * 0.3, 0);
        tmp.scale.setScalar(0.85 + hash01(i + 5) * 0.4);
        tmp.updateMatrix();
        this.riders.setMatrixAt(i, tmp.matrix);
        this.riderOutline.setMatrixAt(i, tmp.matrix);
      }
      this.riders.instanceMatrix.needsUpdate = true;
      this.riderOutline.instanceMatrix.needsUpdate = true;
    }
    // lamps sway gently
    for (const l of this.lamps) l.rotation.z = rm ? 0 : Math.sin(this.clock * 0.7 + (l.userData.phase as number)) * 0.025;
    // motes: dust drifts in the window light, snow falls everywhere
    if (this.motes) {
      const b = this.moteBox;
      const n = this.motes.count;
      for (let i = 0; i < n; i++) {
        const s0 = this.moteSeed[i * 4]!;
        const s1 = this.moteSeed[i * 4 + 1]!;
        const s2 = this.moteSeed[i * 4 + 2]!;
        const s3 = this.moteSeed[i * 4 + 3]!;
        let y: number;
        if (this.snow) y = b.y1 - (((s1 * (b.y1 - b.y0) + this.clock * (0.35 + s3 * 0.4)) % (b.y1 - b.y0)) + (b.y1 - b.y0)) % (b.y1 - b.y0);
        else y = b.y0 + s1 * (b.y1 - b.y0) + Math.sin(this.clock * (0.2 + s3 * 0.3) + s0 * 6) * 0.4;
        const x = b.x0 + s0 * (b.x1 - b.x0) + Math.sin(this.clock * (0.3 + s2 * 0.4) + s1 * 9) * (this.snow ? 0.3 : 0.25);
        const z = b.z0 + s2 * (b.z1 - b.z0);
        tmp.position.set(x, y, z);
        tmp.rotation.set(this.clock * s3, this.clock * s0, 0);
        tmp.scale.setScalar(0.6 + s3 * 0.8);
        tmp.updateMatrix();
        this.motes.setMatrixAt(i, tmp.matrix);
      }
      this.motes.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}

void PAPER;
