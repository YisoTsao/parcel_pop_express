/**
 * Shared geometries / materials / canvas textures, created once and reused by every piece.
 * v2.2 "Kraft & Ink" look (ART_DIRECTION §0): cel-shaded cardboard, ink outlines,
 * postage-stamp stickers painted on canvas with off-register ink. No image files.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLORS, type Color, type Special } from '../engine';
import { PARCEL_HEX, PARCEL_INK, PARCEL_SYMBOL } from '../../shared/parcelStyle';
import { PARCEL_H, PARCEL_W } from './coords';
import { INK, KRAFT, PAPER, inkRoundRect, makeCanvas, outlineMaterial, paperGrain, shade, stampPaper, tapeStrip, toTexture, toon, vrand, wobblyLine } from './handcraft';

/** Sticker variants per colour: same symbol, different hand placement. */
export const STAMP_VARIANTS = 3;

/** Side faces: hand-painted colour cardboard with corrugation and a darker painted foot. */
function bodyTexture(color: Color): THREE.CanvasTexture {
  const S = 128;
  const [cv, ctx] = makeCanvas(S);
  const base = PARCEL_HEX[color];
  paperGrain(ctx, S, S, base, 11 + color.charCodeAt(0), 1.3);
  const rnd = vrand(color.charCodeAt(0) * 31);
  ctx.strokeStyle = 'rgba(58,42,34,0.07)';
  ctx.lineWidth = 2;
  for (let x = 6; x < S; x += 7) {
    ctx.beginPath();
    ctx.moveTo(x + rnd(), 0);
    ctx.lineTo(x + rnd() * 2, S);
    ctx.stroke();
  }
  // brushed darker foot (ink pooling at the bottom edge)
  ctx.fillStyle = shade(base, -0.22);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(0, S);
  for (let x = 0; x <= S; x += 8) ctx.lineTo(x, S * 0.8 + rnd() * 8);
  ctx.lineTo(S, S);
  ctx.fill();
  ctx.globalAlpha = 1;
  return toTexture(cv);
}

/** Top: torn kraft tape + perforated postage stamp with the colour symbol, slightly off-register. */
function stampTexture(color: Color, variant: number): THREE.CanvasTexture {
  const S = 256;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(color.charCodeAt(0) * 97 + variant * 13);
  ctx.clearRect(0, 0, S, S);
  tapeStrip(ctx, S * 0.39 + (rnd() - 0.5) * 10, S * 0.22, S, 'rgba(214, 180, 124, 0.9)', rnd);

  ctx.save();
  ctx.translate(S / 2 + (rnd() - 0.5) * 12, S / 2 + (rnd() - 0.5) * 12);
  ctx.rotate((rnd() - 0.5) * 0.2);
  const size = S * 0.6;
  // drop shadow of the sticker (hard, printed-looking)
  ctx.globalAlpha = 0.22;
  stampPaper(ctx, 3, 4, size, INK);
  ctx.globalAlpha = 1;
  stampPaper(ctx, 0, 0, size, PAPER);
  // inner frame
  inkRoundRect(ctx, -size * 0.39, -size * 0.39, size * 0.78, size * 0.78, 6, rnd, 3, PARCEL_INK[color]);
  // symbol: colour fill shifted (misregistered print) + wobbly ink line on top
  const sym = PARCEL_SYMBOL[color];
  const k = (size * 0.62) / 100;
  ctx.translate(-50 * k, -50 * k);
  ctx.scale(k, k);
  const path = new Path2D(sym.fill);
  ctx.save();
  ctx.translate(3.5, 2.5);
  ctx.fillStyle = PARCEL_HEX[color];
  ctx.fill(path);
  ctx.restore();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke(path);
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 3;
  ctx.save();
  ctx.translate(-1.5, 1);
  ctx.stroke(path);
  ctx.restore();
  ctx.globalAlpha = 1;
  if (sym.detail) {
    ctx.lineWidth = 5;
    ctx.stroke(new Path2D(sym.detail));
  }
  ctx.restore();
  return toTexture(cv);
}

/** Front: a hand-written shipping label (scribbles, not a clean barcode). */
function labelTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(128);
  const rnd = vrand(77);
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-0.05);
  ctx.fillStyle = PAPER;
  ctx.fillRect(-58, -30, 116, 60);
  ctx.restore();
  inkRoundRect(ctx, 6, 34, 116, 60, 4, rnd, 2.5);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const [y, w] of [
    [50, 70],
    [64, 92],
    [78, 50],
  ] as const) {
    const pts: [number, number][] = [];
    for (let x = 16; x < 16 + w; x += 6) pts.push([x, y + Math.sin(x * 0.7) * 2.5]);
    wobblyLine(ctx, pts, rnd, 1.5);
    ctx.stroke();
  }
  // little red "fragile" stamp
  ctx.strokeStyle = 'rgba(200, 70, 50, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(100, 72, 11, 0, Math.PI * 2);
  ctx.stroke();
  return toTexture(cv);
}

function blobTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0, 'rgba(58,42,34,0.5)');
  g.addColorStop(1, 'rgba(58,42,34,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

/** Empty slot: a pencil-drawn square pressed into the tray floor. */
function slotTexture(): THREE.CanvasTexture {
  const S = 128;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(5);
  ctx.fillStyle = 'rgba(120, 78, 40, 0.16)';
  ctx.beginPath();
  ctx.roundRect(8, 8, S - 16, S - 16, 18);
  ctx.fill();
  ctx.globalAlpha = 0.35;
  inkRoundRect(ctx, 8, 8, S - 16, S - 16, 18, rnd, 2.5, '#6b4526');
  ctx.globalAlpha = 1;
  return toTexture(cv);
}

/** A hole in an irregular board: dark pit with chipped, ink-lined edge. */
function holeTexture(): THREE.CanvasTexture {
  const S = 128;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(9);
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = '#4A3428';
  ctx.beginPath();
  const pts: [number, number][] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 56 + (rnd() - 0.5) * 6;
    const sq = Math.min(1 / Math.abs(Math.cos(a)), 1 / Math.abs(Math.sin(a)));
    const k = Math.min(sq, 1.25);
    pts.push([64 + Math.cos(a) * r * k * 0.92, 64 + Math.sin(a) * r * k * 0.92]);
  }
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  // inner shade
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, 'rgba(0,0,0,0.35)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  // hatching inside
  ctx.strokeStyle = 'rgba(255,240,210,0.12)';
  ctx.lineWidth = 2;
  for (let k = -S; k < S; k += 12) {
    ctx.beginPath();
    ctx.moveTo(k + 20, 108);
    ctx.lineTo(k + 108, 20);
    ctx.stroke();
  }
  return toTexture(cv);
}

/** Special badge: a cream rubber-stamp disc with hand-inked arrows / a cartoon bomb. */
function specialTexture(kind: Special): THREE.CanvasTexture {
  const S = 256;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(kind.length * 17);
  ctx.clearRect(0, 0, S, S);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  const ring: [number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    ring.push([S / 2 + Math.cos(a) * S * 0.36, S / 2 + Math.sin(a) * S * 0.36]);
  }
  wobblyLine(ctx, ring, rnd, 3);
  ctx.stroke();
  const arrow = (horizontal: boolean) => {
    ctx.save();
    ctx.translate(S / 2, S / 2);
    if (!horizontal) ctx.rotate(Math.PI / 2);
    const L = S * 0.25;
    ctx.strokeStyle = '#C8452F';
    ctx.lineWidth = 16;
    wobblyLine(ctx, [[-L + 12, 0], [L - 12, 0]], rnd, 2);
    ctx.stroke();
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * (L + 4), 0);
      ctx.lineTo(sgn * (L - 32), -28);
      ctx.lineTo(sgn * (L - 32), 28);
      ctx.closePath();
      ctx.fillStyle = '#C8452F';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    // speed ticks
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    for (const y of [-22, 22]) {
      ctx.beginPath();
      ctx.moveTo(-18, y);
      ctx.lineTo(18, y);
      ctx.stroke();
    }
    ctx.restore();
  };
  if (kind === 'rocketRow') arrow(true);
  else if (kind === 'rocketCol') arrow(false);
  else {
    ctx.fillStyle = '#3B3340';
    ctx.beginPath();
    ctx.arc(S * 0.47, S * 0.56, S * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(S * 0.4, S * 0.49, 12, 7, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8A6A3A';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(S * 0.58, S * 0.4);
    ctx.quadraticCurveTo(S * 0.64, S * 0.28, S * 0.72, S * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#F0B83C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rr = i % 2 ? 9 : 22;
      ctx.lineTo(S * 0.74 + Math.cos(a) * rr, S * 0.27 + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  return toTexture(cv);
}

/** Plywood crate lid: pencil grain, torn tape X, stencilled hit count. */
function crateTopTexture(hp: 1 | 2): THREE.CanvasTexture {
  const S = 256;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(hp * 41);
  paperGrain(ctx, S, S, '#C9955A', 300 + hp, 1.2);
  ctx.strokeStyle = 'rgba(90, 55, 25, 0.35)';
  ctx.lineWidth = 2.5;
  for (let y = 16; y < S; y += 22 + rnd() * 10) {
    const pts: [number, number][] = [];
    for (let x = 0; x <= S; x += 16) pts.push([x, y + Math.sin(x * 0.03 + y) * 5]);
    wobblyLine(ctx, pts, rnd, 1.5);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(Math.PI / 4);
  ctx.translate(-S / 2 - 40, -S / 2);
  tapeStrip(ctx, S / 2 + 40 - 24, 48, S, 'rgba(240, 220, 170, 0.95)', rnd);
  ctx.restore();
  if (hp === 2) {
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate(-Math.PI / 4);
    ctx.translate(-S / 2 - 40, -S / 2);
    tapeStrip(ctx, S / 2 + 40 - 24, 48, S, 'rgba(240, 220, 170, 0.95)', rnd);
    ctx.restore();
  }
  inkRoundRect(ctx, 10, 10, S - 20, S - 20, 14, rnd, 5);
  // stencilled numeral on a paper tag
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '900 58px "Courier New", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(hp), S / 2, S / 2 + 3);
  return toTexture(cv);
}

/** Frost lid: hand-drawn crack lines + snowflake doodle. */
function frostTexture(): THREE.CanvasTexture {
  const S = 256;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(123);
  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const pts of [
    [[30, 40], [80, 90], [120, 110]],
    [[120, 110], [110, 160], [100, 210]],
    [[120, 110], [170, 90], [220, 70]],
    [[160, 180], [200, 200], [230, 220]],
  ] as [number, number][][]) {
    wobblyLine(ctx, pts, rnd, 4);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(40, 90, 120, 0.55)';
  ctx.lineWidth = 4;
  inkRoundRect(ctx, 12, 12, S - 24, S - 24, 26, rnd, 4, 'rgba(40, 90, 120, 0.55)');
  return toTexture(cv);
}

/** Chain wrap for locked parcels: steel links across every face (box UV = one face per 0..1). */
function chainTexture(): THREE.CanvasTexture {
  const S = 256;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(404);
  ctx.clearRect(0, 0, S, S);
  const link = (x: number, y: number, horizontal: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    if (!horizontal) ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
    ctx.lineWidth = 12;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#B9BEC4';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-2, -3, 15, 6, 0, Math.PI * 1.1, Math.PI * 1.7);
    ctx.stroke();
    ctx.restore();
  };
  for (let i = 0; i < 8; i++) {
    const t = 16 + i * 32 + (rnd() - 0.5) * 2;
    link(t, S / 2 + (i % 2 ? 0 : 1), true);
  }
  for (let i = 0; i < 8; i++) {
    const t = 16 + i * 32;
    if (Math.abs(t - S / 2) < 20) continue;
    link(S / 2, t, false);
  }
  return toTexture(cv);
}

export interface SharedAssets {
  boxGeo: THREE.BufferGeometry;
  topGeo: THREE.PlaneGeometry;
  labelGeo: THREE.PlaneGeometry;
  blobGeo: THREE.PlaneGeometry;
  boxMat: Record<Color, THREE.Material>;
  topMat: Record<Color, THREE.Material[]>;
  labelMat: THREE.Material;
  blobMat: THREE.MeshBasicMaterial;
  slotMat: THREE.MeshBasicMaterial;
  holeMat: THREE.MeshBasicMaterial;
  specialMat: Record<Special, THREE.Material>;
  crateMat: THREE.Material;
  crateTopMat: Record<1 | 2, THREE.Material>;
  iceGeo: THREE.BufferGeometry;
  iceMat: THREE.MeshStandardMaterial;
  frostMat: THREE.Material;
  chainGeo: THREE.BufferGeometry;
  chainMat: THREE.Material;
  padlockBodyGeo: THREE.BufferGeometry;
  padlockShackleGeo: THREE.BufferGeometry;
  brassMat: THREE.Material;
  steelMat: THREE.Material;
  /** Ink outline for parcels/crates (inverted hull). */
  outlineMat: THREE.Material;
  outlineThinMat: THREE.Material;
  dispose(): void;
}

export function createAssets(): SharedAssets {
  const boxGeo = new RoundedBoxGeometry(PARCEL_W, PARCEL_H, PARCEL_W, 3, 0.1);
  const topGeo = new THREE.PlaneGeometry(PARCEL_W * 0.92, PARCEL_W * 0.92);
  topGeo.rotateX(-Math.PI / 2);
  const labelGeo = new THREE.PlaneGeometry(PARCEL_W * 0.46, PARCEL_W * 0.46);
  const blobGeo = new THREE.PlaneGeometry(1.15, 1.15);
  blobGeo.rotateX(-Math.PI / 2);

  const decal = (map: THREE.Texture, offset = -2) =>
    new THREE.MeshBasicMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: offset, depthWrite: false });

  const boxMat = {} as Record<Color, THREE.Material>;
  const topMat = {} as Record<Color, THREE.Material[]>;
  for (const c of COLORS) {
    boxMat[c] = toon('#ffffff', { map: bodyTexture(c) });
    topMat[c] = Array.from({ length: STAMP_VARIANTS }, (_, v) => decal(stampTexture(c, v)));
  }
  const labelMat = decal(labelTexture());
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
  const slotMat = new THREE.MeshBasicMaterial({ map: slotTexture(), transparent: true, depthWrite: false });
  const holeMat = new THREE.MeshBasicMaterial({ map: holeTexture(), transparent: true, depthWrite: false });
  const specialMat: Record<Special, THREE.Material> = {
    rocketRow: decal(specialTexture('rocketRow'), -4),
    rocketCol: decal(specialTexture('rocketCol'), -4),
    bomb: decal(specialTexture('bomb'), -4),
  };
  const crateMat = toon('#B57E48');
  const crateTopMat = { 1: decal(crateTopTexture(1), -4), 2: decal(crateTopTexture(2), -4) };
  const iceGeo = new RoundedBoxGeometry(PARCEL_W + 0.1, PARCEL_H + 0.1, PARCEL_W + 0.1, 3, 0.12);
  const iceMat = new THREE.MeshStandardMaterial({ color: '#CFEFFF', transparent: true, opacity: 0.55, roughness: 0.2, depthWrite: false });
  const frostMat = decal(frostTexture(), -5);
  const chainGeo = new RoundedBoxGeometry(PARCEL_W + 0.04, PARCEL_H + 0.04, PARCEL_W + 0.04, 2, 0.1);
  const chainMat = new THREE.MeshBasicMaterial({ map: chainTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const padlockBodyGeo = new RoundedBoxGeometry(0.3, 0.24, 0.1, 2, 0.04);
  const padlockShackleGeo = new THREE.TorusGeometry(0.09, 0.028, 6, 14, Math.PI);
  const brassMat = toon('#E0A93C');
  const steelMat = toon('#B9BEC4');
  const outlineMat = outlineMaterial(0.028);
  const outlineThinMat = outlineMaterial(0.014);
  void KRAFT;

  return {
    boxGeo,
    topGeo,
    labelGeo,
    blobGeo,
    boxMat,
    topMat,
    labelMat,
    blobMat,
    slotMat,
    holeMat,
    specialMat,
    crateMat,
    crateTopMat,
    iceGeo,
    iceMat,
    frostMat,
    chainGeo,
    chainMat,
    padlockBodyGeo,
    padlockShackleGeo,
    brassMat,
    steelMat,
    outlineMat,
    outlineThinMat,
    dispose() {
      [boxGeo, topGeo, labelGeo, blobGeo, iceGeo, chainGeo, padlockBodyGeo, padlockShackleGeo].forEach((g) => g.dispose());
      const mats: THREE.Material[] = [
        ...Object.values(boxMat),
        ...Object.values(topMat).flat(),
        labelMat,
        blobMat,
        slotMat,
        holeMat,
        ...Object.values(specialMat),
        crateMat,
        crateTopMat[1],
        crateTopMat[2],
        iceMat,
        frostMat,
        chainMat,
        brassMat,
        steelMat,
        outlineMat,
        outlineThinMat,
      ];
      for (const m of mats) {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    },
  };
}
