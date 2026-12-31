import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { PARCEL_H } from './coords';
import { useGame } from '../state/gameStore';
import { BoardScene } from './BoardScene';
import './loadProgress';
import { CameraRig } from './CameraRig';
import { LightingRig } from './LightingRig';
import { QUALITY, type Quality3D } from './quality';
import { Scenery } from './SceneryLayer';
import { InkPost } from './InkPost';
import { themeFor, type ChapterTheme } from '../../shared/theme';
import { buildFloor } from './floor';
import { StationLayer } from './StationLayer';
import { t } from '../../shared/i18n';
import { TEST_BUILD } from '../../shared/testMode';

function StageFloor({ theme, shadows }: { theme: ChapterTheme; shadows: boolean }) {
  const floor = useMemo(() => buildFloor(theme, shadows), [theme, shadows]);
  useEffect(() => () => floor.dispose(), [floor]);
  return <primitive object={floor.root} />;
}

/**
 * Drops the device pixel ratio one step when the frame rate stays low (keeps phones smooth),
 * never above the quality tier's cap. Measures with plain counters: no React state per frame.
 */
function AdaptiveDpr({ max }: { max: number }) {
  const setDpr = useThree((s) => s.setDpr);
  const acc = useRef({ t: 0, n: 0, dpr: Math.min(max, window.devicePixelRatio || 1) });
  useFrame((_, dt) => {
    const a = acc.current;
    a.t += dt;
    a.n++;
    if (a.t < 2.5) return;
    const fps = a.n / a.t;
    a.t = 0;
    a.n = 0;
    if (TEST_BUILD) (window as unknown as { __ppeFps?: number }).__ppeFps = fps;
    if (fps < 42 && a.dpr > 1) {
      a.dpr = Math.max(1, a.dpr - 0.25);
      setDpr(a.dpr);
    }
  });
  return null;
}

/**
 * The only WebGL surface: a full-screen stage (scenery, tray, parcels, props, particles).
 * All text/HUD lives in the DOM above it. Loaded lazily, so menus never download Three.js.
 */
export function GameCanvas({ onFallback }: { onFallback(): void }) {
  const quality = useGame((s) => s.save.graphicsQuality);
  const reducedMotion = useGame((s) => s.save.reducedMotion);
  const parallax = useGame((s) => s.save.parallax);
  const levelId = useGame((s) => s.levelId);
  const daily = useGame((s) => s.dailyDate);
  const q: Quality3D = quality === '2d' ? 'medium' : quality;
  const profile = QUALITY[q];
  const theme = themeFor(levelId, daily);
  const [lost, setLost] = useState(false);
  const [key, setKey] = useState(0);

  const canvasKey = `${key}-${q}`;
  const liveKey = useRef(canvasKey);
  liveKey.current = canvasKey;
  useEffect(() => setLost(false), [canvasKey]);

  return (
    <div className="canvas-wrap" data-testid="board-canvas" data-theme={theme}>
      <Canvas
        key={canvasKey}
        orthographic
        shadows={profile.shadowMap > 0 ? { type: THREE.PCFSoftShadowMap } : false}
        dpr={profile.dpr}
        gl={{ antialias: profile.antialias && !profile.inkPost, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.0 }}
        camera={{ position: [0, 9.5, 8.6], zoom: 40, near: 0.1, far: 200 }}
        onCreated={({ gl, scene }) => {
          const mine = canvasKey;
          // read-only perf probe for E2E / perf logs (same gate as window.__ppe)
          if (TEST_BUILD) {
            Object.assign(window, { __ppeGl: gl, __ppeScene: scene });
          }
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            // R3F force-loses the old context when a Canvas is replaced (quality change); ignore that.
            if (liveKey.current === mine) setLost(true);
          });
        }}
      >
        <color attach="background" args={['#dbc8a8']} />
        <CameraRig />
        <StageFloor theme={theme} shadows={profile.shadowMap > 0} />
        <LightingRig profile={profile} theme={theme} />
        <Scenery theme={theme} profile={profile} reducedMotion={reducedMotion} parallax={parallax} />
        <StationLayer theme={theme} shadows={profile.shadowMap > 0} reducedMotion={reducedMotion} />
        <BoardScene profile={profile} reducedMotion={reducedMotion} />
        {profile.contactShadows && (
          <ContactShadows frames={1} position={[0, 0.006, 0]} scale={9} resolution={512} far={PARCEL_H * 1.6} blur={1.6} opacity={0.5} color="#6b4a2b" />
        )}
        <AdaptiveDpr max={profile.dpr[1]} />
        {profile.inkPost && <InkPost />}
      </Canvas>
      {!profile.inkPost && quality !== 'low' && <div className="paper-grain" aria-hidden />}
      {lost && (
        <div className="gl-fallback overlay" role="alert">
          <p>{t('顯示卡繪圖中斷（WebGL context lost）。')}</p>
          <div className="modal-actions">
            <button className="btn primary" onClick={() => setKey((k) => k + 1)}>
              {t('重新載入 3D')}
            </button>
            <button className="btn secondary" onClick={onFallback}>
              {t('改用 2D 省電版')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default GameCanvas;
