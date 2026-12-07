import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { merchandiseModel } from '../../src/game/cat/houseModels';
import { HOUSE_PRODUCTS } from '../../src/game/cat/houseCatalog';
import { Kit } from '../../src/game/render3d/kitbash';
import { recolorUniform } from '../../src/game/cat/equipmentColor';
import { ITEMS, ITEMS_BY_ID } from '../../src/game/cat/catalog';

export async function renderMerchandise(collectionOnly = false, only: string[] = []) {
  const kit = new Kit();
  const loader = new GLTFLoader();
  const exporter = new GLTFExporter();
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(256, 224);
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.setClearAlpha(0);
  const light = new T.DirectionalLight('#fff0da', 2.75);
  light.position.set(3, 6, 5);
  const fill = new T.HemisphereLight('#fff3da', '#b4be93', 2.05);
  const png: Record<string, string> = {};
  const glb: Record<string, number[]> = {};
  const accessories = ['round-glasses', 'bell-collar'];
  const variants = ['honey-cap', 'honey-apron'];
  const catalog = new Map<string, T.Object3D>();
  if (!collectionOnly) {
    for (const product of HOUSE_PRODUCTS) {
      if (product.kind !== 'bundle' && (!only.length || only.includes(product.id))) catalog.set(product.id, merchandiseModel(kit, product.id));
    }
    for (const id of only.length ? [] : accessories) {
      const model = merchandiseModel(kit, id);
      glb[id] = Array.from(new Uint8Array(await exporter.parseAsync(model, { binary: true }) as ArrayBuffer));
      catalog.set(id, model);
    }
    for (const id of only.length ? [] : variants) {
      const item = ITEMS_BY_ID.get(id)!;
      if (item.mode === 'material') continue;
      const { scene } = await loader.loadAsync(item.model);
      scene.traverse(object => {
        if (object instanceof T.Mesh) object.geometry = recolorUniform(object.geometry, item.tint!);
      });
      catalog.set(id, scene);
    }
    if (!only.length) {
      const bundle = new T.Group();
      const cap = catalog.get('honey-cap')!.clone(true);
      cap.position.set(-.17, .55, 0);
      const apron = catalog.get('honey-apron')!.clone(true);
      apron.position.set(.12, -.12, 0);
      bundle.add(cap, apron);
      catalog.set('sunny-delivery', bundle);
    }
  }
  const collectionIds = new Set<string>();
  for (const item of ITEMS) {
    if ((only.length && !only.includes(item.id)) || item.mode === 'material' || !item.model.startsWith('/art/cat/collection/')) continue;
    collectionIds.add(item.id);
    catalog.set(item.id, (await loader.loadAsync(item.model)).scene);
  }

  for (const [id, object] of catalog) {
    const world = new T.Scene();
    world.add(light, fill, object);
    world.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(object);
    const center = bounds.getCenter(new T.Vector3());
    const sphere = bounds.getBoundingSphere(new T.Sphere());
    const size = sphere.radius * 1.09;
    const backpack = id.endsWith('-backpack');
    const cam = new T.OrthographicCamera(-size * 256 / 224, size * 256 / 224, size, -size, .001, 30);
    const direction = collectionIds.has(id) ? new T.Vector3(.48, .41, backpack ? -1.4 : 1.4) :
      new T.Vector3(id === 'sunny-delivery' ? .3 : .62, .55, 1.4);
    cam.position.copy(center).addScaledVector(direction, size * 3.5);
    cam.lookAt(center);
    light.position.set(3, 6, backpack ? -5 : 5);
    renderer.render(world, cam);
    png[id] = renderer.domElement.toDataURL('image/png').split(',')[1]!;
  }
  renderer.dispose();
  kit.dispose();
  return { png, glb };
}
