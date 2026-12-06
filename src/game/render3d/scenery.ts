/** Real-time conveyor, loading platform and chapter particles over a 3D depot. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ChapterTheme } from '../../shared/theme';
import { INK, hash01, makeCanvas, outlineMaterial, paperGrain, toTexture, toon, vrand, wobblyLine } from './handcraft';
import { propsLayout } from './props';
import { LoopPath, BELT_W, BELT_CORNER, BELT_SURFACE, beltHalfExtent, deliveryEntry } from './beltPath';

export const FLOOR_Y = -0.52;


interface Palette {

  shelfBoxes: string[];
  mote: string;

}

const PALETTES: Record<ChapterTheme, Palette> = {
  warehouse: {
    shelfBoxes: ['#CFA772', '#D9B784', '#B98552', '#E3C79A', '#C4935E'],
    mote: '#FFF6DC',
  },
  dock: {
    shelfBoxes: ['#C9553E', '#4A86C5', '#5FA97C', '#E0A93C', '#7E8C99'],
    mote: '#FFFFFF',
  },
  freezer: {
    shelfBoxes: ['#CFEFFF', '#E6F6FF', '#B8DDF0', '#D9C29A', '#CFEFFF'],
    mote: '#FFFFFF',
  },
};

// ------------------------------------------------------------ textures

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

// ------------------------------------------------------------ view

export interface SceneryOptions {
  theme: ChapterTheme;
  width: number;
  height: number;
  aspect: number;
  motes: number;
  beltParcels: number;
  shadows: boolean;
}

const tmp = new THREE.Object3D();
const tmpV = new THREE.Vector3();
const tmpC = new THREE.Color();

export class SceneryView {
  readonly root = new THREE.Group();
  readonly mid = new THREE.Group();
  readonly front = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private readonly beltTex: THREE.Texture[] = [];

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
    this.root.add(this.mid, this.front);
    const W = o.width;
    const H = o.height;
    const wallZ = -(H / 2 + (o.theme === 'dock' ? 5.2 : 3.6));
    this.buildBeltLoop(W, H, p);
    this.buildDock(W, H, o.aspect);
    this.buildChute(W, H, o.aspect);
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

  private buildBeltLoop(W: number, H: number, p: Palette): void {
    const hx = beltHalfExtent(W);
    const hz = beltHalfExtent(H);
    const r = BELT_CORNER;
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

  private buildChute(width: number, height: number, aspect: number): void {
    const { truck } = propsLayout(width, height, aspect);
    const side = aspect >= 1.05;
    const hx = beltHalfExtent(width);
    const hz = beltHalfExtent(height);
    const entry = deliveryEntry(hx, hz, side, side ? truck.z : truck.x - .7);
    const from = new THREE.Vector3();
    this.loop!.at(entry, from);
    from.y = BELT_SURFACE;
    const to = new THREE.Vector3(truck.x - (side ? 1.56 : .70), .56, truck.z - (side ? 0 : .52));
    const delta = to.clone().sub(from);
    const length = delta.length();
    const chute = new THREE.Group();
    chute.position.copy(from).addScaledVector(delta, .5);
    chute.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), delta.normalize());
    const bed = this.track(new RoundedBoxGeometry(.54,.12,length,2,.04));
    const enamel = this.track(new THREE.MeshStandardMaterial({color:'#52836b',roughness:.53}));
    const brass = this.track(new THREE.MeshStandardMaterial({color:'#deb878',roughness:.55}));
    chute.add(new THREE.Mesh(bed,enamel));
    const rail = this.track(new RoundedBoxGeometry(.05,.13,length,2,.023));
    for (const x of [-.249,.249]) {
      const edge = new THREE.Mesh(rail, brass);
      edge.position.set(x,.07,0);
      chute.add(edge);
    }
    this.mid.add(chute);
  }

  /** Loading dock slab under the truck. */
  private buildDock(W: number, H: number, aspect: number): void {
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
    this.front.add(this.motes);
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
    this.front.position.set(this.px * 0.6, this.py * 0.25, 0);
    // belt
    this.beltBoost = Math.max(0, this.beltBoost - dt);
    const speed = rm ? 0 : this.beltSpeed * (1 + (this.beltBoost > 0 ? 2.5 : 0));
    for (const t of this.beltTex) t.offset.x -= (speed * dt) / 0.9;
    if (this.loop && this.riders && this.riderOutline) {
      const L = this.loop.length;
      for (let i = 0; i < this.riderCount; i++) {
        const head = this.loop.at((i / this.riderCount) * L + this.clock * this.beltSpeed, tmpV);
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
