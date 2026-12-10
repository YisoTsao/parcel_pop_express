import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as T from 'three';
import { useGame } from '../state/gameStore';
import { HouseKit } from '../cat/houseMaterials';
import { CHARACTER } from '../cat/catalog';
import { CatCharacter } from '../cat/CatCharacter';
import { useCatLook } from '../cat/useCatLook';
import { CAT_HEIGHT } from '../render3d/characters';
import { bakeStatic } from '../render3d/kitbash';
import { localDateKey } from '../levelgen';
import { playSfx } from '../../shared/audio';
import { Icon } from '../ui/kit/Icons';
import { parkModel, type ParkSeason } from './townModels';
import { parkBackdrops, type ParkBackdrop } from './townSave';
import { ALBUM_LIMIT, addPhoto, loadAlbum, removePhoto, writeAlbum } from './album';
import { Album, POSES, SEASON_NAMES, type Pose } from './AlbumGrid';
import { t } from '../../shared/i18n';

/**
 * 森林公園拍照 (docs/TOWN_EXPANSION_SPEC.md §4 T3): the existing cat GLB (current outfit) poses in the
 * park; the shutter saves a small JPEG into the album. Only the existing character is used (CLAUDE.md §11).
 */
const SKY: Record<ParkSeason, string> = { summer: '#dcefe9', spring: '#f7e6ea', autumn: '#f6e3c8', winter: '#e3ebf2' };
/** The cat sits on the lawn just in front of the photo frame stand (parkModel, (-.05, 1.75)), facing the camera. */
const CAT_SPOT = new T.Vector3(.05, 0, 2.15);

function Park({ season, pose, onReady }: { season: ParkSeason; pose: Pose; onReady(gl: T.WebGLRenderer): void }) {
  const gltf = useGLTF(CHARACTER.model, false, false);
  const look = useGame(s => s.save.wardrobe.equipped);
  const reduced = useGame(s => s.save.reducedMotion);
  const kit = useMemo(() => new HouseKit(), []);
  const { gl, camera, size, invalidate, scene } = useThree();
  const park = useMemo(() => {
    const g = new T.Group();
    // Lv.1 layout (no fence or gazebo in front of the lens); the season comes from the backdrop.
    g.add(parkModel(kit, 1, season));
    // the island under the park
    const ground = kit.cyl(3.2, 3.2, .3, season === 'winter' ? '#EEF3F6' : '#9DB07B', 'leaf', 40);
    ground.position.y = -.15;
    g.add(ground);
    return bakeStatic(g, kit);
  }, [kit, season]);
  const cat = useMemo(() => {
    const c = new CatCharacter(gltf, CAT_HEIGHT * .7);
    c.root.position.copy(CAT_SPOT);
    c.facing = c.lookAt = .35;
    return c;
  }, [gltf]);
  useCatLook(cat, look);
  useEffect(() => () => { cat.dispose(); }, [cat]);
  useEffect(() => () => kit.dispose(), [kit]);
  useEffect(() => { cat.setReducedMotion(reduced); }, [cat, reduced]);
  useEffect(() => {
    if (pose === 'sit') cat.setBase('sitting');
    else if (pose === 'happy') cat.setBase('celebrate');
    else if (pose === 'sleep') cat.animation.request('sleeping');
    else { cat.setBase('idle'); cat.request('greeting'); }
    invalidate();
  }, [cat, pose, invalidate]);
  useLayoutEffect(() => {
    scene.background = new T.Color(SKY[season]);
    if (!(camera instanceof T.OrthographicCamera)) return;
    camera.position.set(3.0, 2.9, 8.2);
    camera.lookAt(-.1, .75, 1.2);
    camera.zoom = Math.min(size.width / 4.3, size.height / 3.3);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate, scene, season]);
  useEffect(() => { onReady(gl); }, [gl, onReady]);
  useFrame((_, dt) => { cat.update(Math.min(dt, 1 / 20)); });
  return <>
    <primitive object={park} />
    <primitive object={cat.root} />
  </>;
}

/** Downscale the canvas to a 360×270 JPEG (≈20–35 KB) for the album. */
function snapshot(gl: T.WebGLRenderer) {
  const source = gl.domElement;
  const out = document.createElement('canvas');
  out.width = 360; out.height = 270;
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  const scale = Math.max(out.width / source.width, out.height / source.height);
  const w = source.width * scale, h = source.height * scale;
  ctx.drawImage(source, (out.width - w) / 2, (out.height - h) / 2, w, h);
  return out.toDataURL('image/jpeg', .72);
}

/** Photo booth panel: scene, season and pose pickers, shutter and album. */
export default function ParkPhoto({ close }: { close(): void }) {
  const town = useGame(s => s.save.town);
  const seasons = parkBackdrops(town);
  const [season, setSeason] = useState<ParkBackdrop>(seasons[0] ?? 'summer');
  const [pose, setPose] = useState<Pose>('sit');
  const [album, setAlbum] = useState(loadAlbum);
  const [notice, setNotice] = useState('');
  const [flash, setFlash] = useState(false);
  const renderer = useRef<T.WebGLRenderer | null>(null);
  const shoot = () => {
    const gl = renderer.current;
    const image = gl && snapshot(gl);
    if (!image) return setNotice(t('這台裝置無法拍照。'));
    const next = addPhoto(album, { id: `p${Date.now().toString(36)}`, date: localDateKey(), backdrop: season, pose, image });
    if (!writeAlbum(next)) return setNotice(t('儲存空間不足，請先刪除幾張照片。'));
    setAlbum(next);
    setFlash(true);
    setTimeout(() => setFlash(false), 220);
    playSfx('win');
    setNotice(album.length >= ALBUM_LIMIT ? t('已存入相簿（最多 {n} 張，最舊的一張已移除）。', { n: ALBUM_LIMIT }) : t('已存入相簿！'));
  };
  const remove = (id: string) => {
    const next = removePhoto(album, id);
    if (writeAlbum(next)) setAlbum(next);
  };
  return <section className="park-photo" aria-label={t('帶橘貓出門拍照')}>
    <header>
      <h3>{t('森林公園拍照')}</h3>
      <button type="button" className="park-back" onClick={close}><Icon name="back" size={16} />{t('回到小鎮')}</button>
    </header>
    <div className="park-view" data-flash={flash}>
      <Canvas orthographic frameloop="always" camera={{ near: .1, far: 60 }}
        gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: T.NeutralToneMapping }} dpr={[1, 1.5]}>
        <hemisphereLight color="#f6f3ea" groundColor="#b8a98c" intensity={2.0} />
        <directionalLight position={[-3, 7, 5]} color="#fff1dc" intensity={1.8} />
        <Suspense fallback={null}>
          <Park season={season} pose={pose} onReady={gl => { renderer.current = gl; }} />
        </Suspense>
      </Canvas>
    </div>
    <div className="park-controls">
      <div role="group" aria-label={t('布景')}>
        {seasons.map(id => <button key={id} type="button" aria-pressed={season === id} onClick={() => setSeason(id)}>{SEASON_NAMES[id]}</button>)}
      </div>
      <div role="group" aria-label={t('姿勢')}>
        {(Object.keys(POSES) as Pose[]).map(id => <button key={id} type="button" aria-pressed={pose === id} onClick={() => setPose(id)}>{POSES[id]}</button>)}
      </div>
      <button type="button" className="kit-modal-btn primary park-shutter" onClick={shoot}><Icon name="sparkle" size={18} />{t('拍照')}</button>
      <p className="park-notice" role="status">{notice}</p>
    </div>
    <h4>{t('相簿')} {album.length}/{ALBUM_LIMIT}</h4>
    <Album album={album} onDelete={remove} />
  </section>;
}
