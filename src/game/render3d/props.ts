/**
 * Scene props: the delivery truck (meow-express-truck-new.glb) that receives collected parcels. (The courier cat is a DOM poster: ui/CatPoster.)
 * Pure presentation: they react to presenter callbacks and never read or change rules.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LoopPath, BELT_CORNER, BELT_SURFACE, beltHalfExtent, deliveryEntry } from './beltPath';
import { boardDims } from './coords';
import type { Color } from '../engine';
import { ease, Tweener } from './tween';
import { playSfx } from '../../shared/audio';
import { buildTruckModel, TRUCK_BED } from './truckModel';
import { makeCanvas, outlineMaterial, outlined, toTexture } from './handcraft';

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
  for (const dx of [-1.55, 1.6]) for (const dz of [-0.85, 0.85]) for (const y of [0, 1.55]) bounds.push(new THREE.Vector3(truck.x + dx, y, truck.z + dz));
  return { truck, bounds };
}

// ---------------------------------------------------------------- truck

export { TRUCK_MODEL_URL } from './truckModel';
const TRUCK_SCALE = 2.4;
/** Cargo bed in truck space (cab-forward model, scaled): floor/rail heights and x span. */
const BED_FLOOR = TRUCK_BED.floor * TRUCK_SCALE;
const BED_RAIL = TRUCK_BED.rail * TRUCK_SCALE;
const BED_X0 = TRUCK_BED.from * TRUCK_SCALE;
const BED_X1 = TRUCK_BED.to * TRUCK_SCALE;
const CARGO_ALONG = 3;
const CARGO_CELLS = 6;
/** One layer in the bed: enough to show the load without piling up (D109). */
const CARGO_LAYERS = 1;

/** Where a parcel tips over the tailgate (side dock) or the near rail (front dock), board space. */
export function truckLip(truck: { x: number; z: number }, side: boolean, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(truck.x - (side ? 1.3 : .55), BED_RAIL + .1, truck.z - (side ? 0 : .78));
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
  private readonly dropTarget = new THREE.Vector3((BED_X0 + BED_X1) / 2, BED_FLOOR + .2, 0);
  private reduced = false;

  /** Own tween runner: prop motion never blocks the board timeline or input. */
  private readonly tw = new Tweener();

  constructor(parcelMats: Record<Color, THREE.Material>, model: THREE.Object3D) {
    this.root.name = 'DispatchTruck';
    const olThin = outlineMaterial(0.007);
    olThin.visible = false;
    this.disposables.push(olThin);

    // the GLB's geometry and materials stay owned by the loader cache: never disposed here
    const truck = buildTruckModel(model);
    truck.scale.setScalar(TRUCK_SCALE);
    this.body.add(truck);
    this.root.add(this.body);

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
    // the bed has 6 cells (3 along × 2 across), one parcel each
    const step = (BED_X1 - BED_X0) / CARGO_ALONG;
    const across = TRUCK_BED.halfWidth * TRUCK_SCALE / 2;
    for (let i = 0; i < CARGO_CELLS * CARGO_LAYERS; i++) {
      const cell = i % CARGO_CELLS;
      const layer = Math.floor(i / CARGO_CELLS);
      const parcel = new THREE.Mesh(miniGeo, parcelMats.R);
      parcel.scale.setScalar(.9);
      parcel.position.set(BED_X0 + step * ((cell % CARGO_ALONG) + .5), BED_FLOOR + .1 + layer * .2, cell < CARGO_ALONG ? -across : across);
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
    this.root.rotation.set(-.12,-.24,0);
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
    const lip = truckLip(this.home, side);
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
      // fill the cells; once full, keep refreshing the top layer
      const n = this.loadedCount++;
      const top = this.cargo.length - CARGO_CELLS;
      const parcel = this.cargo[n < this.cargo.length ? n : top + ((n - this.cargo.length) % CARGO_CELLS)]!;
      parcel.material = this.parcelMats[batch.color];
      parcel.visible = true;
      playSfx('thud');
    });
  }

  /** D106 A7: the truck bounces on its springs when a big combo lands. */
  hop(strength = 1): void {
    this.bounce = Math.max(this.bounce, Math.min(1, strength));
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
  }

  dispose(): void {
    this.tw.cancelAll();
    for (const d of this.disposables) d.dispose();
  }
}

