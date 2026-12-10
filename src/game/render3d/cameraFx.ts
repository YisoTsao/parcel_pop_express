/**
 * Background parallax input in [-1, 1] from tilt or pointer position, plus `punch`: a short
 * zoom-in kick for big clears (D106 A5), decayed by CameraRig every frame.
 */
export const cameraFx = { tiltX: 0, tiltY: 0, punch: 0 };
