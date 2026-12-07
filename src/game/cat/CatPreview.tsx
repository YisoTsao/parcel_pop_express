import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { MathUtils, NeutralToneMapping, OrthographicCamera, Vector3 } from 'three';
import { useGame } from '../state/gameStore';
import { Kit, bakeStatic } from '../render3d/kitbash';
import { CatCharacter } from './CatCharacter';
import type { CatActivity } from './catAnimation';
import { CHARACTER, type Loadout } from './catalog';
import { cabinShell, furnitureModel, merchandiseModel, paw } from './houseModels';
import { FURNITURE_SLOTS, ROOMS, SPAWN, type FurnitureSlot, type Point } from './houseCatalog';
import { housePath } from './housePath';
import type { HouseSave } from './houseSave';
import { useCatLook } from './useCatLook';

export type HouseRequest = { slot?: FurnitureSlot; debug?: CatActivity; biscuit?: boolean };
interface PreviewProps {
  look: Loadout;
  studio: boolean;
  merchandise?: string;
  furniture: HouseSave['placed'];
  request: HouseRequest | null;
  selected: FurnitureSlot | null;
  onFurniture: (slot: FurnitureSlot) => void;
  onCat: () => void;
  onArrival: (request: HouseRequest) => void;
  onAssetError: () => void;
}

function Architecture({ floor, wall }: { floor: string; wall: string }) {
  const model = useMemo(() => {
    const kit = new Kit();
    return { kit, node: cabinShell(kit, wall, floor) };
  }, [wall, floor]);
  useEffect(() => () => model.kit.dispose(), [model]);
  return <primitive object={model.node} />;
}

function Furniture({ slot, id, selected, activate }: { slot: FurnitureSlot; id: string; selected: boolean; activate: () => void }) {
  const model = useMemo(() => {
    const kit = new Kit();
    const model = bakeStatic(furnitureModel(kit, id), kit);
    const indicator = kit.cyl(.12, .12, .025, '#E0AB4D', 'glow', 20);
    indicator.castShadow = false;
    return { kit, model, indicator };
  }, [id]);
  useEffect(() => () => model.kit.dispose(), [model]);
  const { position, anchor } = ROOMS[slot];
  return <>
    <group position={[position[0], 0, position[1]]} onClick={event => {
      if (event.delta > 6) return;
      event.stopPropagation();
      activate();
    }}>
      <primitive object={model.model} />
    </group>
    <group position={[anchor[0], .022, anchor[1]]} name={`InteractionAnchor:${slot}`}>
      {selected && <primitive object={model.indicator} />}
    </group>
  </>;
}

function FittingStage() {
  const stage = useMemo(() => {
    const kit = new Kit();
    const base = kit.cyl(.95, .99, .111, '#9AAB71', 'fabric', 56);
    base.position.y = -.056;
    const ring = kit.cyl(.9, .9, .010, '#E5D3A0', 'fabric', 56);
    ring.position.y = -.005;
    const mark = paw(kit, '#C6AD74', 1.24);
    mark.position.set(0, .005, .43);
    mark.rotateX(-Math.PI / 2);
    const ground = kit.box(80, .08, 80, '#DCE3BB', 'paint');
    ground.position.y = -.16;
    ground.castShadow = false;
    const hearth = kit.cyl(2.72, 2.78, .055, '#C3CD97', 'fabric', 80);
    hearth.position.y = -.099;
    hearth.castShadow = false;
    const trim = kit.cyl(2.65, 2.65, .012, '#D7DDB0', 'fabric', 80);
    trim.position.y = -.066;
    trim.castShadow = false;
    return { kit, base, ring, mark, ground, hearth, trim };
  }, []);
  useEffect(() => () => stage.kit.dispose(), [stage]);
  return <group><primitive object={stage.ground} /><primitive object={stage.hearth} /><primitive object={stage.trim} /><primitive object={stage.base} /><primitive object={stage.ring} /><primitive object={stage.mark} /></group>;
}

function Merchandise({ id }: { id: string }) {
  const model = useMemo(() => {
    const kit = new Kit();
    return { kit, node: merchandiseModel(kit, id) };
  }, [id]);
  useEffect(() => () => model.kit.dispose(), [model]);
  return <primitive object={model.node} />;
}

function Actor({ look, studio, request, onCat, onArrival, onAssetError, reduced, visible }: Pick<PreviewProps,
  'studio' | 'look' | 'request' | 'onCat' | 'onArrival' | 'onAssetError'> & { reduced: boolean; visible: boolean }) {
  const gltf = useGLTF(CHARACTER.model, false, false);
  const cat = useMemo(() => new CatCharacter(gltf, 1.16), [gltf]);
  const invalidate = useThree(state => state.invalidate);
  const roomPosition = useRef<Point>(SPAWN);
  const route = useRef<{ points: Point[]; request: HouseRequest } | null>(null);
  const onArrivalRef = useRef(onArrival);
  onArrivalRef.current = onArrival;
  useCatLook(cat, look, onAssetError);
  useEffect(() => () => cat.dispose(), [cat]);
  useEffect(() => cat.setReducedMotion(reduced), [cat, reduced]);
  useLayoutEffect(() => {
    route.current = null;
    const [x, z] = studio ? [0, 0] : roomPosition.current;
    cat.root.position.set(x, studio ? -.025 : 0, z);
    cat.facing = cat.root.rotation.y = studio ? 0 : .32;
    cat.animation.request('idle');
    invalidate();
  }, [cat, studio, invalidate]);
  useEffect(() => {
    if (!request || studio) return;
    if (request.slot) {
      const points = housePath(roomPosition.current, ROOMS[request.slot].anchor);
      route.current = points ? { points, request } : null;
      if (points) cat.animation.request('idle');
    } else if (request.debug) {
      route.current = null;
      cat.animation.request(request.debug);
    }
    invalidate();
  }, [request, studio, cat, invalidate]);

  useFrame(({ gl }, delta) => {
    if (gl.info.render.calls > 0) gl.domElement.dataset.sceneReady = 'true';
    const dt = Math.min(delta, .05);
    const next = route.current;
    if (next && (cat.animation.clip === 'Idle' || cat.animation.clip === 'Walk')) {
      const point = next.points[0]!;
      const position = cat.root.position;
      const dx = point[0] - position.x, dz = point[1] - position.z;
      const distance = Math.hypot(dx, dz);
      const step = dt * 1.85;
      if (distance <= step) {
        position.set(point[0], 0, point[1]);
        next.points.shift();
        if (!next.points.length) {
          const zone = ROOMS[next.request.slot!];
          cat.facing = zone.facing;
          if (reduced) cat.root.rotation.y = zone.facing;
          cat.animation.request(zone.activity);
          route.current = null;
          onArrivalRef.current(next.request);
        }
      } else {
        cat.facing = Math.atan2(dx, dz);
        if (reduced) cat.root.rotation.y = cat.facing;
        position.x += dx * step / distance;
        position.z += dz * step / distance;
        if (cat.animation.clip !== 'Walk') cat.animation.request('walking');
      }
      roomPosition.current = [position.x, position.z];
    }
    cat.update(dt);
    gl.domElement.dataset.catClip = cat.animation.clip;
  });

  return <primitive object={cat.root} visible={visible} onClick={(event: { delta: number; stopPropagation: () => void }) => {
    if (event.delta > 6 || studio) return;
    event.stopPropagation();
    onCat();
  }} />;
}

function View({ studio, zoom, reduced }: { studio: boolean; zoom: number; reduced: boolean }) {
  const { camera, size } = useThree();
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const elapsed = useRef(1);
  const testTargets = useMemo(() => new URLSearchParams(location.search).has('e2e'), []);
  const hitPoint = useMemo(() => new Vector3(), []);
  const focal = useMemo(() => new Vector3(), []);
  const narrow = size.height === 0 || size.width / size.height < .92;
  const span = studio ? Math.min(size.width / 2.14, size.height / 1.65) :
    Math.min(size.width / (narrow ? 9.27 : 9.85), size.height / 7.95);
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera) || !controls.current) return;
    const aspect = size.width / size.height;
    const portrait = aspect < .92;
    focal.set(0, studio ? .52 : portrait ? .85 : 1.21, studio ? 0 : -.17);
    controls.current.target.copy(focal);
    camera.position.copy(focal).add(studio ? new Vector3(1.7, 1.12, 4.2) : new Vector3(6.35, 6.2, 9.7));
    camera.lookAt(focal);
    controls.current.update();
    delete camera.userData.buttonZoom;
    elapsed.current = reduced ? 1 : 0;
  }, [camera, focal, size, studio, reduced]);
  useFrame(({ gl }, delta) => {
    if (!(camera instanceof OrthographicCamera)) return;
    elapsed.current = Math.min(1, elapsed.current + delta * 2.9);
    const next = span * zoom * (1 + .12 * (1 - elapsed.current) ** 2);
    if (!controls.current) return;
    // OrbitControls owns wheel and pinch zoom. Apply button zoom as a multiplier.
    const previous = camera.userData.buttonZoom as number | undefined;
    if (previous !== next) {
      camera.zoom = previous && previous > 0 ? camera.zoom * next / previous : next;
      camera.updateProjectionMatrix();
      camera.userData.buttonZoom = next;
    }
    if (testTargets) {
      gl.domElement.dataset.cameraZoom = String(camera.zoom);
      if (!studio) {
        const [x, z] = ROOMS.bed.position;
        hitPoint.set(x, .46, z).project(camera);
        gl.domElement.dataset.targetBed = `${hitPoint.x},${hitPoint.y}`;
      }
    }
  });
  return <OrbitControls ref={controls} enablePan={false} enableDamping={!reduced}
    minAzimuthAngle={studio ? -Infinity : .19} maxAzimuthAngle={studio ? Infinity : .96}
    minPolarAngle={studio ? .58 : .83} maxPolarAngle={studio ? 1.64 : 1.23}
    minZoom={span * .58} maxZoom={span * 2.15} zoomSpeed={.65} rotateSpeed={.65} />;
}

export default function CatPreview(props: PreviewProps) {
  const reduced = useGame(state => state.save.reducedMotion);
  const lowQuality = useGame(state => state.save.graphicsQuality === 'low');
  const [zoom, setZoom] = useState(1);
  return <>
    <div className="cat-view" aria-label={props.studio ? '橘貓 3D 試穿，拖曳可旋轉' : '貓咪小屋 3D 場景'}>
      <Canvas orthographic camera={{ position: [6.35, 6.2, 9.7], near: .05, far: 65 }}
        shadows="percentage" gl={{ antialias: !lowQuality, toneMapping: NeutralToneMapping }} dpr={[1, lowQuality ? 1 : 1.35]}>
        <color attach="background" args={[props.studio ? '#DCE3BB' : '#A9BD8D']} />
        {!props.studio && <fog attach="fog" args={['#A9BD8D', 13, 28]} />}
        <hemisphereLight color="#FFF3D6" groundColor="#B1B29A" intensity={2.1} />
        <directionalLight position={[-2.5, 7.8, 3.7]} color="#FFF0D6" intensity={2.12} castShadow
          shadow-mapSize={lowQuality ? [512, 512] : [1024, 1024]} shadow-camera-top={6.5} shadow-camera-bottom={-6.5}
          shadow-camera-left={-6.5} shadow-camera-right={6.5} shadow-normalBias={.029} shadow-bias={-.00013} />
        <directionalLight position={[4, 3, -5]} color="#F1F5FF" intensity={.52} />
        <View key={String(props.studio)} studio={props.studio} zoom={zoom} reduced={reduced} />
        {props.studio ? <FittingStage /> : <>
          <Architecture floor={props.furniture.floor} wall={props.furniture.wall} />
          {FURNITURE_SLOTS.map(slot => <Furniture key={slot} slot={slot} id={props.furniture[slot]}
            selected={props.selected === slot} activate={() => props.onFurniture(slot)} />)}
        </>}
        {props.merchandise && <Merchandise id={props.merchandise} />}
        <Actor visible={!props.merchandise} look={props.look} studio={props.studio} request={props.request} onCat={props.onCat}
          onArrival={props.onArrival} onAssetError={props.onAssetError} reduced={reduced} />
      </Canvas>
    </div>
    <div className="cat-preview-controls" role="group" aria-label="預覽縮放">
      <button type="button" aria-label="縮小預覽" disabled={zoom <= .7} onClick={() => setZoom(value => MathUtils.clamp(value - .15, .7, 1.6))}>−</button>
      <button type="button" aria-label="放大預覽" disabled={zoom >= 1.6} onClick={() => setZoom(value => MathUtils.clamp(value + .15, .7, 1.6))}>＋</button>
    </div>
  </>;
}
