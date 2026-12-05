import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { QualityProfile } from './quality';
import type { ChapterTheme } from '../../shared/theme';

/** Per chapter: same key/fill structure, only the colour temperature changes (ART_DIRECTION §4). */
const LIGHT: Record<ChapterTheme, { sky: string; ground: string; hemi: number; key: string; keyI: number }> = {
  warehouse: { sky: '#FFF8EC', ground: '#E8C9A0', hemi: 1.55, key: '#FFF1DC', keyI: 1.9 },
  dock: { sky: '#F4FAFF', ground: '#E6CFA6', hemi: 1.6, key: '#FFF6E6', keyI: 1.95 },
  freezer: { sky: '#EEF7FF', ground: '#C9D9E6', hemi: 1.6, key: '#F2F8FF', keyI: 1.8 },
};

/** Warm key light from upper-left-front + soft hemisphere fill. */
export function LightingRig({ profile, theme }: { profile: QualityProfile; theme: ChapterTheme }) {
  const dir = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const l = dir.current;
    if (!l) return;
    l.castShadow = profile.shadowMap > 0;
    if (profile.shadowMap > 0) {
      l.shadow.mapSize.set(profile.shadowMap, profile.shadowMap);
      l.shadow.map?.dispose();
      l.shadow.map = null;
      const cam = l.shadow.camera;
      cam.left = -7;
      cam.right = 7;
      cam.top = 8;
      cam.bottom = -8;
      cam.near = 1;
      cam.far = 40;
      cam.updateProjectionMatrix();
      l.shadow.bias = -0.0008;
      l.shadow.normalBias = 0.02;
      l.shadow.radius = 4;
    }
  }, [profile.shadowMap]);
  const L = LIGHT[theme];
  return (
    <>
      <hemisphereLight args={[L.sky, L.ground, L.hemi]} />
      <directionalLight ref={dir} position={[-4.5, 10, 5.5]} intensity={L.keyI} color={L.key} />
    </>
  );
}
