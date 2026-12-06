import * as THREE from 'three';

/** Preserve the authored mesh and texture while centring its footprint at ground level. */
export type ArmPose = {
  shoulderX: number;
  shoulderY: number;
  minY: number;
  maxY: number;
  minZ: number;
  radians: number;
};

/** Ease the exported spread arms downward while keeping the torso, head, and tail intact. */
function restPose(mesh: THREE.Mesh, pose: ArmPose): void {
  const geometry = mesh.geometry.clone();
  const vertices = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  for (let index = 0; index < vertices.count; index++) {
    const x = vertices.getX(index);
    const y = vertices.getY(index);
    const z = vertices.getZ(index);
    const armReach = Math.abs(x) - pose.shoulderX;
    if (armReach <= 0 || y <= pose.minY || y >= pose.maxY || z < pose.minZ) continue;
    const influence = THREE.MathUtils.smoothstep(armReach,0,.08);
    const direction = Math.sign(x);
    const angle = pose.radians * influence;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const dy = y - pose.shoulderY;
    vertices.setXYZ(index,
      direction * (pose.shoulderX + armReach * c + dy * s),
      pose.shoulderY + dy * c - armReach * s,
      z);
    if (normals) {
      const nx = normals.getX(index);
      const ny = normals.getY(index);
      normals.setXYZ(index,nx*c + direction*ny*s,ny*c - direction*nx*s,normals.getZ(index));
    }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  mesh.geometry = geometry;
}

export function groundedModel(source: THREE.Object3D, pose: ArmPose | null = null): THREE.Group {
  const model = source.clone(true);
  if (pose) model.traverse(object => { if (object instanceof THREE.Mesh) restPose(object,pose); });
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const height = bounds.max.y - bounds.min.y;
  const unit = new THREE.Group();
  model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
  unit.add(model);
  unit.scale.setScalar(1 / height);
  model.traverse(object => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = false;
    }
  });
  return unit;
}

/** Pose geometry belongs to the figure; materials and textures remain shared with the GLB. */
export function disposePose(figure: THREE.Object3D): void {
  figure.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
}
