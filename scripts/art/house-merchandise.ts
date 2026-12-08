import { HouseKit } from '../../src/game/cat/houseMaterials';
import { furnitureDefinition } from '../../src/game/cat/furniturePlacement';
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cottageModel, merchandiseModel } from '../../src/game/cat/houseModels';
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
    for (const level of [1,2,3]) {
      const id = 'cottage-level-' + level;
      if (only.includes(id)) catalog.set(id, cottageModel(kit, level));
    }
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
      new T.Vector3(.62, .55, 1.4);
    cam.position.copy(center).addScaledVector(direction, size * 3.5);
    cam.lookAt(center);
    light.position.set(3, 6, backpack ? -5 : 5);
    renderer.render(world, cam);
    png[id] = renderer.domElement.toDataURL('image/png').split(',')[1]!;
  }
  if (!collectionOnly) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 360;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    for (const bundle of HOUSE_PRODUCTS) {
      if (bundle.kind !== 'bundle' || (only.length && !only.includes(bundle.id))) continue;
      const [hat, outfit] = await Promise.all(bundle.contains.map(async id => {
        const image = new Image();
        image.src = ITEMS_BY_ID.get(id)!.thumbnail!;
        await image.decode();
        return image;
      }));
      context.clearRect(0, 0, 360, 360);
      drawPiece(hat!, 25, 100, 208);
      drawPiece(outfit!, 139, 191, 241);
      png[bundle.id] = canvas.toDataURL('image/png').split(',')[1]!;
    }

    function drawPiece(image: HTMLImageElement, top: number, height: number, maxWidth: number) {
      const source = document.createElement('canvas');
      source.width = image.naturalWidth;
      source.height = image.naturalHeight;
      const pixels = source.getContext('2d', { willReadFrequently: true })!;
      pixels.drawImage(image, 0, 0);
      const { data } = pixels.getImageData(0, 0, source.width, source.height);
      let left = source.width, right = 0, low = source.height, high = 0;
      for (let y = 0; y < source.height; y++) {
        for (let x = 0; x < source.width; x++) {
          if (data[(y * source.width + x) * 4 + 3]! < 8) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          low = Math.min(low, y);
          high = Math.max(high, y);
        }
      }
      const width = right - left + 1, contentHeight = high - low + 1;
      const scale = Math.min(height / contentHeight, maxWidth / width);
      context.drawImage(image, left, low, width, contentHeight, (360 - width * scale) / 2,
        top + (height - contentHeight * scale) / 2, width * scale, contentHeight * scale);
    }
  }
  renderer.dispose();
  kit.dispose();
  return { png, glb };
}

/** Export the same independent furniture meshes used by the room, in Y-up world units. */
export async function exportFurniture() {
  const kit = new HouseKit();
  const exporter = new GLTFExporter();
  const files: Record<string, number[]> = {};
  const definitions = [];
  for (const product of HOUSE_PRODUCTS) {
    if (product.kind !== 'furniture') continue;
    const model = merchandiseModel(kit, product.id);
    const bounds = new T.Box3().setFromObject(model);
    const dimensions = bounds.getSize(new T.Vector3()).toArray().map(n => +n.toFixed(3));
    const placement = furnitureDefinition(product.id)!;
    const families = { bed: '睡眠', meal: '餐飲', play: '玩具', climb: '攀爬', wardrobe: '收納', post: '收藏' };
    const category = product.id === 'reading-settee' ? '休閒' : product.id === 'postal-picture' ? '郵務紀念品' :
      product.placement === 'Surface' ? '植物' : product.placement === 'Hanging' ? '照明' :
      product.placement === 'Rug' ? '休閒' : families[product.slot];
    definitions.push({ id: product.id, name: product.name, category, scene: 'interior',
      modelUrl: '/art/cat/house/' + product.id + '.glb', thumbnailUrl: '/art/cat/house/' + product.id + '.png',
      dimensions, pivot: [0,0,0], ...placement, tier: product.houseLevel ?? 1, theme: '森林郵務',
      variant: product.id, price: product.price, unlock: { houseLevel: product.houseLevel ?? 1, delivery: product.unlock ?? null },
      status: 'available', production: 'houseModels.ts', reference: product.houseLevel ? 'HOUSE_ART_004' : 'HOUSE_ART_003' });
    files[product.id] = Array.from(new Uint8Array(await exporter.parseAsync(model,{binary:true}) as ArrayBuffer));
  }
  kit.dispose();
  return { files, definitions };
}
