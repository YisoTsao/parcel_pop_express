/**
 * Imperative Three.js presenter for the 6x6 board. It owns meshes, tweens and particles,
 * and plays TimelineSteps derived from engine events. It never decides game rules:
 * the logical grid it ends on is exactly the one built from the events, and the caller
 * hard-syncs to nextState.board afterwards.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { applyShiftWith, boardToRows, cloneProgress, findMatches, isFixed, type Color, type Move, type Progress, type StableBoard, type Tile, type TurnEvent } from '../engine';
import { PARCEL_HEX } from '../../shared/parcelStyle';
import { playSfx } from '../../shared/audio';
import type { SharedAssets } from './assets';
import { boardDims, boardToWorld, PARCEL_H, PARCEL_W, PARCEL_Y, setBoardDims, viewAspect } from './coords';
import { ease, Tweener } from './tween';
import { buildTimeline, gridFromBoard, gridRows, IdSource, type PieceGrid, type PieceRef, type PieceSlide, type TimelineStep } from './timelineModel';
import { STAMP_VARIANTS } from './assets';
import { ConveyorView } from './conveyor';
import { INK, KRAFT, hash01, inkRoundRect, makeCanvas, outlineMaterial, outlined, paperGrain, toTexture, toon, vrand, wobblyLine } from './handcraft';
import { Cat, propsLayout, Truck } from './props';

interface Piece {
  id: number;
  tile: Tile;
  group: THREE.Group;
  /** Per-piece hand-placed jitter lives here so animations can own group.rotation. */
  inner: THREE.Group;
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
  glow: THREE.Mesh;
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

const PARTICLE_POOL = 160;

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
/** Marker-pen scribble ring shown on pieces that a release would match. */
function glowTexture(): THREE.CanvasTexture {
  const S = 128;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(271);
  ctx.lineJoin = ctx.lineCap = 'round';
  const loop = (w: number, color: string, r0: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 44; i++) {
      const a = (i / 40) * Math.PI * 2 - 0.4;
      const r = r0 + Math.sin(a * 3) * 2 + i * 0.08;
      pts.push([S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r * 0.96]);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    wobblyLine(ctx, pts, rnd, 2);
    ctx.stroke();
  };
  loop(13, INK, 50);
  loop(8, '#FFE07A', 50);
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
/** Plank texture for the tray (pencil grain on warm wood). */
function woodTexture(seed: number, base: string): THREE.CanvasTexture {
  const S = 256;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(seed);
  paperGrain(ctx, S, S, base, seed, 1.1);
  ctx.strokeStyle = 'rgba(90, 55, 25, 0.28)';
  ctx.lineWidth = 2;
  for (let y = 8; y < S; y += 9 + rnd() * 14) {
    const pts: [number, number][] = [];
    for (let x = 0; x <= S; x += 16) pts.push([x, y + Math.sin(x * 0.02 + y) * 3]);
    wobblyLine(ctx, pts, rnd, 1.2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(58, 42, 34, 0.5)';
  ctx.lineWidth = 3;
  for (const y of [S / 3, (2 * S) / 3]) {
    wobblyLine(ctx, [[0, y], [S, y]], rnd, 1.5);
    ctx.stroke();
  }
  return toTexture(cv, { repeat: true });
}
const tmpObj = new THREE.Object3D();
const tmpColor = new THREE.Color();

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

  private readonly particles: THREE.InstancedMesh;
  private readonly pPos = new Float32Array(PARTICLE_POOL * 3);
  private readonly pVel = new Float32Array(PARTICLE_POOL * 3);
  private readonly pLife = new Float32Array(PARTICLE_POOL);
  private readonly pMax = new Float32Array(PARTICLE_POOL);
  private pNext = 0;
  private pActive = 0;

  private readonly ring: THREE.Mesh;
  private readonly truck: Truck;
  private readonly cat: Cat;
  private propsKey = '';
  private conveyor: ConveyorView | null = null;
  private belts: Move[] = [];
  private goalColors = new Set<Color>();
  private readonly glowGeo: THREE.PlaneGeometry;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private glowClock = 0;
  private previewKey = '';
  private readonly disposables: { dispose(): void }[] = [];
  private tray: THREE.Group | null = null;
  private trayDisposables: { dispose(): void }[] = [];
  private trayKey = '';

  constructor(private readonly assets: SharedAssets) {
    this.glowGeo = new THREE.PlaneGeometry(1.25, 1.25);
    this.glowGeo.rotateX(-Math.PI / 2);
    this.glowMat = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 1, depthWrite: false, toneMapped: false });
    this.disposables.push(this.glowGeo, this.glowMat, this.glowMat.map!);
    this.root.add(this.piecesLayer);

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

    // paper confetti scraps (cel-shaded, tinted per instance)
    const pGeo = new THREE.BoxGeometry(0.16, 0.02, 0.11);
    const pMat = toon('#ffffff');
    this.particles = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL);
    this.particles.frustumCulled = false;
    for (let i = 0; i < PARTICLE_POOL; i++) {
      tmpObj.scale.setScalar(0);
      tmpObj.updateMatrix();
      this.particles.setMatrixAt(i, tmpObj.matrix);
      this.particles.setColorAt(i, tmpColor.set('#ffffff'));
    }
    this.root.add(this.particles);
    this.disposables.push(pGeo, pMat);

    const ringGeo = new THREE.PlaneGeometry(2, 2);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ map: burstTexture(), transparent: true, opacity: 0, depthWrite: false });
    this.disposables.push(ringMat.map!);
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.y = PARCEL_H + 0.05;
    this.ring.visible = false;
    this.root.add(this.ring);
    this.disposables.push(ringGeo, ringMat);

    this.truck = new Truck(this.assets.boxMat);
    this.cat = new Cat();
    this.root.add(this.truck.root, this.truck.flyLayer, this.cat.root);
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
    this.cat.place(l.cat.x, l.cat.y, l.cat.z);
    this.cat.setRestY(l.cat.y);
  }

  /** Level-level presentation data that is not on the board itself. Call before reset(). */
  configure(opts: { conveyors: Move[]; goalColors: Color[] }): void {
    this.belts = opts.conveyors.map((m) => ({ ...m }));
    this.goalColors = new Set(opts.goalColors);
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
    const rimTex = woodTexture(17, '#C98E55');
    const floorTex = woodTexture(23, '#E3BC85');
    floorTex.repeat.set((W + 1) / 3, (H + 1) / 3);
    const wood = toon('#ffffff', { map: rimTex });
    const woodLight = toon('#ffffff', { map: floorTex });
    const ol = outlineMaterial(0.03);
    const base = new RoundedBoxGeometry(W + 1, 0.5, H + 1, 4, 0.2);
    const baseMesh = outlined(new THREE.Mesh(base, woodLight), ol);
    baseMesh.position.y = -0.25;
    baseMesh.receiveShadow = true;
    g.add(baseMesh);
    const rimLong = new RoundedBoxGeometry(W + 1, 0.26, 0.3, 3, 0.1);
    const rimShort = new RoundedBoxGeometry(0.3, 0.26, H + 0.4, 3, 0.1);
    for (const s of [-1, 1]) {
      const a = outlined(new THREE.Mesh(rimLong, wood), ol);
      a.position.set(0, 0.1, s * (H / 2 + 0.35));
      a.castShadow = a.receiveShadow = true;
      const b = outlined(new THREE.Mesh(rimShort, wood), ol);
      b.position.set(s * (W / 2 + 0.35), 0.1, 0);
      b.castShadow = b.receiveShadow = true;
      g.add(a, b);
    }
    const onBelt = (r: number, c: number) => this.belts.some((m) => (m.line === 'row' ? m.index === r : m.index === c));
    const slotGeo = new THREE.PlaneGeometry(0.98, 0.98);
    slotGeo.rotateX(-Math.PI / 2);
    for (let r = 0; r < H; r++)
      for (let c = 0; c < W; c++) {
        const hole = board[r]?.[c]?.kind === 'void';
        if (!hole && onBelt(r, c)) continue;
        const m = new THREE.Mesh(slotGeo, hole ? this.assets.holeMat : this.assets.slotMat);
        const w = boardToWorld(r, c);
        m.position.set(w.x, hole ? 0.02 : 0.004, w.z);
        m.renderOrder = hole ? 1 : 0;
        g.add(m);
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
    this.trayDisposables = [wood, woodLight, rimTex, floorTex, ol, base, rimLong, rimShort, slotGeo, tableGeo, tableMat, ...(conv ? [conv] : [])];
    void KRAFT;
    return g;
  }

  setQuality(opts: { particlesPerBatch: number; shadowMap: number; contactShadows: boolean }): void {
    this.particleCap = opts.particlesPerBatch;
    this.blobShadows = opts.shadowMap === 0 && !opts.contactShadows;
    for (const p of [...this.pieces.values(), ...this.pool]) {
      p.blob.visible = this.blobShadows;
      p.box.castShadow = opts.shadowMap > 0;
    }
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.truck.setReducedMotion(on);
    this.cat.setReducedMotion(on);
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
      const glow = new THREE.Mesh(this.glowGeo, this.glowMat);
      glow.position.y = PARCEL_H / 2 + 0.07;
      glow.renderOrder = 6;
      inner.add(box, outline, top, badge, label, ice, frost, chain, padlock);
      group.add(inner, blob, glow);
      p = { id, tile, group, inner, box, outline, chain, padlock, top, label, blob, badge, ice, frost, glow };
    }
    p.id = id;
    this.applyTile(p, tile);
    p.blob.visible = this.blobShadows && tile.kind !== 'void';
    p.glow.visible = false;
    p.group.scale.set(1, 1, 1);
    p.group.rotation.set(0, 0, 0);
    p.group.visible = tile.kind !== 'void';
    // hand-placed look: every box sits a tiny bit askew (stable per piece, visual only)
    const j = hash01(id);
    p.inner.rotation.set(0, (j - 0.5) * 0.09, 0);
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

  private release(p: Piece): void {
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
    this.cat.reset();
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
    this.dragOffset = 0;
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
    if (row >= 0 || col >= 0) {
      const { width: W, height: H } = boardDims();
      const w = boardToWorld(row >= 0 ? row : (H - 1) / 2, col >= 0 ? col : (W - 1) / 2);
      this.cat.notice(w.x, w.z);
    }
  }

  /**
   * Match preview while dragging: the pieces that would form a line if the drag were released
   * now get a soft glow. Uses the engine's own shift + match functions on the presenter grid;
   * it only previews the first clear (refills are unknown to the player too). null clears it.
   */
  setPreview(move: Move | null): void {
    const key = move ? `${move.line}${move.index}${move.direction}` : '';
    if (key === this.previewKey) return;
    this.previewKey = key;
    for (const p of this.pieces.values()) p.glow.visible = false;
    if (!move || this.grid.some((row) => row.some((r) => !r))) return;
    // shift the piece refs exactly like the engine shifts tiles, so ids line up with the shifted board
    const shifted: PieceGrid = applyShiftWith<PieceRef | null>(this.grid, move, (r) => isFixed(r ? r.tile : null));
    const board = shifted.map((row) => row.map((r) => r!.tile));
    for (const at of findMatches(board)) {
      const piece = this.pieces.get(shifted[at.r]![at.c]!.id);
      if (piece) piece.glow.visible = true;
    }
  }

  setDragOffset(line: DragLine | null, offset: number): void {
    if (this.drag && (!line || this.drag.line !== line.line || this.drag.index !== line.index)) this.layoutLine(this.drag, 0);
    this.drag = line;
    this.dragOffset = line ? offset : 0;
    if (line) this.layoutLine(line, offset);
  }

  /** Spring a cancelled drag back to rest. */
  async releaseDrag(): Promise<void> {
    const line = this.drag;
    const from = this.dragOffset;
    this.setPreview(null);
    this.drag = null;
    this.dragOffset = 0;
    if (!line || from === 0) return;
    const token = this.token;
    await this.tw.to(this.dur(0.16), (t) => {
      if (token === this.token) this.layoutLine(line, from * (1 - t));
    }, ease.outBack);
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

  private dur(s: number): number {
    return this.reducedMotion ? s * 0.12 : s;
  }

  // ---------- turn playback ----------
  async play(events: TurnEvent[], startProgress: Progress, hooks: PlayHooks): Promise<'done' | 'cancelled'> {
    const running = cloneProgress(startProgress);
    const token = ++this.token;
    const alive = () => token === this.token;
    const { steps, grid } = buildTimeline(this.grid, events, this.ids);
    const startOffset = this.dragOffset;
    this.setPreview(null);
    this.drag = null;
    this.dragOffset = 0;
    this.grid = grid;
    let pendingFall: Promise<unknown> | null = null;

    for (const step of steps) {
      if (!alive()) return 'cancelled';
      switch (step.kind) {
        case 'shift':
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
        case 'remove':
          if (step.cascadeIndex >= 2) {
            hooks.onCombo(step.cascadeIndex);
            this.cat.cheer(step.cascadeIndex);
          }
          await this.animRemove(step);
          if (!alive()) return 'cancelled';
          for (const pc of step.removed) if (pc.tile.kind === 'parcel') running.collected[pc.tile.color]++;
          running.cratesCleared += step.crateHits.filter((h) => h.hp <= 0).length;
          running.iceBroken += step.thawed.length;
          running.locksOpened += step.unlocked.length;
          hooks.onProgress(cloneProgress(running));
          break;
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
          this.cat.celebrate();
          await this.animWin();
          void this.truck.driveOff();
          break;
        case 'lost':
          playSfx('lose');
          this.cat.sulk();
          await this.tw.wait(this.dur(0.3));
          break;
      }
    }
    return alive() ? 'done' : 'cancelled';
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
    const D = this.dur(0.18);
    playSfx(step.cascadeIndex >= 2 || step.blasts.length > 0 ? 'combo' : 'pop', Math.max(step.cascadeIndex, step.blasts.length + 1));
    // combo feedback grows with the chain: bigger ring, more particles (still capped by quality)
    const chain = Math.min(4, step.cascadeIndex);
    if ((step.cascadeIndex >= 2 || step.blasts.length > 0) && !this.reducedMotion) this.shockwave(0, 0, 3 + chain);
    for (const b of step.blasts) this.blastFx(b.special, b.origin);
    const total = step.removed.length + step.crateHits.length + step.thawed.length;
    const budget = Math.min(PARTICLE_POOL, Math.round(this.particleCap * (1 + 0.35 * (chain - 1))));
    const perPiece = Math.max(1, Math.floor(budget / Math.max(1, total)));
    const pop = (p: Piece, at: { r: number; c: number }, hex: string) =>
      this.tw
        .to(D, (t) => {
          // 0.9 squash -> 1.1 swell -> vanish
          const s = t < 0.35 ? 1 - 0.1 * (t / 0.35) : t < 0.6 ? 0.9 + 0.25 * ((t - 0.35) / 0.25) : 1.15 * (1 - (t - 0.6) / 0.4);
          p.group.scale.set(s, t < 0.35 ? s * 0.92 : s, s);
        }, ease.linear)
        .then(() => {
          const w = boardToWorld(at.r, at.c);
          this.burst(w.x, w.z, hex, perPiece);
          this.release(p);
        });
    const jobs: Promise<unknown>[] = step.removed.map(({ id, tile, at }) => {
      const p = this.pieces.get(id);
      if (!p) return Promise.resolve(true);
      return pop(p, at, tile.kind === 'parcel' ? PARCEL_HEX[tile.color] : CRATE_HEX);
    });
    // goal-colour parcels hop into the delivery truck (a few per round, visual only)
    let flown = 0;
    for (const { tile, at } of step.removed) {
      if (tile.kind !== 'parcel' || !this.goalColors.has(tile.color) || flown >= 6) continue;
      const w = boardToWorld(at.r, at.c);
      this.truck.catchParcel(new THREE.Vector3(w.x, PARCEL_Y + 0.2, w.z), tile.color, D + flown * 0.05);
      flown++;
    }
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
      this.burst(w.x, w.z, '#E0A93C', Math.max(2, perPiece));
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
      this.burst(w.x, w.z, CRATE_HEX, Math.max(1, perPiece >> 1));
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
      this.burst(w.x, w.z, ICE_HEX, perPiece);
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
      return;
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
    const jobs = step.moves.map(({ id, from, to }) => {
      const p = this.pieces.get(id);
      if (!p) return Promise.resolve(true);
      const z0 = boardToWorld(from.r, from.c).z;
      const z1 = boardToWorld(to.r, to.c).z;
      const D = this.dur(Math.min(0.28, 0.18 + 0.025 * (to.r - from.r)));
      return this.tw.to(D, (t) => {
        p.group.position.z = z0 + (z1 - z0) * t;
      }, this.reducedMotion ? ease.outCubic : ease.outBounce);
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

  private burst(x: number, z: number, hex: string, n: number): void {
    tmpColor.set(hex);
    for (let k = 0; k < n; k++) {
      const i = this.pNext;
      this.pNext = (this.pNext + 1) % PARTICLE_POOL;
      const a = Math.random() * Math.PI * 2; // visual-only randomness; never touches rules
      const sp = 1.6 + Math.random() * 2.2;
      this.pPos.set([x, PARCEL_Y + 0.2, z], i * 3);
      this.pVel.set([Math.cos(a) * sp, 2.6 + Math.random() * 2.4, Math.sin(a) * sp], i * 3);
      this.pLife[i] = this.pMax[i] = 0.45 + Math.random() * 0.25;
      this.particles.setColorAt(i, k % 3 === 0 ? tmpColor.clone().lerp(new THREE.Color('#ffffff'), 0.6) : tmpColor);
    }
    if (this.particles.instanceColor) this.particles.instanceColor.needsUpdate = true;
    this.pActive = PARTICLE_POOL;
  }

  /** Per-frame tick. No React state, no allocations in the hot path. */
  update(dt: number): void {
    const d = Math.min(dt, 1 / 20);
    this.tw.update(d);
    this.layoutProps();
    this.truck.update(d);
    this.cat.update(d);
    this.conveyor?.update(d);
    if (this.previewKey) {
      this.glowClock += d;
      this.glowMat.opacity = this.reducedMotion ? 0.5 : 0.42 + 0.16 * Math.sin(this.glowClock * 7);
    }

    const mat = this.highlight.material as THREE.MeshBasicMaterial;
    mat.opacity += (this.highlightTarget - mat.opacity) * Math.min(1, d * 14);
    this.highlight.visible = mat.opacity > 0.01 && this.highlightRow >= 0;
    const cmat = this.colHighlight.material as THREE.MeshBasicMaterial;
    cmat.opacity += (this.colHighlightTarget - cmat.opacity) * Math.min(1, d * 14);
    this.colHighlight.visible = cmat.opacity > 0.01 && this.highlightCol >= 0;

    if (this.pActive > 0) {
      let any = false;
      for (let i = 0; i < PARTICLE_POOL; i++) {
        const life = this.pLife[i]!;
        if (life <= 0) continue;
        any = true;
        const nl = life - d;
        this.pLife[i] = nl;
        const j = i * 3;
        this.pVel[j + 1] = this.pVel[j + 1]! - 9.8 * d;
        this.pPos[j] = this.pPos[j]! + this.pVel[j]! * d;
        this.pPos[j + 1] = Math.max(0.05, this.pPos[j + 1]! + this.pVel[j + 1]! * d);
        this.pPos[j + 2] = this.pPos[j + 2]! + this.pVel[j + 2]! * d;
        const s = nl > 0 ? Math.min(1, (nl / this.pMax[i]!) * 1.6) : 0;
        tmpObj.position.set(this.pPos[j]!, this.pPos[j + 1]!, this.pPos[j + 2]!);
        tmpObj.rotation.set(nl * 9, nl * 7, 0);
        tmpObj.scale.setScalar(s);
        tmpObj.updateMatrix();
        this.particles.setMatrixAt(i, tmpObj.matrix);
      }
      this.particles.instanceMatrix.needsUpdate = true;
      if (!any) this.pActive = 0;
    }
  }

  get animating(): boolean {
    return this.tw.busy;
  }

  dispose(): void {
    this.token++;
    this.tw.cancelAll();
    for (const d of this.disposables) d.dispose();
    for (const d of this.trayDisposables) d.dispose();
    this.particles.dispose();
    this.truck.dispose();
    this.cat.dispose();
  }
}
