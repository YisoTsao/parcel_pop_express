/**
 * Scene props built from primitives + canvas drawings (no model files): the delivery
 * truck that receives collected parcels. (The courier cat is a DOM poster: ui/CatPoster.)
 * Pure presentation: they react to presenter callbacks and never read or change rules.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LoopPath, BELT_CORNER, BELT_SURFACE, beltHalfExtent, deliveryEntry } from './beltPath';
import { boardDims } from './coords';
import type { Color } from '../engine';
import { ease, Tweener } from './tween';
import { playSfx } from '../../shared/audio';
import { INK, PAPER, inkRoundRect, makeCanvas, outlineMaterial, outlined, paperGrain, toTexture, toon, vrand, wobblyLine } from './handcraft';

export interface PropsLayout {
  truck: { x: number; z: number };
  /** World-space points the camera must keep in frame. */
  bounds: THREE.Vector3[];
}

/** Where the props stand for a board size and screen aspect (portrait: truck in front; landscape: truck at the side). */
export function propsLayout(W: number, H: number, aspect: number): PropsLayout {
  const portrait = aspect < 1.05;
  // the truck stands on its loading dock just outside the decorative belt loop
  const truck = portrait ? { x: 0.2, z: H / 2 + 2.55 } : { x: W / 2 + 3.35, z: H / 2 - 0.6 };
  const bounds: THREE.Vector3[] = [];
  for (const dx of [-1.55, 1.6]) for (const dz of [-0.55, 0.55]) for (const y of [0, 1.45]) bounds.push(new THREE.Vector3(truck.x + dx, y, truck.z + dz));
  return { truck, bounds };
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
  trail: THREE.Mesh[];
  badge: THREE.Sprite;
  badgeTexture: THREE.CanvasTexture;
}

interface Delivery {
  from: THREE.Vector3;
  color: Color;
  count: number;
  handoff(landing: THREE.Vector3, loaded: boolean): void;
}

export class Truck {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly wheels: THREE.Mesh[] = [];
  private readonly flyers: Flyer[] = [];
  private readonly cargo: THREE.Mesh[] = [];
  private readonly deliveries: Delivery[] = [];
  private depart = false;
  private dispatchDelay = 0;
  private loadedCount = 0;
  private readonly disposables: { dispose(): void }[] = [];
  private clock = 0;
  private bounce = 0;
  /** 0..1: how full the cargo box is; the body sits lower on its springs as it fills. */
  private load = 0;
  private driving = false;
  private home = new THREE.Vector3();
  private readonly dropTarget = new THREE.Vector3(-.70, .70, 0);
  private reduced = false;

  /** Own tween runner: prop motion never blocks the board timeline or input. */
  private readonly tw = new Tweener();

  constructor(parcelMats: Record<Color, THREE.Material>) {
    this.root.name = 'DispatchTruck';
    const ol = outlineMaterial(0.009);
    const olThin = outlineMaterial(0.007);
    const cream = new THREE.MeshStandardMaterial({ color: '#F6E7C8', roughness: .62 });
    // brand livery (ART_001/002): forest-green cab, cream body, no ink outlines
    const mint = new THREE.MeshStandardMaterial({ color: '#2F5E50', roughness: .5 });
    ol.visible = olThin.visible = false;
    const dark = new THREE.MeshStandardMaterial({ color: '#3B3236', roughness: .8 });
    const hub = toon('#E9DFC8');
    const yellow = toon('#F0B83C');
    const side = new THREE.MeshBasicMaterial({ map: truckSideTexture(), polygonOffset: true, polygonOffsetFactor: -2 });
    const win = new THREE.MeshBasicMaterial({ map: windowTexture(), polygonOffset: true, polygonOffsetFactor: -2 });
    this.disposables.push(ol, olThin, cream, mint, dark, hub, yellow, side, win, side.map!, win.map!);

    const cargoGeo = new RoundedBoxGeometry(2.0, .17, 1.0, 2, .06);
    const railGeo = new RoundedBoxGeometry(2.0, .28, .12, 2, .04);
    const cabGeo = new RoundedBoxGeometry(0.82, 0.86, 0.96, 3, 0.16);
    const chassisGeo = new RoundedBoxGeometry(2.95, 0.2, 0.86, 2, 0.06);
    const wheelGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.2, 18);
    wheelGeo.rotateX(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.22, 10);
    hubGeo.rotateX(Math.PI / 2);
    const sideGeo = new THREE.PlaneGeometry(1.86, .25);
    const winGeo = new THREE.PlaneGeometry(0.42, 0.36);
    const lampGeo = new THREE.SphereGeometry(0.08, 10, 8);
    this.disposables.push(cargoGeo, railGeo, cabGeo, chassisGeo, wheelGeo, hubGeo, sideGeo, winGeo, lampGeo);

    const chassis = outlined(new THREE.Mesh(chassisGeo, dark), olThin);
    chassis.position.set(0.05, 0.34, 0);
    const cargo = outlined(new THREE.Mesh(cargoGeo, cream), ol);
    cargo.position.set(-0.45, .51, 0);
    for (const z of [-.46,.46]) {
      const rail = new THREE.Mesh(railGeo, cream);
      rail.position.set(-.45,.69,z);
      this.body.add(rail);
    }
    const logo = new THREE.Mesh(sideGeo, side);
    logo.position.set(-.45, .69, .523);
    const cab = outlined(new THREE.Mesh(cabGeo, mint), ol);
    cab.position.set(1.02, 0.86, 0);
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
    const spark = new THREE.OctahedronGeometry(.065);
    const glow = new THREE.MeshBasicMaterial({ color: '#ffde86' });
    this.disposables.push(spark, glow);
    for (let i = 0; i < 10; i++) {
      const m = outlined(new THREE.Mesh(miniGeo, parcelMats.R), olThin);
      m.name = 'BeltParcel';
      m.visible = false;
      const trail = Array.from({length: 4}, (_, index) => {
        const mote = new THREE.Mesh(spark, glow);
        mote.scale.setScalar(1 - index * .18);
        mote.visible = false;
        this.flyLayer.add(mote);
        return mote;
      });
      const [canvas] = makeCanvas(96,48);
      const badgeTexture = toTexture(canvas);
      const badgeMat = new THREE.SpriteMaterial({ map: badgeTexture, depthWrite: false });
      const badge = new THREE.Sprite(badgeMat);
      badge.scale.set(.50,.25,1);
      badge.visible = false;
      this.flyLayer.add(badge);
      this.disposables.push(badgeMat,badgeTexture);
      this.flyers.push({ mesh:m, busy:false, trail, badge, badgeTexture });
    }
    for (let i = 0; i < 8; i++) {
      const parcel = new THREE.Mesh(miniGeo, parcelMats.R);
      parcel.position.set(-1.15 + (i % 4) * .43, .70, i < 4 ? -.21 : .21);
      parcel.name = 'LoadedParcel';
      parcel.visible = false;
      this.cargo.push(parcel);
      this.body.add(parcel);
    }
    this.parcelMats = parcelMats;
  }

  private readonly parcelMats: Record<Color, THREE.Material>;
  /** Flyers live in board space; the board view adds this group to its root. */
  readonly flyLayer = new THREE.Group();

  place(x: number, z: number): void {
    this.home.set(x, 0.16, z);
    this.root.rotation.set(-.24,-.24,0);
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
    this.depart = false;
    this.dispatchDelay = 0;
    this.deliveries.length = 0;
    this.load = 0;
    this.loadedCount = 0;
    this.bounce = 0;
    for (const parcel of this.cargo) parcel.visible = false;
    this.root.position.copy(this.home);
    this.root.visible = true;
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    for (const f of this.flyers) {
      f.busy = false;
      f.mesh.visible = f.badge.visible = false;
      f.trail.forEach(mote => { mote.visible = false; });
    }
  }

  catchParcel(delivery: Delivery): void {
    const waiting = this.deliveries.find(batch => batch.color === delivery.color);
    if (waiting) waiting.count += delivery.count;
    else this.deliveries.push(delivery);
  }

  private ride(flyer: Flyer, batch: Delivery): void {
    flyer.busy = true;
    const { mesh, trail, badge, badgeTexture } = flyer;
    mesh.material = this.parcelMats[batch.color];
    const { width, height } = boardDims();
    const hx = beltHalfExtent(width);
    const hz = beltHalfExtent(height);
    const side = this.home.x > width / 2;
    const path = new LoopPath(hx, hz, BELT_CORNER);
    const entry = deliveryEntry(hx, hz, side, side ? this.home.z : this.home.x - .7);
    const landing = new THREE.Vector3();
    path.at(entry, landing);
    const rideY = BELT_SURFACE + .15;
    landing.y = rideY;
    const target = this.root.localToWorld(this.dropTarget.clone());
    const lip = new THREE.Vector3(this.home.x - (side ? 1.56 : .70), .69, this.home.z - (side ? 0 : .52));
    const canvas = badgeTexture.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0,0,96,48);
    ctx.beginPath();
    ctx.roundRect(0,1,96,46,22);
    ctx.fillStyle = '#fdf0ce';
    ctx.fill();
    ctx.fillStyle = '#264e41';
    ctx.font = 'bold 31px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('×' + batch.count,48,24);
    badgeTexture.needsUpdate = true;
    let landed = false;
    const duration = this.reduced ? .38 : 2.40;
    void this.tw.to(duration, t => {
      mesh.visible = true;
      const lapStart = .14;
      const lapEnd = .83;
      if (t < lapStart) {
        const u = t / lapStart;
        mesh.position.lerpVectors(batch.from, landing, u);
        mesh.position.y += Math.sin(Math.PI * u) * .85;
      } else if (t < lapEnd) {
        if (!landed) {
          landed = true;
          batch.handoff(landing, false);
        }
        const distance = ((t - lapStart) / (lapEnd - lapStart)) * path.length;
        mesh.rotation.y = path.at(entry + distance, mesh.position);
        mesh.position.y = rideY;
        trail.forEach((mote,index) => {
          const gap = .28 * (index + 1);
          mote.visible = !this.reduced && distance > gap;
          if (!mote.visible) return;
          path.at(entry + distance - gap, mote.position);
          mote.position.y = rideY + (index % 2) * .075;
          mote.rotation.y = t * 16 + index;
        });
      } else {
        trail.forEach(mote => { mote.visible = false; });
        const u = (t - lapEnd) / (1 - lapEnd);
        if (u < .72) mesh.position.lerpVectors(landing, lip, u / .72);
        else mesh.position.lerpVectors(lip, target, (u - .72) / .28);
      }
      badge.visible = batch.count > 1;
      badge.position.copy(mesh.position).y += .37;
      mesh.scale.setScalar(t < .14 ? 1.35 - t * 2.5 : 1);
    }, ease.linear).then(ok => {
      if (!ok) return;
      mesh.visible = badge.visible = false;
      trail.forEach(mote => { mote.visible = false; });
      flyer.busy = false;
      batch.handoff(target, true);
      this.bounce = 1;
      this.load = Math.min(1, this.load + .08);
      const parcel = this.cargo[this.loadedCount++ % this.cargo.length]!;
      parcel.material = this.parcelMats[batch.color];
      parcel.visible = true;
      playSfx('thud');
    });
  }

  /** The departure request is processed after the last batch has entered the bed. */
  driveOff(): void { this.depart = true; }

  /** Menu diorama: spin wheels + road bounce while an outside script moves the truck. */
  setCruising(on: boolean): void { this.driving = on; }

  update(dt: number): void {
    this.clock += dt;
    this.tw.update(dt);
    this.dispatchDelay -= dt;
    const unused = this.flyers.find(flyer => !flyer.busy);
    if (unused && this.dispatchDelay <= 0 && this.deliveries.length) {
      this.ride(unused, this.deliveries.shift()!);
      this.dispatchDelay = this.reduced ? .05 : .21;
    }
    if (this.depart && this.deliveries.length === 0 && this.flyers.every(flyer => !flyer.busy)) {
      this.depart = false;
      if (!this.reduced) {
        this.driving = true;
        playSfx('honk');
        const x0 = this.root.position.x;
        void this.tw.to(1.1, t => { this.root.position.x = x0 + t * t * 9; }, ease.linear, .2);
      }
    }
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
    this.tw.cancelAll();
    for (const d of this.disposables) d.dispose();
  }
}

