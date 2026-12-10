import { useEffect, useMemo } from 'react';
import { CanvasTexture, Object3D } from 'three';
import { localizeRecord } from '../../shared/i18n';

export type HouseLightPreset = 'day' | 'dusk' | 'night';
export const HOUSE_LIGHT_LABELS: Record<HouseLightPreset, string> = localizeRecord({ day: '白天', dusk: '黃昏', night: '夜晚' });
export const HOUSE_BACKDROPS: Record<HouseLightPreset, [string, string]> = {
  day: ['#e6eee0', '#a7bb9f'],
  dusk: ['#ead8bb', '#b69b8c'],
  night: ['#9faac3', '#535d7a'],
};
const PRESETS = {
  day: { sky: '#f2f7ff', bounce: '#bdc5ad', key: '#fff4e2', fill: '#e6efff', ambient: 2.08, sun: 1.7, window: .26 },
  dusk: { sky: '#fae8db', bounce: '#adb1a5', key: '#ffc58e', fill: '#a1b5ec', ambient: 1.66, sun: 1.51, window: .23 },
  night: { sky: '#cbd9ff', bounce: '#858fa7', key: '#c4d6ff', fill: '#fff0c9', ambient: 1.20, sun: .67, window: .15 },
};
const STUDIO = {
  sky: '#fff4e1', bounce: '#91846f', key: '#fff0d5', fill: '#e5ecff',
  ambient: 1.45, sun: 2.15,
};

function WindowLight({ opacity, color }: { opacity: number; color: string }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d')!;
    context.filter = 'blur(5px)';
    for (const x of [19, 68]) for (const y of [19, 65]) {
      context.fillStyle = '#fff';
      context.fillRect(x, y, 42, 40);
    }
    return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={[-.93, .008, -1.18]} rotation={[-Math.PI / 2, 0, -.56]} raycast={() => null}>
    <planeGeometry args={[3.2, 3.15]} />
    <meshBasicMaterial color={color} map={texture} transparent depthWrite={false} opacity={opacity} />
  </mesh>;
}

/** Area the key light's shadow covers: one room by default, the whole house in the cutaway view. */
export interface ShadowFrame { center: [x: number, z: number]; extent: number }
const ROOM_FRAME: ShadowFrame = { center: [0, 0], extent: 7 };

export function HouseLighting({ preset, studio, quality, frame = ROOM_FRAME, windowLight = true }: {
  preset: HouseLightPreset; studio: boolean; quality: string; frame?: ShadowFrame; windowLight?: boolean;
}) {
  const color = studio ? STUDIO : PRESETS[preset];
  const shadowExtent = studio ? 1.8 : frame.extent;
  const [cx, cz] = studio ? [0, 0] : frame.center;
  // A wider frame spreads the same texels further; give it a bigger map so shadows stay soft, not blocky.
  const base = quality === 'high' ? 1536 : quality === 'low' ? 256 : 768;
  const shadowSize = Math.min(2048, Math.round(base * Math.max(1, shadowExtent / 7) / 256) * 256);
  const target = useMemo(() => new Object3D(), []);
  target.position.set(cx, 0, cz);
  return <>
    <primitive object={target} />
    <hemisphereLight color={color.sky} groundColor={color.bounce} intensity={color.ambient} />
    <directionalLight key={shadowSize} position={studio ? [-3.2, 5.4, 4.5] : [cx - 4, 7, cz - 1.8]} color={color.key} intensity={color.sun}
      target={target}
      castShadow={quality !== 'low'} shadow-mapSize={[shadowSize, shadowSize]} shadow-radius={4}
      shadow-camera-top={shadowExtent} shadow-camera-bottom={-shadowExtent}
      shadow-camera-left={-shadowExtent} shadow-camera-right={shadowExtent}
      shadow-normalBias={studio ? .012 : .024} shadow-bias={-.0001} />
    <directionalLight position={[4, 3, 5]} color={color.fill} intensity={studio ? .67 : preset === 'night' ? 1.05 : .58} />
    {studio && <directionalLight position={[2.1, 3.1, -4]} color="#ffe2ba" intensity={.93} />}
    {!studio && windowLight && <WindowLight opacity={PRESETS[preset].window} color={color.key} />}
    {!studio && preset === 'night' && <pointLight position={[3.53, 1.35, .18]} color="#f9c78d" intensity={4.2} distance={4.1} decay={2} />}
  </>;
}
