/**
 * Scene props built from primitives + canvas drawings (no model files): the delivery
 * truck that receives collected parcels, and the warehouse cat that watches the board.
 * Pure presentation: they react to presenter callbacks and never read or change rules.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Color } from '../engine';
import { ease, Tweener } from './tween';
import { playSfx } from '../../shared/audio';
import { INK, PAPER, inkRoundRect, makeCanvas, outlineMaterial, outlined, paperGrain, toTexture, toon, vrand, wobblyLine } from './handcraft';

export interface PropsLayout {
  truck: { x: number; z: number };
  cat: { x: number; y: number; z: number };
  /** World-space points the camera must keep in frame. */
  bounds: THREE.Vector3[];
}

/** Where the props stand for a board size and screen aspect (portrait: truck in front; landscape: truck at the side). */
export function propsLayout(W: number, H: number, aspect: number): PropsLayout {
  const portrait = aspect < 1.05;
  // the truck stands on its loading dock just outside the decorative belt loop
  const truck = portrait ? { x: 0.2, z: H / 2 + 2.55 } : { x: W / 2 + 3.35, z: H / 2 - 0.6 };
  const cat = { x: W / 2 - 0.15, y: 0.23, z: -(H / 2 + 0.38) };
  const bounds: THREE.Vector3[] = [];
  for (const dx of [-1.55, 1.6]) for (const dz of [-0.55, 0.55]) for (const y of [0, 1.45]) bounds.push(new THREE.Vector3(truck.x + dx, y, truck.z + dz));
  for (const dx of [-0.5, 0.5]) bounds.push(new THREE.Vector3(cat.x + dx, cat.y + 1.4, cat.z - 0.4), new THREE.Vector3(cat.x + dx, cat.y, cat.z + 0.4));
  return { truck, cat, bounds };
}

// ---------------------------------------------------------------- truck

function truckSideTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(512, 256);
  const rnd = vrand(2024);
  paperGrain(ctx, 512, 256, PAPER, 71, 1.2);
  // painted stripe
  ctx.fillStyle = '#E2654B';
  ctx.beginPath();
  ctx.moveTo(0, 196);
  for (let x = 0; x <= 512; x += 16) ctx.lineTo(x, 188 + rnd() * 5);
  ctx.lineTo(512, 256);
  ctx.lineTo(0, 256);
  ctx.fill();
  // hand-lettered logo
  ctx.fillStyle = INK;
  ctx.font = '900 64px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(150, 102);
  ctx.rotate(-0.04);
  ctx.fillText('轉轉物流', 0, 0);
  ctx.restore();
  ctx.font = '700 24px "Noto Sans TC", "PingFang TC", sans-serif';
  ctx.fillStyle = '#8E3424';
  ctx.fillText('PARCEL · POP · EXPRESS', 156, 152);
  // stamp badge
  ctx.fillStyle = '#F0B83C';
  ctx.beginPath();
  ctx.arc(84, 110, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.lineJoin = ctx.lineCap = 'round';
  wobblyLine(ctx, [[58, 96], [84, 120], [110, 96]], rnd, 2);
  ctx.stroke();
  inkRoundRect(ctx, 54, 88, 60, 46, 8, rnd, 6);
  inkRoundRect(ctx, 8, 8, 496, 240, 20, rnd, 7);
  return toTexture(cv);
}

/** Roof of the cargo box (what the tilted camera mostly sees): painted logo stamp. */
function roofTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(512, 256);
  const rnd = vrand(4048);
  paperGrain(ctx, 512, 256, PAPER, 72, 1.2);
  ctx.save();
  ctx.translate(256, 128);
  ctx.rotate(-0.05);
  ctx.fillStyle = '#E2654B';
  ctx.beginPath();
  ctx.roundRect(-200, -70, 400, 140, 18);
  ctx.fill();
  ctx.restore();
  inkRoundRect(ctx, 56, 58, 400, 140, 18, rnd, 6);
  ctx.fillStyle = '#FFF6E0';
  ctx.font = '900 76px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = INK;
  ctx.strokeText('轉轉物流', 256, 126);
  ctx.fillText('轉轉物流', 256, 126);
  inkRoundRect(ctx, 10, 10, 492, 236, 18, rnd, 6);
  return toTexture(cv);
}

function windowTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(128);
  const rnd = vrand(8);
  ctx.fillStyle = '#BFE3F0';
  ctx.fillRect(10, 10, 108, 108);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(30, 90);
  ctx.lineTo(70, 30);
  ctx.stroke();
  inkRoundRect(ctx, 10, 10, 108, 108, 14, rnd, 7);
  return toTexture(cv);
}

interface Flyer {
  mesh: THREE.Mesh;
  busy: boolean;
}

export class Truck {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly wheels: THREE.Mesh[] = [];
  private readonly flyers: Flyer[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private clock = 0;
  private bounce = 0;
  /** 0..1: how full the cargo box is; the body sits lower on its springs as it fills. */
  private load = 0;
  private driving = false;
  private home = new THREE.Vector3();
  private readonly dropTarget = new THREE.Vector3(-1.2, 1.45, 0);
  private reduced = false;

  /** Own tween runner: prop motion never blocks the board timeline or input. */
  private readonly tw = new Tweener();

  constructor(parcelMats: Record<Color, THREE.Material>) {
    const ol = outlineMaterial(0.035);
    const olThin = outlineMaterial(0.02);
    const cream = toon(PAPER);
    const red = toon('#E2654B');
    const dark = toon('#3B3340');
    const hub = toon('#E9DFC8');
    const yellow = toon('#F0B83C');
    const side = new THREE.MeshBasicMaterial({ map: truckSideTexture(), polygonOffset: true, polygonOffsetFactor: -2 });
    const win = new THREE.MeshBasicMaterial({ map: windowTexture(), polygonOffset: true, polygonOffsetFactor: -2 });
    const roofMat = new THREE.MeshBasicMaterial({ map: roofTexture(), polygonOffset: true, polygonOffsetFactor: -2 });
    this.disposables.push(ol, olThin, cream, red, dark, hub, yellow, side, win, side.map!, win.map!, roofMat, roofMat.map!);

    const cargoGeo = new RoundedBoxGeometry(2.0, 1.1, 1.0, 3, 0.1);
    const cabGeo = new RoundedBoxGeometry(0.82, 0.86, 0.96, 3, 0.16);
    const chassisGeo = new RoundedBoxGeometry(2.95, 0.2, 0.86, 2, 0.06);
    const wheelGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.2, 18);
    wheelGeo.rotateX(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.22, 10);
    hubGeo.rotateX(Math.PI / 2);
    const sideGeo = new THREE.PlaneGeometry(1.86, 0.93);
    const winGeo = new THREE.PlaneGeometry(0.42, 0.36);
    const lampGeo = new THREE.SphereGeometry(0.08, 10, 8);
    this.disposables.push(cargoGeo, cabGeo, chassisGeo, wheelGeo, hubGeo, sideGeo, winGeo, lampGeo);

    const chassis = outlined(new THREE.Mesh(chassisGeo, dark), olThin);
    chassis.position.set(0.05, 0.34, 0);
    const cargo = outlined(new THREE.Mesh(cargoGeo, cream), ol);
    cargo.position.set(-0.45, 0.98, 0);
    const logo = new THREE.Mesh(sideGeo, side);
    logo.position.set(-0.45, 0.98, 0.502);
    const cab = outlined(new THREE.Mesh(cabGeo, red), ol);
    cab.position.set(1.02, 0.86, 0);
    const roofGeo = new THREE.PlaneGeometry(1.84, 0.88);
    roofGeo.rotateX(-Math.PI / 2);
    this.disposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(-0.45, 1.535, 0);
    this.body.add(roof);
    const window1 = new THREE.Mesh(winGeo, win);
    window1.position.set(1.1, 1.0, 0.482);
    const lamp = outlined(new THREE.Mesh(lampGeo, yellow), olThin);
    lamp.position.set(1.44, 0.62, 0.3);
    this.body.add(chassis, cargo, logo, cab, window1, lamp);
    for (const [x, z] of [
      [-0.9, 0.42],
      [0.95, 0.42],
      [-0.9, -0.42],
      [0.95, -0.42],
    ] as const) {
      const w = outlined(new THREE.Mesh(wheelGeo, dark), olThin);
      w.position.set(x, 0.25, z);
      const h = new THREE.Mesh(hubGeo, hub);
      w.add(h);
      this.wheels.push(w);
      this.root.add(w);
    }
    this.root.add(this.body);
    for (const m of [chassis, cargo, cab]) m.castShadow = true;

    // pooled flying parcels (small copies using the board's own parcel materials)
    const miniGeo = new RoundedBoxGeometry(0.34, 0.22, 0.34, 2, 0.05);
    this.disposables.push(miniGeo);
    for (let i = 0; i < 12; i++) {
      const m = outlined(new THREE.Mesh(miniGeo, parcelMats.R), olThin);
      m.visible = false;
      this.flyers.push({ mesh: m, busy: false });
    }
    this.parcelMats = parcelMats;
  }

  private readonly parcelMats: Record<Color, THREE.Material>;
  /** Flyers live in board space; the board view adds this group to its root. */
  readonly flyLayer = new THREE.Group();

  place(x: number, z: number): void {
    this.home.set(x, 0, z);
    this.root.position.copy(this.home);
    this.root.visible = true;
    for (const f of this.flyers) if (!f.mesh.parent) this.flyLayer.add(f.mesh);
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
  }

  reset(): void {
    this.tw.cancelAll();
    this.driving = false;
    this.load = 0;
    this.root.position.copy(this.home);
    this.root.visible = true;
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    for (const f of this.flyers) {
      f.busy = false;
      f.mesh.visible = false;
    }
  }

  /** No free flyer (or already leaving): the caller ink-dissolves the parcel instead. */
  get isBusy(): boolean {
    return this.driving || !this.flyers.some((x) => !x.busy);
  }

  /**
   * A collected parcel is posted into the cargo box along a curved (cubic Bezier) arc that
   * swings out sideways, then the truck dips on its springs a little more with every parcel.
   * `startScale` matches the shrunken board piece (flyers are 0.34 units = 0.4 of a parcel).
   */
  catchParcel(from: THREE.Vector3, color: Color, delay: number, startScale = 0.001): void {
    const f = this.flyers.find((x) => !x.busy);
    if (!f || this.driving) return;
    f.busy = true;
    const m = f.mesh;
    m.material = this.parcelMats[color];
    const target = this.dropTarget.clone().add(this.root.position);
    const start = from.clone();
    const side = (start.x < target.x ? -1 : 1) * (0.8 + Math.abs(start.z - target.z) * 0.15);
    const c1 = new THREE.Vector3(start.x + side, Math.max(start.y, target.y) + 2.2, start.z);
    const c2 = new THREE.Vector3(target.x + side * 0.4, target.y + 1.6, target.z - 0.4);
    const s0 = Math.max(0.001, startScale / 0.4);
    m.position.copy(start);
    m.scale.setScalar(s0);
    m.visible = true;
    const D = this.reduced ? 0.25 : 0.58;
    const v = new THREE.Vector3();
    void this.tw
      .to(D, (t) => {
        const u = 1 - t;
        // cubic Bezier
        v.copy(start).multiplyScalar(u * u * u)
          .addScaledVector(c1, 3 * u * u * t)
          .addScaledVector(c2, 3 * u * t * t)
          .addScaledVector(target, t * t * t);
        m.position.copy(v);
        const grow = s0 + (1 - s0) * Math.min(1, t * 2.5);
        m.scale.setScalar(grow * (1 - Math.max(0, t - 0.85) * 4));
        m.rotation.set(t * 5, t * 3 * Math.sign(side), 0);
      }, ease.inOutCubic, delay)
      .then((ok) => {
        m.visible = false;
        f.busy = false;
        if (!ok) return;
        this.bounce = 1;
        this.load = Math.min(1, this.load + 0.08);
        playSfx('thud');
      });
  }

  /** Delivery complete: honk, then drive off screen to the right. */
  driveOff(): Promise<unknown> {
    if (this.reduced) return Promise.resolve(true);
    this.driving = true;
    const x0 = this.root.position.x;
    return this.tw.to(1.1, (t) => {
      this.root.position.x = x0 + t * t * 9;
    }, ease.linear, 0.25);
  }

  update(dt: number): void {
    this.clock += dt;
    this.tw.update(dt);
    if (this.reduced) {
      this.body.position.y = 0;
      return;
    }
    // idle engine shiver + catch bounce
    this.bounce = Math.max(0, this.bounce - dt * 3.5);
    const b = Math.sin((1 - this.bounce) * Math.PI * 2.5) * this.bounce * 0.07;
    this.body.position.y = Math.sin(this.clock * 26) * 0.006 + (this.driving ? Math.sin(this.clock * 40) * 0.01 : 0) - Math.abs(b) - this.load * 0.09;
    this.body.rotation.z = this.driving ? 0.04 : b * 0.3;
    if (this.driving) for (const w of this.wheels) w.rotation.z -= dt * 14;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}

// ---------------------------------------------------------------- cat

type Face = 'open' | 'closed' | 'happy' | 'sad';

function faceTexture(face: Face): THREE.CanvasTexture {
  const S = 256;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(face.length * 7 + 3);
  ctx.clearRect(0, 0, S, S);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  const eye = (x: number) => {
    if (face === 'open') {
      ctx.beginPath();
      ctx.ellipse(x, 104, 15, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x - 5, 96, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
    } else if (face === 'happy') {
      ctx.lineWidth = 8;
      wobblyLine(ctx, [[x - 15, 110], [x, 94], [x + 15, 110]], rnd, 1.2);
      ctx.stroke();
    } else if (face === 'sad') {
      ctx.lineWidth = 7;
      wobblyLine(ctx, [[x - 14, 104], [x + 14, 108]], rnd, 1);
      ctx.stroke();
      ctx.fillStyle = '#7CC0E0';
      ctx.beginPath();
      ctx.ellipse(x + (x < S / 2 ? -6 : 6), 126, 4, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
    } else {
      ctx.lineWidth = 7;
      wobblyLine(ctx, [[x - 15, 102], [x, 112], [x + 15, 102]], rnd, 1);
      ctx.stroke();
    }
  };
  eye(82);
  eye(174);
  // blush
  ctx.fillStyle = 'rgba(226, 101, 75, 0.35)';
  for (const x of [58, 198]) {
    ctx.beginPath();
    ctx.ellipse(x, 140, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // nose + mouth
  ctx.fillStyle = '#D9776A';
  ctx.beginPath();
  ctx.moveTo(118, 132);
  ctx.lineTo(138, 132);
  ctx.lineTo(128, 143);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  if (face === 'sad') {
    wobblyLine(ctx, [[110, 166], [128, 156], [146, 166]], rnd, 1);
  } else {
    wobblyLine(ctx, [[106, 150], [117, 160], [128, 150], [139, 160], [150, 150]], rnd, 1);
  }
  ctx.stroke();
  // whiskers
  ctx.lineWidth = 3;
  for (const [x0, x1, y0, y1] of [
    [40, 92, 138, 146],
    [36, 92, 160, 156],
    [216, 164, 138, 146],
    [220, 164, 160, 156],
  ] as const) {
    wobblyLine(ctx, [[x0, y0], [x1, y1]], rnd, 1.2);
    ctx.stroke();
  }
  return toTexture(cv);
}

function furTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(256, 128);
  const rnd = vrand(31);
  paperGrain(ctx, 256, 128, '#EBA25C', 33, 1.1);
  ctx.strokeStyle = '#B9652E';
  ctx.lineCap = 'round';
  for (let x = 12; x < 256; x += 26 + rnd() * 10) {
    ctx.lineWidth = 7 + rnd() * 5;
    const pts: [number, number][] = [];
    for (let y = 18; y < 110; y += 12) pts.push([x + Math.sin(y * 0.08) * 6, y]);
    wobblyLine(ctx, pts, rnd, 2.5);
    ctx.stroke();
  }
  return toTexture(cv);
}

function zzzTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(64);
  ctx.font = '900 46px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = PAPER;
  ctx.strokeText('z', 32, 32);
  ctx.fillStyle = INK;
  ctx.fillText('z', 32, 32);
  return toTexture(cv);
}

export class Cat {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly head = new THREE.Group();
  private readonly face: THREE.Mesh;
  private readonly faces: Record<Face, THREE.MeshBasicMaterial>;
  private readonly ears: THREE.Mesh[] = [];
  private readonly tail: THREE.Group[] = [];
  private readonly zzz: THREE.Sprite;
  private paw: THREE.Mesh | null = null;
  private readonly disposables: { dispose(): void }[] = [];
  private clock = 0;
  private blinkAt = 2;
  private idle = 0;
  private hop = 0;
  private mood: 'idle' | 'happy' | 'sad' = 'idle';
  private look = new THREE.Vector2(0, 0);
  private lookTarget = new THREE.Vector2(0, 0);
  private reduced = false;

  constructor() {
    const ol = outlineMaterial(0.022);
    const fur = toon('#ffffff', { map: furTexture() });
    const cream = toon('#F6E7CC');
    const pink = toon('#E99A8C');
    this.disposables.push(ol, fur, fur.map!, cream, pink);
    const sphere = new THREE.SphereGeometry(1, 20, 14);
    const earGeo = new THREE.ConeGeometry(0.1, 0.19, 4, 1);
    const faceGeo = new THREE.PlaneGeometry(0.44, 0.44);
    const tailGeo = new THREE.SphereGeometry(1, 10, 8);
    this.disposables.push(sphere, earGeo, faceGeo, tailGeo);

    this.body = outlined(new THREE.Mesh(sphere, fur), ol);
    this.body.scale.set(0.3, 0.27, 0.34);
    this.body.position.set(0, 0.27, 0);
    this.body.castShadow = true;
    const chest = outlined(new THREE.Mesh(sphere, cream), ol);
    chest.scale.set(0.17, 0.16, 0.1);
    chest.position.set(0, 0.28, 0.27);
    const pawGeo = sphere;
    for (const x of [-0.12, 0.12]) {
      const paw = outlined(new THREE.Mesh(pawGeo, cream), ol);
      paw.scale.set(0.08, 0.06, 0.1);
      paw.position.set(x, 0.05, 0.28);
      this.root.add(paw);
      if (x > 0) this.paw = paw;
    }
    // head
    const skull = outlined(new THREE.Mesh(sphere, fur), ol);
    skull.scale.set(0.28, 0.24, 0.25);
    this.head.add(skull);
    const muzzle = outlined(new THREE.Mesh(sphere, cream), ol);
    muzzle.scale.set(0.12, 0.08, 0.08);
    muzzle.position.set(0, -0.07, 0.19);
    this.head.add(muzzle);
    for (const s of [-1, 1]) {
      const ear = outlined(new THREE.Mesh(earGeo, fur), ol);
      ear.position.set(s * 0.15, 0.2, 0);
      ear.rotation.set(0, Math.PI / 4, -s * 0.35);
      this.ears.push(ear);
      this.head.add(ear);
      const inner = new THREE.Mesh(earGeo, pink);
      inner.scale.set(0.55, 0.6, 0.55);
      inner.position.set(0, -0.02, 0.03);
      ear.add(inner);
    }
    this.faces = {
      open: new THREE.MeshBasicMaterial({ map: faceTexture('open'), transparent: true, depthWrite: false }),
      closed: new THREE.MeshBasicMaterial({ map: faceTexture('closed'), transparent: true, depthWrite: false }),
      happy: new THREE.MeshBasicMaterial({ map: faceTexture('happy'), transparent: true, depthWrite: false }),
      sad: new THREE.MeshBasicMaterial({ map: faceTexture('sad'), transparent: true, depthWrite: false }),
    };
    for (const m of Object.values(this.faces)) this.disposables.push(m, m.map!);
    this.face = new THREE.Mesh(faceGeo, this.faces.open);
    this.face.position.set(0, 0.0, 0.255);
    this.face.rotation.x = -0.25;
    this.face.renderOrder = 7;
    this.head.add(this.face);
    this.head.position.set(0, 0.62, 0.08);
    // tail: chained segments curling up behind the body
    let parent: THREE.Object3D = this.root;
    const base = new THREE.Group();
    base.position.set(0.18, 0.12, -0.26);
    this.root.add(base);
    parent = base;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0 : 0.085, 0);
      const ball = outlined(new THREE.Mesh(tailGeo, fur), ol);
      const r = 0.06 - i * 0.004;
      ball.scale.setScalar(r);
      seg.add(ball);
      parent.add(seg);
      this.tail.push(seg);
      parent = seg;
    }
    this.root.add(this.body, chest, this.head);

    const zMat = new THREE.SpriteMaterial({ map: zzzTexture(), transparent: true, depthWrite: false });
    this.disposables.push(zMat, zMat.map!);
    this.zzz = new THREE.Sprite(zMat);
    this.zzz.scale.setScalar(0.28);
    this.zzz.visible = false;
    this.root.add(this.zzz);
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
  }

  place(x: number, y: number, z: number): void {
    this.root.position.set(x, y, z);
    this.root.scale.setScalar(1.4);
  }

  reset(): void {
    this.mood = 'idle';
    this.idle = 0;
    this.hop = 0;
    this.root.rotation.set(0, -0.35, 0);
  }

  /** Any player input: wake up and look at that point of the board. */
  notice(x: number, z: number): void {
    this.idle = 0;
    const dx = x - this.root.position.x;
    const dz = z - this.root.position.z;
    this.lookTarget.set(THREE.MathUtils.clamp(Math.atan2(dx, dz) + 0.35, -0.8, 0.8), THREE.MathUtils.clamp(-0.15 + 0.03 * Math.hypot(dx, dz), -0.2, 0.35));
  }

  cheer(strength: number): void {
    this.idle = 0;
    if (this.mood === 'sad') return;
    this.hop = Math.min(1.4, 0.6 + strength * 0.2);
  }

  celebrate(): void {
    this.mood = 'happy';
    this.hop = 1.4;
  }

  sulk(): void {
    this.mood = 'sad';
  }

  update(dt: number): void {
    this.clock += dt;
    this.idle += dt;
    const asleep = this.mood === 'idle' && this.idle > 14;
    const rm = this.reduced;
    // face
    let face: Face = this.mood === 'happy' ? 'happy' : this.mood === 'sad' ? 'sad' : 'open';
    if (asleep) face = 'closed';
    else if (face === 'open') {
      this.blinkAt -= dt;
      if (this.blinkAt < 0) {
        face = 'closed';
        if (this.blinkAt < -0.12) this.blinkAt = 2 + ((this.clock * 7919) % 3);
      }
    }
    this.face.material = this.faces[face];
    // breathing
    const breath = Math.sin(this.clock * (asleep ? 1.6 : 2.4)) * (rm ? 0 : 0.012);
    this.body.scale.set(0.3 + breath, 0.27 - breath * 0.5, 0.34 + breath);
    // look / sleep pose
    if (asleep) this.lookTarget.set(0.2, 0.35);
    this.look.lerp(this.lookTarget, Math.min(1, dt * 5));
    this.head.rotation.set(this.look.y + (this.mood === 'sad' ? 0.3 : 0), this.look.x, rm ? 0 : Math.sin(this.clock * 1.3) * 0.05);
    this.head.position.y = asleep ? 0.55 : 0.62;
    // ears: twitch now and then, droop when sad
    const twitch = !rm && Math.sin(this.clock * 0.9) > 0.985 ? Math.sin(this.clock * 60) * 0.25 : 0;
    this.ears.forEach((e, i) => {
      const s = i === 0 ? -1 : 1;
      e.rotation.z = -s * (this.mood === 'sad' || asleep ? 0.8 : 0.35) + (i === 1 ? twitch : 0);
    });
    // tail sway (faster when happy)
    const speed = this.mood === 'happy' ? 7 : asleep ? 1 : 2.2;
    this.tail.forEach((seg, i) => {
      seg.rotation.z = rm ? 0.15 : Math.sin(this.clock * speed - i * 0.6) * (0.18 + i * 0.03);
      seg.rotation.x = -0.32 + (this.mood === 'sad' ? 0.25 : 0);
    });
    // hop
    if (!rm && (this.hop > 0 || this.mood === 'happy')) {
      if (this.mood === 'happy' && this.hop <= 0) this.hop = 1;
      this.hop = Math.max(0, this.hop - dt * 2.2);
      const k = this.hop % 1;
      this.root.position.y = this.baseY + Math.sin(k * Math.PI) * 0.28 * Math.min(1, this.hop);
    } else this.root.position.y = this.baseY;
    // victory wave: the right paw goes up and waves at the player
    if (this.paw) {
      const waving = this.mood === 'happy';
      const py = waving ? 0.5 : 0.05;
      this.paw.position.y += (py - this.paw.position.y) * Math.min(1, dt * 10);
      this.paw.position.z = waving ? 0.3 : 0.28;
      this.paw.position.x = waving ? 0.24 + (rm ? 0 : Math.sin(this.clock * 12) * 0.06) : 0.12;
      this.paw.scale.set(0.08, waving ? 0.1 : 0.06, 0.1);
    }
    // sleepy z
    this.zzz.visible = asleep && !rm;
    if (this.zzz.visible) {
      const t = (this.clock * 0.6) % 1;
      this.zzz.position.set(0.25 + t * 0.2, 0.9 + t * 0.45, 0.1);
      (this.zzz.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI);
    }
  }

  private get baseY(): number {
    return this.restY;
  }
  private restY = 0.23;
  setRestY(y: number): void {
    this.restY = y;
    this.root.position.y = y;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
