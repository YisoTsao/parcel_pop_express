/**
 * Clear juice (DECISIONS D106, A1–A6/A8). Visual only: driven by the engine's timeline steps
 * through BoardView, never reads or changes rules. Every effect uses fixed pools and the board
 * Tweener, so a combo hit-stop freezes them together with the board.
 *
 *  flash    A1  cream-white shell over a parcel the moment it is matched
 *  burst    A2  the box lid splits into two flaps that pop off
 *  strokes  A3  a hand-inked line drawn through each matched run
 *  rocket   A6  paper planes racing both ways along a rocket's line
 *  bigStamp A6  a giant postmark slammed down by a bomb
 *  glow     A8  soft light sprites on flashes / blasts (High quality only, stands in for bloom)
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PARCEL_H, PARCEL_W } from './coords';
import { ease, type Tweener } from './tween';
import { INK, makeCanvas, toTexture, vrand, wobblyLine } from './handcraft';

const FLASH_POOL = 40;
const FLAP_POOL = 64;
const STROKE_POOL = 12;
const PLANE_POOL = 4;
const GLOW_POOL = 24;
const GRAVITY = 9;

/** A matched run of same-coloured parcels, in world space (centre-to-centre). */
export interface Run {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  ink: string;
}

function brushTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(512, 64);
  const rnd = vrand(77);
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  // a few overlapping passes with tapering width read as one pen stroke
  for (let pass = 0; pass < 3; pass++) {
    ctx.lineWidth = 22 - pass * 6;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 16; i++) pts.push([24 + (i / 16) * 464, 32 + Math.sin(i * 0.9 + pass) * 3]);
    wobblyLine(ctx, pts, rnd, 2.2);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * 512, 20 + rnd() * 24, 0.8 + rnd() * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(cv);
}

function glowTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,248,226,1)');
  g.addColorStop(0.35, 'rgba(255,226,160,0.55)');
  g.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(cv);
}

/** Folded paper dart: two wings and a keel, nose on +x. */
function planeGeometry(): THREE.BufferGeometry {
  const v = [
    // left wing, right wing, keel
    0.32, 0, 0, -0.26, 0, -0.2, -0.18, 0.02, 0,
    0.32, 0, 0, -0.18, 0.02, 0, -0.26, 0, 0.2,
    0.32, 0, 0, -0.2, 0.02, 0, -0.22, -0.09, 0,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

export class ClearFx {
  readonly root = new THREE.Group();
  private reduced = false;
  private glowOn = false;
  private flapsPerPiece = 2;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly flashes: THREE.Mesh[] = [];
  private readonly flaps: THREE.Mesh[] = [];
  private readonly flapMats = new Map<string, THREE.MeshStandardMaterial>();
  private readonly strokes: THREE.Mesh[] = [];
  private readonly planes: THREE.Mesh[] = [];
  private readonly glows: THREE.Sprite[] = [];
  private readonly stamp: THREE.Mesh;
  private readonly flapGeo: THREE.BufferGeometry;
  private seed = 1;

  constructor(private readonly tw: Tweener, postmark: THREE.Texture) {
    this.root.name = 'ClearFx';
    const shell = new RoundedBoxGeometry(PARCEL_W * 1.06, PARCEL_H * 1.08, PARCEL_W * 1.06, 2, 0.09);
    this.flapGeo = new RoundedBoxGeometry(PARCEL_W * 0.38, 0.035, PARCEL_W * 0.72, 1, 0.012);
    const brush = brushTexture();
    const glow = glowTexture();
    const plane = planeGeometry();
    const strokeGeo = new THREE.PlaneGeometry(1, 1);
    strokeGeo.rotateX(-Math.PI / 2);
    const paper = new THREE.MeshStandardMaterial({ color: '#FBF3E2', roughness: 0.7, side: THREE.DoubleSide });
    this.disposables.push(shell, this.flapGeo, brush, glow, plane, strokeGeo, paper);

    for (let i = 0; i < FLASH_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#FFF8E8', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
      const m = new THREE.Mesh(shell, mat);
      m.visible = false;
      m.renderOrder = 4;
      this.flashes.push(m);
      this.disposables.push(mat);
    }
    for (let i = 0; i < FLAP_POOL; i++) {
      const m = new THREE.Mesh(this.flapGeo);
      m.visible = false;
      this.flaps.push(m);
    }
    for (let i = 0; i < STROKE_POOL; i++) {
      // drawn over everything (popping parcels would hide it), like ink on the screen glass
      const mat = new THREE.MeshBasicMaterial({ map: brush, color: INK, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false });
      const m = new THREE.Mesh(strokeGeo, mat);
      m.visible = false;
      m.renderOrder = 10;
      this.strokes.push(m);
      this.disposables.push(mat);
    }
    for (let i = 0; i < PLANE_POOL; i++) {
      const m = new THREE.Mesh(plane, paper);
      m.visible = false;
      m.castShadow = true;
      this.planes.push(m);
    }
    for (let i = 0; i < GLOW_POOL; i++) {
      const mat = new THREE.SpriteMaterial({ map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.renderOrder = 6;
      this.glows.push(s);
      this.disposables.push(mat);
    }
    const stampMat = new THREE.MeshBasicMaterial({ map: postmark, transparent: true, opacity: 0, depthWrite: false });
    this.stamp = new THREE.Mesh(strokeGeo, stampMat);
    this.stamp.visible = false;
    this.stamp.renderOrder = 5;
    this.disposables.push(stampMat);
    this.root.add(...this.flashes, ...this.flaps, ...this.strokes, ...this.planes, ...this.glows, this.stamp);
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
  }

  /** `glow` = High tier light sprites (A8); `particles` scales the flap count. */
  setQuality(glow: boolean, particles: number): void {
    this.glowOn = glow;
    this.flapsPerPiece = particles >= 32 ? 2 : particles > 0 ? 1 : 0;
  }

  reset(): void {
    for (const o of [...this.flashes, ...this.flaps, ...this.strokes, ...this.planes, ...this.glows, this.stamp]) o.visible = false;
  }

  /** Deterministic visual jitter in [0, 1) (keeps Math.random out of the presenter). */
  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** A8: soft light that swells and fades. No-op below High. */
  glow(x: number, y: number, z: number, size: number, seconds: number, delay = 0): void {
    if (!this.glowOn || this.reduced) return;
    const s = this.glows.find((g) => !g.visible);
    if (!s) return;
    const mat = s.material as THREE.SpriteMaterial;
    s.position.set(x, y, z);
    s.visible = true;
    mat.opacity = 0;
    void this.tw.to(seconds, (t) => {
      s.scale.setScalar(size * (0.6 + 0.6 * t));
      mat.opacity = 0.75 * Math.sin(Math.PI * t);
      if (t >= 1) s.visible = false;
    }, ease.linear, delay);
  }

  /** A1: the matched parcel flashes cream-white for a beat. */
  flash(x: number, z: number, seconds: number): void {
    if (this.reduced) return;
    const m = this.flashes.find((f) => !f.visible);
    if (!m) return;
    const mat = m.material as THREE.MeshBasicMaterial;
    m.position.set(x, PARCEL_H / 2, z);
    m.visible = true;
    void this.tw.to(seconds, (t) => {
      mat.opacity = 0.85 * (1 - t) * (1 - t);
      m.scale.setScalar(1 + 0.08 * t);
      if (t >= 1) m.visible = false;
    }, ease.linear);
    this.glow(x, PARCEL_H * 0.9, z, 1.5, seconds * 1.6);
  }

  /** A2: the lid splits and both flaps pop off, tumbling. */
  burst(x: number, z: number, hex: string, power: number): void {
    if (this.reduced || this.flapsPerPiece === 0) return;
    let mat = this.flapMats.get(hex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75 });
      this.flapMats.set(hex, mat);
      this.disposables.push(mat);
    }
    for (let k = 0; k < this.flapsPerPiece; k++) {
      const m = this.flaps.find((f) => !f.visible);
      if (!m) return;
      const side = k === 0 ? -1 : 1;
      const yaw = (this.rand() - 0.5) * 0.9;
      const dir = new THREE.Vector3(Math.cos(yaw) * side, 0, Math.sin(yaw));
      const up = (2.2 + this.rand() * 1.0) * power;
      const out = (1.1 + this.rand() * 0.7) * power;
      const spin = (5 + this.rand() * 4) * side;
      const dur = 0.62;
      m.material = mat;
      m.visible = true;
      m.position.set(x, PARCEL_H, z);
      m.rotation.set(0, Math.atan2(-dir.z, dir.x), 0);
      void this.tw.to(dur, (t) => {
        const s = t * dur;
        m.position.set(x + dir.x * (PARCEL_W * 0.25 + out * s), PARCEL_H + up * s - 0.5 * GRAVITY * s * s, z + dir.z * (PARCEL_W * 0.25 + out * s));
        m.rotation.z = -spin * s;
        m.scale.setScalar(t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
        if (t >= 1) m.visible = false;
      }, ease.linear);
    }
  }

  /** A3: a pen stroke drawn through each matched run, then lifted. */
  ink(runs: Run[], draw: number, hold: number): void {
    for (const run of runs) {
      const m = this.strokes.find((s) => !s.visible);
      if (!m) return;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.set(run.ink);
      const dx = run.x1 - run.x0;
      const dz = run.z1 - run.z0;
      const len = Math.hypot(dx, dz) + PARCEL_W * 0.7;
      m.rotation.y = -Math.atan2(dz, dx);
      m.visible = true;
      const y = PARCEL_H + 0.08;
      const reveal = this.reduced ? 0 : draw;
      void this.tw
        .to(reveal || 0.001, (t) => {
          const l = len * t;
          // grow from the run's start so it reads as being drawn
          const k = l / 2 - len / 2;
          m.position.set((run.x0 + run.x1) / 2 + Math.cos(-m.rotation.y) * k, y, (run.z0 + run.z1) / 2 + Math.sin(-m.rotation.y) * k);
          m.scale.set(Math.max(0.001, l), 1, 0.26);
          mat.opacity = 0.9;
        }, ease.outCubic)
        .then(() => this.tw.to(hold, (t) => {
          mat.opacity = 0.9 * (1 - t);
          if (t >= 1) m.visible = false;
        }, ease.inCubic));
    }
  }

  /** A6: two paper planes race from the rocket to both ends of its line. */
  rocket(horizontal: boolean, x: number, z: number, halfW: number, halfH: number, seconds: number): void {
    if (this.reduced) return;
    for (const sign of [-1, 1]) {
      const m = this.planes.find((p) => !p.visible);
      if (!m) return;
      const fromX = x;
      const fromZ = z;
      const toX = horizontal ? sign * (halfW + 1.2) : x;
      const toZ = horizontal ? z : sign * (halfH + 1.2);
      m.visible = true;
      m.rotation.set(0, horizontal ? (sign > 0 ? 0 : Math.PI) : (sign > 0 ? -Math.PI / 2 : Math.PI / 2), 0);
      void this.tw.to(seconds, (t) => {
        m.position.set(fromX + (toX - fromX) * t, PARCEL_H + 0.35 + Math.sin(t * Math.PI * 3) * 0.06, fromZ + (toZ - fromZ) * t);
        m.rotation.x = Math.sin(t * Math.PI * 2) * 0.35 * sign;
        m.scale.setScalar(t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1.2);
        if (t >= 1) m.visible = false;
      }, ease.inCubic);
    }
  }

  /** A6: a giant postmark drops onto the bomb's 3×3 area. */
  bigStamp(x: number, z: number, seconds: number): void {
    const m = this.stamp;
    const mat = m.material as THREE.MeshBasicMaterial;
    m.visible = true;
    m.rotation.y = (this.rand() - 0.5) * 0.6;
    const drop = this.reduced ? 0.001 : seconds * 0.3;
    void this.tw
      .to(drop, (t) => {
        m.position.set(x, PARCEL_H + 0.12 + (1 - t) * 2.2, z);
        m.scale.setScalar(3.4 - 0.8 * t);
        mat.opacity = 0.95 * Math.min(1, t * 2);
      }, ease.inCubic)
      .then(() => {
        this.glow(x, PARCEL_H + 0.2, z, 4.5, 0.4);
        return this.tw.to(seconds * 0.7, (t) => {
          mat.opacity = 0.95 * (1 - t);
          if (t >= 1) m.visible = false;
        }, ease.inCubic);
      });
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}

/**
 * Straight runs of 3+ same-coloured cleared parcels (row or column), for the ink strokes.
 * Presentation only: approximates the engine's matches from the cleared cells it reported.
 */
export function findRuns(cells: { r: number; c: number; color: string }[]): { r0: number; c0: number; r1: number; c1: number; color: string }[] {
  const key = (r: number, c: number) => `${r},${c}`;
  const at = new Map(cells.map((p) => [key(p.r, p.c), p.color]));
  const runs: { r0: number; c0: number; r1: number; c1: number; color: string }[] = [];
  for (const [dr, dc] of [[0, 1], [1, 0]] as const) {
    for (const p of cells) {
      // only start at the first cell of a run
      if (at.get(key(p.r - dr, p.c - dc)) === p.color) continue;
      let n = 1;
      while (at.get(key(p.r + dr * n, p.c + dc * n)) === p.color) n++;
      if (n >= 3) runs.push({ r0: p.r, c0: p.c, r1: p.r + dr * (n - 1), c1: p.c + dc * (n - 1), color: p.color });
    }
  }
  return runs;
}
