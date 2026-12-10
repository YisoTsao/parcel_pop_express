import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { boardToWorld, PARCEL_H, setBoardDims, setViewAspect } from './coords';
import { propsLayout } from './props';
import { useLayout } from './layoutStore';
import { useGame } from '../state/gameStore';
import { cameraFx } from './cameraFx';

/** Portrait keeps the steeper tilt (taller rows for thumbs); landscape tilts down less so the
 *  station wall and characters read as a room (ART_002). Both orthographic: no perspective,
 *  so row picking stays exact. */
const CAM_POS_PORTRAIT = new THREE.Vector3(0, 15, 11.72);
const CAM_POS_LANDSCAPE = new THREE.Vector3(0, 15, 15.2);
const TARGET = new THREE.Vector3(0, 0, 0);
const SIDE_MARGIN = 0.2;
/** Room above/below the tray for the DOM column arrows. */
const VERT_MARGIN = 0.35;

/**
 * Orthographic, slight-tilt camera. The canvas is a full-screen stage (scenery behind the DOM
 * HUD), but the tray (+ truck) is always fitted inside the free board rectangle the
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
  const baseZoom = useRef(0);

  useLayoutEffect(() => {
    setBoardDims(W, H);
    const HX = W / 2 + 0.5;
    const HZ = H / 2 + 0.5;
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    const box = rect && rect.w > 40 && rect.h > 40 ? rect : { x: 0, y: 0, w: size.width, h: size.height };
    const CAM_POS = box.w / Math.max(1, box.h) < 1.05 ? CAM_POS_PORTRAIT : CAM_POS_LANDSCAPE;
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
    for (const x of [-HX - .3, HX + .3]) for (const y of [-0.5, PARCEL_H + 0.05]) for (const z of [-HZ - .5, HZ + .5]) pts.push(new THREE.Vector3(x, y, z));
    // Props are mirrored left/right so the tray itself stays centred in the free rectangle.
    for (const b of propsLayout(W, H, aspect).bounds) pts.push(b, new THREE.Vector3(-b.x, b.y, b.z));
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
    baseZoom.current = zoom;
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
  }, [camera, size.width, size.height, setRows, W, H, rect]);

  // D106 A5: big clears punch the zoom in a few percent, then it eases back to the fitted zoom
  useFrame((_, dt) => {
    if (!(camera instanceof THREE.OrthographicCamera) || !baseZoom.current) return;
    if (cameraFx.punch < 0.0005 && camera.zoom === baseZoom.current) return;
    cameraFx.punch *= Math.exp(-Math.min(dt, 1 / 15) * 7);
    if (cameraFx.punch < 0.0005) cameraFx.punch = 0;
    camera.zoom = baseZoom.current * (1 + cameraFx.punch);
    camera.updateProjectionMatrix();
  });

  return null;
}
