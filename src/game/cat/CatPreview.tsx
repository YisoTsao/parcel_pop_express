import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { MathUtils, NeutralToneMapping, PerspectiveCamera, Vector3 } from 'three';
import { useGame } from '../state/gameStore';
import { CatCharacter } from './CatCharacter';
import type { CatActivity } from './catAnimation';
import { CABIN, CHARACTER, type Loadout } from './catalog';
import { useCatLook } from './useCatLook';

const STAGE = { x: 0, y: 0, z: 0, facing: 0 };
const CABIN_MARKS = {
  idle: { ...STAGE, x: .11 },
  walking: { x: .27, y: 0, z: .21, facing: .48 },
  sitting: { x: -.08, y: 0, z: .46, facing: .27 },
  sleeping: { x: -.51, y: .076, z: -.30, facing: .13 },
  eating: { x: .63, y: 0, z: .04, facing: 0 },
  happy: STAGE,
} satisfies Record<CatActivity, typeof STAGE>;

interface PreviewProps {
  look: Loadout;
  cabin: boolean;
  activity: { kind: CatActivity };
  onAssetError: () => void;
}

function Furniture() {
  const { scene } = useGLTF(CABIN.model, false, false);
  return <primitive object={scene} />;
}

function Actor({ look, cabin, activity, onAssetError, reduced }: PreviewProps & { reduced: boolean }) {
  const gltf = useGLTF(CHARACTER.model, false, false);
  const cat = useMemo(() => new CatCharacter(gltf), [gltf]);
  const invalidate = useThree(state => state.invalidate);
  const destination = useRef<{ mark: typeof STAGE; kind: CatActivity } | null>(null);
  const target = useMemo(() => new Vector3(), []);
  useCatLook(cat, look, onAssetError);
  useEffect(() => () => cat.dispose(), [cat]);
  useEffect(() => {
    cat.setReducedMotion(reduced);
    const kind = cabin ? activity.kind : 'idle';
    const mark = cabin ? CABIN_MARKS[kind] : STAGE;
    if (reduced) {
      cat.root.position.set(mark.x, mark.y, mark.z);
      cat.facing = cat.root.rotation.y = mark.facing;
      cat.animation.request(kind);
      destination.current = null;
    } else {
      cat.animation.request('idle');
      destination.current = { mark, kind };
    }
    invalidate();
  }, [activity, cabin, cat, invalidate, reduced]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, .05);
    const next = destination.current;
    if (next && (cat.animation.clip === 'Idle' || cat.animation.clip === 'Walk')) {
      const { mark, kind } = next;
      const { position } = cat.root;
      target.set(mark.x, mark.y, mark.z);
      const distance = position.distanceTo(target);
      if (distance <= dt * .9 + .001) {
        position.copy(target);
        cat.facing = mark.facing;
        cat.animation.request(kind);
        destination.current = null;
      } else {
        cat.facing = Math.atan2(mark.x - position.x, mark.z - position.z);
        position.lerp(target, dt * .9 / distance);
        cat.animation.request('walking');
      }
    }
    cat.update(dt);
  });

  return <primitive object={cat.root} />;
}

function CameraZoom({ zoom }: { zoom: number }) {
  const camera = useThree(state => state.camera);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, invalidate, zoom]);
  return null;
}

export default function CatPreview(props: PreviewProps) {
  const reduced = useGame(state => state.save.reducedMotion);
  const lowQuality = useGame(state => state.save.graphicsQuality === 'low');
  const [zoom, setZoom] = useState(1);
  return (
    <>
      <div className="cat-view" aria-label="橘貓 3D 預覽，拖曳可旋轉">
        <Canvas camera={{ position: [1.25, 1.14, 2.65], fov: 34, near: .05, far: 30 }}
          gl={{ antialias: !lowQuality, toneMapping: NeutralToneMapping }} dpr={[1, lowQuality ? 1 : 1.5]} frameloop={reduced ? 'demand' : 'always'}>
          <hemisphereLight color="#fff5dc" groundColor="#b6c392" intensity={2.05} />
          <directionalLight position={[2, 4, 3]} color="#fff2df" intensity={2.15} />
          <directionalLight position={[-3, 2, -2]} color="#e2eaff" intensity={.9} />
          <CameraZoom zoom={zoom} />
          <OrbitControls makeDefault enablePan={false} enableDamping={!reduced} target={[0, .43, 0]}
            minPolarAngle={.55} maxPolarAngle={1.62} minDistance={1.45} maxDistance={4.2} />
          {props.cabin && <Furniture />}
          <Actor {...props} reduced={reduced} />
        </Canvas>
      </div>
      <div className="cat-preview-controls" role="group" aria-label="預覽縮放">
        <button type="button" aria-label="縮小預覽" disabled={zoom <= .7} onClick={() => setZoom(value => MathUtils.clamp(value - .15, .7, 1.6))}>−</button>
        <button type="button" aria-label="放大預覽" disabled={zoom >= 1.6} onClick={() => setZoom(value => MathUtils.clamp(value + .15, .7, 1.6))}>＋</button>
      </div>
    </>
  );
}
