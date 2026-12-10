/**
 * The delivery truck (D108): a low-poly model built in Blender by scripts/art/truck-build.py.
 * 1 unit long along z with the cab at +z, standing on y = 0; the scene drives it cab-first along
 * +x. Flat colours, one mesh per material, and real window openings with a glass mesh.
 */
import * as THREE from 'three';

export const TRUCK_MODEL_URL = '/art/cat/house/meow-express-truck-lowpoly.glb';

/** Cargo bed in model units (before the turn): floor height, rail height, length (z) and half width (x). */
export const TRUCK_BED = { floor: 0.22, rail: 0.33, from: -0.45, to: 0.08, halfWidth: 0.24 } as const;

/** A cab-forward (+x), 1-unit-long truck. Geometry and materials stay shared with the GLB cache. */
export function buildTruckModel(source: THREE.Object3D): THREE.Group {
  const model = source.clone(true);
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const glass = (o.material as THREE.Material).name === 'Glass';
    o.castShadow = !glass;
    if (glass) {
      (o.material as THREE.Material).depthWrite = false;
      o.renderOrder = 2;
    }
  });
  const root = new THREE.Group();
  // +z (cab) → +x
  root.rotation.y = Math.PI / 2;
  root.add(model);
  return root;
}
