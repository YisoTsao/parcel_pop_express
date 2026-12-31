import { testFlag } from '../../shared/testMode';
import { cottageModel } from '../cat/houseModels';
import { goThroughCabinDoor } from '../cat/cabinNavigation';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { Truck, TRUCK_MODEL_URL } from './props';
import { COLORS, type Color } from '../engine';
import { PARCEL_HEX } from '../../shared/parcelStyle';
import { CHARACTER } from '../cat/catalog';
import { CatCharacter } from '../cat/CatCharacter';
import { useCatLook } from '../cat/useCatLook';
import { useGame } from '../state/gameStore';
import { CAT_HEIGHT, CharacterController, GIRL_HEIGHT, GIRL_POSE, type GirlState } from './characters';
import { Kit, PAL, bakeStatic, brandSignTexture, bush, fence, fern, flowerClump, flowerPot, handCart, lavender, loadingShed, lampPost, mailbox, mushrooms, parcel, stonePath, sunflowers, tulipPatch, wallLantern } from './kitbash';
import { t, useLocale } from '../../shared/i18n';
import { platformLoadingDone } from '../../shared/platform';
import { useLayout } from './layoutStore';
import './loadProgress';

/**
 * Main-menu diorama (ART_001 / docs/SCENE_LAYOUT.md §主選單): the forest post office GLB
 * dressed with kit props, the existing girl + cat GLBs on the stone path, the delivery
 * truck pulling in and out. Camera is fixed (no sway); motion is ambient only.
 */

const HOUSE_SHIFT = new THREE.Vector3(0, 0, 0);
const LANE_Z = 6.75;
const TRUCK_PARK_X = 4.2;
const COTTAGE = new THREE.Vector3(6.25, .09, 2.65);
/** Truck timetable (s): parked → drives off to the right → away → arrives from the left. */
const TRUCK = { period: 30, leave: 14, gone: 17.5, back: 24, park: 28.5, run: 19 };
/** Cat patrol: door spot ↔ the parked truck's tail. */
const CAT_HOME = new THREE.Vector3(0.55, 0.1, 3.95);
const CAT_TRUCK = new THREE.Vector3(1.2, 0.1, 6.0);

function View() {
  const { camera, size, invalidate, gl } = useThree();
  const focus = useRef(new THREE.Vector3());
  const amount = useRef(0);
  const lastPhase = useRef<string | undefined>(undefined);
  const aim = useMemo(() => new THREE.Vector3(), []);
  const offset = useMemo(() => new THREE.Vector3(5.8, 8.1, 16), []);
  const cottageFocus = useMemo(() => new THREE.Vector3(COTTAGE.x, 1.75, COTTAGE.z), []);
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    const aspect = size.width / size.height;
    const narrow = aspect < .85;
    focus.current.set(narrow ? 2.53 : -.33, narrow ? 1.4 : 1.54, narrow ? 3.12 : 3.55);
    camera.position.copy(focus.current).add(offset);
    camera.lookAt(focus.current);
    const width = narrow ? 13.4 : Math.max(18.25, 9 * aspect);
    const halfHeight = width / aspect / 2;
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.zoom = 1;
    if (narrow) camera.setViewOffset(size.width, size.height, 0, size.height * .232, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate, offset]);
  useFrame((_, delta) => {
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    const phase = gl.domElement.closest<HTMLElement>('.app')?.dataset.cabinDoor;
    if (!phase && amount.current === 0) return;
    if (phase === 'arriving' && lastPhase.current !== phase) amount.current = .33;
    lastPhase.current = phase;
    const next = phase === 'leaving' ? Math.min(.49, amount.current + delta * 1.9) :
      Math.max(0, amount.current - delta * 1.1);
    amount.current = next;
    aim.copy(focus.current).lerp(cottageFocus, next);
    camera.position.copy(aim).add(offset);
    camera.lookAt(aim);
    camera.zoom = 1 + next * 1.32;
    camera.updateProjectionMatrix();
  });
  return null;
}

/** Wind sway for the GLB's foliage materials (vertex shader, no extra geometry). */
const LEAF_MATS = new Set(['5a8154', '6f985c', '7da16a', '84a96b', '83a360', '476f4e', '568c57', '6d9a52']);
function addWind(scene: THREE.Object3D, uTime: { value: number }): THREE.Material[] {
  const patched: THREE.Material[] = [];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat = o.material as THREE.MeshStandardMaterial;
    if (!LEAF_MATS.has(mat.name) || mat.userData.wind) return;
    mat.userData.wind = true;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uWind = uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float h = max(0.0, wp.y - 1.6);
        transformed.x += sin(uWind * 1.3 + wp.x * 0.6 + wp.z * 0.4) * 0.035 * h;
        transformed.z += cos(uWind * 1.1 + wp.x * 0.5) * 0.02 * h;`,
      );
    };
    mat.needsUpdate = true;
    patched.push(mat);
  });
  return patched;
}

function PostOffice() {
  const { scene } = useGLTF('art/forest-exterior.glb', false, false);
  const girlGltf = useGLTF('art/cute-girl.glb', false, false);
  const catGltf = useGLTF(CHARACTER.model, false, false);
  const truckGltf = useGLTF(TRUCK_MODEL_URL, false, false);
  const locale = useLocale();
  const level = useGame(state => state.save.house.level);
  const look = useGame(state => state.save.wardrobe.equipped);
  const reduced = useGame((s) => s.save.reducedMotion);
  const wind = useMemo(() => ({ value: 0 }), []);
  const hitPoint = useMemo(() => new THREE.Vector3(), []);
  const testTargets = useMemo(testFlag, []);

  useFrame(({ gl, invalidate }) => {
    if (gl.domElement.dataset.sceneReady) return;
    if (gl.info.render.calls > 0) {
      gl.domElement.dataset.sceneReady = 'true';
      useLayout.setState({ homeSceneReady: true });
      platformLoadingDone();
    } else invalidate();
  });
  useLayoutEffect(() => {
    scene.position.copy(HOUSE_SHIFT);
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = !node.name.startsWith('Floor');
        node.receiveShadow = true;
        const m = node.material as THREE.MeshStandardMaterial;
        // richer lawn than the exported mint (matches ART_001 grass)
        if (m.name === 'd8e8c9') m.color.set('#B4C98E');
        if (m.name === '91b67d') m.color.set('#9AB873');
      }
    });
    const patched = addWind(scene, wind);
    return () => patched.forEach((m) => { m.onBeforeCompile = () => {}; m.userData.wind = false; m.needsUpdate = true; });
  }, [scene, wind]);

  const cast = useMemo(() => {
    const kit = new Kit();
    const root = new THREE.Group();
    root.name = 'MenuDressing';
    const statics = new THREE.Group();
    const add = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0, parent: THREE.Object3D = statics) => {
      o.position.set(x, y, z);
      o.rotation.y = ry;
      parent.add(o);
      return o;
    };
    // facade: brand sign above the door, lanterns either side, paw awning
    const sign = kit.decal(2.3, 0.86, brandSignTexture());
    sign.castShadow = true;
    add(sign, 0, 3.12, 2.27);
    add(kit.box(2.42, 0.96, 0.1, PAL.woodDk, 'wood', 0.03), 0, 3.12, 2.21);
    for (const x of [-0.8, 0.8]) add(kit.box(0.08, 0.5, 0.08, PAL.iron, 'metal', 0.01), x, 3.5, 2.05);
    for (const x of [-1.45, 1.45]) add(wallLantern(kit), x, 2.55, 1.86);
    // shed, mailbox, lamp, cart, path, fences, flowers
    add(loadingShed(kit), 3.55, 0.1, -0.2);
    const postbox = add(bakeStatic(mailbox(kit), kit), -2.05, .08, 3.55, .25, root);
    const cottage = add(cottageModel(kit,level), COTTAGE.x, COTTAGE.y, COTTAGE.z, -.14, root);
    statics.add(stonePath(kit, [COTTAGE.x, COTTAGE.z + 1.3], [5.75, 6.0], .97, 83));
    add(lampPost(kit), -3.15, 0.08, 2.75);
    add(handCart(kit), -1.1, 0.08, 5.35, 0.45);
    statics.add(stonePath(kit, [0, 2.95], [0.5, 8.5], 1.7));
    statics.add(stonePath(kit, [0.6, 5.0], [2.4, 5.9], 1.1, 19));
    // dirt lane in front of the post office: the truck drives along it like a normal car
    const lane = kit.box(40, 0.04, 1.9, '#CDB98E', 'stone', 0.01);
    lane.castShadow = false;
    add(lane, 0, 0.04, LANE_Z);
    for (const z of [LANE_Z - 1.0, LANE_Z + 1.0]) {
      const edge = kit.box(40, 0.05, 0.12, '#B9A67C', 'stone', 0.01);
      edge.castShadow = false;
      add(edge, 0, 0.045, z);
    }
    add(fence(kit, 5), -6.6, 0.0, 7.95);
    add(fence(kit, 4), 2.4, 0.0, 8.15);
    add(fence(kit, 3), -6.9, 0.0, 4.4, Math.PI / 2);
    // D108: a mixed garden instead of identical clumps (daisies, tulips, lavender, sunflowers, ferns, mushrooms)
    const grow = <T extends THREE.Object3D>(o: T, s: number): T => { o.scale.setScalar(s); return o; };
    const plant = (kind: number, seed: number) => grow([
      () => flowerClump(kit, seed, seed % 2 ? PAL.white : '#F7C9D4'),
      () => tulipPatch(kit, seed),
      () => lavender(kit, seed),
      () => fern(kit, seed, 1.2),
      () => flowerClump(kit, seed, '#F4D9A6'),
      () => mushrooms(kit, seed),
    ][kind % 6]!(), 1.5);
    [[-2.6, 3.0, 1], [-1.6, 8.9, 2], [-4.4, 5.3, 3], [1.2, 8.9, 4], [-3.4, 4.6, 5], [1.5, 3.0, 6], [5.6, 8.9, 7]].forEach(([x, z, s]) => add(plant(s!, s!), x!, 0.05, z!));
    add(flowerPot(kit, 21), 1.25, 0.42, 2.62);
    add(flowerPot(kit, 22, '#F4D9A6'), -1.3, 0.42, 2.62);
    add(bush(kit, 4, 1.1), -4.6, 0.05, 2.0);
    [[-7.4, 5.1, 1.3], [-5.2, 8.6, 1.0], [-8.6, 3.0, 1.2], [6.8, 5.0, 1.1], [7.6, 4.2, 1.3], [-2.6, 8.9, 0.8], [3.6, 9.2, 0.9]].forEach(([x, z, s], i) => add(bush(kit, 30 + i, s!), x!, 0.02, z!));
    [[-5.6, 5.4, 11], [-7.2, 8.7, 12], [-3.8, 8.8, 13], [5.0, 8.6, 14], [6.6, 9.0, 15], [-8.2, 5.0, 16]].forEach(([x, z, n]) => add(plant(n! + 1, n!), x!, 0.03, z!));
    // sunflowers lean on the fence; tall grass and ferns soften the lane edges
    [[-4.9, 8.1], [3.9, 8.3]].forEach(([x, z], i) => add(grow(sunflowers(kit, 40 + i), 1.3), x!, 0.02, z!));
    [[-0.4, 8.7], [4.6, 3.1], [-5.8, 3.2], [7.9, 8.6]].forEach(([x, z], i) => add(grow(fern(kit, 50 + i, 0.9 + (i % 2) * 0.3), 1.4), x!, 0.02, z!));
    [[-2.2, 2.4], [6.9, 3.6]].forEach(([x, z], i) => add(grow(lavender(kit, 60 + i), 1.5), x!, 0.03, z!));
    add(bush(kit, 9, 0.9), 6.2, 0.05, 2.2);
    add(parcel(kit, 0.62), 2.1, 0.12, 3.05, 0.3);
    add(parcel(kit, 0.48, PAL.kraftDk), 2.6, 0.12, 3.4, -0.2);

    root.add(bakeStatic(statics, kit));

    // characters (existing GLBs, procedural idle — see CHARACTER_ANIMATION_SPEC)
    const girl = new CharacterController<GirlState>(girlGltf.scene, { name: 'StationMaster', height: GIRL_HEIGHT * 0.78, pose: GIRL_POSE, greetingHop: false });
    girl.facing = girl.lookAt = 0.35;
    add(girl.root, -0.75, 0.1, 3.65, 0, root);
    const cat = new CatCharacter(catGltf, CAT_HEIGHT * 0.8);
    cat.facing = cat.lookAt = -0.35;
    add(cat.root, CAT_HOME.x, CAT_HOME.y, CAT_HOME.z, 0, root);

    const mats = {} as Record<Color, THREE.Material>;
    for (const color of COLORS) mats[color] = new THREE.MeshStandardMaterial({ color: PARCEL_HEX[color] });
    const truck = new Truck(mats, truckGltf.scene);
    truck.root.scale.setScalar(0.85);
    add(truck.root, TRUCK_PARK_X, 0.1, LANE_Z, 0, root);
    return { kit, root, girl, cat, truck, mats, cottage, postbox };
    // the shop sign is painted in the current language (D105)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [girlGltf.scene, catGltf, truckGltf.scene, level, locale]);

  useCatLook(cast.cat, look);
  useEffect(() => {
    cast.girl.setReducedMotion(reduced);
    cast.cat.setReducedMotion(reduced);
  }, [cast, reduced]);
  useEffect(() => {
    cast.girl.request('greeting');
    cast.cat.request('greeting');
    return () => {
      cast.girl.dispose();
      cast.cat.dispose();
      cast.truck.dispose();
      cast.kit.dispose();
      Object.values(cast.mats).forEach((m) => m.dispose());
    };
  }, [cast]);

  // ambient loop (off with reduced motion): the girl hop-waves or reads the order, the cat
  // patrols to the parked truck and back, the truck drives off and returns along the lane
  const clock = useMemo(() => ({ t: 0, next: 4, catPhase: 0 as 0 | 1 | 2 | 3, catT: 0 }), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, gl }, raw) => {
    const dt = Math.min(raw, 1 / 20);
    clock.t += dt;
    wind.value += reduced ? 0 : dt;
    if (clock.t > clock.next) {
      clock.next = clock.t + 5 + (clock.t % 2.5);
      cast.girl.request(Math.floor(clock.t) % 3 === 2 ? 'readingOrder' : 'greeting');
    }
    cast.girl.update(dt);

    // truck: straight along +x, ease-in on departure, ease-out on arrival
    const c = clock.t % TRUCK.period;
    let x = TRUCK_PARK_X;
    let moving = false;
    if (!reduced && c > TRUCK.leave && c < TRUCK.park) {
      if (c < TRUCK.gone) {
        const u = (c - TRUCK.leave) / (TRUCK.gone - TRUCK.leave);
        x = TRUCK_PARK_X + TRUCK.run * u * u;
        moving = true;
      } else if (c < TRUCK.back) x = TRUCK_PARK_X + TRUCK.run;
      else {
        const u = (c - TRUCK.back) / (TRUCK.park - TRUCK.back);
        x = TRUCK_PARK_X - TRUCK.run * (1 - u) * (1 - u);
        moving = true;
      }
    }
    cast.truck.root.position.x = x;
    cast.truck.root.visible = Math.abs(x - TRUCK_PARK_X) < TRUCK.run - 0.5;
    cast.truck.setCruising(moving);
    cast.truck.update(dt);
    const parked = x === TRUCK_PARK_X;
    if (testTargets) {
      for (const [key, point] of Object.entries({
        cottage: hitPoint.copy(COTTAGE).add(new THREE.Vector3(0, .98, 1.3)).project(camera).toArray(),
        mailbox: hitPoint.set(-2.05, 1.34, 3.71).project(camera).toArray(),
        truck: hitPoint.set(x + .72, .68, LANE_Z + .25).project(camera).toArray(),
      })) gl.domElement.setAttribute(`data-target-${key}`, `${point[0]},${point[1]}`);
    }

    // cat: 0 wait at the door, 1 walk to the truck, 2 load (only while parked), 3 walk back
    const cat = cast.cat;
    clock.catT += dt;
    const walk = (from: THREE.Vector3, to: THREE.Vector3, secs: number) => {
      const u = Math.min(1, clock.catT / secs);
      cat.root.position.lerpVectors(from, to, u);
      tmp.subVectors(to, from);
      cat.facing = Math.atan2(tmp.x, tmp.z);
      return u >= 1;
    };
    if (reduced) {
      cat.root.position.copy(CAT_HOME);
    } else if (clock.catPhase === 0) {
      cat.facing = -0.35;
      if (clock.catT > 1.2 && clock.catT < 1.3) cat.request(Math.floor(clock.t) % 2 ? 'greeting' : 'happyJump');
      if (clock.catT > 4.5 && parked && c < TRUCK.leave - 6) {
        clock.catPhase = 1;
        clock.catT = 0;
        cat.setBase('walking');
      }
    } else if (clock.catPhase === 1) {
      if (walk(CAT_HOME, CAT_TRUCK, 2.4)) {
        clock.catPhase = 2;
        clock.catT = 0;
        cat.setBase('idle');
        cat.facing = 1.2;
        cat.request('pushParcel');
      }
    } else if (clock.catPhase === 2) {
      if (clock.catT > 1.4 && clock.catT < 1.5) cat.request('happyJump');
      if (clock.catT > 2.6) {
        clock.catPhase = 3;
        clock.catT = 0;
        cat.setBase('walking');
      }
    } else if (walk(CAT_TRUCK, CAT_HOME, 2.4)) {
      clock.catPhase = 0;
      clock.catT = 0;
      cat.setBase('idle');
    }
    cat.update(dt);
  });

  return (
    <>
      <primitive object={scene} />
      <primitive object={cast.root} onClick={(event: ThreeEvent<MouseEvent>) => {
        if (event.delta > 6) return;
        for (let object: THREE.Object3D | null = event.object; object; object = object.parent) {
          if (object === cast.cottage) { goThroughCabinDoor('cat'); break; }
          if (object === cast.postbox) { useGame.getState().startDaily(); break; }
          if (object === cast.truck.root) { useGame.getState().goto('select'); break; }
        }
      }} />
    </>
  );
}

export default function HomeDiorama() {
  const reduced = useGame((s) => s.save.reducedMotion);
  // the placeholder (App) covers the scene again on every mount until this canvas draws
  useEffect(() => () => useLayout.setState({ homeSceneReady: false }), []);
  return (
    <div className="home-diorama" aria-label={t('森林郵局與貓咪住宅 3D 場景')}>
      <Canvas
        orthographic
        frameloop={reduced ? 'demand' : 'always'}
        dpr={[1, 1.5]}
        shadows="percentage"
        camera={{ near: 0.1, far: 90 }}
        gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping }}
      >
        <color attach="background" args={['#cfe3c3']} />
        <fog attach="fog" args={['#cfe3c3', 28, 46]} />
        <View />
        <hemisphereLight color="#fff5de" groundColor="#a9bf98" intensity={1.5} />
        <directionalLight
          position={[-7, 13, 8]}
          intensity={2.25}
          color="#fff0d4"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.00015}
          shadow-normalBias={0.025}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={11}
          shadow-camera-bottom={-11}
        />
        <directionalLight position={[8, 5, 10]} intensity={0.45} color="#dbe9ff" />
        <PostOffice />
      </Canvas>
    </div>
  );
}
