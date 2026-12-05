/**
 * "Kraft & Ink" toolkit (ART_DIRECTION v2.2 §0): everything that makes the board look
 * hand-made instead of rendered — cel shading, ink outlines, paper grain and wobbly
 * hand-drawn strokes on canvas. Visual only: nothing here touches game rules, and the
 * randomness is a fixed-seed visual PRNG so every texture is the same on every load.
 */
import * as THREE from 'three';

export const INK = '#3A2A22';
export const PAPER = '#F6EEDC';
export const KRAFT = '#CFA772';

/** Deterministic visual PRNG (mulberry32). Never used for rules. */
export function vrand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Small stable hash for per-piece variation (rotation jitter, sticker variant). */
export function hash01(n: number): number {
  let x = (n * 0x9e3779b1) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

export function toTexture(cv: HTMLCanvasElement, opts: { repeat?: boolean; aniso?: number } = {}): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso ?? 4;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function shade(hex: string, amt: number): string {
  const c = new THREE.Color(hex);
  if (amt >= 0) c.lerp(new THREE.Color('#ffffff'), amt);
  else c.lerp(new THREE.Color(INK), -amt);
  return `#${c.getHexString()}`;
}

/** Paper / cardboard grain: speckles + short fibres over a flat fill. */
export function paperGrain(ctx: CanvasRenderingContext2D, w: number, h: number, base: string, seed: number, strength = 1): void {
  const rnd = vrand(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // large soft blotches: uneven hand-painted pigment
  for (let i = 0; i < 14; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = (0.15 + rnd() * 0.3) * Math.max(w, h);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() > 0.5;
    g.addColorStop(0, light ? `rgba(255,248,230,${0.07 * strength})` : `rgba(58,42,34,${0.05 * strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  // fibres
  ctx.lineCap = 'round';
  for (let i = 0; i < (w * h) / 180; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const a = rnd() * Math.PI;
    const l = 2 + rnd() * 7;
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,250,235,${0.18 * strength})` : `rgba(58,42,34,${0.12 * strength})`;
    ctx.lineWidth = 0.6 + rnd() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // specks
  for (let i = 0; i < (w * h) / 400; i++) {
    ctx.fillStyle = `rgba(58,42,34,${(0.08 + rnd() * 0.12) * strength})`;
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
  }
}

/** A line that wobbles like a pen stroke. */
export function wobblyLine(ctx: CanvasRenderingContext2D, pts: [number, number][], rnd: () => number, jitter = 1.6): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) {
      ctx.moveTo(x + (rnd() - 0.5) * jitter, y + (rnd() - 0.5) * jitter);
      return;
    }
    const [px, py] = pts[i - 1]!;
    const steps = Math.max(2, Math.round(Math.hypot(x - px, y - py) / 14));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      ctx.lineTo(px + (x - px) * t + (rnd() - 0.5) * jitter, py + (y - py) * t + (rnd() - 0.5) * jitter);
    }
  });
}

/** Rounded rectangle outline drawn twice with a slight offset: the "sketched twice" ink look. */
export function inkRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, rnd: () => number, width = 5, color = INK): void {
  const pts: [number, number][] = [];
  const seg = 6;
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  corner(x + w - r, y + h - r, 0);
  corner(x + r, y + h - r, Math.PI / 2);
  corner(x + r, y + r, Math.PI);
  pts.push(pts[0]!);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  wobblyLine(ctx, pts, rnd, width * 0.35);
  ctx.stroke();
  ctx.globalAlpha *= 0.45;
  ctx.lineWidth = width * 0.6;
  ctx.save();
  ctx.translate(1.2, -0.8);
  wobblyLine(ctx, pts, rnd, width * 0.5);
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha /= 0.45;
}

/** Torn-edge strip of packing tape (front to back). */
export function tapeStrip(ctx: CanvasRenderingContext2D, x: number, w: number, h: number, color: string, rnd: () => number): void {
  ctx.beginPath();
  ctx.moveTo(x, 0);
  for (let k = 0; k <= 6; k++) ctx.lineTo(x + (w * k) / 6, k % 2 ? 4 + rnd() * 5 : rnd() * 2);
  for (let k = 0; k <= 6; k++) ctx.lineTo(x + w - (w * k) / 6, h - (k % 2 ? 4 + rnd() * 5 : rnd() * 2));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(58,42,34,0.18)';
  ctx.lineWidth = 1.5;
  for (let y = 10; y < h; y += 9 + rnd() * 10) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y);
    ctx.lineTo(x + w - 3, y + (rnd() - 0.5) * 3);
    ctx.stroke();
  }
}

/** Perforated postage-stamp paper (scalloped edge). */
export function stampPaper(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, fill: string): void {
  const h = size / 2;
  const holes = 7;
  const hr = size / holes / 3.2;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.fillRect(cx - h, cy - h, size, size);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i <= holes; i++) {
    const t = -h + (size * i) / holes;
    for (const [x, y] of [
      [cx + t, cy - h],
      [cx + t, cy + h],
      [cx - h, cy + t],
      [cx + h, cy + t],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, y, hr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ---------- materials ----------

let gradient: THREE.DataTexture | null = null;
/** 3-band cel ramp: shadow / mid / lit. Hard steps = illustrated look. */
export function toonRamp(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

export function toon(color: THREE.ColorRepresentation, extra: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...extra });
}

/**
 * Inverted-hull ink outline: back faces pushed out along the normal, flat ink colour.
 * One shared material per thickness; costs one extra draw per outlined mesh, no post-processing.
 */
export function outlineMaterial(thickness: number, color: string = INK): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.outlineThickness = { value: thickness };
    shader.vertexShader = 'uniform float outlineThickness;\n' + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * outlineThickness;');
  };
  m.customProgramCacheKey = () => `outline-${thickness}`;
  return m;
}

/** Adds an ink outline as a child sharing the mesh's geometry. */
export function outlined<T extends THREE.Mesh>(mesh: T, mat: THREE.Material): T {
  const o = new THREE.Mesh(mesh.geometry, mat);
  o.name = 'outline';
  o.raycast = () => {};
  mesh.add(o);
  return mesh;
}
