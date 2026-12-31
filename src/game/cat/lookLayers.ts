import { ITEMS_BY_ID, type Loadout, type Slot } from './catalog';

/** Back to front. The outfit picture is the whole cat wearing it, so it replaces the bare cat. */
const ORDER: readonly Slot[] = ['shoes', 'tail', 'back', 'leftHand', 'rightHand', 'chest', 'neck', 'face', 'head'];
const file = (id: string) => `art/cat/looks/${id}.webp`;

/** The still pictures that together show `look` (scripts/bake-cat-looks.mjs renders them from the 3D cat). Pure. */
export function lookLayers(look: Loadout): { id: string; src: string }[] {
  const outfit = look.outfit ? ITEMS_BY_ID.get(look.outfit) : undefined;
  const hooded = outfit?.slot === 'outfit' && outfit.coversHead;
  const ids = [outfit?.id ?? 'bare'];
  for (const slot of ORDER) {
    const id = look[slot];
    // same rule as the 3D cat: a hood hides the hat
    if (id && ITEMS_BY_ID.has(id) && !(slot === 'head' && hooded)) ids.push(id);
  }
  return ids.map(id => ({ id, src: file(id) }));
}
