/**
 * Tiny shared channel for camera juice (combo push-in, hit shake). The presenter writes,
 * the camera rig reads in useFrame. Visual only; nothing here reaches the rules or React state.
 */
export const cameraFx = {
  /** Zoom multiplier offset; decays to 0. */
  push: 0,
  /** Screen shake amplitude in world units; decays to 0. */
  shake: 0,
  /** Background parallax input in [-1, 1] (tilt or pointer). */
  tiltX: 0,
  tiltY: 0,
};

export function kickCamera(push: number, shake = 0): void {
  cameraFx.push = Math.max(cameraFx.push, push);
  cameraFx.shake = Math.max(cameraFx.shake, shake);
}
