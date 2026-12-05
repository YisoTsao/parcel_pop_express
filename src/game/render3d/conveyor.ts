/** Conveyor belt visuals (v2.2): a painted rubber belt under the line + roller drums at both ends. */
import * as THREE from 'three';
import type { Move } from '../engine';
import { boardToWorld } from './coords';
import { INK, makeCanvas, outlineMaterial, outlined, toTexture, toon, vrand, wobblyLine } from './handcraft';

/** Painted direction arrow for the tray rim at each belt end. */
function arrowTexture(): THREE.CanvasTexture {
  const [cv, ctx] = makeCanvas(128);
  const rnd = vrand(12);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(20, 34);
  ctx.lineTo(70, 34);
  ctx.lineTo(70, 14);
  ctx.lineTo(112, 64);
  ctx.lineTo(70, 114);
  ctx.lineTo(70, 94);
  ctx.lineTo(20, 94);
  ctx.closePath();
  ctx.fillStyle = '#F0B83C';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.lineWidth = 3;
  wobblyLine(ctx, [[30, 50], [60, 50]], rnd, 2);
  ctx.stroke();
  return toTexture(cv);
}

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
  private readonly belts: { texs: THREE.Texture[]; sign: number; drums: THREE.Mesh[] }[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private clock = 0;
  private push = 0;
  private reduced = false;

  constructor(moves: Move[], W: number, H: number) {
    const drumGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.96, 16);
    const drumMat = toon('#9AA0A8');
    const capMat = toon('#E2654B');
    const ol = outlineMaterial(0.02);
    const railGeo = new THREE.BoxGeometry(1, 0.07, 0.06);
    const railMat = toon('#F0B83C');
    const arrowGeo = new THREE.PlaneGeometry(0.5, 0.5);
    arrowGeo.rotateX(-Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({ map: arrowTexture(), transparent: true, depthWrite: false });
    this.disposables.push(drumGeo, drumMat, capMat, ol, railGeo, railMat, arrowGeo, arrowMat, arrowMat.map!);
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
      // raised yellow guide rails between this line and its neighbours: visible even under the parcels
      for (const s of [-1, 1]) {
        const rail = outlined(new THREE.Mesh(railGeo, railMat), ol);
        rail.scale.x = len;
        rail.position.set(0, 0.04, s * 0.5);
        g.add(rail);
      }
      const forwardDir = m.direction === 'right' || m.direction === 'down';
      for (const s of [-1, 1]) {
        const a = new THREE.Mesh(arrowGeo, arrowMat);
        a.position.set(s * (len / 2 + 0.32), 0.25, 0);
        a.rotation.y = forwardDir ? 0 : Math.PI;
        a.renderOrder = 2;
        g.add(a);
      }
      // the belt runs on through the rim: short visible stretches outside the tray, ending in roller drums
      const outGeo = new THREE.PlaneGeometry(0.9, 0.96);
      outGeo.rotateX(-Math.PI / 2);
      const outTex = tex.clone();
      outTex.repeat.set(0.9, 1);
      const outMat = new THREE.MeshBasicMaterial({ map: outTex });
      this.disposables.push(outGeo, outTex, outMat);
      const drums: THREE.Mesh[] = [];
      for (const s of [-1, 1]) {
        const out = new THREE.Mesh(outGeo, outMat);
        out.position.set(s * (len / 2 + 0.95), 0.0, 0);
        if (!forwardDir) out.rotation.y = Math.PI;
        g.add(out);
        const d = outlined(new THREE.Mesh(drumGeo, s > 0 === forwardDir ? capMat : drumMat), ol);
        d.rotation.x = Math.PI / 2;
        d.position.set(s * (len / 2 + 1.42), -0.06, 0);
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
      this.belts.push({ texs: [tex, outTex], sign: 1, drums });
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
      for (const t of b.texs) t.offset.x -= v * dt * b.sign;
      for (const d of b.drums) d.rotation.y -= v * dt * 6;
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
