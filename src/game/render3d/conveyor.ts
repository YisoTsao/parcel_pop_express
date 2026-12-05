/** Conveyor belt visuals (v2.2): a painted rubber belt under the line + roller drums at both ends. */
import * as THREE from 'three';
import type { Move } from '../engine';
import { boardToWorld } from './coords';
import { INK, makeCanvas, outlineMaterial, outlined, toTexture, toon, vrand, wobblyLine } from './handcraft';

function beltTexture(): THREE.CanvasTexture {
  const S = 128;
  const [cv, ctx] = makeCanvas(S);
  const rnd = vrand(66);
  ctx.fillStyle = '#4C4853';
  ctx.fillRect(0, 0, S, S);
  // rubber ribs
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 3;
  for (let x = 4; x < S; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x, S - 10);
    ctx.stroke();
  }
  // painted chevron (points to +u)
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = '#F0B83C';
  ctx.lineWidth = 13;
  wobblyLine(ctx, [[44, 30], [84, 64], [44, 98]], rnd, 2.5);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.6;
  wobblyLine(ctx, [[40, 30], [80, 64], [40, 98]], rnd, 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // hazard edges
  for (const y of [0, S - 9]) {
    for (let x = -10; x < S; x += 20) {
      ctx.fillStyle = '#F0B83C';
      ctx.beginPath();
      ctx.moveTo(x, y + 9);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x + 20, y);
      ctx.lineTo(x + 10, y + 9);
      ctx.fill();
    }
  }
  return toTexture(cv, { repeat: true });
}

export class ConveyorView {
  readonly root = new THREE.Group();
  private readonly belts: { tex: THREE.Texture; sign: number; drums: THREE.Mesh[] }[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private clock = 0;
  private push = 0;
  private reduced = false;

  constructor(moves: Move[], W: number, H: number) {
    const drumGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.96, 16);
    const drumMat = toon('#9AA0A8');
    const capMat = toon('#E2654B');
    const ol = outlineMaterial(0.02);
    this.disposables.push(drumGeo, drumMat, capMat, ol);
    for (const m of moves) {
      const row = m.line === 'row';
      const len = (row ? W : H) + 0.1;
      const tex = beltTexture();
      tex.repeat.set(row ? W : H, 1);
      const mat = new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -1 });
      const geo = new THREE.PlaneGeometry(len, 0.96);
      geo.rotateX(-Math.PI / 2);
      this.disposables.push(tex, mat, geo);
      const g = new THREE.Group();
      const plane = new THREE.Mesh(geo, mat);
      plane.position.y = 0.008;
      plane.receiveShadow = true;
      g.add(plane);
      const drums: THREE.Mesh[] = [];
      for (const s of [-1, 1]) {
        const d = outlined(new THREE.Mesh(drumGeo, s > 0 === (m.direction === 'right' || m.direction === 'down') ? capMat : drumMat), ol);
        d.rotation.x = Math.PI / 2;
        d.position.set(s * (len / 2 + 0.32), 0.3, 0);
        drums.push(d);
        g.add(d);
      }
      const w = row ? boardToWorld(m.index, 0) : boardToWorld(0, m.index);
      if (row) g.position.z = w.z;
      else {
        g.rotation.y = -Math.PI / 2;
        g.position.x = w.x;
      }
      // texture u runs along +x of the group; flip for left / up belts
      const forward = m.direction === 'right' || m.direction === 'down';
      if (!forward) plane.rotation.y = Math.PI;
      this.belts.push({ tex, sign: 1, drums });
      this.root.add(g);
    }
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
  }

  /** Called when the belts actually move pieces: one full cell of travel over `dur` seconds. */
  kick(dur: number): void {
    this.push = Math.max(0.01, dur);
    this.pushLeft = 1;
  }
  private pushLeft = 0;

  update(dt: number): void {
    this.clock += dt;
    let v = this.reduced ? 0 : 0.12;
    if (this.pushLeft > 0) {
      const step = Math.min(this.pushLeft, dt / this.push);
      this.pushLeft -= step;
      v += step / Math.max(dt, 1e-4);
    }
    for (const b of this.belts) {
      b.tex.offset.x -= v * dt * b.sign;
      for (const d of b.drums) d.rotation.y -= v * dt * 6;
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
