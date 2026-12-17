import { Vector3 } from 'three';

/**
 * V7 camera presets for the cat house and shop (docs/MOBILE_V7.md §5). Each preset is a viewing
 * direction (elevation above the floor, azimuth from the front wall's normal) plus how the room box
 * is fitted; the fit itself (fitBox in CatPreview) projects the room box along that direction and
 * sizes the orthographic zoom to the canvas minus the HUD, so no preset relies on a fixed zoom.
 */
export type CameraPreset =
  | 'DesktopLivingCamera'
  | 'MobilePortraitLivingCamera'
  | 'MobileLandscapeLivingCamera'
  | 'FurnitureEditingCamera'
  | 'StreetOverviewCamera'
  | 'CatFollowCamera'
  | 'ShopPreviewCamera';

export interface PresetSpec {
  /** degrees above the horizontal */
  elevation: number;
  /** degrees from straight-on (the front wall's normal) toward +x */
  azimuth: number;
  /**
   * How much of the box may leave the canvas sideways (1 = none). Phone portrait is far narrower than a
   * room, so it lets the garden border and the outer wall ends crop instead of shrinking the room.
   */
  overscan: number;
}

/** Desktop keeps the original V2 angle (6.2, 6.65, 10.7): ~28° down, ~30° round. */
export const PRESETS: Record<CameraPreset, PresetSpec> = {
  DesktopLivingCamera: { elevation: 28.3, azimuth: 30.1, overscan: 1 },
  MobilePortraitLivingCamera: { elevation: 30, azimuth: 21, overscan: 1.22 },
  MobileLandscapeLivingCamera: { elevation: 27, azimuth: 30.1, overscan: 1 },
  FurnitureEditingCamera: { elevation: 50, azimuth: 28, overscan: 1.04 },
  StreetOverviewCamera: { elevation: 34, azimuth: 30.1, overscan: 1 },
  CatFollowCamera: { elevation: 28.3, azimuth: 30.1, overscan: 1 },
  ShopPreviewCamera: { elevation: 12.6, azimuth: 7.5, overscan: 1 },
};

/** The camera sits this far from its target; the camera is orthographic, so only the direction matters. */
export const CAMERA_DISTANCE = 14.04;

export interface PresetContext {
  studio: boolean;
  edit: boolean;
  follow: boolean;
  /** whole-house view (several rooms) */
  whole: boolean;
  width: number;
  height: number;
}

export function pickPreset({ studio, edit, follow, whole, width, height }: PresetContext): CameraPreset {
  if (studio) return 'ShopPreviewCamera';
  if (follow) return 'CatFollowCamera';
  if (edit) return 'FurnitureEditingCamera';
  if (whole) return 'StreetOverviewCamera';
  const portrait = height > width;
  if (portrait && width < 700) return 'MobilePortraitLivingCamera';
  if (!portrait && height <= 580) return 'MobileLandscapeLivingCamera';
  return 'DesktopLivingCamera';
}

/** Offset from the look-at point to the camera. */
export function presetOffset(preset: CameraPreset, out = new Vector3()) {
  const { elevation, azimuth } = PRESETS[preset];
  const e = elevation * Math.PI / 180, a = azimuth * Math.PI / 180;
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(CAMERA_DISTANCE);
}

/** Screen-right and screen-up axes for a preset (orthographic projection basis). */
export function presetBasis(preset: CameraPreset) {
  const forward = presetOffset(preset).negate().normalize();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, forward);
  return { right, up };
}
