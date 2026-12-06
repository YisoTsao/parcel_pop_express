import { useEffect, useLayoutEffect, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { Truck } from './props';
import { COLORS, type Color } from '../engine';
import { PARCEL_HEX } from '../../shared/parcelStyle';
import { useGame } from '../state/gameStore';
import { CAT_HEIGHT, CAT_POSE, CAT_TAIL, CharacterController, GIRL_HEIGHT, GIRL_POSE, type CatState, type GirlState } from './characters';
import { Kit, PAL, bakeStatic, brandSignTexture, bush, fence, flowerClump, flowerPot, handCart, loadingShed, lampPost, mailbox, parcel, stonePath, wallLantern } from './kitbash';

/**
 * Main-menu diorama (ART_001 / docs/SCENE_LAYOUT.md §主選單): the forest post office GLB
 * dressed with kit props, the existing girl + cat GLBs on the stone path, the delivery
 * truck pulling in and out. Camera is fixed (no sway); motion is ambient only.
 */

const HOUSE_SHIFT = new THREE.Vector3(0, 0, 0);

function View() {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    const aspect = size.width / size.height;
    const narrow = aspect < 0.85;
    // landscape: the signboard covers the left ~third, so aim left of the house
    const target = narrow ? new THREE.Vector3(0.3, 0.2, 2.2) : new THREE.Vector3(-2.9, 1.0, 3.0);
    camera.position.copy(target).add(new THREE.Vector3(7.6, 8.2, 15));
    camera.lookAt(target);
    const frameWidth = narrow ? 11 : Math.max(14.5, 8.3 * aspect);
    const halfHeight = (frameWidth / aspect) / 2;
    camera.left = -frameWidth / 2;
    camera.right = frameWidth / 2;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.zoom = 1;
    // portrait: lift the scene into the top part of the screen (the menu sheet covers the bottom)
    if (narrow) camera.setViewOffset(size.width, size.height, 0, size.height * 0.2, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate]);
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
  const { scene } = useGLTF('/art/forest-exterior.glb', false, false);
  const girlGltf = useGLTF('/art/cute-girl.glb', false, false);
  const catGltf = useGLTF('/art/orange-cat.glb', false, false);
  const reduced = useGame((s) => s.save.reducedMotion);
  const wind = useMemo(() => ({ value: 0 }), []);

  useFrame(({ gl, invalidate }) => {
    if (gl.domElement.dataset.sceneReady) return;
    if (gl.info.render.calls > 0) gl.domElement.dataset.sceneReady = 'true';
    else invalidate();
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
    add(mailbox(kit), -2.05, 0.08, 3.55, 0.25);
    add(lampPost(kit), -3.15, 0.08, 2.75);
    add(handCart(kit), -1.1, 0.08, 5.35, 0.45);
    statics.add(stonePath(kit, [0, 2.95], [0.5, 8.5], 1.7));
    statics.add(stonePath(kit, [0.6, 5.2], [4.4, 6.4], 1.1, 19));
    add(fence(kit, 5), -6.6, 0.0, 7.2);
    add(fence(kit, 4), 2.4, 0.0, 8.1);
    add(fence(kit, 3), -6.9, 0.0, 4.4, Math.PI / 2);
    [[-2.6, 3.0, 1], [-1.6, 6.8, 2], [-4.4, 6.6, 3], [2.0, 7.4, 4], [-3.4, 4.6, 5], [1.5, 3.0, 6], [5.6, 7.3, 7]].forEach(([x, z, s]) => add(flowerClump(kit, s!, s! % 3 ? PAL.white : '#F4D9A6'), x!, 0.05, z!));
    add(flowerPot(kit, 21), 1.25, 0.42, 2.62);
    add(flowerPot(kit, 22, '#F4D9A6'), -1.3, 0.42, 2.62);
    add(bush(kit, 4, 1.1), -4.6, 0.05, 2.0);
    [[-7.4, 6.2, 1.3], [-5.2, 8.6, 1.0], [-8.6, 3.0, 1.2], [6.8, 6.4, 1.1], [7.6, 4.2, 1.3], [-2.6, 8.9, 0.8], [3.6, 9.2, 0.9]].forEach(([x, z, s], i) => add(bush(kit, 30 + i, s!), x!, 0.02, z!));
    [[-5.6, 5.4, 11], [-7.2, 7.9, 12], [-3.8, 7.9, 13], [5.0, 8.6, 14], [6.6, 8.0, 15], [-8.2, 5.0, 16]].forEach(([x, z, n]) => add(flowerClump(kit, n!, n! % 2 ? PAL.white : '#F4D9A6'), x!, 0.03, z!));
    add(bush(kit, 9, 0.9), 6.2, 0.05, 2.2);
    add(parcel(kit, 0.62), 2.1, 0.12, 3.05, 0.3);
    add(parcel(kit, 0.48, PAL.kraftDk), 2.6, 0.12, 3.4, -0.2);

    root.add(bakeStatic(statics, kit));

    // characters (existing GLBs, procedural idle — see CHARACTER_ANIMATION_SPEC)
    const girl = new CharacterController<GirlState>(girlGltf.scene, { name: 'StationMaster', height: GIRL_HEIGHT * 0.78, pose: GIRL_POSE });
    girl.facing = girl.lookAt = 0.35;
    add(girl.root, -0.75, 0.1, 3.65, 0, root);
    const cat = new CharacterController<CatState>(catGltf.scene, { name: 'CourierCat', height: CAT_HEIGHT * 0.8, pose: CAT_POSE, tail: CAT_TAIL });
    cat.facing = cat.lookAt = -0.35;
    add(cat.root, 0.55, 0.1, 3.95, 0, root);

    const mats = {} as Record<Color, THREE.Material>;
    for (const color of COLORS) mats[color] = new THREE.MeshStandardMaterial({ color: PARCEL_HEX[color] });
    const truck = new Truck(mats);
    truck.root.scale.setScalar(1.15);
    add(truck.root, 4.6, 0.12, 4.9, -0.42, root);
    return { kit, root, girl, cat, truck, mats };
  }, [girlGltf.scene, catGltf.scene]);

  useEffect(() => {
    cast.girl.setReducedMotion(reduced);
    cast.cat.setReducedMotion(reduced);
  }, [cast, reduced]);
  useEffect(() => {
    cast.girl.request('greeting');
    cast.cat.request('happyJump');
    return () => {
      cast.girl.dispose();
      cast.cat.dispose();
      cast.truck.dispose();
      cast.kit.dispose();
      Object.values(cast.mats).forEach((m) => m.dispose());
    };
  }, [cast]);

  // ambient loop: girl alternates reading the order / waving, cat hops now and then,
  // the truck leaves and returns every ~28 s (off with reduced motion)
  const clock = useMemo(() => ({ t: 0, next: 4, truckPhase: 0 }), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 20);
    clock.t += dt;
    wind.value += reduced ? 0 : dt;
    if (clock.t > clock.next) {
      clock.next = clock.t + 5 + (clock.t % 3);
      const r = Math.floor(clock.t) % 3;
      cast.girl.request(r === 0 ? 'greeting' : 'readingOrder');
      if (r !== 1) cast.cat.request('happyJump');
    }
    cast.girl.update(dt);
    cast.cat.update(dt);
    if (!reduced) {
      const cycle = clock.t % 28;
      const away = cycle > 18 ? Math.min(1, (cycle - 18) / 2.5) * (cycle < 25.5 ? 1 : Math.max(0, 1 - (cycle - 25.5) / 2.5)) : 0;
      const eased = away * away * (3 - 2 * away);
      cast.truck.root.position.set(4.6 + Math.cos(0.42) * 9 * eased, 0.12, 4.9 - Math.sin(0.42) * 9 * eased);
    }
  });

  return (
    <>
      <primitive object={scene} />
      <primitive object={cast.root} />
    </>
  );
}

export default function HomeDiorama() {
  const reduced = useGame((s) => s.save.reducedMotion);
  return (
    <div className="home-diorama" aria-hidden>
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
