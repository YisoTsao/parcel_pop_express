import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { boardToWorld, PARCEL_H, setBoardDims, setViewAspect } from './coords';
import { propsLayout } from './props';
import { useLayout } from './layoutStore';
import { useGame } from '../state/gameStore';
import { cameraFx } from './cameraFx';

const CAM_POS = new THREE.Vector3(0, 9.5, 8.6);
const TARGET = new THREE.Vector3(0, 0, 0);
const SIDE_MARGIN = 0.32;
/** Room above/below the tray for the DOM column arrows. */
const VERT_MARGIN = 0.5;

/**
 * Orthographic, slight-tilt camera. The canvas is a full-screen stage (scenery behind the DOM
 * HUD), but the tray (+ truck and cat) is always fitted inside the free board rectangle the
 * DOM reports, so the HUD never covers a playable cell and the outer ring is never cropped.
 * Also publishes per-row/column screen anchors for the DOM arrows and E2E.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const setRows = useLayout((s) => s.set);
  const rect = useLayout((s) => s.boardRect);
  const W = useGame((s) => s.game?.width ?? 6);
  const H = useGame((s) => s.game?.height ?? 6);
  const base = useRef({ zoom: 40, pos: new THREE.Vector3() });

  useLayoutEffect(() => {
    setBoardDims(W, H);
    const HX = W / 2 + 0.5;
    const HZ = H / 2 + 0.5;
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    const box = rect && rect.w > 40 && rect.h > 40 ? rect : { x: 0, y: 0, w: size.width, h: size.height };
    camera.position.copy(CAM_POS);
    camera.up.set(0, 1, 0);
    camera.lookAt(TARGET);
    camera.near = 0.1;
    camera.far = 200;
    camera.updateMatrixWorld(true);

    const inv = camera.matrixWorldInverse;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const v = new THREE.Vector3();
    const aspect = box.w / Math.max(1, box.h);
    setViewAspect(aspect);
    const pts: THREE.Vector3[] = [];
    for (const x of [-HX, HX]) for (const y of [-0.5, PARCEL_H + 0.05]) for (const z of [-HZ, HZ]) pts.push(new THREE.Vector3(x, y, z));
    pts.push(...propsLayout(W, H, aspect).bounds);
    for (const p of pts) {
      v.copy(p).applyMatrix4(inv);
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    }
    const needW = maxX - minX + SIDE_MARGIN * 2;
    const needH = maxY - minY + VERT_MARGIN * 2;
    const zoom = Math.max(10, Math.min(box.w / needW, box.h / needH));
    // Put the tray centre at the centre of the free rectangle (not of the full-screen canvas).
    const cx = (minX + maxX) / 2 - (box.x + box.w / 2 - size.width / 2) / zoom;
    const cy = (minY + maxY) / 2 + (box.y + box.h / 2 - size.height / 2) / zoom;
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
    base.current.zoom = zoom;
    base.current.pos.copy(camera.position);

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
  }, [camera, size.width, size.height, setRows, W, H, rect]);

  // Combo push-in + hit shake (decaying springs). Leaves the fitted base untouched.
  const right = useRef(new THREE.Vector3());
  const upv = useRef(new THREE.Vector3());
  const clock = useRef(0);
  useFrame((_, dt) => {
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    const d = Math.min(dt, 1 / 20);
    clock.current += d;
    if (cameraFx.push <= 0.0005 && cameraFx.shake <= 0.0005) {
      if (camera.zoom !== base.current.zoom) {
        camera.zoom = base.current.zoom;
        camera.position.copy(base.current.pos);
        camera.updateProjectionMatrix();
      }
      cameraFx.push = cameraFx.shake = 0;
      return;
    }
    cameraFx.push *= Math.exp(-d * 6);
    cameraFx.shake *= Math.exp(-d * 14);
    camera.zoom = base.current.zoom * (1 + cameraFx.push);
    right.current.setFromMatrixColumn(camera.matrixWorld, 0);
    upv.current.setFromMatrixColumn(camera.matrixWorld, 1);
    const t = clock.current * 55;
    camera.position
      .copy(base.current.pos)
      .addScaledVector(right.current, Math.sin(t) * cameraFx.shake)
      .addScaledVector(upv.current, Math.cos(t * 1.3) * cameraFx.shake * 0.6);
    camera.updateProjectionMatrix();
  });

  return null;
}
