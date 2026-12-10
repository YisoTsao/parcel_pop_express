import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as T from 'three';
import { useGame } from '../state/gameStore';
import { HouseKit } from './houseMaterials';
import { blueprintModel, constructionSite, lotModel, surveyStakes } from './houseLot';
import { t } from '../../shared/i18n';

/** Expansion reveal (game-feel large tier): squash-and-settle pop, dust puffs, a small zoom punch. */
const REVEAL = 0.55;
const DUST = 16;
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

function Lot({ level, next, upcoming, reduced }: { level: number; next: number | null; upcoming: number | null; reduced: boolean }) {
  const kit = useMemo(() => new HouseKit(), []);
  useEffect(() => () => kit.dispose(), [kit]);
  const solid = useMemo(() => lotModel(kit, level), [kit, level]);
  const ghost = useMemo(() => next ? blueprintModel(kit, next) : null, [kit, next]);
  const site = useMemo(() => next ? constructionSite(kit, next) : upcoming ? surveyStakes(kit, upcoming) : null, [kit, next, upcoming]);
  const dustMaterial = useMemo(() => kit.own(new T.MeshBasicMaterial({ color: '#efe3cb', transparent: true, opacity: 0, depthWrite: false })), [kit]);
  const dustGeometry = useMemo(() => kit.own(new T.IcosahedronGeometry(.22, 1)), [kit]);
  const pop = useRef<T.Group>(null);
  const dust = useRef<T.Group>(null);
  const clock = useRef<number | null>(null);
  const shown = useRef(level);
  const baseZoom = useRef(0);
  const { invalidate, camera } = useThree();

  useLayoutEffect(() => {
    if (level > shown.current && !reduced) {
      clock.current = 0;
      baseZoom.current = camera.zoom;
      invalidate();
    }
    shown.current = level;
  }, [level, reduced, camera, invalidate]);

  useFrame(({ clock: time }, delta) => {
    if (ghost && !reduced) {
      ghost.material.opacity = .4 + .1 * Math.sin(time.elapsedTime * 2.2);
      invalidate();
    }
    if (clock.current === null || !pop.current || !dust.current) return;
    clock.current += Math.min(delta, .05);
    const t = Math.min(1, clock.current / REVEAL);
    const settle = easeOutBack(t);
    // Squash (1.15, 0.7) that springs back through 1 and settles exactly at rest.
    pop.current.scale.set(1.15 - .15 * settle, .7 + .3 * settle, 1.15 - .15 * settle);
    const spread = 1 - (1 - t) ** 2;
    dust.current.children.forEach((puff, i) => {
      const a = (i / DUST) * Math.PI * 2;
      const r = 1.6 + spread * 1.9;
      puff.position.set(Math.cos(a) * r, .15 + spread * .7 * (i % 3 === 0 ? 1.4 : 1), Math.sin(a) * r);
      puff.scale.setScalar(.6 + spread * 1.2);
    });
    dustMaterial.opacity = .75 * (1 - t);
    const camera3 = camera as T.OrthographicCamera;
    camera3.zoom = baseZoom.current * (1 + .06 * (1 - t) ** 2);
    camera3.updateProjectionMatrix();
    if (t >= 1) {
      pop.current.scale.set(1, 1, 1);
      dustMaterial.opacity = 0;
      camera3.zoom = baseZoom.current;
      camera3.updateProjectionMatrix();
      clock.current = null;
    }
    invalidate();
  });

  return <>
    <group ref={pop}><primitive object={solid} /></group>
    {ghost && <primitive object={ghost.node} />}
    {site && <primitive object={site} />}
    <group ref={dust}>{Array.from({ length: DUST }, (_, i) =>
      <mesh key={i} geometry={dustGeometry} material={dustMaterial} raycast={() => null} />)}</group>
  </>;
}

function Framing({ reset }: { reset: number }) {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    if (!(camera instanceof T.OrthographicCamera)) return;
    camera.position.set(7.4, 6.6, 9.6);
    camera.lookAt(0, .9, 0);
    camera.zoom = Math.min(size.width / 10.2, size.height / 8.3);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate, reset]);
  return <OrbitControls target={[0, .9, 0]} enablePan={false} enableZoom={false} enableDamping={false}
    minAzimuthAngle={.2} maxAzimuthAngle={1.2} minPolarAngle={.75} maxPolarAngle={1.15} rotateSpeed={.55} />;
}

/** 3D homestead lot shown in the house overview: current stage solid, next stage as blueprint. */
export default function HouseLotScene({ level, next, upcoming = null }: { level: number; next: number | null; upcoming?: number | null }) {
  const reduced = useGame(state => state.save.reducedMotion);
  const quality = useGame(state => state.save.graphicsQuality);
  const shadows = quality === 'high' || quality === 'medium';
  return <div className="house-lot-view" aria-label={next ? t('住宅模型：目前 Lv.{n}，藍圖為 Lv.{next}', { n: level, next }) : t('住宅模型：Lv.{n}', { n: level })}>
    <Canvas orthographic frameloop="demand" shadows={shadows ? 'percentage' : false}
      camera={{ position: [7.4, 6.6, 9.6], near: .1, far: 60 }}
      gl={{ antialias: quality !== 'low', toneMapping: T.NeutralToneMapping, alpha: true }} dpr={[1, quality === 'high' ? 1.5 : 1.25]}>
      <hemisphereLight color="#f6f3ea" groundColor="#b8a98c" intensity={2.0} />
      <directionalLight position={[-4, 9, 5]} color="#fff1dc" intensity={1.9} castShadow={shadows}
        shadow-mapSize={[1024, 1024]} shadow-radius={4} shadow-camera-left={-6} shadow-camera-right={6}
        shadow-camera-top={6} shadow-camera-bottom={-6} shadow-normalBias={.03} />
      <directionalLight position={[6, 3, -4]} color="#dfe8ff" intensity={.5} />
      <Framing reset={level} />
      <Lot level={level} next={next} upcoming={upcoming} reduced={reduced} />
    </Canvas>
  </div>;
}
