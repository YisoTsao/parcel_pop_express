/**
 * Draw-call batching for the board pieces. Every parcel is still a small scene-graph
 * (group -> inner -> core parts) so the existing tweens keep working, but the common parts
 * (body, ink outline, lid stamp, side label) are not drawn one by one: each frame their world
 * matrices are copied into one InstancedMesh per (geometry, material) pair. A 8x8 board goes
 * from ~250 draws to ~20. Parts of a piece flagged `solo` (e.g. while it ink-dissolves with
 * its own material) are drawn normally instead.
 */
import * as THREE from 'three';

interface Bucket {
  mesh: THREE.InstancedMesh;
  n: number;
}

const CAPACITY = 96;
const rel = new THREE.Matrix4();
const inv = new THREE.Matrix4();

export class InstanceBatcher {
  readonly root = new THREE.Group();
  private readonly buckets = new Map<string, Bucket>();
  private castShadow = false;

  setShadows(cast: boolean): void {
    this.castShadow = cast;
    for (const b of this.buckets.values()) b.mesh.castShadow = cast && b.mesh.userData.body === true;
  }

  begin(): void {
    for (const b of this.buckets.values()) b.n = 0;
    inv.copy(this.root.matrixWorld).invert();
  }

  /** Queue one part (already matrixWorld-updated) for drawing this frame. */
  add(part: THREE.Mesh, body = false): void {
    const mat = part.material as THREE.Material;
    const key = `${part.geometry.id}:${mat.id}`;
    let b = this.buckets.get(key);
    if (!b) {
      const mesh = new THREE.InstancedMesh(part.geometry, mat, CAPACITY);
      mesh.frustumCulled = false;
      mesh.renderOrder = part.renderOrder;
      mesh.userData.body = body;
      mesh.castShadow = this.castShadow && body;
      mesh.receiveShadow = body;
      mesh.count = 0;
      b = { mesh, n: 0 };
      this.buckets.set(key, b);
      this.root.add(mesh);
    }
    if (b.n >= CAPACITY) return;
    rel.multiplyMatrices(inv, part.matrixWorld);
    b.mesh.setMatrixAt(b.n++, rel);
  }

  end(): void {
    for (const b of this.buckets.values()) {
      b.mesh.count = b.n;
      b.mesh.visible = b.n > 0;
      if (b.n > 0) b.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Number of draw calls the batched parts cost this frame (for perf logging / tests). */
  get drawCalls(): number {
    let n = 0;
    for (const b of this.buckets.values()) if (b.n > 0) n++;
    return n;
  }

  dispose(): void {
    for (const b of this.buckets.values()) b.mesh.dispose();
    this.buckets.clear();
  }
}
