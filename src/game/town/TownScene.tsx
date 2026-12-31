import { TEST_BUILD } from '../../shared/testMode';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import { useGame } from '../state/gameStore';
import { HouseKit } from '../cat/houseMaterials';
import { BUILDING_IDS, TOWN_BUILDINGS, type BuildingId } from './townProgression';
import { BUILDING_MODELS, TOWN_BOUNDS, TOWN_FACING, TOWN_LAYOUT, plotState, townModel } from './townModels';
import { bakeStatic } from '../render3d/kitbash';
import type { TownSave } from './townSave';
import { localizeRecord, t } from '../../shared/i18n';

/**
 * Town map scene (docs/TOWN_EXPANSION_SPEC.md §3, §7): fixed orthographic camera, demand frame
 * loop, one baked model for the whole town. Island name tags are DOM buttons projected each frame
 * (no drei Html: it tore down badly on remount in the cat room, D96).
 */
const VIEW_DIR = new T.Vector3(7.4, 8.2, 9.6).normalize();
/** Name tag height above an island: over the roof when built, just over the stakes otherwise. */
const tagHeight = (id: BuildingId, built: boolean) => !built ? 1.1 : id === 'lighthouse' ? 4.3 : 2.9;

export interface TownSceneProps {
  houseLevel: number;
  town: TownSave;
  open: ReadonlySet<BuildingId>;
  selected: BuildingId | null;
  onSelect(id: BuildingId): void;
  /** Zoom onto this island instead of the whole town. */
  focus?: BuildingId | null;
  /** Lighthouse Lv.2 night lights. */
  night?: boolean;
  /** A building just unveiled: it pops in with dust, then joins the baked town. */
  revealing?: BuildingId | null;
  onRevealDone?(): void;
}

function Framing({ focus }: { focus: BuildingId | null }) {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    if (!(camera instanceof T.OrthographicCamera)) return;
    const [x0, x1, z0, z1] = TOWN_BOUNDS;
    const islands = focus ? [TOWN_LAYOUT[focus]] : Object.values(TOWN_LAYOUT);
    const center = focus ? new T.Vector3(TOWN_LAYOUT[focus].at[0], .6, TOWN_LAYOUT[focus].at[1]) : new T.Vector3((x0 + x1) / 2, .6, (z0 + z1) / 2);
    camera.position.copy(center).addScaledVector(VIEW_DIR, 40);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    // Fit every island rim, its rocky underside and the roofs/tags above it in view space.
    const inv = camera.matrixWorldInverse;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const p = new T.Vector3();
    const fit = (x: number, y: number, z: number) => {
      p.set(x, y, z).applyMatrix4(inv);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    };
    for (const { at: [cx, cz], radius } of islands) {
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        fit(cx + Math.cos(a) * radius, 0, cz + Math.sin(a) * radius);
        fit(cx + Math.cos(a) * radius, -.55, cz + Math.sin(a) * radius);
      }
      fit(cx, -1.8, cz);
      fit(cx, focus ? 4.8 : 3.9, cz); // roof or name tag
    }
    camera.left = -size.width / 2; camera.right = size.width / 2;
    camera.top = size.height / 2; camera.bottom = -size.height / 2;
    camera.zoom = Math.min(size.width / (maxX - minX), size.height / (maxY - minY)) * .97;
    // The bounding box of a rotated rectangle is loose; recentre on its middle.
    const mid = new T.Vector3((minX + maxX) / 2, (minY + maxY) / 2, 0);
    camera.position.add(new T.Vector3(mid.x, mid.y, 0).applyQuaternion(camera.quaternion));
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate, focus]);
  return null;
}

const REVEAL = .7;
const DUST = 14;
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/** The unveiled building on its own: squash-and-settle pop with a ring of dust (same feel as the house lot). */
function Reveal({ kit, id, level, onDone }: { kit: HouseKit; id: BuildingId; level: number; onDone(): void }) {
  const node = useMemo(() => {
    const model = BUILDING_MODELS[id](kit, level);
    model.rotation.y = TOWN_FACING;
    const g = new T.Group();
    g.add(model);
    return bakeStatic(g, kit);
  }, [kit, id, level]);
  const dustMaterial = useMemo(() => kit.own(new T.MeshBasicMaterial({ color: '#efe3cb', transparent: true, opacity: 0, depthWrite: false })), [kit]);
  const dustGeometry = useMemo(() => kit.own(new T.IcosahedronGeometry(.2, 1)), [kit]);
  const pop = useRef<T.Group>(null);
  const dust = useRef<T.Group>(null);
  const clock = useRef(0);
  const done = useRef(false);
  const { invalidate } = useThree();
  useEffect(() => { invalidate(); }, [invalidate]);
  useFrame((_, delta) => {
    if (done.current || !pop.current || !dust.current) return;
    clock.current += Math.min(delta, .05);
    const t = Math.min(1, clock.current / REVEAL);
    const settle = easeOutBack(t);
    pop.current.scale.set(1.15 - .15 * settle, .05 + .95 * settle, 1.15 - .15 * settle);
    const spread = 1 - (1 - t) ** 2;
    dust.current.children.forEach((puff, i) => {
      const a = (i / DUST) * Math.PI * 2;
      const r = 1.2 + spread * 1.4;
      puff.position.set(Math.cos(a) * r, .15 + spread * .6 * (i % 3 === 0 ? 1.4 : 1), Math.sin(a) * r);
      puff.scale.setScalar(.6 + spread * 1.1);
    });
    dustMaterial.opacity = .75 * (1 - t);
    if (t >= 1) { done.current = true; onDone(); }
    invalidate();
  });
  const [x, z] = TOWN_LAYOUT[id].at;
  return <group position={[x, 0, z]}>
    <group ref={pop}><primitive object={node} /></group>
    <group ref={dust}>{Array.from({ length: DUST }, (_, i) =>
      <mesh key={i} geometry={dustGeometry} material={dustMaterial} raycast={() => null} />)}</group>
  </group>;
}

function Town({ houseLevel, town, open, selected, onSelect, revealing = null, onRevealDone }: TownSceneProps) {
  const kit = useMemo(() => new HouseKit(), []);
  const { gl, invalidate } = useThree();
  useEffect(() => () => kit.dispose(), [kit]);
  const openKey = [...open].sort().join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const model = useMemo(() => townModel(kit, houseLevel, town, open, revealing), [kit, houseLevel, town.levels, town.construction?.building, openKey, revealing]);
  const ring = useMemo(() => kit.own(new T.MeshBasicMaterial({ color: '#F2C86C', transparent: true, opacity: .85, depthWrite: false })), [kit]);
  const ringGeo = useMemo(() => kit.own(new T.TorusGeometry(1, .06, 6, 48)), [kit]);
  const hitMat = useMemo(() => kit.own(new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), [kit]);
  const hitGeo = useMemo(() => kit.own(new T.CylinderGeometry(1, 1, 3.4, 16)), [kit]);
  const target = selected ? TOWN_LAYOUT[selected] : null;
  // Everything casting shadows is static: render the shadow map once per model, not every frame.
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, model, invalidate]);
  return <>
    <primitive object={model} />
    {revealing && (town.levels[revealing] ?? 0) > 0 && <Reveal kit={kit} id={revealing} level={town.levels[revealing]!} onDone={() => onRevealDone?.()} />}
    {target && <mesh geometry={ringGeo} material={ring} rotation-x={-Math.PI / 2} raycast={() => null}
      position={[target.at[0], .04, target.at[1]]} scale={[target.radius - .15, target.radius - .15, 1]} />}
    {BUILDING_IDS.map(id => {
      const { at, radius } = TOWN_LAYOUT[id];
      // Invisible (no draw call) but still raycast for clicks.
      return <mesh key={id} visible={false} geometry={hitGeo} material={hitMat} position={[at[0], 1.2, at[1]]} scale={[radius, 1, radius]}
        onClick={event => { event.stopPropagation(); if (event.delta <= 6) onSelect(id); }}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }} />;
    })}
  </>;
}

/** Writes each tag's CSS transform from the 3D anchor every rendered frame (no React state per frame). */
function TagProjector({ tags }: { tags: React.RefObject<HTMLElement | null> }) {
  const { camera, size } = useThree();
  const p = useMemo(() => new T.Vector3(), []);
  useFrame(() => {
    const root = tags.current;
    if (!root) return;
    for (const el of root.querySelectorAll<HTMLElement>('[data-anchor]')) {
      const [x, y, z] = el.dataset.anchor!.split(',').map(Number) as [number, number, number];
      p.set(x, y, z).project(camera);
      el.style.transform = `translate(${(p.x + 1) / 2 * size.width}px, ${(1 - p.y) / 2 * size.height}px) translate(-50%, -100%)`;
    }
  });
  return null;
}

const STATE_TEXT = localizeRecord({ built: '', building: '施工中', open: '可預訂', locked: '預定建地' });

export default function TownScene(props: TownSceneProps) {
  const quality = useGame(state => state.save.graphicsQuality);
  const shadows = quality === 'high' || quality === 'medium';
  const tags = useRef<HTMLElement>(null);
  const night = !!props.night;
  const [x0, x1, z0, z1] = TOWN_BOUNDS;
  const span = Math.max(x1 - x0, z1 - z0) / 2 + 1;
  return <div className="town-scene" data-night={night}>
    <Canvas orthographic frameloop="demand" shadows={shadows ? 'percentage' : false}
      camera={{ near: .1, far: 120 }}
      onCreated={({ gl, invalidate }) => { if (TEST_BUILD) Object.assign(window, { __townGl: gl, __townInvalidate: invalidate }); }}
      onPointerMissed={() => { document.body.style.cursor = ''; }}
      gl={{ antialias: quality !== 'low', toneMapping: T.NeutralToneMapping, alpha: true }} dpr={[1, quality === 'high' ? 1.5 : 1.25]}>
      <hemisphereLight color={night ? '#7c8fc0' : '#f6f3ea'} groundColor={night ? '#2c3350' : '#b8a98c'} intensity={night ? 1.1 : 2.0} />
      {night && <>
        <pointLight position={[0, 3.2, 1.5]} color="#ffcf7a" intensity={28} distance={9} decay={1.6} />
        <pointLight position={[TOWN_LAYOUT.lighthouse.at[0] - .3, 3.6, TOWN_LAYOUT.lighthouse.at[1] - .3]} color="#ffe39a" intensity={40} distance={11} decay={1.6} />
        <pointLight position={[TOWN_LAYOUT.post.at[0], 2.6, TOWN_LAYOUT.post.at[1] + 1]} color="#ffcf7a" intensity={18} distance={7} decay={1.6} />
      </>}
      <directionalLight position={[-8, 16, 9]} color={night ? '#9fb3e8' : '#fff1dc'} intensity={night ? .55 : 1.9} castShadow={shadows}
        shadow-mapSize={[2048, 2048]} shadow-radius={4} shadow-camera-left={-span} shadow-camera-right={span}
        shadow-camera-top={span} shadow-camera-bottom={-span} shadow-camera-far={60} shadow-normalBias={.03} />
      <directionalLight position={[10, 5, -8]} color="#dfe8ff" intensity={night ? .2 : .5} />
      <Framing focus={props.focus ?? null} />
      <Town {...props} />
      <TagProjector tags={tags} />
    </Canvas>
    <nav ref={tags} className="town-tags" aria-label={t('小鎮建地')}>
      <span className="town-tag town-tag-fixed" data-anchor={`${TOWN_LAYOUT.house.at[0]},3.6,${TOWN_LAYOUT.house.at[1]}`}><strong>{t('我的小屋')}</strong></span>
      <span className="town-tag town-tag-fixed" data-anchor={`${TOWN_LAYOUT.post.at[0]},3.0,${TOWN_LAYOUT.post.at[1]}`}><strong>{t('森林郵局')}</strong></span>
      {BUILDING_IDS.map(id => {
        const state = plotState(props.town, id, props.open.has(id));
        const level = props.town.levels[id] ?? 0;
        return <button key={id} type="button" className="town-tag" data-state={state} data-anchor={[TOWN_LAYOUT[id].at[0], tagHeight(id, state === 'built' || state === 'building'), TOWN_LAYOUT[id].at[1]].join(',')}
          aria-pressed={props.selected === id} onClick={() => props.onSelect(id)}>
          <strong>{TOWN_BUILDINGS[id].name}</strong>
          <small>{state === 'built' ? `Lv.${level}` : STATE_TEXT[state]}</small>
        </button>;
      })}
    </nav>
  </div>;
}
