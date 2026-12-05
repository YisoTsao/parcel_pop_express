/**
 * Print-shop particles (visual only; Math.random here never touches rules — DECISIONS D13):
 *  confetti  paper scraps that flutter down
 *  tape      torn packing-tape strips
 *  ink       ink drops that splat flat on the boxes and fade
 *  dust      soft paper-dust puffs on landings / truck departure
 * One InstancedMesh per kind (4 draw calls total), fixed pools, no allocation per frame.
 * No glow, no additive blending, no gradients: flat colours + ink, like the rest of the board.
 */
import * as THREE from 'three';
import { INK } from './handcraft';

export type FxKind = 'confetti' | 'tape' | 'ink' | 'dust';

interface Pool {
  mesh: THREE.InstancedMesh;
  n: number;
  pos: Float32Array;
  vel: Float32Array;
  rot: Float32Array;
  spin: Float32Array;
  life: Float32Array;
  max: Float32Array;
  size: Float32Array;
  ground: Float32Array;
  next: number;
  active: boolean;
}

const tmp = new THREE.Object3D();
const col = new THREE.Color();

const POOL_SIZE: Record<FxKind, number> = { confetti: 160, tape: 40, ink: 48, dust: 48 };

export class FxSystem {
  readonly root = new THREE.Group();
  private readonly pools: Record<FxKind, Pool>;
  private readonly disposables: { dispose(): void }[] = [];
  /** Scales every spawn count (quality tier). */
  budget = 1;

  constructor() {
    const confettiGeo = new THREE.PlaneGeometry(0.15, 0.1);
    const tapeGeo = new THREE.PlaneGeometry(0.34, 0.075);
    const inkGeo = new THREE.CircleGeometry(0.07, 9);
    inkGeo.rotateX(-Math.PI / 2);
    const dustGeo = new THREE.IcosahedronGeometry(0.1, 0);
    const paper = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    const tape = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
    const ink = new THREE.MeshBasicMaterial({ color: INK, polygonOffset: true, polygonOffsetFactor: -6, depthWrite: false, transparent: true, opacity: 0.9 });
    const dust = new THREE.MeshBasicMaterial({ color: '#F2E6CF', transparent: true, opacity: 0.85, depthWrite: false });
    this.disposables.push(confettiGeo, tapeGeo, inkGeo, dustGeo, paper, tape, ink, dust);
    const mk = (kind: FxKind, geo: THREE.BufferGeometry, mat: THREE.Material): Pool => {
      const n = POOL_SIZE[kind];
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.frustumCulled = false;
      mesh.renderOrder = kind === 'ink' ? 4 : 8;
      tmp.scale.setScalar(0);
      tmp.updateMatrix();
      for (let i = 0; i < n; i++) {
        mesh.setMatrixAt(i, tmp.matrix);
        mesh.setColorAt(i, col.set('#ffffff'));
      }
      this.root.add(mesh);
      this.disposables.push(mesh);
      return {
        mesh,
        n,
        pos: new Float32Array(n * 3),
        vel: new Float32Array(n * 3),
        rot: new Float32Array(n * 3),
        spin: new Float32Array(n * 3),
        life: new Float32Array(n),
        max: new Float32Array(n),
        size: new Float32Array(n),
        ground: new Float32Array(n),
        next: 0,
        active: false,
      };
    };
    this.pools = {
      confetti: mk('confetti', confettiGeo, paper),
      tape: mk('tape', tapeGeo, tape),
      ink: mk('ink', inkGeo, ink),
      dust: mk('dust', dustGeo, dust),
    };
  }

  /**
   * Spawn `count` particles of a kind at (x, y, z). `power` scales speed (combo tiers).
   * `ground` is the height an ink drop splats onto.
   */
  emit(kind: FxKind, x: number, y: number, z: number, count: number, colors: string[], power = 1, ground = 0.52): void {
    const p = this.pools[kind];
    const n = Math.max(0, Math.round(count * this.budget));
    for (let k = 0; k < n; k++) {
      const i = p.next;
      p.next = (p.next + 1) % p.n;
      const a = Math.random() * Math.PI * 2;
      const j = i * 3;
      p.pos[j] = x + (Math.random() - 0.5) * 0.3;
      p.pos[j + 1] = y;
      p.pos[j + 2] = z + (Math.random() - 0.5) * 0.3;
      let sp = 1;
      let up = 1;
      let life = 0.6;
      let size = 1;
      switch (kind) {
        case 'confetti':
          sp = (1.2 + Math.random() * 2.2) * power;
          up = (2.6 + Math.random() * 2.6) * power;
          life = 0.9 + Math.random() * 0.6;
          size = 0.7 + Math.random() * 0.6;
          break;
        case 'tape':
          sp = (1.0 + Math.random() * 1.6) * power;
          up = (2.2 + Math.random() * 2.0) * power;
          life = 0.9 + Math.random() * 0.5;
          size = 0.7 + Math.random() * 0.6;
          break;
        case 'ink':
          sp = (0.6 + Math.random() * 1.4) * power;
          up = 1.6 + Math.random() * 1.6;
          life = 0.9 + Math.random() * 0.4;
          size = 0.5 + Math.random() * 1.0;
          break;
        case 'dust':
          sp = 0.35 + Math.random() * 0.5;
          up = 0.25 + Math.random() * 0.4;
          life = 0.45 + Math.random() * 0.3;
          size = 0.6 + Math.random() * 0.7;
          break;
      }
      p.vel[j] = Math.cos(a) * sp;
      p.vel[j + 1] = up;
      p.vel[j + 2] = Math.sin(a) * sp;
      p.rot[j] = Math.random() * 6;
      p.rot[j + 1] = Math.random() * 6;
      p.rot[j + 2] = Math.random() * 6;
      const spin = kind === 'ink' || kind === 'dust' ? 0 : 6 + Math.random() * 10;
      p.spin[j] = (Math.random() - 0.5) * spin;
      p.spin[j + 1] = (Math.random() - 0.5) * spin;
      p.spin[j + 2] = (Math.random() - 0.5) * spin;
      p.life[i] = p.max[i] = life;
      p.size[i] = size;
      p.ground[i] = ground;
      p.mesh.setColorAt(i, col.set(colors[k % colors.length] ?? '#ffffff'));
    }
    if (n > 0) {
      if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
      p.active = true;
    }
  }

  update(dt: number): void {
    for (const kind of ['confetti', 'tape', 'ink', 'dust'] as FxKind[]) {
      const p = this.pools[kind];
      if (!p.active) continue;
      let any = false;
      for (let i = 0; i < p.n; i++) {
        const life = p.life[i]!;
        if (life <= 0) continue;
        const nl = life - dt;
        p.life[i] = nl;
        const j = i * 3;
        const t = 1 - Math.max(0, nl) / p.max[i]!; // 0 -> 1
        let s = p.size[i]!;
        if (kind === 'confetti' || kind === 'tape') {
          // flutter: strong drag once falling, side-to-side sway
          p.vel[j + 1] = p.vel[j + 1]! - (p.vel[j + 1]! > 0 ? 9 : 3.2) * dt;
          const drag = Math.exp(-dt * 2.2);
          p.vel[j] = p.vel[j]! * drag + Math.sin((p.rot[j]! + t * 9) * 1.3) * dt * 1.5;
          p.vel[j + 2] = p.vel[j + 2]! * drag;
          s *= nl > 0 ? Math.min(1, (nl / p.max[i]!) * 3) : 0;
        } else if (kind === 'ink') {
          if (p.pos[j + 1]! > p.ground[i]!) {
            p.vel[j + 1] = p.vel[j + 1]! - 12 * dt;
            s *= 0.55;
          } else {
            // splat: stop, flatten, spread a little, then shrink away
            p.pos[j + 1] = p.ground[i]!;
            p.vel[j] = p.vel[j + 2] = p.vel[j + 1] = 0;
            s *= 1.4 * (nl > 0 ? Math.min(1, (nl / p.max[i]!) * 2.5) : 0);
          }
        } else {
          p.vel[j + 1] = p.vel[j + 1]! * Math.exp(-dt * 2);
          p.vel[j] = p.vel[j]! * Math.exp(-dt * 3);
          p.vel[j + 2] = p.vel[j + 2]! * Math.exp(-dt * 3);
          s *= nl > 0 ? Math.sin(Math.min(1, t * 1.1) * Math.PI) * (0.6 + t) : 0;
        }
        p.pos[j] = p.pos[j]! + p.vel[j]! * dt;
        p.pos[j + 1] = Math.max(-0.4, p.pos[j + 1]! + p.vel[j + 1]! * dt);
        p.pos[j + 2] = p.pos[j + 2]! + p.vel[j + 2]! * dt;
        p.rot[j] = p.rot[j]! + p.spin[j]! * dt;
        p.rot[j + 1] = p.rot[j + 1]! + p.spin[j + 1]! * dt;
        p.rot[j + 2] = p.rot[j + 2]! + p.spin[j + 2]! * dt;
        tmp.position.set(p.pos[j]!, p.pos[j + 1]!, p.pos[j + 2]!);
        if (kind === 'ink') tmp.rotation.set(0, p.rot[j]!, 0);
        else tmp.rotation.set(p.rot[j]!, p.rot[j + 1]!, p.rot[j + 2]!);
        tmp.scale.setScalar(Math.max(0, s));
        tmp.updateMatrix();
        p.mesh.setMatrixAt(i, tmp.matrix);
        if (nl > 0) any = true;
      }
      p.mesh.instanceMatrix.needsUpdate = true;
      if (!any) p.active = false;
    }
  }

  clear(): void {
    for (const p of Object.values(this.pools)) {
      p.life.fill(0);
      tmp.scale.setScalar(0);
      tmp.updateMatrix();
      for (let i = 0; i < p.n; i++) p.mesh.setMatrixAt(i, tmp.matrix);
      p.mesh.instanceMatrix.needsUpdate = true;
      p.active = false;
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
