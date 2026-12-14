import manifest from '../../../docs/CAT_ASSET_MANIFEST.json';
import type { CatActivity } from './catAnimation';
import type { BuildingId } from '../town/townProgression';
import { localizeFields, localizeRecord } from '../../shared/i18n';

export type Point = [x: number, z: number];
export type FurnitureSlot = 'bed' | 'meal' | 'play' | 'climb' | 'wardrobe' | 'post';
export const ROOMS: Record<FurnitureSlot, { label: string; position: Point; size: Point; anchor: Point; facing: number; activity: CatActivity }> = {
  bed: { label: '睡眠區', position: [-2.64, -1.55], size: [1.85, 1.5], anchor: [-2.64, -.35], facing: Math.PI, activity: 'sleeping' },
  meal: { label: '用餐區', position: [2.5, 1.57], size: [1.22, .78], anchor: [2.5, .82], facing: 0, activity: 'eating' },
  play: { label: '遊戲區', position: [-1.93, 2.02], size: [1.05, .72], anchor: [-1.93, 1.34], facing: 0, activity: 'playing' },
  climb: { label: '攀爬區', position: [-2.82, .66], size: [1.14, 1.05], anchor: [-1.78, .65], facing: -Math.PI / 2, activity: 'happy' },
  wardrobe: { label: '衣帽間', position: [2.98, -2.45], size: [1.35, .8], anchor: [2.98, -1.67], facing: Math.PI, activity: 'sitting' },
  post: { label: '郵務收藏區', position: [1.1, -2.61], size: [1.45, .72], anchor: [1.1, -1.88], facing: Math.PI, activity: 'sitting' },
};
for (const room of Object.values(ROOMS)) localizeFields(room, ['label']);
export const FURNITURE_SLOTS = Object.keys(ROOMS) as FurnitureSlot[];
export const SPAWN: Point = [.15, .7];

export type ShopCategory = 'clothes' | 'headwear' | 'accessories' | 'furniture' | 'plants' | 'surfaces' | 'sets';
export const SHOP_CATEGORIES: Record<ShopCategory, string> = {
  clothes: '服裝', headwear: '帽子', accessories: '配件', furniture: '家具', plants: '植栽', surfaces: '壁紙地板', sets: '套裝',
};
localizeRecord(SHOP_CATEGORIES);

type HouseProduct = { id: string; name: string; description: string; price: number; houseLevel?: number; unlock?: number;
  /** Outfit sets go on sale with their clothing series (FOREST_STORE_PLAN §6.3). */
  series?: string;
  /** D99: sold once this town building reaches the level (花店溫室 → 植栽系列). */
  town?: { building: BuildingId; level: number } } & (
  | { kind: 'furniture'; slot: FurnitureSlot; placement?: 'Rug' | 'Wall' | 'Surface' | 'Hanging' }
  | { kind: 'surface'; slot: 'wall' | 'floor' }
  | { kind: 'supply'; stock: number }
  | { kind: 'bundle'; contains: readonly string[] }
);
export type { HouseProduct };

export const HOUSE_PRODUCTS: readonly HouseProduct[] = [
  { id: 'moss-bed', name: '苔綠睡窩', description: '鋪著奶油色軟墊的森林睡窩。', price: 0, kind: 'furniture', slot: 'bed' },
  { id: 'reading-settee', name: '森林閱讀沙發', description: '鼠尾草綠雙座布沙發，附郵戳抱枕。', price: 95, houseLevel: 2, kind: 'furniture', slot: 'bed' },
  { id: 'honey-bed', name: '蜂蜜睡窩', description: '蜂蜜色的軟布和一顆小枕頭。', price: 55, kind: 'furniture', slot: 'bed' },
  { id: 'postal-bowl', name: '郵局餐碗', description: '陶瓷餐碗與木托盤。', price: 0, kind: 'furniture', slot: 'meal' },
  { id: 'rose-bowl', name: '莓果餐碗', description: '帶有莓紅釉色的餐碗。', price: 40, unlock: 2, kind: 'furniture', slot: 'meal' },
  { id: 'yarn-toy', name: '蜂蜜毛線球', description: '轉動時還拖著一小段毛線。', price: 0, kind: 'furniture', slot: 'play' },
  { id: 'berry-yarn', name: '莓果毛線球', description: '和橘貓玩耍的莓紅毛線球。', price: 35, kind: 'furniture', slot: 'play' },
  { id: 'climbing-tree', name: '原木貓跳台', description: '纏著麻繩的立柱、小木屋和高台。', price: 0, kind: 'furniture', slot: 'climb' },
  { id: 'linen-closet', name: '亞麻衣櫃', description: '收藏制服的奶油木櫃。', price: 0, kind: 'furniture', slot: 'wardrobe' },
  { id: 'postal-shelf', name: '郵務收藏櫃', description: '擺放包裹、郵寄紀念品和書冊。', price: 0, kind: 'furniture', slot: 'post' },
  { id: 'postal-rug', name: '郵務貓掌地毯', description: '奶油色貓掌地毯，可鋪在家具下方。', price: 35, kind: 'furniture', slot: 'play', placement: 'Rug' },
  { id: 'postal-picture', name: '郵務貓掌掛畫', description: '可安裝在完整牆面的木框貓掌畫。', price: 45, kind: 'furniture', slot: 'post', placement: 'Wall' },
  { id: 'window-flowers', name: '郵局小花盆', description: '擺在收藏櫃或衣櫃頂面的花盆。', price: 30, kind: 'furniture', slot: 'post', placement: 'Surface' },
  { id: 'linen-pendant', name: '亞麻吊燈', description: '沿著房間上方格線掛放的奶油色燈罩。', price: 50, kind: 'furniture', slot: 'post', placement: 'Hanging' },
  { id: 'herb-pots', name: '香草小盆栽', description: '迷迭香與薄荷三連盆，可放在櫃子頂面。', price: 40, town: { building: 'florist', level: 1 }, kind: 'furniture', slot: 'post', placement: 'Surface' },
  { id: 'hanging-ivy', name: '垂吊常春藤', description: '麻繩吊籃裡垂下來的常春藤。', price: 55, town: { building: 'florist', level: 1 }, kind: 'furniture', slot: 'post', placement: 'Hanging' },
  { id: 'flower-stand', name: '階梯花架', description: '三層木花架，擺滿花店溫室的盆花。', price: 120, town: { building: 'florist', level: 1 }, kind: 'furniture', slot: 'post' },
  { id: 'flower-arch', name: '玫瑰花拱架', description: '爬滿玫瑰的大型木拱架，橘貓可以鑽過去。', price: 220, town: { building: 'florist', level: 2 }, kind: 'furniture', slot: 'climb' },
  { id: 'cream-wall', name: '奶油條紋', description: '下午陽光下的奶油條紋壁紙。', price: 0, kind: 'surface', slot: 'wall' },
  { id: 'sage-wall', name: '森林條紋', description: '柔和的鼠尾草綠條紋壁紙。', price: 65, unlock: 3, kind: 'surface', slot: 'wall' },
  { id: 'oak-floor', name: '蜂蜜橡木', description: '有自然色差的原木地板。', price: 0, kind: 'surface', slot: 'floor' },
  { id: 'walnut-floor', name: '暖色胡桃木', description: '深一些的暖棕木條地板。', price: 65, kind: 'surface', slot: 'floor' },
  { id: 'cat-biscuits', name: '貓掌餅乾', description: '從小屋的餐區餵食一份小點心。', price: 15, kind: 'supply', stock: 5 },
  ...manifest.outfitSets.map(set => ({ ...set, kind: 'bundle' as const })),
];

for (const product of HOUSE_PRODUCTS) localizeFields(product, ['name', 'description']);
export const HOUSE_BY_ID = new Map(HOUSE_PRODUCTS.map(product => [product.id, product]));
export const DEFAULT_FURNITURE = Object.fromEntries(HOUSE_PRODUCTS.flatMap(p =>
  (p.kind === 'surface' || p.kind === 'furniture') && p.price === 0 ? [[p.slot, p.id]] : [],
)) as Record<FurnitureSlot | 'wall' | 'floor', string>;
export const houseCategory = (p: HouseProduct): ShopCategory | undefined => {
  if (p.kind === 'surface') return 'surfaces';
  if (p.kind === 'bundle') return 'sets';
  if (p.kind === 'supply' || (p.slot === 'play' && !p.placement)) return undefined;
  return p.town ? 'plants' : 'furniture';
};
export const houseThumbnail = (id: string) => 'art/cat/house/' + id + '.png';
