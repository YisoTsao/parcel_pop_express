/**
 * Imperative Three.js presenter for the 6x6 board. It owns meshes, tweens and particles,
 * and plays TimelineSteps derived from engine events. It never decides game rules:
 * the logical grid it ends on is exactly the one built from the events, and the caller
 * hard-syncs to nextState.board afterwards.
 */
import * as THREE from 'three';
import { applyShiftWith, boardToRows, cloneProgress, findMatches, isFixed, type Color, type Move, type Progress, type StableBoard, type Tile, type TurnEvent } from '../engine';
import { PARCEL_HEX } from '../../shared/parcelStyle';
import { playSfx } from '../../shared/audio';
import type { SharedAssets } from './assets';
import { boardDims, boardToWorld, PARCEL_H, PARCEL_W, PARCEL_Y, setBoardDims, viewAspect } from './coords';
import { ease, Tweener } from './tween';
import { buildTimeline, gridFromBoard, gridRows, IdSource, type PieceGrid, type PieceRef, type PieceSlide, type TimelineStep } from './timelineModel';
import { STAMP_VARIANTS } from './assets';
import { ConveyorView } from './conveyor';
import { roundedSlab } from './beltPath';
import { ClearFx, findRuns, type Run } from './clearFx';
import { cameraFx } from './cameraFx';
import { INK, KRAFT, hash01, inkRoundRect, makeCanvas, outlineMaterial, outlined, toTexture, vrand, wobblyLine } from './handcraft';
import { propsLayout, Truck } from './props';
import { FxSystem } from './fx';
import { InstanceBatcher } from './batcher';
import { makeDissolve, type Dissolvable } from './dissolve';
import { buzz } from '../../shared/haptics';
import { sceneryHandle } from './SceneryLayer';

interface Piece {
  id: number;
  tile: Tile;
  group: THREE.Group;
  /** Per-piece hand-placed jitter lives here so animations can own group.rotation. */
  inner: THREE.Group;
  /** Batched parts (body, outline, lid, label): drawn through the InstanceBatcher unless `solo`. */
  core: THREE.Group;
  solo: boolean;
  /** Would match if the current drag were released: jitter + vermilion ink edge. */
  hot: boolean;
  dissolve: Dissolvable[] | null;
  box: THREE.Mesh;
  outline: THREE.Mesh;
  chain: THREE.Mesh;
  padlock: THREE.Group;
  top: THREE.Mesh;
  label: THREE.Mesh;
  blob: THREE.Mesh;
  badge: THREE.Mesh;
  ice: THREE.Mesh;
  frost: THREE.Mesh;
}

export type DragLine = { line: 'row' | 'col'; index: number };

export interface PlayHooks {
  onShift(): void;
  /** Running objective progress, advanced as clears are shown. */
  onProgress(progress: Progress): void;
  onCombo(n: number): void;
}

const CRATE_HEX = '#B98552';
const ICE_HEX = '#D8F6FF';
const BEAM_POOL = 6;
const STAMP_POOL = 24;
const HOT_INK = '#D2452C';
/** D106 A3: cream pen stroke through matched runs (reads on every parcel colour). */
const RUN_INK = '#FFF4DC';

/** Postmark stamp slammed on a cleared parcel: double ring + date bars + check, in ink red. */
function postmarkTexture(): THREE.CanvasTexture {
  const S = 128;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(4242);
  ctx.strokeStyle = HOT_INK;
  ctx.fillStyle = HOT_INK;
  ctx.lineCap = ctx.lineJoin = 'round';
  const ring = (r: number, w: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      pts.push([S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r]);
    }
    ctx.lineWidth = w;
    wobblyLine(ctx, pts, rnd, 2.5);
    ctx.stroke();
  };
  ring(56, 7);
  ring(44, 3);
  ctx.lineWidth = 10;
  wobblyLine(ctx, [[38, 66], [56, 84], [92, 44]], rnd, 2);
  ctx.stroke();
  // worn ink: knock holes out of the print
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 70; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * S, rnd() * S, 0.8 + rnd() * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(cv);
}

/** Pencil-sketched selection frame around the active line (dashed ink + pale marker wash). */
function rowFrameTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 178;
  const [cv, ctx] = makeCanvas(W, H);
  const rnd = vrand(314);
  ctx.fillStyle = 'rgba(255, 236, 160, 0.28)';
  ctx.beginPath();
  ctx.roundRect(16, 16, W - 32, H - 32, 30);
  ctx.fill();
  ctx.setLineDash([26, 14]);
  inkRoundRect(ctx, 16, 16, W - 32, H - 32, 30, rnd, 9);
  ctx.setLineDash([]);
  return toTexture(cv);
}
/** Comic "pow" burst lines for combos and bombs. */
function burstTexture(): THREE.CanvasTexture {
  const S = 256;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(55);
  ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rnd() * 0.12;
    const r0 = 70 + rnd() * 20;
    const r1 = 112 + rnd() * 12;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(S / 2 + Math.cos(a) * r0, S / 2 + Math.sin(a) * r0);
    ctx.lineTo(S / 2 + Math.cos(a) * r1, S / 2 + Math.sin(a) * r1);
    ctx.stroke();
    ctx.strokeStyle = i % 2 ? '#FFE07A' : '#FFF6E0';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  return toTexture(cv);
}
/** §5.2 pacing: seconds one clear round (pop + fall + refill) takes at chainSpeed 1, and the turn's fixed tail. */
const ROUND_S = 0.62;
const TURN_TAIL_S = 0.3;

/** Rocket streak: speed lines (horizontal along u). */
function streakTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(256, 64);
  const rnd = vrand(99);
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const y = 8 + i * 6 + rnd() * 3;
    const x0 = rnd() * 60;
    const x1 = 256 - rnd() * 60;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    ctx.strokeStyle = i % 3 === 1 ? '#FFE07A' : '#FFF6E0';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  return toTexture(cv);
}
export class BoardView {
  readonly root = new THREE.Group();
  private readonly piecesLayer = new THREE.Group();
  private readonly pieces = new Map<number, Piece>();
  private readonly pool: Piece[] = [];
  private grid: PieceGrid = [];
  private ids = new IdSource();
  private readonly tw = new Tweener();
  private token = 0;
  private reducedMotion = false;
  private particleCap = 32;
  private blobShadows = false;

  private readonly highlight: THREE.Mesh;
  private readonly colHighlight: THREE.Mesh;
  private highlightTarget = 0;
  private colHighlightTarget = 0;
  private highlightRow = -1;
  private highlightCol = -1;
  private drag: DragLine | null = null;
  private dragOffset = 0;
  private readonly beams: THREE.Mesh[] = [];

  private readonly fx = new FxSystem();
  private readonly clearFx: ClearFx;
  /** D106 A4: a colour was cleared (count, world position) — the scene flies "+n" to its goal ticket. */
  onCleared: ((color: Color, count: number, at: THREE.Vector3) => void) | null = null;
  private readonly batcher = new InstanceBatcher();
  private readonly stamps: THREE.Mesh[] = [];
  private readonly hotOutline: THREE.Material;
  /** Freeze-frame for big combos: the timeline pauses, particles keep flying. */
  private hitstop = 0;
  // spring-follow for the dragged line
  private dragVis = 0;
  private dragVel = 0;
  private releasing = false;
  private clock = 0;

  private readonly ring: THREE.Mesh;
  private readonly truck: Truck;
  private readonly propShadows: Record<'truck', THREE.Mesh>;
  private propsKey = '';
  private conveyor: ConveyorView | null = null;
  private belts: Move[] = [];
  private previewKey = '';
  private readonly disposables: { dispose(): void }[] = [];
  private tray: THREE.Group | null = null;
  private trayDisposables: { dispose(): void }[] = [];
  private trayKey = '';

  constructor(private readonly assets: SharedAssets, truckModel: THREE.Object3D) {
    this.root.add(this.piecesLayer, this.batcher.root, this.fx.root);
    this.hotOutline = outlineMaterial(0.055, HOT_INK);
    this.disposables.push(this.hotOutline, this.fx, this.batcher);
    // postmark stamps (pooled)
    const stampGeo = new THREE.PlaneGeometry(0.8, 0.8);
    stampGeo.rotateX(-Math.PI / 2);
    const stampTex = postmarkTexture();
    this.disposables.push(stampGeo, stampTex);
    this.clearFx = new ClearFx(this.tw, stampTex);
    this.root.add(this.clearFx.root);
    this.disposables.push(this.clearFx);
    for (let i = 0; i < STAMP_POOL; i++) {
      const m = new THREE.Mesh(stampGeo, new THREE.MeshBasicMaterial({ map: stampTex, transparent: true, depthWrite: false, opacity: 0 }));
      m.visible = false;
      m.renderOrder = 9;
      this.stamps.push(m);
      this.root.add(m);
      this.disposables.push(m.material as THREE.Material);
    }

    const hlGeo = new THREE.PlaneGeometry(6.36, 1.1);
    hlGeo.rotateX(-Math.PI / 2);
    const hlMat = new THREE.MeshBasicMaterial({ map: rowFrameTexture(), transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    this.highlight = new THREE.Mesh(hlGeo, hlMat);
    this.highlight.position.y = PARCEL_H + 0.012;
    this.highlight.renderOrder = 1;
    this.root.add(this.highlight);
    const colGeo = hlGeo.clone();
    colGeo.rotateY(Math.PI / 2);
    this.colHighlight = new THREE.Mesh(colGeo, hlMat.clone());
    this.colHighlight.position.y = PARCEL_H + 0.014;
    this.colHighlight.renderOrder = 1;
    this.root.add(this.colHighlight);
    this.disposables.push(hlGeo, hlMat, hlMat.map!, colGeo, this.colHighlight.material as THREE.Material);

    // rocket beams (row / column flashes), reused
    const beamGeo = new THREE.PlaneGeometry(1, 1);
    beamGeo.rotateX(-Math.PI / 2);
    const streak = streakTexture();
    this.disposables.push(streak);
    for (let i = 0; i < BEAM_POOL; i++) {
      const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: streak, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      m.position.y = PARCEL_H + 0.08;
      m.visible = false;
      m.renderOrder = 3;
      this.beams.push(m);
      this.root.add(m);
      this.disposables.push(m.material as THREE.Material);
    }
    this.disposables.push(beamGeo);


    const ringGeo = new THREE.PlaneGeometry(2, 2);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ map: burstTexture(), transparent: true, opacity: 0, depthWrite: false });
    this.disposables.push(ringMat.map!);
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.y = PARCEL_H + 0.05;
    this.ring.visible = false;
    this.root.add(this.ring);
    this.disposables.push(ringGeo, ringMat);

    this.truck = new Truck(this.assets.boxMat, truckModel);
    const shade = assets.blobMat.clone();
    shade.opacity = .62;
    this.disposables.push(shade);
    this.propShadows = {
      truck: new THREE.Mesh(assets.blobGeo,shade),
    };
    this.root.add(this.truck.root, this.truck.flyLayer, ...Object.values(this.propShadows));
    this.layoutProps();
  }

  private layoutProps(): void {
    const { width: W, height: H } = boardDims();
    const aspect = viewAspect();
    const key = `${W}x${H}:${aspect < 1.05 ? 'p' : 'l'}`;
    if (key === this.propsKey) return;
    this.propsKey = key;
    const l = propsLayout(W, H, aspect);
    this.truck.place(l.truck.x, l.truck.z);
    this.propShadows.truck.position.set(l.truck.x,-.513,l.truck.z);
    this.propShadows.truck.scale.set(3.4,1,1.75);
  }

  /** Level-level presentation data that is not on the board itself. Call before reset(). */
  configure(opts: { conveyors: Move[] }): void {
    this.belts = opts.conveyors.map((m) => ({ ...m }));
  }

  /** (Re)build the tray when the board size, holes or belts change; also resizes row/column frames. */
  private ensureTray(board: StableBoard): void {
    const { width: W, height: H } = boardDims();
    const holes = board.map((row) => row.map((t) => (t.kind === 'void' ? '#' : '.')).join('')).join('/');
    const k = `${W}x${H}|${holes}|${JSON.stringify(this.belts)}`;
    if (k === this.trayKey) return;
    this.trayKey = k;
    if (this.tray) {
      this.root.remove(this.tray);
      for (const d of this.trayDisposables) d.dispose();
    }
    this.conveyor = null;
    this.tray = this.buildTray(W, H, board);
    this.root.add(this.tray);
    // frames were authored for 6 cells (6.36 long)
    this.highlight.scale.set((W + 0.36) / 6.36, 1, 1);
    this.colHighlight.scale.set(1, 1, (H + 0.36) / 6.36);
  }

  private buildTray(W: number, H: number, board: StableBoard): THREE.Group {
    const g = new THREE.Group();
    // conveyor-machine deck + one-piece rim (single extrusions: no corner seams)
    const steel = new THREE.MeshStandardMaterial({ color: '#B9B1A8', roughness: .62, metalness: .08 });
    const rimSteel = new THREE.MeshStandardMaterial({ color: '#8E878A', roughness: .45, metalness: .15 });
    const ol = outlineMaterial(.006);
    const edge = .5;
    const base = roundedSlab({ hx: W / 2 + edge, hz: H / 2 + edge, r: .34 }, null, 0.5, 0.04);
    const baseMesh = outlined(new THREE.Mesh(base, steel), ol);
    baseMesh.position.y = -0.5;
    baseMesh.receiveShadow = true;
    g.add(baseMesh);
    const rim = roundedSlab({ hx: W / 2 + edge, hz: H / 2 + edge, r: .34 }, { hx: W / 2 + .24, hz: H / 2 + .24, r: .1 }, 0.2, 0.03);
    const rimMesh = outlined(new THREE.Mesh(rim, rimSteel), ol);
    rimMesh.position.y = -0.02;
    rimMesh.castShadow = rimMesh.receiveShadow = true;
    g.add(rimMesh);
    const onBelt = (r: number, c: number) => this.belts.some((m) => (m.line === 'row' ? m.index === r : m.index === c));
    const slotGeo = new THREE.PlaneGeometry(0.98, 0.98);
    slotGeo.rotateX(-Math.PI / 2);
    // one instanced draw for all slots and one for all holes
    const slots: THREE.Matrix4[] = [];
    const holes: THREE.Matrix4[] = [];
    for (let r = 0; r < H; r++)
      for (let c = 0; c < W; c++) {
        const hole = board[r]?.[c]?.kind === 'void';
        if (!hole && onBelt(r, c)) continue;
        const w = boardToWorld(r, c);
        (hole ? holes : slots).push(new THREE.Matrix4().makeTranslation(w.x, hole ? 0.02 : 0.004, w.z));
      }
    const slotMeshes: THREE.InstancedMesh[] = [];
    for (const [list, mat, order] of [[slots, this.assets.slotMat, 0], [holes, this.assets.holeMat, 1]] as const) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(slotGeo, mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.renderOrder = order;
      im.frustumCulled = false;
      slotMeshes.push(im);
      g.add(im);
    }
    if (this.belts.length) {
      this.conveyor = new ConveyorView(this.belts, W, H);
      this.conveyor.setReducedMotion(this.reducedMotion);
      g.add(this.conveyor.root);
    }
    // soft drop shadow under the tray (the page background shows through the transparent canvas)
    const tableGeo = new THREE.PlaneGeometry(W + 3.6, H + 3.6);
    tableGeo.rotateX(-Math.PI / 2);
    const tableMat = new THREE.MeshBasicMaterial({ map: this.assets.blobMat.map, transparent: true, opacity: 0.45, depthWrite: false });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.set(0.25, -0.5, 0.35);
    g.add(table);
    const conv = this.conveyor;
    this.trayDisposables = [steel, rimSteel, ol, base, rim, slotGeo, tableGeo, tableMat, ...slotMeshes, ...(conv ? [conv] : [])];
    void KRAFT;
    return g;
  }

  setQuality(opts: { particlesPerBatch: number; shadowMap: number; contactShadows: boolean; glow?: boolean }): void {
    this.particleCap = opts.particlesPerBatch;
    this.clearFx.setQuality(!!opts.glow, opts.particlesPerBatch);
    this.fx.budget = Math.min(1.5, opts.particlesPerBatch / 32);
    this.batcher.setShadows(opts.shadowMap > 0);
    this.blobShadows = opts.shadowMap === 0 && !opts.contactShadows;
    for (const p of [...this.pieces.values(), ...this.pool]) {
      p.blob.visible = this.blobShadows;
      p.box.castShadow = opts.shadowMap > 0;
    }
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.clearFx.setReducedMotion(on);
    this.truck.setReducedMotion(on);
    this.conveyor?.setReducedMotion(on);
  }

  // ---------- piece pool ----------
  private acquire(id: number, tile: Tile): Piece {
    let p = this.pool.pop();
    if (!p) {
      const group = new THREE.Group();
      const inner = new THREE.Group();
      const box = new THREE.Mesh(this.assets.boxGeo, this.assets.crateMat);
      box.castShadow = true;
      box.receiveShadow = true;
      const outline = new THREE.Mesh(this.assets.boxGeo, this.assets.outlineMat);
      outline.raycast = () => {};
      const top = new THREE.Mesh(this.assets.topGeo, this.assets.labelMat);
      top.position.y = PARCEL_H / 2 + 0.003;
      top.renderOrder = 2;
      const badge = new THREE.Mesh(this.assets.topGeo, this.assets.specialMat.bomb);
      badge.position.y = PARCEL_H / 2 + 0.006;
      badge.renderOrder = 3;
      const label = new THREE.Mesh(this.assets.labelGeo, this.assets.labelMat);
      label.position.set(0.14, -0.03, 0.86 / 2 + 0.003);
      label.rotation.z = 0.04;
      label.renderOrder = 2;
      const blob = new THREE.Mesh(this.assets.blobGeo, this.assets.blobMat);
      blob.position.y = -PARCEL_Y + 0.008;
      const ice = new THREE.Mesh(this.assets.iceGeo, this.assets.iceMat);
      ice.renderOrder = 4;
      const frost = new THREE.Mesh(this.assets.topGeo, this.assets.frostMat);
      frost.position.y = PARCEL_H / 2 + 0.056;
      frost.renderOrder = 5;
      const chain = new THREE.Mesh(this.assets.chainGeo, this.assets.chainMat);
      chain.renderOrder = 4;
      // padlock hanging on the front face
      const padlock = new THREE.Group();
      const lockBody = outlined(new THREE.Mesh(this.assets.padlockBodyGeo, this.assets.brassMat), this.assets.outlineThinMat);
      const shackle = outlined(new THREE.Mesh(this.assets.padlockShackleGeo, this.assets.steelMat), this.assets.outlineThinMat);
      shackle.position.y = 0.12;
      const keyhole = new THREE.Mesh(new THREE.CircleGeometry(0.03, 8), new THREE.MeshBasicMaterial({ color: INK }));
      keyhole.position.z = 0.052;
      lockBody.add(keyhole);
      padlock.add(lockBody, shackle);
      padlock.position.set(0, 0.02, PARCEL_W / 2 + 0.07);
      const core = new THREE.Group();
      core.add(box, outline, top, label);
      inner.add(core, badge, ice, frost, chain, padlock);
      // the blob shadow is drawn through the batcher; its holder only carries the transform
      const blobHolder = new THREE.Group();
      blobHolder.visible = false;
      blobHolder.add(blob);
      group.add(inner, blobHolder);
      p = { id, tile, group, inner, core, solo: false, hot: false, dissolve: null, box, outline, chain, padlock, top, label, blob, badge, ice, frost };
    }
    p.id = id;
    this.unsolo(p);
    p.hot = false;
    p.outline.material = this.assets.outlineMat;
    p.outline.visible = true;
    p.inner.position.set(0, 0, 0);
    this.applyTile(p, tile);
    p.blob.visible = this.blobShadows && tile.kind !== 'void';
    p.group.scale.set(1, 1, 1);
    p.group.rotation.set(0, 0, 0);
    p.group.visible = tile.kind !== 'void';
    // hand-placed look: every box sits a tiny bit askew (stable per piece, visual only)
    const j = hash01(id);
    p.inner.rotation.set(0, (j - 0.5) * 0.09, 0);
    p.inner.userData.yaw = (j - 0.5) * 0.09;
    p.inner.scale.set(1 + (hash01(id + 7) - 0.5) * 0.035, 1 + (hash01(id + 3) - 0.5) * 0.06, 1);
    this.pieces.set(id, p);
    this.piecesLayer.add(p.group);
    return p;
  }

  /** Swap shared materials / overlays to show a tile. */
  private applyTile(p: Piece, tile: Tile): void {
    p.tile = tile;
    p.chain.visible = p.padlock.visible = false;
    p.padlock.scale.setScalar(1);
    p.padlock.position.y = 0.02;
    p.padlock.rotation.set(0, 0, 0);
    if (tile.kind === 'void') {
      p.group.visible = false;
      return;
    }
    if (tile.kind === 'crate') {
      p.box.material = this.assets.crateMat;
      p.top.material = this.assets.crateTopMat[tile.hp >= 2 ? 2 : 1];
      p.label.visible = false;
      p.badge.visible = false;
      p.ice.visible = p.frost.visible = false;
    } else {
      p.box.material = this.assets.boxMat[tile.color];
      p.top.material = this.assets.topMat[tile.color][Math.floor(hash01(p.id + 11) * STAMP_VARIANTS)]!;
      p.label.visible = true;
      p.badge.visible = !!tile.special;
      if (tile.special) p.badge.material = this.assets.specialMat[tile.special];
      p.ice.visible = p.frost.visible = !!tile.ice;
      p.ice.scale.setScalar(1);
      p.frost.scale.setScalar(1);
      p.chain.visible = p.padlock.visible = !!tile.lock;
      p.chain.scale.setScalar(1);
    }
  }

  /** Draw this piece's core parts normally (own materials) instead of through the batcher. */
  private makeSolo(p: Piece): void {
    p.solo = true;
    p.core.visible = true;
  }

  private unsolo(p: Piece): void {
    if (p.dissolve) {
      const orig = p.core.userData.orig as THREE.Material[];
      [p.box, p.top, p.label].forEach((m, i) => (m.material = orig[i]!));
      for (const d of p.dissolve) d.material.dispose();
      p.dissolve = null;
    }
    p.solo = false;
    p.core.visible = false;
  }

  /** Swap the core parts to ink-bleed clones; returns the shared progress uniform setter. */
  private startDissolve(p: Piece): (v: number) => void {
    this.makeSolo(p);
    const parts = [p.box, p.top, p.label];
    const orig = parts.map((m) => m.material as THREE.Material);
    p.core.userData.orig = orig;
    p.dissolve = orig.map((m) => makeDissolve(m));
    parts.forEach((m, i) => (m.material = p.dissolve![i]!.material));
    p.outline.visible = false;
    const ds = p.dissolve;
    return (v: number) => {
      for (const d of ds) d.amount.value = v;
    };
  }

  private release(p: Piece): void {
    this.unsolo(p);
    p.hot = false;
    p.outline.visible = true;
    this.pieces.delete(p.id);
    this.piecesLayer.remove(p.group);
    this.pool.push(p);
  }

  private place(p: Piece, r: number, c: number): void {
    const w = boardToWorld(r, c);
    p.group.position.set(w.x, PARCEL_Y, w.z);
  }

  /** Instantly show `board` (level start, restart, hard sync). Cancels any running timeline. */
  reset(board: StableBoard): void {
    setBoardDims(board[0]?.length ?? 6, board.length);
    this.ensureTray(board);
    this.layoutProps();
    this.truck.reset();
    this.token++;
    this.tw.cancelAll();
    for (const p of [...this.pieces.values()]) this.release(p);
    this.ids = new IdSource();
    this.grid = gridFromBoard(board, this.ids);
    this.grid.forEach((row, r) =>
      row.forEach((ref, c) => {
        if (!ref) return;
        this.place(this.acquire(ref.id, ref.tile), r, c);
      }),
    );
    this.drag = null;
    this.dragOffset = this.dragVis = this.dragVel = 0;
    this.releasing = false;
    this.hitstop = 0;
    this.fx.clear();
    this.clearFx.reset();
    cameraFx.punch = 0;
    for (const st of this.stamps) st.visible = false;
    this.previewKey = '';
    this.ring.visible = false;
    for (const b of this.beams) b.visible = false;
  }

  /** Returns true iff the presenter's logical grid equals `board`. */
  matches(board: StableBoard): boolean {
    return JSON.stringify(gridRows(this.grid)) === JSON.stringify(boardToRows(board));
  }

  // ---------- input feedback ----------
  /** Frame the selected row and (when columns can move) the selected column. -1 hides. */
  setHighlight(row: number, col: number, rowStrength: number, colStrength = rowStrength): void {
    this.highlightRow = row;
    this.highlightCol = col;
    this.highlightTarget = row < 0 ? 0 : rowStrength;
    this.colHighlightTarget = col < 0 ? 0 : colStrength;
    if (row >= 0) this.highlight.position.z = boardToWorld(row, 0).z;
    if (col >= 0) this.colHighlight.position.x = boardToWorld(0, col).x;
  }

  /**
   * Match preview while dragging: the pieces that would form a line if the drag were released
   * now shiver and get a vermilion ink edge. Uses the engine's own shift + match functions on the presenter grid;
   * it only previews the first clear (refills are unknown to the player too). null clears it.
   */
  setPreview(move: Move | null): void {
    const key = move ? `${move.line}${move.index}${move.direction}` : '';
    if (key === this.previewKey) return;
    this.previewKey = key;
    for (const p of this.pieces.values()) this.setHot(p, false);
    if (!move || this.grid.some((row) => row.some((r) => !r))) return;
    // shift the piece refs exactly like the engine shifts tiles, so ids line up with the shifted board
    const shifted: PieceGrid = applyShiftWith<PieceRef | null>(this.grid, move, (r) => isFixed(r ? r.tile : null));
    const board = shifted.map((row) => row.map((r) => r!.tile));
    for (const at of findMatches(board)) {
      const piece = this.pieces.get(shifted[at.r]![at.c]!.id);
      if (piece) this.setHot(piece, true);
    }
    if (this.previewKey && [...this.pieces.values()].some((p) => p.hot)) {
      playSfx('tap');
      buzz('tap');
    }
  }

  private setHot(p: Piece, on: boolean): void {
    if (p.hot === on) return;
    p.hot = on;
    p.outline.material = on ? this.hotOutline : this.assets.outlineMat;
    if (!on) {
      p.inner.position.set(0, 0, 0);
      p.inner.rotation.set(0, (p.inner.userData.yaw as number) ?? 0, 0);
    }
  }

  /**
   * Finger-follow with a spring: the line chases the finger (critically-damped-ish), squashes
   * along the motion, and overshoots a touch when it snaps back. Purely visual.
   */
  setDragOffset(line: DragLine | null, offset: number): void {
    if (this.drag && (!line || this.drag.line !== line.line || this.drag.index !== line.index)) {
      this.layoutLine(this.drag, 0);
      this.dragVis = this.dragVel = 0;
    }
    this.releasing = false;
    this.drag = line;
    this.dragOffset = line ? offset : 0;
    if (line && this.reducedMotion) this.layoutLine(line, offset);
  }

  /** Spring a cancelled drag back to rest. */
  async releaseDrag(): Promise<void> {
    this.setPreview(null);
    if (!this.drag) return;
    this.dragOffset = 0;
    this.releasing = true;
    if (this.reducedMotion) {
      this.layoutLine(this.drag, 0);
      this.drag = null;
      this.releasing = false;
    }
  }

  private stepDragSpring(d: number): void {
    const line = this.drag;
    if (!line || this.reducedMotion) return;
    const k = this.releasing ? 520 : 900;
    const c = this.releasing ? 26 : 52;
    const a = (this.dragOffset - this.dragVis) * k - this.dragVel * c;
    this.dragVel += a * d;
    this.dragVis += this.dragVel * d;
    this.layoutLine(line, this.dragVis);
    // squash & stretch along the drag direction while it moves
    const st = Math.min(0.12, Math.abs(this.dragVel) * 0.02);
    this.forLine(line, (p) => {
      if (line.line === 'row') p.group.scale.set(1 + st, 1 - st * 0.6, 1 - st * 0.3);
      else p.group.scale.set(1 - st * 0.3, 1 - st * 0.6, 1 + st);
    });
    if (this.releasing && Math.abs(this.dragVis) < 0.002 && Math.abs(this.dragVel) < 0.02) {
      this.layoutLine(line, 0);
      this.forLine(line, (p) => p.group.scale.set(1, 1, 1));
      this.drag = null;
      this.dragVis = this.dragVel = 0;
      this.releasing = false;
    }
  }

  private forLine(line: DragLine, fn: (p: Piece) => void): void {
    const { width: W, height: H } = boardDims();
    for (let k = 0; k < (line.line === 'row' ? W : H); k++) {
      const ref = line.line === 'row' ? this.grid[line.index]?.[k] : this.grid[k]?.[line.index];
      const p = ref && !isFixed(ref.tile) && this.pieces.get(ref.id);
      if (p) fn(p);
    }
  }

  private layoutLine(line: DragLine, offset: number): void {
    const { width: W, height: H } = boardDims();
    for (let k = 0; k < (line.line === 'row' ? W : H); k++) {
      const r = line.line === 'row' ? line.index : k;
      const c = line.line === 'row' ? k : line.index;
      const ref = this.grid[r]?.[c];
      const p = ref && !isFixed(ref.tile) && this.pieces.get(ref.id);
      if (!p) continue;
      const w = boardToWorld(r, c);
      if (line.line === 'row') p.group.position.x = w.x + offset;
      else p.group.position.z = w.z + offset;
    }
  }

  /** Long chains speed up round by round so a x8 cascade never drags (feel, not rules). */
  private chainSpeed = 1;
  /** §5.2 fast-forward: >1 while the player has tapped to hurry the current turn (scales the board timeline). */
  private timeScale = 1;

  private dur(s: number): number {
    return (this.reducedMotion ? s * 0.12 : s) * this.chainSpeed;
  }

  /** Tap during a turn (§5.2): play the rest of it at 5× speed. Scoring is untouched (already committed). */
  fastForward(): void {
    if (!this.playing) return;
    this.timeScale = 5;
    this.hitstop = 0;
  }
  private playing = false;

  // ---------- turn playback ----------
  async play(events: TurnEvent[], startProgress: Progress, hooks: PlayHooks): Promise<'done' | 'cancelled'> {
    const running = cloneProgress(startProgress);
    const token = ++this.token;
    const alive = () => token === this.token;
    this.chainSpeed = 1;
    this.timeScale = 1;
    this.playing = true;
    const { steps, grid } = buildTimeline(this.grid, events, this.ids);
    // §5.2 pacing budget: a whole turn settles within ~2.6 s (≤ 3 s), or ~4.2 s for chains of 6+ (≤ 5 s).
    // Each clear round gets an equal share of what is left; the early rounds keep their full juice.
    const totalRounds = steps.filter((st) => st.kind === 'remove').length;
    const budget = totalRounds >= 6 ? 4.2 : 2.6;
    const t0 = performance.now();
    let round = 0;
    try {
    const startOffset = this.reducedMotion ? this.dragOffset : this.dragVis;
    const dragged = this.drag;
    this.setPreview(null);
    if (dragged) this.forLine(dragged, (p) => p.group.scale.set(1, 1, 1));
    this.drag = null;
    this.dragOffset = this.dragVis = this.dragVel = 0;
    this.releasing = false;
    this.grid = grid;
    let pendingFall: Promise<unknown> | null = null;

    for (const step of steps) {
      if (!alive()) return 'cancelled';
      switch (step.kind) {
        case 'shift':
          this.chainSpeed = 1;
          hooks.onShift();
          playSfx('shift');
          await this.animShift(step.move, step.slides, startOffset);
          break;
        case 'conveyor':
          await this.tw.wait(this.dur(0.12));
          for (const b of step.belts) {
            if (!alive()) return 'cancelled';
            playSfx('shift');
            this.conveyor?.kick(this.dur(0.26));
            await this.animShift(b.move, b.slides, 0, 0.26);
          }
          break;
        case 'remove': {
          round++;
          const decay = Math.max(0.4, Math.pow(0.8, Math.max(0, step.cascadeIndex - 1)));
          const elapsed = (performance.now() - t0) / 1000;
          const fit = (budget - elapsed - TURN_TAIL_S) / ((totalRounds - round + 1) * ROUND_S);
          this.chainSpeed = Math.max(0.12, Math.min(decay, fit));
          if (step.cascadeIndex >= 2) {
            hooks.onCombo(step.cascadeIndex);
          }
          await this.animRemove(step);
          if (!alive()) return 'cancelled';
          for (const pc of step.removed) if (pc.tile.kind === 'parcel') running.collected[pc.tile.color]++;
          running.cratesCleared += step.crateHits.filter((h) => h.hp <= 0).length;
          running.iceBroken += step.thawed.length;
          running.locksOpened += step.unlocked.length;
          hooks.onProgress(cloneProgress(running));
          break;
        }
        case 'fall':
          pendingFall = this.animFall(step);
          if (step.moves.length > 0) await this.tw.wait(this.dur(0.05));
          break;
        case 'spawn':
          await Promise.all([pendingFall, this.animSpawn(step)]);
          pendingFall = null;
          if (alive()) playSfx('land');
          break;
        case 'objectives':
          hooks.onProgress(step.progress);
          break;
        case 'turnEnd':
          break;
        case 'won':
          playSfx('win');
          buzz('win');
          await this.animWin();
          if (alive()) {
            sceneryHandle.current?.boostBelt(1.6);
            const tp = this.truck.root.position;
            this.fx.emit('dust', tp.x - 1.2, 0.1, tp.z + 0.3, 8, ['#F2E6CF', '#E3D5BC']);
            this.fx.emit('confetti', tp.x, 1.6, tp.z, 18, ['#E2654B', '#F0B83C', '#4A86C5', '#5FA97C', '#FFF8EC'], 1.2);
            this.truck.driveOff();
          }
          break;
        case 'lost':
          playSfx('lose');
          buzz('lose');
          await this.tw.wait(this.dur(0.3));
          break;
      }
    }
    return alive() ? 'done' : 'cancelled';
    } finally {
      if (alive()) {
        this.playing = false;
        this.timeScale = 1;
      }
    }
  }

  /** Slides pieces one place along the line loop; the wrapping piece leaves one end and re-enters at the other. */
  private animShift(m: Move, slides: PieceSlide[], startOffset: number, seconds = 0.2): Promise<unknown> {
    const isRow = m.line === 'row';
    const dir = m.direction === 'left' || m.direction === 'up' ? -1 : 1;
    const D = this.dur(seconds);
    const axis = (p: { r: number; c: number }) => {
      const w = boardToWorld(p.r, p.c);
      return isRow ? w.x : w.z;
    };
    const setAxis = (p: Piece, v: number) => {
      if (isRow) p.group.position.x = v;
      else p.group.position.z = v;
    };
    const jobs: Promise<unknown>[] = [];
    for (const sl of slides) {
      const p = this.pieces.get(sl.id);
      if (!p) continue;
      const fromV = axis(sl.from) + startOffset;
      const target = axis(sl.to);
      if (sl.wrap) {
        const outV = axis(sl.from) + dir * 0.9;
        const inV = target - dir * 0.9;
        jobs.push(
          this.tw
            .to(D / 2, (t) => {
              setAxis(p, fromV + (outV - fromV) * t);
              p.group.scale.setScalar(1 - 0.85 * t);
            }, ease.linear)
            .then((ok) =>
              ok
                ? this.tw.to(D / 2, (t) => {
                    setAxis(p, inV + (target - inV) * t);
                    p.group.scale.setScalar(0.15 + 0.85 * t);
                  }, ease.outCubic)
                : false,
            ),
        );
      } else {
        jobs.push(
          this.tw.to(D, (t) => {
            setAxis(p, fromV + (target - fromV) * t);
            const tilt = this.reducedMotion ? 0 : dir * 0.12 * Math.sin(t * Math.PI);
            if (isRow) p.group.rotation.z = -tilt;
            else p.group.rotation.x = tilt;
          }, ease.outBack),
        );
      }
    }
    return Promise.all(jobs);
  }

  private animRemove(step: Extract<TimelineStep, { kind: 'remove' }>): Promise<unknown> {
    const D = this.dur(0.2);
    const chain = Math.max(1, step.cascadeIndex);
    const tier = Math.min(4, chain);
    const big = step.blasts.length > 0;
    // sound climbs the scale with the chain; phones get a matching buzz
    if (chain >= 2 || big) {
      playSfx('combo', chain + step.blasts.length);
      buzz('combo', chain + (big ? 1 : 0));
    } else {
      playSfx('pop', 1);
      buzz('clear');
    }
    playSfx('stamp');
    // tiered juice: x2 ring + push, x3 adds hit-stop + shake + tape, x4 adds ink splats + more of everything
    if (!this.reducedMotion) {
      if (chain >= 2 || big) this.shockwave(0, 0, 3 + tier);
      if ((chain === 3 || chain === 4 || big) && this.chainSpeed > 0.6 && this.timeScale === 1) {
        // the freeze marks reaching a new tier; later rounds of a long chain just keep flowing
        this.hitstop = chain === 4 ? 0.1 : 0.065;
      }
    }
    for (const b of step.blasts) this.blastFx(b.special, b.origin);
    if (chain >= 2 || big) {
      // A5: each new chain round kicks the camera a little harder; A7: the belt and truck react
      if (!this.reducedMotion) cameraFx.punch = Math.max(cameraFx.punch, 0.012 * tier + (big ? 0.012 : 0));
      sceneryHandle.current?.boostBelt(0.5 + 0.2 * tier);
      this.truck.hop(0.5 + 0.15 * tier);
    }
    // A3: ink a stroke through every matched run
    const cleared = step.removed.flatMap(({ tile, at }) => (tile.kind === 'parcel' ? [{ r: at.r, c: at.c, color: tile.color }] : []));
    const runs: Run[] = findRuns(cleared).map((run) => {
      const a = boardToWorld(run.r0, run.c0);
      const b = boardToWorld(run.r1, run.c1);
      return { x0: a.x, z0: a.z, x1: b.x, z1: b.z, ink: RUN_INK };
    });
    this.clearFx.ink(runs, this.dur(0.12), this.dur(0.35));
    // A4: "+n" per colour, from the middle of that colour's cleared cells
    if (this.onCleared) {
      const sums = new Map<Color, { n: number; x: number; z: number }>();
      for (const p of cleared) {
        const w = boardToWorld(p.r, p.c);
        const acc = sums.get(p.color) ?? { n: 0, x: 0, z: 0 };
        acc.n++;
        acc.x += w.x;
        acc.z += w.z;
        sums.set(p.color, acc);
      }
      for (const [color, a] of sums) this.onCleared(color, a.n, new THREE.Vector3(a.x / a.n, PARCEL_H, a.z / a.n));
    }
    const total = step.removed.length + step.crateHits.length + step.thawed.length;
    const budget = Math.min(160, Math.round(this.particleCap * (1 + 0.45 * (tier - 1))));
    const perPiece = Math.max(2, Math.floor(budget / Math.max(1, total)));
    const power = 1 + 0.18 * (tier - 1);

    /** Crates: knock, squash, splinter (tape + dust), gone. */
    const pop = (p: Piece, at: { r: number; c: number }, hex: string) => {
      const cw = boardToWorld(at.r, at.c);
      this.clearFx.flash(cw.x, cw.z, this.dur(0.12));
      return this.tw
        .to(D, (t) => {
          const s = t < 0.35 ? 1 - 0.1 * (t / 0.35) : t < 0.6 ? 0.9 + 0.25 * ((t - 0.35) / 0.25) : 1.15 * (1 - (t - 0.6) / 0.4);
          p.group.scale.set(s, t < 0.35 ? s * 0.92 : s, s);
        }, ease.linear)
        .then(() => {
          const w = boardToWorld(at.r, at.c);
          this.fx.emit('tape', w.x, PARCEL_Y + 0.2, w.z, Math.ceil(perPiece / 2), [hex, '#E3C79A'], power);
          this.fx.emit('dust', w.x, PARCEL_Y, w.z, 3, ['#F2E6CF']);
          this.release(p);
        });
    };

    // Each distinct colour sends one representative parcel per cascade.
    const counts = new Map<Color, number>();
    const dispatched = new Set<Color>();
    for (const { tile } of step.removed) {
      if (tile.kind === 'parcel') counts.set(tile.color, (counts.get(tile.color) ?? 0) + 1);
    }
    const jobs: Promise<unknown>[] = step.removed.map(({ id, tile, at }) => {
      const p = this.pieces.get(id);
      if (!p) return Promise.resolve(true);
      if (tile.kind !== 'parcel') return pop(p, at, CRATE_HEX);
      const w = boardToWorld(at.r, at.c);
      const hex = PARCEL_HEX[tile.color];
      this.clearFx.flash(w.x, w.z, this.dur(0.14));
      this.stampAt(w.x, w.z, D);
      const toTruck = !dispatched.has(tile.color);
      dispatched.add(tile.color);
      return this.tw
        .to(D, (t) => {
          // slam (squash under the stamp) -> pop up -> shrink to parcel-post size
          const k = t < 0.3 ? 1 - 0.16 * Math.sin((t / 0.3) * Math.PI) : 1 - 0.45 * ease.outCubic((t - 0.3) / 0.7);
          p.group.scale.set(k * (t < 0.3 ? 1.08 : 1), k * (t < 0.3 ? 0.8 : 1), k * (t < 0.3 ? 1.08 : 1));
          p.group.position.y = PARCEL_Y + (t < 0.3 ? 0 : 0.25 * ease.outCubic((t - 0.3) / 0.7));
        }, ease.linear)
        .then((ok) => {
          if (!ok) return;
          if (!toTruck) this.clearFx.burst(w.x, w.z, hex, power);
          this.fx.emit('confetti', w.x, PARCEL_Y + 0.3, w.z, perPiece, [hex, '#FFF8EC', hex], power);
          if (tier >= 3) this.fx.emit('tape', w.x, PARCEL_Y + 0.3, w.z, Math.ceil(perPiece / 4), ['#D8B983', '#E9D3A6'], power);
          if (tier >= 3 && !this.reducedMotion) this.fx.emit('ink', w.x, PARCEL_Y + 0.4, w.z, tier >= 4 ? 3 : 1, ['#3A2A22'], power, PARCEL_H + 0.01);
          if (toTruck) {
            this.truck.catchParcel({
              from: p.group.position.clone(),
              color: tile.color,
              count: counts.get(tile.color)!,
              handoff: (point, loaded) => {
                if (!loaded && !this.reducedMotion) this.fx.emit('confetti', point.x, point.y, point.z, 7, ['#ffdf84', '#fff6dc', hex], .7);
              },
            });
            this.release(p);
            return;
          }
          // ink-bleed dissolve: does not hold the timeline (falls can start), released when done
          const set = this.startDissolve(p);
          void this.tw.to(this.dur(0.26), (u) => set(u), ease.inOutCubic).then(() => {
            if (this.pieces.get(p.id) === p) this.release(p);
          });
        });
    });
    for (const u of step.unlocked) {
      const p = this.pieces.get(u.id);
      if (!p || p.tile.kind !== 'parcel') continue;
      const { lock: _lock, ...open } = p.tile;
      playSfx('tap');
      jobs.push(
        this.tw
          .to(this.dur(0.32), (t) => {
            p.padlock.position.y = 0.02 + Math.sin(t * Math.PI) * 0.35 - t * 0.2;
            p.padlock.rotation.z = this.reducedMotion ? 0 : t * 2.4;
            p.padlock.scale.setScalar(1 - t * 0.9);
            p.chain.scale.setScalar(1 + t * 0.3);
          }, ease.outCubic)
          .then(() => this.applyTile(p, open)),
      );
      const w = boardToWorld(u.at.r, u.at.c);
      this.fx.emit('confetti', w.x, PARCEL_Y + 0.3, w.z, Math.max(2, perPiece >> 1), ['#E0A93C', '#B9BEC4'], power);
    }
    for (const h of step.crateHits) {
      const p = this.pieces.get(h.id);
      if (!p) continue;
      if (h.hp <= 0) {
        jobs.push(pop(p, h.at, CRATE_HEX));
        continue;
      }
      // damaged: knock + swap to the 1-hp lid
      jobs.push(
        this.tw.to(D, (t) => {
          p.group.rotation.y = this.reducedMotion ? 0 : Math.sin(t * Math.PI * 3) * 0.15 * (1 - t);
          p.group.scale.setScalar(1 - 0.12 * Math.sin(t * Math.PI));
          if (t >= 0.5 && p.tile.kind === 'crate' && p.tile.hp !== h.hp) this.applyTile(p, { kind: 'crate', hp: h.hp });
        }, ease.linear),
      );
      const w = boardToWorld(h.at.r, h.at.c);
      this.fx.emit('tape', w.x, PARCEL_Y + 0.3, w.z, Math.max(1, perPiece >> 2), [CRATE_HEX, '#E3C79A'], power);
    }
    for (const th of step.thawed) {
      const p = this.pieces.get(th.id);
      if (!p || p.tile.kind !== 'parcel') continue;
      const { ice: _ice, ...thawedTile } = p.tile;
      jobs.push(
        this.tw
          .to(D, (t) => {
            p.ice.scale.setScalar(1 + 0.25 * t);
            p.frost.scale.setScalar(1 + 0.25 * t);
          }, ease.outCubic)
          .then(() => this.applyTile(p, thawedTile)),
      );
      const w = boardToWorld(th.at.r, th.at.c);
      this.fx.emit('confetti', w.x, PARCEL_Y + 0.3, w.z, perPiece, [ICE_HEX, '#FFFFFF'], power);
    }
    for (const cr of step.created) {
      const p = this.pieces.get(cr.id);
      if (!p || p.tile.kind !== 'parcel') continue;
      const tile: Tile = { kind: 'parcel', color: p.tile.color, special: cr.special };
      jobs.push(
        this.tw.to(this.dur(0.26), (t) => {
          if (t >= 0.3 && p.badge.visible === false) this.applyTile(p, tile);
          p.group.scale.setScalar(1 + 0.25 * Math.sin(t * Math.PI));
          p.group.rotation.y = this.reducedMotion ? 0 : t * Math.PI * 2;
        }, ease.outCubic).then(() => {
          p.group.rotation.y = 0;
          this.applyTile(p, tile);
        }),
      );
    }
    return Promise.all(jobs);
  }

  /** Rocket beam across a line, or a ring for a bomb. Visual only. */
  private blastFx(kind: 'rocketRow' | 'rocketCol' | 'bomb', origin: { r: number; c: number }): void {
    const w = boardToWorld(origin.r, origin.c);
    if (kind === 'bomb') {
      this.shockwave(w.x, w.z, 1.6);
      this.clearFx.bigStamp(w.x, w.z, this.dur(0.6));
      this.fx.emit('dust', w.x, PARCEL_Y, w.z, 10, ['#F2E6CF', '#E3D5BC'], 1.4);
      return;
    }
    {
      const { width: W, height: H } = boardDims();
      this.clearFx.rocket(kind === 'rocketRow', w.x, w.z, W / 2, H / 2, this.dur(0.34));
      this.clearFx.glow(w.x, PARCEL_H + 0.3, w.z, 2.4, 0.3);
    }
    const beam = this.beams.find((b) => !b.visible);
    if (!beam) return;
    beam.visible = true;
    const mat = beam.material as THREE.MeshBasicMaterial;
    const horizontal = kind === 'rocketRow';
    beam.position.x = horizontal ? 0 : w.x;
    beam.position.z = horizontal ? w.z : 0;
    void this.tw.to(this.dur(0.32), (t) => {
      const { width: W, height: H } = boardDims();
      const len = ((horizontal ? W : H) + 0.4) * Math.min(1, t * 2.2);
      const thick = 0.75 * (1 - t) + 0.12;
      beam.scale.set(horizontal ? len : thick, 1, horizontal ? thick : len);
      mat.opacity = 0.85 * (1 - t);
      if (t >= 1) beam.visible = false;
    }, ease.outCubic);
  }

  private animFall(step: Extract<TimelineStep, { kind: 'fall' }>): Promise<unknown> {
    let dust = 0;
    const jobs = step.moves.map(({ id, from, to }) => {
      const p = this.pieces.get(id);
      if (!p) return Promise.resolve(true);
      const z0 = boardToWorld(from.r, from.c).z;
      const z1 = boardToWorld(to.r, to.c).z;
      const D = this.dur(Math.min(0.28, 0.18 + 0.025 * (to.r - from.r)));
      const dusty = to.r - from.r >= 2 && dust++ < 6;
      return this.tw
        .to(D, (t) => {
          p.group.position.z = z0 + (z1 - z0) * t;
        }, this.reducedMotion ? ease.outCubic : ease.outBounce)
        .then((ok) => {
          if (ok && dusty) this.fx.emit('dust', p.group.position.x, 0.05, z1 + 0.4, 2, ['#F2E6CF']);
        });
    });
    return Promise.all(jobs);
  }

  private animSpawn(step: Extract<TimelineStep, { kind: 'spawn' }>): Promise<unknown> {
    const jobs = step.pieces.map(({ id, tile, at, dropDistance }) => {
      const p = this.acquire(id, tile);
      const w = boardToWorld(at.r, at.c);
      const z0 = w.z - 0.6 - 0.15 * dropDistance;
      const y0 = PARCEL_Y + 1.6;
      p.group.position.set(w.x, y0, z0);
      p.group.scale.setScalar(0.55);
      const D = this.dur(0.22 + 0.01 * (dropDistance - at.r));
      return this.tw.to(D, (t) => {
        p.group.position.y = y0 + (PARCEL_Y - y0) * t;
        p.group.position.z = z0 + (w.z - z0) * t;
        p.group.scale.setScalar(0.55 + 0.45 * Math.min(1, t * 1.6));
      }, this.reducedMotion ? ease.outCubic : ease.outBounce, this.reducedMotion ? 0 : 0.012 * (dropDistance - 1 - at.r));
    });
    return Promise.all(jobs);
  }

  private async animWin(): Promise<void> {
    if (this.reducedMotion) {
      await this.tw.wait(0.15);
      return;
    }
    const jobs: Promise<unknown>[] = [];
    this.grid.forEach((row, r) =>
      row.forEach((ref, c) => {
        const p = ref && this.pieces.get(ref.id);
        if (!p) return;
        jobs.push(
          this.tw.to(0.42, (t) => {
            p.group.position.y = PARCEL_Y + Math.sin(t * Math.PI) * 0.45;
          }, ease.linear, (r + c) * 0.035),
        );
      }),
    );
    await Promise.all(jobs);
  }

  private shockwave(x = 0, z = 0, size = 4): void {
    this.ring.visible = true;
    this.ring.position.x = x;
    this.ring.position.z = z;
    const mat = this.ring.material as THREE.MeshBasicMaterial;
    void this.tw.to(0.45, (t) => {
      this.ring.scale.setScalar(0.5 + t * size);
      mat.opacity = 0.7 * (1 - t);
      if (t >= 1) this.ring.visible = false;
    }, ease.outCubic);
  }

  /** Red postmark slammed onto a cleared slot; lingers, then fades. */
  private stampAt(x: number, z: number, D: number): void {
    const m = this.stamps.find((st) => !st.visible);
    if (!m) return;
    const mat = m.material as THREE.MeshBasicMaterial;
    m.visible = true;
    m.position.set(x, PARCEL_H + 0.09, z);
    m.rotation.y = (Math.random() - 0.5) * 0.7; // visual-only jitter
    void this.tw
      .to(D * 0.35, (t) => {
        m.scale.setScalar(1.7 - 0.7 * t);
        mat.opacity = 0.95 * t;
      }, ease.outCubic)
      .then(() =>
        this.tw.to(this.dur(0.45), (t) => {
          m.position.y = 0.02;
          mat.opacity = 0.95 * (1 - t);
        }, ease.linear, this.dur(0.08)),
      )
      .then(() => {
        m.visible = false;
      });
  }

  /** Per-frame tick. No React state, no allocations in the hot path. */
  update(dt: number): void {
    // Clamp only real hitches (tab switch); slow devices still finish turns on time instead of in slow motion.
    const d = Math.min(dt, 1 / 15);
    this.clock += d;
    // hit-stop freezes the board timeline only; particles, props and camera keep going
    if (this.hitstop > 0) this.hitstop -= d;
    else this.tw.update(d * this.timeScale);
    this.layoutProps();
    this.truck.update(d);
    this.propShadows.truck.position.x = this.truck.root.position.x;
    this.conveyor?.update(d);
    this.fx.update(d);
    this.stepDragSpring(d);

    const mat = this.highlight.material as THREE.MeshBasicMaterial;
    mat.opacity += (this.highlightTarget - mat.opacity) * Math.min(1, d * 14);
    this.highlight.visible = mat.opacity > 0.01 && this.highlightRow >= 0;
    const cmat = this.colHighlight.material as THREE.MeshBasicMaterial;
    cmat.opacity += (this.colHighlightTarget - cmat.opacity) * Math.min(1, d * 14);
    this.colHighlight.visible = cmat.opacity > 0.01 && this.highlightCol >= 0;

    // "about to match" shiver (pre-release preview)
    if (this.previewKey) {
      for (const p of this.pieces.values()) {
        if (!p.hot) continue;
        const ph = this.clock * 38 + p.id * 1.7;
        const a = this.reducedMotion ? 0 : 0.045;
        p.inner.rotation.set(Math.sin(ph * 1.3) * a * 0.5, ((p.inner.userData.yaw as number) ?? 0) + Math.sin(ph) * a, Math.cos(ph * 0.9) * a);
        p.inner.position.y = this.reducedMotion ? 0.04 : 0.04 + Math.abs(Math.sin(ph * 0.5)) * 0.03;
      }
    }

    // batch the common parts of every piece into instanced draws
    this.root.updateMatrixWorld();
    this.batcher.begin();
    for (const p of this.pieces.values()) {
      if (p.solo || !p.group.visible) continue;
      this.batcher.add(p.box, true);
      if (p.outline.visible) this.batcher.add(p.outline);
      if (p.top.visible) this.batcher.add(p.top);
      if (p.label.visible) this.batcher.add(p.label);
      if (p.blob.visible) this.batcher.add(p.blob);
    }
    this.batcher.end();
  }

  /** Draw calls spent on batched piece parts last frame (perf readout). */
  get batchedDraws(): number {
    return this.batcher.drawCalls;
  }

  get animating(): boolean {
    return this.tw.busy;
  }

  dispose(): void {
    this.token++;
    this.tw.cancelAll();
    for (const d of this.disposables) d.dispose();
    for (const d of this.trayDisposables) d.dispose();
    this.truck.dispose();
  }
}
