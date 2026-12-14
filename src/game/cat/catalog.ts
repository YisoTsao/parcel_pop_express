import manifest from '../../../docs/CAT_ASSET_MANIFEST.json';
import { localizeFields, localizeRecord } from '../../shared/i18n';
import { SERIES_BY_ID } from './series';

export const CHARACTER = manifest.character;
export const CABIN = manifest.cabin;
export const SOCKETS = {
  head: 'Socket_Head', face: 'Socket_Face', neck: 'Socket_Neck', chest: 'Socket_Chest',
  back: 'Socket_Back', leftHand: 'Socket_Hand_L', rightHand: 'Socket_Hand_R', tail: 'Socket_Tail',
} as const;
export const SLOT_LABELS = {
  head: '頭部', face: '臉部', neck: '頸部', chest: '胸口', back: '背部',
  leftHand: '左手', rightHand: '右手', tail: '尾巴', outfit: '服裝', shoes: '鞋子',
} as const satisfies Record<keyof typeof SOCKETS | 'outfit' | 'shoes', string>;
localizeRecord(SLOT_LABELS as Record<string, string>);

export type Slot = keyof typeof SLOT_LABELS;
export type Loadout = Partial<Record<Slot, string>>;
type ItemInfo = { id: string; name: string; description: string; price: number; thumbnail?: string; unlock?: number; series?: string; tint?: string };
export type Item = ItemInfo & (
  | { mode: 'rigid'; slot: keyof typeof SOCKETS; model: string; position?: number[]; rotation?: number[]; scale?: number }
  | { mode: 'skinned'; slot: 'outfit'; model: string; coversHead?: boolean; legHem?: number; hideBody?: (keyof typeof CHARACTER.bodyMasks)[] }
  | { mode: 'skinned'; slot: 'shoes'; model: string }
);

function validateItem(raw: (typeof manifest.items)[number]): Item {
  const item = raw as Item;
  if (!/^[a-z0-9-]+$/.test(item.id) || !Number.isSafeInteger(item.price) || item.price < 0) {
    throw new Error('Invalid cat catalog id or price');
  }
  if (item.series !== undefined && !SERIES_BY_ID.has(item.series)) throw new Error(`Unknown series for ${item.id}`);
  switch (item.mode) {
    case 'rigid':
      if (Object.hasOwn(SOCKETS, item.slot) && item.model) return item;
      break;
    case 'skinned':
      if (item.slot === 'shoes' && item.model) return item;
      if (item.slot === 'outfit' && item.model && item.hideBody?.every(region => Object.hasOwn(CHARACTER.bodyMasks, region)) !== false) return item;
      break;
  }
  throw new Error('Invalid cat catalog mode, slot or asset');
}

export const ITEMS = manifest.items.map(validateItem).map(item => localizeFields(item, ['name', 'description']));
export const ITEMS_BY_ID = new Map(ITEMS.map(item => [item.id, item]));
if (ITEMS_BY_ID.size !== ITEMS.length) throw new Error('Duplicate cat catalog id');
for (const set of manifest.outfitSets) {
  const slots = new Set(set.contains.map(id => ITEMS_BY_ID.get(id)?.slot));
  if (!SERIES_BY_ID.has(set.series) || set.contains.length !== 2 || !slots.has('head') || !slots.has('outfit')) {
    throw new Error(`Outfit set ${set.id} must contain a hat and outfit`);
  }
}

export function cleanLook(input: unknown, owned?: ReadonlySet<string>): Loadout {
  const result: Loadout = {};
  if (typeof input !== 'object' || input === null) return result;
  for (const [slot, id] of Object.entries(input)) {
    const item = typeof id === 'string' ? ITEMS_BY_ID.get(id) : undefined;
    if (item?.slot === slot && (!owned || owned.has(item.id))) result[item.slot] = item.id;
  }
  return result;
}

export const DEFAULT_LOOK: Readonly<Loadout> = Object.freeze(cleanLook(manifest.defaultLook));
export const STARTER_ITEMS = Object.freeze([...Object.values(DEFAULT_LOOK), ...manifest.starterItems]);
