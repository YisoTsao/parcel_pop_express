import { readFileSync } from 'node:fs';
import { AnimationClip, Group, MeshStandardMaterial, Object3D, VectorKeyframeTrack } from 'three';
import { expect, it } from 'vitest';
import { sanitize } from '../../src/shared/storage';
import { CatAnimation, CAT_CLIPS } from '../../src/game/cat/catAnimation';
import { CHARACTER, ITEMS, ITEMS_BY_ID, SOCKETS, STARTER_ITEMS } from '../../src/game/cat/catalog';
import { recolorUniformMaterial } from '../../src/game/cat/equipmentColor';
import { commitLook, defaultWardrobe, purchase } from '../../src/game/cat/wardrobeSave';

it('migrates existing progress and sanitizes slots and ownership independently', () => {
  expect(sanitize({ schemaVersion: 1, completedLevelIds: [1], lastLevelId: 2 })).toMatchObject({
    completedLevelIds: [1], lastLevelId: 2, wardrobe: defaultWardrobe(),
  });
  const save = sanitize({ schemaVersion: 1, wardrobe: {
    coins: 42, owned: ['delivery-parcel', 'forged', 'delivery-parcel'],
    equipped: { back: 'delivery-parcel', neck: 'delivery-parcel', fur: 'caramel-tabby' },
    collection: [{ name: '郵差', slots: { back: 'delivery-parcel', chest: 'delivery-parcel' } }],
  } });
  expect(save.wardrobe).toEqual({
    coins: 42, owned: [...STARTER_ITEMS, 'delivery-parcel'], equipped: { back: 'delivery-parcel' },
    collection: [{ name: '郵差', slots: { back: 'delivery-parcel' } }],
    // the parcel prop counts as a purchase, so this older save skips the first-visit guide
    setRewards: [], wishlist: null, shop: { visited: true, guideDone: true, seen: {} },
  });
});

it('refunds a removed fur colour once and drops it from the save (D122)', () => {
  const save = sanitize({ schemaVersion: 1, wardrobe: {
    coins: 10, owned: ['caramel-tabby', 'ginger-tabby', 'caramel-tabby'], equipped: { fur: 'ginger-tabby' },
  } });
  expect(save.wardrobe.coins).toBe(10 + 70 + 95);
  expect(save.wardrobe.owned).not.toContain('caramel-tabby');
  expect(save.wardrobe.equipped).toEqual({});
  expect(sanitize({ schemaVersion: 1, wardrobe: save.wardrobe }).wardrobe.coins).toBe(175);
});

it('charges once, handles simultaneous slots, and keeps outfit snapshots separate from equipped items', () => {
  const parcel = purchase(defaultWardrobe(), 'delivery-parcel')!;
  const mixed = purchase(parcel, 'bell-collar', [1, 2])!;
  expect(mixed.coins).toBe(25);
  expect(purchase(mixed, 'delivery-parcel')).toBeNull();
  expect(purchase(mixed, 'post-office-apron')).toBeNull();
  const look = { back: 'delivery-parcel', neck: 'bell-collar' };
  expect(commitLook(mixed, { back: 'bell-collar' })).toBeNull();
  const dressed = commitLook(mixed, look)!;
  expect(dressed.equipped).toEqual(look);
  const collected = commitLook(dressed, look, '外出')!;
  const bare = commitLook(collected, {})!;
  expect(bare.equipped).toEqual({});
  expect(bare.collection).toEqual([{ name: '外出', slots: look }]);
});

it('buys and saves the two outfit pieces while retaining shoes already owned in older saves', async () => {
  const { HOUSE_BY_ID } = await import('../../src/game/cat/houseCatalog');
  const { defaultHouse, isHouseOwned, purchaseHouse } = await import('../../src/game/cat/houseSave');
  const house = defaultHouse();
  const bundle = HOUSE_BY_ID.get('sunny-delivery')!;
  const look = { head: 'honey-cap', outfit: 'honey-apron' };
  const wardrobe = defaultWardrobe();
  expect(wardrobe.owned).not.toContain('forest-post-shoes');
  expect(wardrobe.equipped.shoes).toBeUndefined();
  const bought = purchaseHouse(house, wardrobe, bundle, [1, 2])!.wardrobe;
  // shop spec §4.2: the honey set costs 85 (85% of 45 + 55)
  expect(bought.coins).toBe(35);
  expect(bought.owned).not.toContain('honey-post-shoes');
  expect(isHouseOwned(bundle, house, bought)).toBe(true);
  expect(purchaseHouse(house, bought, bundle, [])).toBeNull();
  expect(commitLook(bought, look)?.equipped).toEqual(look);
  const oldLook = { ...look, shoes: 'honey-post-shoes' };
  const migrated = sanitize({ schemaVersion: 1, wardrobe: {
    coins: 35, owned: Object.values(oldLook), equipped: oldLook,
  } }).wardrobe;
  expect(migrated.coins).toBe(35);
  expect(migrated.equipped).toEqual(oldLook);
  expect(isHouseOwned(bundle, house, migrated)).toBe(true);
});

it('queues sleep and wake transitions and returns one-shot activities to their base loop', () => {
  const group = new Group();
  const bone = new Object3D();
  bone.name = 'Root';
  group.add(bone);
  const clips = CAT_CLIPS.map((name, i) => new AnimationClip(name, .2, [
    new VectorKeyframeTrack('Root.position', [0, .2], [0, i, 0, 0, i + .1, 0]),
  ]));
  const animator = new CatAnimation(group, clips);
  animator.request('sleeping');
  expect(animator.clip).toBe('SitDown');
  animator.update(.21);
  expect(animator.clip).toBe('SitLoop');
  animator.update(.02);
  expect(animator.clip).toBe('LieDown');
  animator.update(.21);
  expect(animator.clip).toBe('SleepLoop');
  animator.request('idle');
  expect(animator.clip).toBe('WakeUp');
  animator.update(.21);
  expect(animator.clip).toBe('Idle');
  animator.request('eating');
  animator.update(.21);
  animator.update(.03);
  expect(animator.clip).toBe('Eat');
  animator.update(.21);
  expect(animator.clip).toBe('SitLoop');
  animator.setReducedMotion(true);
  animator.request('sleeping');
  expect(animator.clip).toBe('SleepLoop');
  animator.dispose();
});

it('ships every catalog asset and all master clips, sockets and lowered idle arms', () => {
  for (const item of ITEMS) {
    expect(readFileSync(`public/${item.model}`).length).toBeGreaterThan(0);
    if (item.thumbnail) expect(readFileSync(`public/${item.thumbnail}`).length).toBeGreaterThan(0);
  }
  const glb = readFileSync(`public/${CHARACTER.model}`);
  const header = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  const names = header.nodes.map((node: { name: string }) => node.name);
  expect(names).toEqual(expect.arrayContaining([CHARACTER.rig, CHARACTER.body, ...Object.values(SOCKETS)]));
  expect(header.skins).toHaveLength(1);
  expect(header.animations.map((clip: { name: string }) => clip.name).sort()).toEqual([...CAT_CLIPS].sort());
  const idle = header.animations.find((clip: { name: string }) => clip.name === 'Idle');
  expect(idle.channels).toContainEqual(expect.objectContaining({ target: { node: names.indexOf('UpperArm_L'), path: 'rotation' } }));
});

it('routes between valid anchors under the migrated layout and follows moved, rotated furniture', async () => {
  const { houseNavigation, unreachableFurniture } = await import('../../src/game/cat/housePath');
  const { SPAWN } = await import('../../src/game/cat/houseCatalog');
  const { defaultHouse } = await import('../../src/game/cat/houseSave');
  const { furnitureDefinition } = await import('../../src/game/cat/furniturePlacement');
  const { layout } = defaultHouse();
  const interactive = layout.filter(item => furnitureDefinition(item.productId)?.animations.length);
  expect(unreachableFurniture(layout)).toBeUndefined();
  const nav = houseNavigation(layout);
  const anchors = interactive.map(item => nav.interaction(SPAWN, item)!.position);
  for (const from of [SPAWN, ...anchors]) for (const item of interactive) {
    const target = nav.interaction(from, item);
    expect(target).not.toBeNull();
    expect(target!.route.at(-1)).toEqual(target!.position);
    let previous = from;
    for (const waypoint of target!.route) {
      expect(nav.clear(previous, waypoint)).toBe(true);
      previous = waypoint;
    }
  }
  const bed = { ...layout.find(item => item.productId === 'moss-bed')!, position: [-1.25, -2.25] as [number, number], turn: 1 as const };
  const updated = layout.map(item => item.id === bed.id ? bed : item);
  const arrival = houseNavigation(updated).interaction(SPAWN, bed);
  expect(arrival).not.toBeNull();
  expect(arrival!.position).not.toEqual(nav.interaction(SPAWN, interactive[0]!)!.position);
});

it('migrates V1 furniture and rejects overlaps, out-of-bounds positions, invalid rotations and inventory overflow', async () => {
  const { sanitizeHouse, purchaseHouse } = await import('../../src/game/cat/houseSave');
  const { placementError, validateLayout, countPlaced } = await import('../../src/game/cat/furniturePlacement');
  const { HOUSE_BY_ID } = await import('../../src/game/cat/houseCatalog');
  const legacy = { owned: ['honey-bed'], placed: { bed: 'honey-bed' }, supplies: 2, biscuitsSold: 3 };
  const migrated = sanitizeHouse(legacy);
  expect(migrated.layout).toHaveLength(10);
  expect(countPlaced(migrated.layout, 'honey-bed')).toBe(1);
  expect(migrated.inventory['honey-bed']).toBe(1);
  expect(migrated.supplies).toBe(2);
  const bed = migrated.layout.find(item => item.productId === 'honey-bed')!;
  expect(placementError({ ...bed, id: 'another-bed' }, migrated.layout)).toMatch(/重疊/);
  expect(placementError({ ...bed, position: [-4, 0] }, migrated.layout)).toMatch(/邊界/);
  expect(placementError({ ...bed, position: [0, 0.123] }, migrated.layout)).toMatch(/格線/);
  expect(validateLayout([{ ...bed, turn: 6 }], migrated.inventory)).toEqual([]);
  const second = purchaseHouse(migrated, defaultWardrobe(), HOUSE_BY_ID.get('honey-bed')!, [])!;
  expect(second.house.inventory['honey-bed']).toBe(2);
  expect(second.wardrobe.coins).toBe(65);
  expect(sanitizeHouse(second.house)).toEqual(second.house);
  expect(sanitizeHouse({ ...migrated, layout: [] }).layout).toEqual([]);
});

it('mounts wall, surface and hanging decor and keeps accessory positions synced with their hosts', async () => {
  const { attachedLayout, availablePosition, placementError, renderPlacement, validateLayout } = await import('../../src/game/cat/furniturePlacement');
  const { defaultHouse } = await import('../../src/game/cat/houseSave');
  const house = defaultHouse();
  const flowers = house.layout.find(item => item.productId === 'window-flowers')!;
  const host = house.layout.find(item => item.id === flowers.mount)!;
  expect(renderPlacement(flowers, house.layout).height).toBeGreaterThan(1.9);
  const movedLayout = attachedLayout(house.layout.map(item => item.id === host.id
    ? { ...item, position: [2.75, 2.75], turn: 1 } : item));
  expect(movedLayout.find(item => item.id === flowers.id)?.position).toEqual([2.75, 2.75]);
  expect(placementError({ ...flowers, id: 'another-pot' }, house.layout)).toBe('此處櫃頂已有裝飾');
  const orphaned = house.layout.filter(item => item.id !== host.id);
  expect(validateLayout(orphaned, house.inventory).some(item => item.id === flowers.id)).toBe(false);
  const picture = house.layout.find(item => item.productId === 'postal-picture')!;
  expect(placementError({ ...picture, position: [-1, -3.5] }, house.layout)).toBe('請避開窗戶');
  const pendant = availablePosition({ id: 'ceiling-lamp', productId: 'linen-pendant', position: [2.5, 1.5], turn: 0 }, house.layout)!;
  expect(renderPlacement(pendant, house.layout).height).toBe(2.95);
  expect(placementError(pendant, house.layout)).toBeNull();
});

it('lets idle utility choose a reachable type by need and cooldown without requiring all furniture', async () => {
  const { chooseHouseActivity } = await import('../../src/game/cat/houseBehavior');
  const { defaultHouse } = await import('../../src/game/cat/houseSave');
  const { layout } = defaultHouse();
  expect(chooseHouseActivity(layout, 0, new Map())).toBeUndefined();
  expect(chooseHouseActivity(layout, 22, new Map())?.activity).toBe('playing');
  expect(chooseHouseActivity(layout, 22, new Map([['playing', 21]]))?.activity).toBe('sitting');
  expect(chooseHouseActivity([], 80, new Map())).toBeUndefined();
});

it('changes the honey apron fabric exported in the GLB without recoloring the stitching or source', () => {
  const item = ITEMS_BY_ID.get('honey-apron')!;
  const glb = readFileSync(`public/${item.model}`);
  const { materials } = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))) as {
    materials: { pbrMetallicRoughness: { baseColorFactor: [number, number, number, number] } }[];
  };
  const [fabric, trim, thread, rivet] = materials.map(({ pbrMetallicRoughness: { baseColorFactor: [r, g, b] } }) => {
    const material = new MeshStandardMaterial();
    material.color.setRGB(r, g, b);
    return material;
  });
  for (const source of [fabric!, trim!]) {
    const honey = recolorUniformMaterial(source, item.tint!);
    expect(honey).not.toBe(source);
    expect(honey.color.r).toBeGreaterThan(honey.color.g);
    expect(honey.color.g).toBeGreaterThan(honey.color.b);
    expect(source.color.g).toBeGreaterThan(source.color.r);
  }
  expect(recolorUniformMaterial(thread!, item.tint!)).toBe(thread);
  expect(recolorUniformMaterial(rivet!, item.tint!)).toBe(rivet);
});
