import { testFlag } from '../../shared/testMode';
import { HouseKit } from './houseMaterials';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { Group, MathUtils, NeutralToneMapping, OrthographicCamera, TOUCH, Vector3 } from 'three';
import { PRESETS, pickPreset, presetBasis, presetOffset, type CameraPreset } from './cameraPresets';
import { useGame } from '../state/gameStore';
import { Kit, bakeStatic } from '../render3d/kitbash';
import { CatCharacter } from './CatCharacter';
import type { CatActivity } from './catAnimation';
import { CHARACTER, type Loadout } from './catalog';
import { LookPortrait } from '../ui/LookPortrait';
import { cabinShell, furnitureModel, houseBase, merchandiseModel, workbenchModel, yardModel, type ShellOptions } from './houseModels';
import { HOUSE_BY_ID, SPAWN, type Point } from './houseCatalog';
import { houseNavigation } from './housePath';
import type { FurnitureInstance } from './furniturePlacement';
import { FurnitureScene, type FurnitureEditPreview } from './FurnitureScene';
import { chooseHouseActivity } from './houseBehavior';
import { HOUSE_BACKDROPS, HOUSE_LIGHT_LABELS, HouseLighting, type HouseLightPreset, type ShadowFrame } from './HouseLighting';
import { floorPlan, hasWholeHouse, sceneOffset, visibleOnCutWalls, type FloorPlan, type PlannedRoom } from './houseFloorPlan';
import { ROOM_NAMES, type RoomId } from './houseProgression';
import { renderPlacement } from './furniturePlacement';
import type { HouseSave } from './houseSave';
import { useCatLook } from './useCatLook';
import { t } from '../../shared/i18n';
import { Icon } from '../ui/kit/Icons';

export type HouseRequest = { instanceId?: string; debug?: CatActivity; biscuit?: boolean };
export type HouseStatus = 'idle' | 'walking' | 'eating' | 'sleeping' | 'playing' | 'sitting' | 'happy' | 'blocked';
interface PreviewProps {
  look: Loadout;
  studio: boolean;
  life: boolean;
  width?: number;
  merchandise?: string;
  furniture: HouseSave['placed'];
  layout: FurnitureInstance[];
  edit?: FurnitureEditPreview;
  showGrid: boolean;
  photo: boolean;
  onPhoto: () => void;
  request: HouseRequest | null;
  selected: string | null;
  onFurniture: (item: FurnitureInstance) => void;
  onCat: () => void;
  onArrival: (request: HouseRequest, item: FurnitureInstance) => void;
  onStatus: (status: HouseStatus) => void;
  onAssetError: () => void;
  /** Bumped by the shop to make the fitting cat hop happily (buying, wearing, a surprise look). */
  cheer?: number;
}

function Architecture({ floor, wall, preset, width, options }: { width?: number; floor: string; wall: string; preset: HouseLightPreset; options?: ShellOptions }) {
  const { room, cutNorth, cutWest, border } = options ?? {};
  const model = useMemo(() => {
    const kit = new HouseKit();
    return { kit, node: cabinShell(kit, wall, floor, preset, width, { room, cutNorth, cutWest, border }) };
  }, [wall, floor, preset, width, room, cutNorth, cutWest, border]);
  useEffect(() => () => model.kit.dispose(), [model]);
  return <primitive object={model.node} />;
}

/** Shared lawn, hallway and outer bushes of the whole-house view, shifted so the active room sits at the origin. */
function HouseBase({ plan, offset, wall }: { plan: FloorPlan; offset: Point; wall: string }) {
  const model = useMemo(() => {
    const kit = new HouseKit();
    return { kit, node: houseBase(kit, plan, wall) };
  }, [plan, wall]);
  useEffect(() => () => model.kit.dispose(), [model]);
  return <primitive object={model.node} position={[offset[0], 0, offset[1]]} />;
}

/**
 * Another unlocked room, drawn read-only beside the active one; clicking it moves there.
 * Shell and furniture are baked together into one mesh per material, so a neighbour costs a
 * handful of draw calls instead of one per furniture part.
 */
function NeighborRoom({ room, offset, preset, onEnter }: { room: PlannedRoom; offset: Point; preset: HouseLightPreset; onEnter: (id: RoomId) => void }) {
  const state = useGame(s => s.save.house.otherRooms[room.id]);
  const { id, width, cutNorth, cutWest } = room;
  const model = useMemo(() => {
    if (!state) return null;
    const kit = new HouseKit();
    const root = new Group();
    root.name = `Room-${id}`;
    root.add(cabinShell(kit, state.placed.wall, state.placed.floor, preset, width, { room: id, cutNorth, cutWest, border: false }));
    const layout = visibleOnCutWalls(state.layout, cutNorth, cutWest);
    for (const item of layout) {
      const placed = renderPlacement(item, layout);
      const piece = furnitureModel(kit, item.productId);
      piece.position.set(placed.position[0], placed.height, placed.position[1]);
      piece.rotation.y = item.turn * Math.PI / 2;
      root.add(piece);
    }
    return { kit, node: bakeStatic(root, kit) };
  }, [state, id, width, cutNorth, cutWest, preset]);
  useEffect(() => () => model?.kit.dispose(), [model]);
  if (!model) return null;
  const enter = (event: { delta: number; stopPropagation: () => void }) => {
    if (event.delta > 6) return;
    event.stopPropagation();
    onEnter(id);
  };
  return <group position={[offset[0], 0, offset[1]]} onClick={enter}>
    <primitive object={model.node} />
  </group>;
}

/**
 * Where each room's name tag sits, in scene space: front rooms at the middle of their front edge,
 * back rooms further in, so the tag does not land on the partition and the room in front of it.
 */
function tagAnchor(plan: FloorPlan, room: PlannedRoom, active: RoomId) {
  const [x, z] = sceneOffset(plan, room.id, active);
  return new Vector3(x + (room.width - 8) / 2, .05, z + (room.origin[1] < 0 ? -.8 : 3.25));
}

/**
 * Projects the room tags (plain DOM buttons laid over the canvas) every frame. Writes the
 * transform directly on the elements: no React state per frame.
 */
function RoomTagProjector({ anchors, tags }: { anchors: Vector3[]; tags: RefObject<(HTMLElement | null)[]> }) {
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    anchors.forEach((anchor, index) => {
      const el = tags.current?.[index];
      if (!el) return;
      point.copy(anchor).project(camera);
      el.style.transform = `translate(${(point.x + 1) * size.width / 2}px, ${(1 - point.y) * size.height / 2}px) translate(-50%, -50%)`;
    });
  });
  return null;
}

function Yard({ box }: { box: ViewBox }) {
  const model = useMemo(() => {
    const kit = new HouseKit();
    return { kit, node: yardModel(kit, box) };
  }, [box]);
  useEffect(() => () => model.kit.dispose(), [model]);
  return <primitive object={model.node} />;
}

/** Sun / sunset / moon in place of a native select (V7 §8). */
const LIGHT_ICONS: Record<HouseLightPreset, string> = {
  day: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  dusk: 'M3 17h18M6 21h12M12 4v2M4.9 9.9l1.4 1.4M19.1 9.9l-1.4 1.4M7 17a5 5 0 0 1 10 0',
  night: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
};
function LightSwitch({ value, onChange }: { value: HouseLightPreset; onChange: (preset: HouseLightPreset) => void }) {
  return <div className="cat-light-switch" role="radiogroup" aria-label={t('光影時段')}>
    {(Object.entries(HOUSE_LIGHT_LABELS) as [HouseLightPreset, string][]).map(([id, label]) =>
      <button type="button" role="radio" key={id} aria-checked={value === id} aria-label={label} title={label} onClick={() => onChange(id)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={LIGHT_ICONS[id]} />
        </svg>
      </button>)}
  </div>;
}

function Workbench({ width }: { width?: number }) {
  const model = useMemo(() => {
    const kit = new HouseKit();
    return { kit, node: workbenchModel(kit, width) };
  }, [width]);
  useEffect(() => () => model.kit.dispose(), [model]);
  return <primitive object={model.node} />;
}

function FittingStage() {
  return <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
    <planeGeometry args={[1.9, 1.5]} />
    <shadowMaterial transparent opacity={.26} depthWrite={false} />
  </mesh>;
}

function Merchandise({ id }: { id: string }) {
  const model = useMemo(() => {
    const kit = new Kit();
    return { kit, node: merchandiseModel(kit, id) };
  }, [id]);
  useEffect(() => () => model.kit.dispose(), [model]);
  return <primitive object={model.node} />;
}

export const CAT_SCALE_REFERENCE = { sourceHeight: 1, pawHeight: 0, roomScale: 1.23 } as const;
const ROOM_CAT_SCALE = CAT_SCALE_REFERENCE.roomScale;
const WALK_RATE = 1.78;
// A 0.172 m paw travel per half of the 0.8 second Walk clip.
const WALK_SPEED = .344 * ROOM_CAT_SCALE * WALK_RATE / .8;
type Journey = { path: Point[]; item: FurnitureInstance; activity: CatActivity; facing: number; request?: HouseRequest; duration: number };
function Actor({ props, reduced, focus, roomPosition, reset }: {
  props: PreviewProps; reduced: boolean; focus: Vector3; roomPosition: RefObject<Point>; reset: number;
}) {
  const { look, studio, life, layout, request, onCat, onAssetError, merchandise, edit } = props;
  const gltf = useGLTF(CHARACTER.model, false, false);
  const cat = useMemo(() => new CatCharacter(gltf, studio ? 1.16 : ROOM_CAT_SCALE), [gltf, studio]);
  const invalidate = useThree(state => state.invalidate);
  const invalidateCanvas = useThree(state => state.gl.domElement);
  const route = useRef<Journey | null>(null);
  const turn = useRef<{ target: Journey; elapsed: number } | null>(null);
  const lifeClock = useRef({ now: 0, idle: 0, until: 0, busy: false, activity: 'idle' as CatActivity, completed: new Map<CatActivity, number>() });
  const hooks = useRef(props);
  hooks.current = props;
  useCatLook(cat, look, onAssetError);
  useEffect(() => () => cat.dispose(), [cat]);
  const cheer = props.cheer ?? 0;
  useEffect(() => {
    if (!studio || !cheer) return;
    cat.animation.request('happy');
    invalidate();
  }, [cheer, studio, cat, invalidate]);
  useEffect(() => { cat.setReducedMotion(reduced); cat.animation.setWalkRate(WALK_RATE); }, [cat, reduced]);
  useEffect(() => {
    if (!studio) return;
    cat.facing = 0;
    cat.root.rotation.y = 0;
    invalidate();
  }, [cat, studio, reset, invalidate]);
  useEffect(() => {
    if (!studio) return;
    const canvas = invalidateCanvas;
    let pointer: number | null = null;
    let lastX = 0;
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      pointer = event.pointerId;
      lastX = event.clientX;
      canvas.setPointerCapture(pointer);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      cat.facing += (event.clientX - lastX) * .012;
      cat.root.rotation.y = cat.facing;
      lastX = event.clientX;
      invalidate();
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId === pointer) pointer = null;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', end);
      canvas.removeEventListener('pointercancel', end);
    };
  }, [studio, cat, invalidate, invalidateCanvas]);
  const nav = useMemo(() => houseNavigation(layout, props.width), [layout, props.width]);
  useLayoutEffect(() => {
    route.current = turn.current = null;
    const clock = lifeClock.current;
    clock.busy = false;
    clock.idle = 0;
    clock.until = 0;
    if (!studio && !edit && !nav.clear(roomPosition.current, roomPosition.current)) roomPosition.current = SPAWN;
    const [x, z] = studio ? [0, 0] : edit ? SPAWN : roomPosition.current;
    cat.root.position.set(x, 0, z);
    cat.facing = cat.root.rotation.y = studio ? 0 : .32;
    cat.animation.request('idle');
    if (!edit) hooks.current.onStatus('idle');
    invalidate();
  }, [cat, studio, life, nav, invalidate, roomPosition, !!edit]);
  useEffect(() => {
    if (!request || !life) return;
    route.current = turn.current = null;
    const clock = lifeClock.current;
    clock.idle = 0;
    clock.busy = false;
    if (request.instanceId) {
      const item = layout.find(entry => entry.id === request.instanceId);
      const journey = item && nav.interaction(roomPosition.current, item);
      if (!journey || !item) { hooks.current.onStatus('blocked'); return; }
      route.current = { ...journey, path: journey.route, item, request, duration: journey.activity === 'sleeping' ? 20 : 6 };
      cat.animation.request('idle');
      hooks.current.onStatus('walking');
    } else if (request.debug) {
      cat.animation.request(request.debug);
      hooks.current.onStatus(request.debug);
      clock.activity = request.debug;
      clock.until = clock.now + (request.debug === 'sleeping' ? 20 : 4);
      clock.busy = request.debug !== 'idle';
    }
    invalidate();
  }, [request, life, nav, layout, cat, invalidate, roomPosition]);

  useFrame(({ gl }, delta) => {
    if (!gl.domElement.dataset.sceneReady) {
      if (gl.info.render.calls > 0) gl.domElement.dataset.sceneReady = 'true';
      else invalidate();
    }
    const dt = Math.min(delta, .05);
    const clock = lifeClock.current;
    if (life) clock.now += dt;
    const next = route.current;
    if (next && (cat.animation.clip === 'Idle' || cat.animation.clip === 'Walk')) {
      const target = next.path[0]!;
      const { position } = cat.root;
      const dx = target[0] - position.x, dz = target[1] - position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > .001) cat.facing = Math.atan2(dx, dz);
      const angle = Math.atan2(Math.sin(cat.facing - cat.root.rotation.y), Math.cos(cat.facing - cat.root.rotation.y));
      const step = dt * WALK_SPEED;
      if (reduced) cat.root.rotation.y = cat.facing;
      if (distance <= step) {
        position.set(target[0], 0, target[1]);
        next.path.shift();
        if (!next.path.length) {
          route.current = null;
          cat.facing = next.facing;
          cat.animation.request('idle');
          turn.current = { target: next, elapsed: 0 };
        }
      } else if (reduced || Math.abs(angle) < .79) {
        position.x += dx * step / distance;
        position.z += dz * step / distance;
        if (cat.animation.clip !== 'Walk') cat.animation.request('walking');
      } else if (cat.animation.clip === 'Walk') {
        cat.animation.request('idle');
      }
      roomPosition.current = [position.x, position.z];
    } else if (turn.current) {
      const arrival = turn.current;
      arrival.elapsed += dt;
      if (reduced || arrival.elapsed > .28) {
        const target = arrival.target;
        if (reduced) cat.root.rotation.y = target.facing;
        cat.animation.request(target.activity);
        clock.activity = target.activity;
        clock.busy = true;
        clock.until = clock.now + target.duration;
        clock.idle = 0;
        clock.completed.set(target.activity, clock.now);
        turn.current = null;
        hooks.current.onStatus(target.activity);
        if (target.request) hooks.current.onArrival(target.request, target.item);
      }
    } else if (life && !reduced && !route.current) {
      if (clock.busy && clock.now >= clock.until) {
        clock.busy = false;
        clock.idle = 0;
        cat.animation.request('idle');
        hooks.current.onStatus('idle');
      }
      if (!clock.busy && cat.animation.clip === 'Idle') {
        clock.idle += dt;
        if (clock.idle > 18) {
          const choice = chooseHouseActivity(layout, clock.now, clock.completed);
          const journey = choice && nav.interaction(roomPosition.current, choice.item);
          if (choice && journey) {
            route.current = { ...journey, path: journey.route, item: choice.item, duration: choice.duration };
            hooks.current.onStatus('walking');
          }
          clock.idle = 0;
        }
      }
    }
    focus.copy(cat.root.position);
    cat.update(dt);
    gl.domElement.dataset.catClip = cat.animation.clip;
    if (gl.domElement.hasAttribute('data-camera-zoom')) {
      gl.domElement.dataset.catPosition = `${cat.root.position.x.toFixed(3)},${cat.root.position.z.toFixed(3)}`;
    }
    if (reduced && (route.current || turn.current)) invalidate();
  });

  return <primitive object={cat.root} visible={!merchandise} onClick={life ? (event: { delta: number; stopPropagation: () => void }) => {
    if (event.delta > 6 || !life) return;
    event.stopPropagation();
    onCat();
  } : undefined} />;
}

type Inset = { top: number; bottom: number; left: number; right: number };
/** Scene-space box to frame: [minX, maxX, minZ, maxZ]. */
export type ViewBox = [number, number, number, number];
export const roomBox = (width: number): ViewBox => [-4.62, width - 3.38, -4.05, 4.05];

/** Fit the room's bounding box (garden border to wall tops) into the canvas minus the HUD insets. */
export function fitRoom(width: number, w: number, h: number, inset: Inset, preset: CameraPreset = 'DesktopLivingCamera') {
  return fitBox(roomBox(width), w, h, inset, preset);
}

/**
 * Dynamic orthographic fit (V7 §5): project the box (floor to wall tops) along the preset's view direction,
 * then size the zoom to the canvas minus the HUD insets (scene label, bottom sheet, edit tray). Runs only when
 * the canvas size, insets, box or preset change, never per frame.
 */
export function fitBox([x0, x1, z0, z1]: ViewBox, w: number, h: number, inset: Inset, preset: CameraPreset = 'DesktopLivingCamera') {
  const { right, up } = presetBasis(preset);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const corner = new Vector3();
  for (const x of [x0, x1]) for (const y of [-.52, 3.74]) for (const z of [z0, z1]) {
    corner.set(x, y, z);
    const sx = corner.dot(right), sy = corner.dot(up);
    minX = Math.min(minX, sx); maxX = Math.max(maxX, sx);
    minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
  }
  const usableW = Math.max(80, w - inset.left - inset.right), usableH = Math.max(80, h - inset.top - inset.bottom);
  const zoom = Math.min(usableW * PRESETS[preset].overscan / (maxX - minX), usableH / (maxY - minY)) * .94;
  // Shift the look-at point so the box sits in the middle of the usable area, not the whole canvas.
  // Portrait leaves spare height under a width-limited room: lift the room so the front yard fills the bottom.
  const spare = PRESETS[preset].overscan > 1 ? Math.max(0, usableH - (maxY - minY) * zoom) * .12 : 0;
  const shift = (inset.bottom - inset.top) / 2 / zoom + spare / zoom;
  const sideShift = (inset.left - inset.right) / 2 / zoom;
  const center = right.clone().multiplyScalar((minX + maxX) / 2 - sideShift)
    .addScaledVector(up, (minY + maxY) / 2 - shift);
  return { zoom, center };
}

const STUDIO_VIEW = new Vector3(.55, .94, 4.2);

function View({ studio, zoom, reduced, follow, reset, edit, life, layout, focus, capture, preset, box, whole, aimId }: { box: ViewBox; life: boolean;
  studio: boolean; zoom: number; reduced: boolean; follow: boolean; reset: number; edit: boolean; whole: boolean; aimId?: string;
  layout: FurnitureInstance[]; focus: Vector3; capture: RefObject<(() => void) | null>; preset: HouseLightPreset;
}) {
  const { camera, size, gl, scene, invalidate } = useThree();
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const testTargets = useMemo(testFlag, []);
  const hitPoint = useMemo(() => new Vector3(), []);
  const focal = useMemo(() => new Vector3(), []);
  const target = useMemo(() => new Vector3(), []);
  const delta = useMemo(() => new Vector3(), []);
  /** The player panned or rotated by hand: stop easing back to the fitted look-at point until reset. */
  const manual = useRef(false);
  const wide = size.width >= 820 && size.width / Math.max(1, size.height) >= 1;
  const camPreset = pickPreset({ studio, edit, follow, whole, width: size.width, height: size.height });
  const cropped = PRESETS[camPreset].overscan > 1;
  // HUD over the canvas: scene label / camera tools on top; the life nav (wide) at the bottom;
  // the edit tool rail on the left (wide) or as a tray at the bottom (narrow).
  const fit = useMemo(() => fitBox(box, size.width, size.height, {
    top: cropped ? 40 : 52, right: 12, left: edit && wide ? 92 : 12, bottom: life && wide ? 104 : edit && !wide ? 58 : 12,
  }, camPreset), [box, size.width, size.height, life, wide, edit, camPreset, cropped]);
  const span = studio ? Math.min(size.width / 1.62, size.height / 1.59) :
    follow ? Math.min(size.width / 4.25, size.height / 3.4) : fit.zoom;
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera) || !controls.current) return;
    if (studio) focal.set(0, .69, 0);
    else focal.copy(fit.center);
    manual.current = false;
    controls.current.target.copy(focal);
    camera.position.copy(focal).add(studio ? STUDIO_VIEW : presetOffset(camPreset));
    camera.lookAt(focal);
    controls.current.update();
    delete camera.userData.buttonZoom;
    gl.domElement.dataset.cameraPreset = camPreset;
    invalidate();
  }, [camera, focal, size, studio, reset, invalidate, fit, camPreset, gl]);
  // Tapping furniture (or its interaction button) centres it where the portrait view crops the room edges.
  useEffect(() => {
    const item = aimId && cropped && !studio && !edit ? layout.find(entry => entry.id === aimId) : undefined;
    if (!item) return;
    manual.current = false;
    focal.set(item.position[0], .5, item.position[1]);
    invalidate();
  }, [aimId, cropped, studio, edit, layout, focal, invalidate]);
  useEffect(() => {
    capture.current = () => {
      gl.render(scene, camera);
      const bitmap = document.createElement('canvas');
      bitmap.width = gl.domElement.width;
      bitmap.height = gl.domElement.height;
      const ctx = bitmap.getContext('2d');
      if (!ctx) return;
      const gradient = ctx.createLinearGradient(0, 0, 0, bitmap.height);
      HOUSE_BACKDROPS[preset].forEach((color, index) => gradient.addColorStop(index, color));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, bitmap.width, bitmap.height);
      ctx.drawImage(gl.domElement, 0, 0);
      bitmap.toBlob(blob => {
        if (!blob) return;
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = href;
        anchor.download = 'meow-express-cat-house.png';
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(href), 5000);
      });
    };
    return () => { capture.current = null; };
  }, [capture, camera, gl, scene, preset]);

  useFrame((_, elapsed) => {
    const orbit = controls.current;
    if (!(camera instanceof OrthographicCamera) || !orbit) return;
    if (manual.current && !follow) {
      // Hand panning: keep the look-at point over the room so the scene can never be dragged away.
      const [x0, x1, z0, z1] = box;
      target.set(MathUtils.clamp(orbit.target.x, x0, x1), MathUtils.clamp(orbit.target.y, -1, 4), MathUtils.clamp(orbit.target.z, z0, z1));
      focal.copy(target);
    } else {
      target.copy(follow && !studio ? focus : focal);
      if (follow && !studio) target.y += .58;
    }
    delta.subVectors(target, orbit.target).multiplyScalar(reduced || manual.current ? 1 : 1 - Math.exp(-elapsed * 6));
    if (delta.lengthSq() > 1e-6) {
      camera.position.add(delta);
      orbit.target.add(delta);
      orbit.update();
      invalidate();
    }
    const next = span * zoom;
    const previous = camera.userData.buttonZoom as number | undefined;
    if (previous !== next) {
      camera.zoom = MathUtils.clamp(previous && previous > 0 ? camera.zoom * next / previous : next, span * .57, span * 2.15);
      camera.updateProjectionMatrix();
      camera.userData.buttonZoom = next;
    }
    if (testTargets) {
      gl.domElement.dataset.houseFrame = String(gl.info.render.frame);
      gl.domElement.dataset.houseCalls = String(gl.info.render.calls);
      gl.domElement.dataset.houseTriangles = String(gl.info.render.triangles);
      gl.domElement.dataset.cameraZoom = String(camera.zoom);
      const container = gl.domElement.closest<HTMLElement>('.cat-view');
      // The edit panel can resize the canvas in either direction (bottom sheet or right-hand storage panel).
      const resized = container && Math.abs(size.height - container.clientHeight) < 2 && Math.abs(size.width - container.clientWidth) < 2;
      gl.domElement.dataset.editorReady = String(edit && !!resized);
      if (!studio) {
        for (const [id, x, z] of [['move', -1.25, -1.50], ['entry', SPAWN[0], SPAWN[1]]] as const) {
          hitPoint.set(x, .43, z).project(camera);
          gl.domElement.setAttribute(`data-grid-${id}`, `${hitPoint.x},${hitPoint.y}`);
        }
      }
      if (!studio) for (const [index, item] of layout.entries()) {
        const product = HOUSE_BY_ID.get(item.productId);
        if (product?.kind !== 'furniture') continue;
        const heights = { bed: .43, meal: .20, play: .18, climb: .87, wardrobe: 1.07, post: 1.15 };
        hitPoint.set(item.position[0], heights[product.slot], item.position[1]).project(camera);
        const point = `${hitPoint.x},${hitPoint.y}`;
        gl.domElement.setAttribute(`data-target-${item.id}`, point);
        if (product.slot === 'bed' && !layout.slice(0, index).some(entry => {
          const earlier = HOUSE_BY_ID.get(entry.productId);
          return earlier?.kind === 'furniture' && earlier.slot === 'bed';
        })) gl.domElement.dataset.targetBed = point;
      }
    }
  });
  const pan = (life || edit) && !studio && !follow;
  const elevation = PRESETS[camPreset].elevation * Math.PI / 180;
  // Life mode: one finger pans, two fingers pinch (V7 §6); the mouse keeps drag-to-rotate, right-drag pans.
  // Edit mode reserves one finger and left mouse drag for furniture. Pinch, two-finger pan and right drag move the camera.
  return <OrbitControls ref={controls} enablePan={pan} enableZoom enableRotate={!edit && !studio} enableDamping={!reduced}
    touches={{ ONE: pan && !edit ? TOUCH.PAN : TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }}
    onStart={() => { if (!studio) manual.current = true; }}
    minAzimuthAngle={studio ? -Infinity : .12} maxAzimuthAngle={studio ? Infinity : 1.08}
    minPolarAngle={studio ? .58 : Math.min(.70, Math.PI / 2 - elevation - .15)} maxPolarAngle={studio ? 1.64 : 1.28}
    minZoom={span * (studio ? .9 : .57)} maxZoom={span * 2.15} zoomSpeed={.65} rotateSpeed={.65} />;
}

/** Remembered across room switches (CatRoom remounts the preview per room). */
let lastScope: 'house' | 'room' = 'house';

export default function CatPreview(props: PreviewProps) {
  const reduced = useGame(state => state.save.reducedMotion);
  const quality = useGame(state => state.save.graphicsQuality);
  const level = useGame(state => state.save.house.level);
  const active = useGame(state => state.save.house.activeRoom);
  const multi = hasWholeHouse(level);
  const [scopeChoice, setScopeChoice] = useState(lastScope);
  const chooseScope = (scope: 'house' | 'room') => { lastScope = scope; setScopeChoice(scope); };
  // The whole house shows in life mode only; editing, fitting and shop previews stay on the active room.
  const whole = multi && scopeChoice === 'house' && props.life && !props.studio && !props.edit;
  const plan = useMemo(() => floorPlan(level), [level]);
  const self = plan.rooms.find(room => room.id === active) ?? plan.rooms[0]!;
  const width = props.width ?? 8;
  const box = useMemo<ViewBox>(() => {
    if (!whole) return roomBox(width);
    const [ox, oz] = self.origin;
    const [x0, x1, z0, z1] = plan.bounds;
    return [x0 - ox, x1 - ox, z0 - oz, z1 - oz];
  }, [whole, width, plan, self]);
  const shadowFrame = useMemo<ShadowFrame | undefined>(() => {
    if (!whole) return undefined;
    const [x0, x1, z0, z1] = box;
    return { center: [(x0 + x1) / 2, (z0 + z1) / 2], extent: Math.max(x1 - x0, z1 - z0) / 2 + 1.5 };
  }, [whole, box]);
  const enterRoom = (id: RoomId) => { useGame.getState().enterRoom(id); };
  const cutNorth = whole && self.cutNorth;
  const cutWest = whole && self.cutWest;
  const activeLayout = useMemo(() => visibleOnCutWalls(props.layout, cutNorth, cutWest), [props.layout, cutNorth, cutWest]);
  const showTags = whole && !props.photo;
  const tagAnchors = useMemo(() => showTags ? plan.rooms.map(room => tagAnchor(plan, room, active)) : [], [showTags, plan, active]);
  const tags = useRef<(HTMLElement | null)[]>([]);
  const [zoom, setZoom] = useState(1);
  const [reset, setReset] = useState(0);
  const [follow, setFollow] = useState(false);
  const [preset, setPreset] = useState<HouseLightPreset>('day');
  /** Phone portrait folds scope / follow / lighting / photo into one ⋯ menu (desktop shows them inline). */
  const [more, setMore] = useState(false);
  const capture = useRef<(() => void) | null>(null);
  const focus = useMemo(() => new Vector3(), []);
  const roomPosition = useRef<Point>(SPAWN);
  const focused = (props.life || !!props.edit) && follow;
  const lighting = props.studio ? 'day' : preset;
  /** §5.6: the canvas stays hidden behind a still portrait until its first real frame, then fades in. */
  const [ready, setReady] = useState(false);
  return <>
    <div className="cat-view" data-ready={ready} style={props.studio || props.edit ? undefined : { backgroundImage: `linear-gradient(160deg, ${HOUSE_BACKDROPS[lighting].join(', ')})` }}
      aria-label={props.merchandise ? t('商品 3D 預覽') : props.studio ? t('橘貓 3D 試穿，拖曳可旋轉') : t('貓咪小屋 3D 場景')}>
      <Canvas orthographic camera={{ position: [6.2, 6.65, 10.7], near: .05, far: 65 }}
        frameloop={reduced || props.edit ? 'demand' : 'always'} shadows={quality !== 'low' ? 'percentage' : false}
        gl={{ antialias: quality !== 'low', toneMapping: NeutralToneMapping, alpha: true }} dpr={[1, quality === 'high' ? 1.5 : quality === 'low' ? 1 : 1.25]}>
        <HouseLighting studio={props.studio} preset={preset} quality={quality} frame={shadowFrame} windowLight={!props.edit && active !== 'garden' && !cutNorth} />
        <View box={box} key={String(props.studio)} studio={props.studio} zoom={zoom} reduced={reduced} follow={focused}
          reset={reset} edit={!!props.edit} life={props.life} layout={props.layout} focus={focus} preset={preset} capture={capture}
          whole={whole} aimId={props.life ? props.request?.instanceId : undefined} />
        {props.studio ? <FittingStage /> : <>
          <Architecture width={props.width} floor={props.furniture.floor} wall={props.furniture.wall} preset={preset}
            options={{ room: active, cutNorth, cutWest, border: !multi }} />
          {multi && !props.studio && <HouseBase plan={plan} offset={[-self.origin[0], -self.origin[1]]} wall={props.furniture.wall} />}
          {multi && !props.edit && plan.rooms.filter(room => room.id !== active).map(room =>
            // Neighbours always stay walls-down: a full wall in front of the active room would hide it.
            <NeighborRoom key={room.id} room={room} offset={sceneOffset(plan, room.id, active)}
              preset={preset} onEnter={enterRoom} />)}
          {showTags && <RoomTagProjector anchors={tagAnchors} tags={tags} />}
          {props.edit ? <Workbench width={props.width} /> : <Yard box={box} />}
          <FurnitureScene width={props.width} layout={activeLayout} edit={props.edit} showGrid={props.showGrid} selected={props.selected} onFurniture={props.onFurniture} />
        </>}
        {props.merchandise && <Merchandise id={props.merchandise} />}
        {props.edit ? <>
          <Suspense fallback={null}><Actor props={props} reduced focus={focus} roomPosition={roomPosition} reset={reset} /></Suspense>
          <SceneReady />
        </> : <Actor props={props} reduced={reduced} focus={focus} roomPosition={roomPosition} reset={reset} />}
        <FirstFrame onReady={setReady} />
      </Canvas>
      {!ready && <div className="cat-view-loading" aria-hidden>
        <LookPortrait look={props.look} />
        <span>{t('正在載入 3D 場景…')}</span>
      </div>}
      {showTags && <nav className="house-room-tags" aria-label={t('切換房間')}>
        {plan.rooms.map((room, index) => <button key={room.id} type="button" className="house-room-tag" ref={el => { tags.current[index] = el; }}
          aria-current={room.id === active ? 'true' : undefined} onClick={() => room.id !== active && enterRoom(room.id)}>
          {ROOM_NAMES[room.id]}{room.id === active ? t('・橘貓在這裡') : ''}
        </button>)}
      </nav>}
      {props.studio && <>
        <div className="cat-studio-effects" aria-hidden="true" />
        <img className="cat-studio-foreground" src="art/ui/corner-sprig.webp" alt="" />
      </>}
    </div>
    <div className="cat-preview-controls cat-camera-tools" aria-label={t('攝影機控制')}>
      {props.photo ? <>
        <button type="button" onClick={() => capture.current?.()}>{t('下載照片')}</button>
        <button type="button" onClick={props.onPhoto}>{t('退出拍照')}</button>
      </> : <>
        {props.life && <button type="button" className="cat-tools-toggle" aria-expanded={more} aria-controls="cat-tools-more"
          aria-label={t('更多視角工具')} onClick={() => setMore(value => !value)}>{more ? '×' : '⋯'}</button>}
        <div className="cat-tools-more" id="cat-tools-more" data-open={more}>
        {props.life && <>
          {multi ? <>
            <button type="button" aria-pressed={!follow && scopeChoice === 'house'} onClick={() => { setFollow(false); chooseScope('house'); }}>{t('全屋')}</button>
            <button type="button" aria-pressed={!follow && scopeChoice === 'room'} onClick={() => { setFollow(false); chooseScope('room'); }}>{ROOM_NAMES[active]}</button>
          </> : <button type="button" aria-pressed={!follow} onClick={() => setFollow(false)}>{t('全景')}</button>}
          <button type="button" aria-pressed={follow} onClick={() => setFollow(true)}>{t('跟隨橘貓')}</button>
          <LightSwitch value={preset} onChange={setPreset} />
          <button type="button" onClick={() => { setMore(false); props.onPhoto(); }}>{t('拍照')}</button>
        </>}
        </div>
        {props.edit && <button type="button" aria-label={t('聚焦橘貓')} title={t('聚焦橘貓')} aria-pressed={follow}
          onClick={() => { setFollow(value => !value); setZoom(1); }}><Icon name="cat" size={18} /></button>}
        <button type="button" aria-label={t('恢復預設視角')} onClick={() => { setZoom(1); setFollow(false); setReset(value => value + 1); }}>↺</button>
        {<><button type="button" className="cat-zoom-btn" aria-label={t('縮小預覽')} disabled={zoom <= .7} onClick={() => setZoom(value => MathUtils.clamp(value - .15, .7, 1.6))}>−</button>
        <button type="button" className="cat-zoom-btn" aria-label={t('放大預覽')} disabled={zoom >= 1.6} onClick={() => setZoom(value => MathUtils.clamp(value + .15, .7, 1.6))}>＋</button></>}
      </>}
    </div>
  </>;
}

/** Reports the first frame that actually drew something (mounted only once the scene's assets resolved). */
function FirstFrame({ onReady }: { onReady: (ready: boolean) => void }) {
  const done = useRef(false);
  useFrame(({ gl, invalidate }) => {
    if (done.current) return;
    if (gl.info.render.calls > 0) { done.current = true; onReady(true); } else invalidate();
  });
  return null;
}

function SceneReady() {
  useFrame(({ gl, invalidate }) => {
    if (gl.domElement.dataset.sceneReady) return;
    if (gl.info.render.calls > 0) gl.domElement.dataset.sceneReady = 'true';
    else invalidate();
  });
  return null;
}
