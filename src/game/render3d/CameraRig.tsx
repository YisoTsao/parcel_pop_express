import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { boardToWorld, PARCEL_H, setBoardDims, setViewAspect } from './coords';
import { propsLayout } from './props';
import { useLayout } from './layoutStore';
import { useGame } from '../state/gameStore';

const CAM_POS = new THREE.Vector3(0, 9.5, 8.6);
const TARGET = new THREE.Vector3(0, 0, 0);
const SIDE_MARGIN = 0.32;
/** Room above/below the tray for the DOM column arrows. */
const VERT_MARGIN = 0.5;

/**
 * Orthographic, slight-tilt camera that always fits the full tray (never crops the outer
 * ring), recomputed on resize. Also publishes per-row screen anchors for the DOM HUD.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const setRows = useLayout((s) => s.set);
  const W = useGame((s) => s.game?.width ?? 6);
  const H = useGame((s) => s.game?.height ?? 6);

  useLayoutEffect(() => {
    setBoardDims(W, H);
    // tray footprint incl. rim (5×5 … 8×8)
    const HX = W / 2 + 0.5;
    const HZ = H / 2 + 0.5;
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    camera.position.copy(CAM_POS);
    camera.up.set(0, 1, 0);
    camera.lookAt(TARGET);
    camera.near = 0.1;
    camera.far = 100;
    camera.updateMatrixWorld(true);

    // Extents of the tray in camera space (zoom-independent).
    const inv = camera.matrixWorldInverse;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const v = new THREE.Vector3();
    const aspect = size.width / Math.max(1, size.height);
    setViewAspect(aspect);
    const pts: THREE.Vector3[] = [];
    for (const x of [-HX, HX]) for (const y of [-0.5, PARCEL_H + 0.05]) for (const z of [-HZ, HZ]) pts.push(new THREE.Vector3(x, y, z));
    // the truck and the cat must stay in frame too (they are part of the scene, not decoration to crop)
    pts.push(...propsLayout(W, H, aspect).bounds);
    for (const p of pts) {
      v.copy(p).applyMatrix4(inv);
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    }
    const needW = maxX - minX + SIDE_MARGIN * 2;
    const needH = maxY - minY + VERT_MARGIN * 2;
    const zoom = Math.max(10, Math.min(size.width / needW, size.height / needH));
    // centre the tray: shift the camera in its own plane
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    camera.position.copy(CAM_POS).addScaledVector(right, cx).addScaledVector(up, cy);
    camera.left = -size.width / 2;
    camera.right = size.width / 2;
    camera.top = size.height / 2;
    camera.bottom = -size.height / 2;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const toScreen = (x: number, y: number, z: number) => {
      v.set(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
    };
    const rows = Array.from({ length: H }, (_, r) => {
      const z = boardToWorld(r, 0).z;
      const l = toScreen(-HX, PARCEL_H / 2, z);
      const rr = toScreen(HX, PARCEL_H / 2, z);
      const a = toScreen(0, PARCEL_H / 2, z - 0.5);
      const b = toScreen(0, PARCEL_H / 2, z + 0.5);
      return { y: (l.y + rr.y) / 2, left: l.x, right: rr.x, height: Math.abs(b.y - a.y) };
    });
    const cols = Array.from({ length: W }, (_, c) => {
      const x = boardToWorld(0, c).x;
      const t = toScreen(x, PARCEL_H / 2, -(HZ + 0.05));
      const b = toScreen(x, PARCEL_H / 2, HZ + 0.05);
      const l = toScreen(x - 0.5, PARCEL_H / 2, 0);
      const r = toScreen(x + 0.5, PARCEL_H / 2, 0);
      return { x: (t.x + b.x) / 2, topY: t.y, bottomY: b.y, width: Math.abs(r.x - l.x) };
    });
    setRows(rows, cols);
  }, [camera, size.width, size.height, setRows, W, H]);

  return null;
}
