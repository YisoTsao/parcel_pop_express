import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CatCharacter } from '../../src/game/cat/CatCharacter';
import { CHARACTER, ITEMS, type Loadout } from '../../src/game/cat/catalog';

const SIZE = 512;

/**
 * Still layers of the real 3D cat for the 2D mode: one full picture per outfit (plus the bare cat), and every other
 * item alone with the bare cat as an invisible occluder, all from the same camera so they stack without offsets.
 */
export async function renderLooks(only: string[] = []) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2);
  renderer.setSize(SIZE, SIZE);
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.setClearAlpha(0);
  const key = new T.DirectionalLight('#fff0da', 2.75);
  key.position.set(3, 6, 5);
  const world = new T.Scene();
  world.add(key, new T.HemisphereLight('#fff3da', '#b4be93', 2.05));
  const cat = new CatCharacter(await new GLTFLoader().loadAsync('/' + CHARACTER.model));
  cat.setReducedMotion(true);
  cat.update(0);
  world.add(cat.root);
  const camera = new T.OrthographicCamera(-.72, .72, .72, -.72, .01, 20);
  camera.position.set(1.5, 1.15, 4.4);
  camera.lookAt(.02, .6, 0);
  const small = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  const context = small.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  const webp: Record<string, string> = {};
  const shoot = (name: string) => {
    renderer.render(world, camera);
    context.clearRect(0, 0, SIZE, SIZE);
    context.drawImage(renderer.domElement, 0, 0, SIZE, SIZE);
    webp[name] = small.toDataURL('image/webp', .86).split(',')[1]!;
  };
  for (const [name, look] of [['bare', {}], ...ITEMS.map(item => [item.id, { [item.slot]: item.id }])] as [string, Loadout][]) {
    if (only.length && !only.includes(name)) continue;
    await cat.applyLook(look);
    cat.root.updateMatrixWorld(true);
    const item = ITEMS.find(entry => entry.id === name);
    if (!item || item.slot === 'outfit') { shoot(name); continue; }
    const visit = (object: T.Object3D) => {
      if (object.name === item.id) return;
      if (object instanceof T.Mesh) {
        // cloned, because rigid items share their materials with the loader's cache
        const material = (object.material as T.Material).clone();
        material.colorWrite = false;
        object.renderOrder = -1; // the depth must be there before the item is drawn
        object.userData.shown = object.material;
        object.material = material;
      }
      object.children.forEach(visit);
    };
    visit(cat.root);
    shoot(name);
    cat.root.traverse(object => {
      if (object instanceof T.Mesh && object.userData.shown) {
        (object.material as T.Material).dispose();
        object.renderOrder = 0;
        object.material = object.userData.shown;
        delete object.userData.shown;
      }
    });
  }
  return webp;
}
