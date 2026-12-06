/**
 * The stage floor under the tray: a tiling chapter surface (warehouse planks, dock concrete,
 * freezer tiles) plus one soft light pool that warms the play area. Canvas-drawn, fixed-seed, no image files. Presentation only.
 */
import * as THREE from 'three';
import type { ChapterTheme } from '../../shared/theme';
import { makeCanvas, shade, toTexture, vrand } from './handcraft';

export const STAGE_FLOOR_Y = -0.53;
const FLOOR_SIZE = 140;
const TEX = 1024;

/** One tile of the floor pattern and how many world units it covers. */
interface FloorPattern {
  draw(ctx: CanvasRenderingContext2D, rnd: () => number): void;
  worldSize: number;
}

/** Fine speckle that tiles cleanly (no large blotches crossing the edges). */
function speckle(ctx: CanvasRenderingContext2D, rnd: () => number, dark: string, light: string, n: number): void {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rnd() > 0.5 ? dark : light;
    ctx.fillRect(rnd() * TEX, rnd() * TEX, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

const PATTERNS: Record<ChapterTheme, FloorPattern> = {
  // four planks across, staggered end joints, grain lines and nail heads
  warehouse: {
    worldSize: 4.4,
    draw(ctx, rnd) {
      const tones = ['#D9B98A', '#D3B07E', '#DDBF92', '#D0AB78', '#D6B485'];
      const pw = TEX / 4;
      for (let i = 0; i < 4; i++) {
        const joint = (0.25 + rnd() * 0.5) * TEX;
        for (const [y0, y1] of [[0, joint], [joint, TEX]] as const) {
          ctx.fillStyle = tones[Math.floor(rnd() * tones.length)]!;
          ctx.fillRect(i * pw, y0, pw, y1 - y0);
          // grain: long, slightly wavy lines along the plank
          for (let g = 0; g < 9; g++) {
            const x = i * pw + 10 + rnd() * (pw - 20);
            ctx.strokeStyle = `rgba(110,70,35,${0.06 + rnd() * 0.08})`;
            ctx.lineWidth = 1 + rnd() * 2;
            ctx.beginPath();
            ctx.moveTo(x, y0);
            for (let y = y0; y <= y1; y += 32) ctx.lineTo(x + Math.sin(y * 0.01 + g) * 3, y);
            ctx.stroke();
          }
          // a knot now and then
          if (rnd() > 0.55) {
            const kx = i * pw + 30 + rnd() * (pw - 60);
            const ky = y0 + 30 + rnd() * Math.max(1, y1 - y0 - 60);
            ctx.strokeStyle = 'rgba(110,70,35,0.22)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(kx, ky, 7 + rnd() * 6, 14 + rnd() * 10, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        // end joint + nails
        ctx.fillStyle = 'rgba(80,50,28,0.24)';
        ctx.fillRect(i * pw, joint - 1.5, pw, 3);
        ctx.fillStyle = 'rgba(70,50,35,0.45)';
        for (const y of [joint - 14, joint + 14]) for (const x of [i * pw + 22, (i + 1) * pw - 22]) ctx.fillRect(x - 3, y - 3, 6, 6);
      }
      speckle(ctx, rnd, 'rgba(90,60,30,0.10)', 'rgba(255,245,225,0.12)', 9000);
      // plank seams
      ctx.fillStyle = 'rgba(80,50,28,0.28)';
      for (let i = 0; i <= 4; i++) ctx.fillRect(i * pw - 1.5, 0, 3, TEX);
    },
  },
  // poured concrete slabs with expansion joints and stains
  dock: {
    worldSize: 6,
    draw(ctx, rnd) {
      ctx.fillStyle = '#D3CDBA';
      ctx.fillRect(0, 0, TEX, TEX);
      for (let i = 0; i < 26; i++) {
        const x = rnd() * TEX;
        const y = rnd() * TEX;
        const r = 30 + rnd() * 90;
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(120,110,90,0.035)' : 'rgba(255,255,245,0.05)';
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      speckle(ctx, rnd, 'rgba(70,65,55,0.16)', 'rgba(255,255,250,0.18)', 14000);
      ctx.fillStyle = 'rgba(70,62,50,0.35)';
      for (const p of [0, TEX / 2]) {
        ctx.fillRect(p - 2, 0, 4, TEX);
        ctx.fillRect(0, p - 2, TEX, 4);
      }
    },
  },
  // pale tiles with grout and a little frost
  freezer: {
    worldSize: 4,
    draw(ctx, rnd) {
      const n = 4;
      const s = TEX / n;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          ctx.fillStyle = shade('#D3E2E6', (rnd() - 0.5) * 0.12);
          ctx.fillRect(x * s, y * s, s, s);
        }
      speckle(ctx, rnd, 'rgba(70,95,110,0.08)', 'rgba(255,255,255,0.35)', 9000);
      ctx.fillStyle = 'rgba(90,115,130,0.35)';
      for (let i = 0; i <= n; i++) {
        ctx.fillRect(i * s - 2, 0, 4, TEX);
        ctx.fillRect(0, i * s - 2, TEX, 4);
      }
    },
  },
};

const POOL: Record<ChapterTheme, { warm: string }> = {
  warehouse: { warm: '255,238,205' },
  dock: { warm: '255,248,230' },
  freezer: { warm: '245,252,255' },
};

/** Radial light pool: warm in the middle, fading out (edge shade is a screen-space CSS vignette). */
function poolTexture(theme: ChapterTheme): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(512);
  const { warm } = POOL[theme];
  const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
  g.addColorStop(0, `rgba(${warm},0.34)`);
  g.addColorStop(0.45, `rgba(${warm},0.14)`);
  g.addColorStop(1, `rgba(${warm},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  return toTexture(cv);
}

export function buildFloor(theme: ChapterTheme, receiveShadow: boolean): { root: THREE.Group; dispose(): void } {
  const root = new THREE.Group();
  root.name = 'StageFloor';
  const pattern = PATTERNS[theme];
  const [cv, ctx] = makeCanvas(TEX);
  pattern.draw(ctx, vrand(theme.length * 977 + 13));
  const map = toTexture(cv, { repeat: true, aniso: 8 });
  map.repeat.set(FLOOR_SIZE / pattern.worldSize, FLOOR_SIZE / pattern.worldSize);
  const geo = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.94 });
  const floor = new THREE.Mesh(geo, mat);
  floor.position.y = STAGE_FLOOR_Y;
  floor.receiveShadow = receiveShadow;

  const poolMap = poolTexture(theme);
  const poolGeo = new THREE.PlaneGeometry(26, 20);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const pool = new THREE.Mesh(poolGeo, poolMat);
  pool.position.set(0, STAGE_FLOOR_Y + 0.002, 0.6);
  pool.renderOrder = -1;

  root.add(floor, pool);
  return {
    root,
    dispose() {
      for (const d of [map, geo, mat, poolMap, poolGeo, poolMat]) d.dispose();
    },
  };
}
