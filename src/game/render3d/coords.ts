/**
 * One world unit per cell, board centred on the origin (TECH_ARCHITECTURE §4).
 * v2.1 boards are 5..8 wide/high; the presenter sets the active size on every reset.
 */
export const CELL = 1;
export const PARCEL_W = 0.86;
export const PARCEL_H = 0.5;
export const PARCEL_Y = PARCEL_H / 2;

let W = 6;
let H = 6;

export function setBoardDims(width: number, height: number): void {
  W = width;
  H = height;
}
export function boardDims(): { width: number; height: number } {
  return { width: W, height: H };
}

export function boardToWorld(r: number, c: number): { x: number; z: number } {
  return { x: (c - (W - 1) / 2) * CELL, z: (r - (H - 1) / 2) * CELL };
}

/** Inverse mapping used by raycast row picking. Returns null outside the board. */
export function worldToCell(x: number, z: number): { r: number; c: number } | null {
  const hx = (W - 1) / 2;
  const hz = (H - 1) / 2;
  const c = Math.round(x / CELL + hx) | 0;
  const r = Math.round(z / CELL + hz) | 0;
  if (r < 0 || r >= H || c < 0 || c >= W) return null;
  if (Math.abs(x) > (hx + 0.5) * CELL || Math.abs(z) > (hz + 0.5) * CELL) return null;
  return { r: r + 0, c: c + 0 };
}

/**
 * Pointer picking (§5.4): like worldToCell, but a press up to `margin` cells outside the tray snaps to the
 * nearest edge cell. The camera looks down at an angle, so the visible front face of the bottom row (and
 * the side faces of the edge columns) project past the tray's top-face rectangle; without this margin the
 * lower half of those faces was a dead zone.
 */
export function worldToCellNear(x: number, z: number, margin = 0.75): { r: number; c: number } | null {
  const hx = (W - 1) / 2;
  const hz = (H - 1) / 2;
  if (Math.abs(x) > (hx + 0.5 + margin) * CELL || Math.abs(z) > (hz + 0.5 + margin) * CELL) return null;
  const c = Math.min(W - 1, Math.max(0, Math.round(x / CELL + hx)));
  const r = Math.min(H - 1, Math.max(0, Math.round(z / CELL + hz)));
  return { r, c };
}

let ASPECT = 0.6;
/** Canvas width / height, published by the camera rig so the props can pick a layout. */
export function setViewAspect(a: number): void {
  ASPECT = a;
}
export function viewAspect(): number {
  return ASPECT;
}
