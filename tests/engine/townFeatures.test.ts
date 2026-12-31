import { describe, expect, it } from 'vitest';
import { defaultHouse, purchaseHouse, sanitizeHouse } from '../../src/game/cat/houseSave';
import { HOUSE_BY_ID, houseCategory } from '../../src/game/cat/houseCatalog';
import { defaultWardrobe } from '../../src/game/cat/wardrobeSave';
import { productLock } from '../../src/game/cat/productLock';
import { furnitureDefinition } from '../../src/game/cat/furniturePlacement';
import { commissions } from '../../src/game/cat/commissions';
import { defaultProgression } from '../../src/game/cat/materials';
import {
  canClaimBakery, claimBakery, defaultTown, deliverDepotOrder, depotLevelFor, nightUnlocked, parkBackdrops, type TownSave,
} from '../../src/game/town/townSave';
import { ALBUM_LIMIT, addPhoto, removePhoto, sanitizeAlbum, type Photo } from '../../src/game/town/album';

const town = (levels: TownSave['levels']): TownSave => ({ ...defaultTown(), levels });

describe('D99 bakery', () => {
  it('gives its level in biscuits once per local date', () => {
    const house = defaultHouse();
    expect(claimBakery(defaultTown(), house, '2026-12-10')).toBeNull();
    const first = claimBakery(town({ bakery: 1 }), house, '2026-12-10')!;
    expect(first.gift).toBe(1);
    expect(first.house).toMatchObject({ supplies: 1, biscuitsGifted: 1 });
    expect(canClaimBakery(first.town, '2026-12-10')).toBe(false);
    expect(claimBakery(first.town, first.house, '2026-12-10')).toBeNull();
    const next = claimBakery({ ...first.town, levels: { bakery: 2 } }, first.house, '2026-12-11')!;
    expect(next.house).toMatchObject({ supplies: 3, biscuitsGifted: 3 });
  });

  it('gifted biscuits survive a reload (supplies may exceed the shop stock sold)', () => {
    const house = { ...defaultHouse(), biscuitsSold: 1, biscuitsGifted: 4, supplies: 5 };
    expect(sanitizeHouse(JSON.parse(JSON.stringify(house)))).toMatchObject({ supplies: 5, biscuitsGifted: 4 });
    expect(sanitizeHouse({ ...house, supplies: 9 }).supplies).toBe(5);
  });
});

describe('D99 depot', () => {
  const done = [1, 2, 3, 7, 9];
  it('picks the same delivered level for a date, only once the depot is open', () => {
    expect(depotLevelFor(defaultTown(), done, '2026-12-10')).toBeNull();
    const pick = depotLevelFor(town({ bakery: 1, depot: 1 }), done, '2026-12-10')!;
    expect(done).toContain(pick);
    expect(depotLevelFor(town({ bakery: 1, depot: 1 }), [...done].reverse(), '2026-12-10')).toBe(pick);
    expect(depotLevelFor(town({ bakery: 1, depot: 1 }), [], '2026-12-10')).toBeNull();
  });

  it('pays once per day; Lv.2 pays more', () => {
    const t = town({ bakery: 1, depot: 1 });
    const pick = depotLevelFor(t, done, '2026-12-10')!;
    expect(deliverDepotOrder(t, done, pick === 1 ? 2 : 1, '2026-12-10')).toBeNull();
    const paid = deliverDepotOrder(t, done, pick, '2026-12-10')!;
    expect(paid.bonus).toEqual({ rush: 1, materials: 0 });
    expect(deliverDepotOrder(paid.town, done, pick, '2026-12-10')).toBeNull();
    expect(deliverDepotOrder(town({ bakery: 1, depot: 2 }), done, pick, '2026-12-10')!.bonus).toEqual({ rush: 2, materials: 2 });
  });

  it('adds its commission ticket after the others', () => {
    const source = { house: defaultHouse(), wardrobe: defaultWardrobe(), progression: defaultProgression(), stars: {}, completedLevelIds: done,
      lastLevelId: 10, dailyDone: [], town: town({ bakery: 1, depot: 1 }) };
    const board = commissions(source, '2026-12-10');
    expect(board.map(c => c.id)).toEqual(['main', 'wish', 'house', 'daily', 'depot']);
    expect(board[4]).toMatchObject({ tag: '驛站', ready: true, action: { type: 'level', id: depotLevelFor(source.town, done, '2026-12-10') } });
    expect(commissions({ ...source, town: { ...source.town, lastClaim: { depot: '2026-12-10' } } }, '2026-12-10')[4]!.ready).toBe(false);
  });
});

describe('D99 florist plants', () => {
  it('sells the plant series after the florist opens; the arch needs Lv.2', () => {
    const stand = HOUSE_BY_ID.get('flower-stand')!;
    const arch = HOUSE_BY_ID.get('flower-arch')!;
    expect(houseCategory(stand)).toBe('plants');
    expect(productLock(stand, 6, [], {})).toBe('花店溫室 Lv.1 開放');
    expect(productLock(stand, 6, [], { florist: 1 })).toBeNull();
    expect(productLock(arch, 6, [], { florist: 1 })).toBe('花店溫室 Lv.2 開放');
    const wardrobe = { ...defaultWardrobe(), coins: 1000 };
    expect(purchaseHouse(defaultHouse(), wardrobe, stand, [], {})).toBeNull();
    expect(purchaseHouse(defaultHouse(), wardrobe, stand, [], { florist: 1 })?.house.inventory['flower-stand']).toBe(1);
  });

  it('plant furniture has placement definitions; the flower stand is not a shelf surface', () => {
    for (const id of ['herb-pots', 'hanging-ivy', 'flower-stand', 'flower-arch']) expect(furnitureDefinition(id)).toBeDefined();
    expect(furnitureDefinition('flower-stand')!.surfaceAnchors).toEqual([]);
    expect(furnitureDefinition('postal-shelf')!.surfaceAnchors).toHaveLength(1);
  });
});

describe('D99 park and lighthouse', () => {
  it('backdrops and night lights follow building levels', () => {
    expect(parkBackdrops(defaultTown())).toEqual([]);
    expect(parkBackdrops(town({ park: 1 }))).toEqual(['summer']);
    expect(parkBackdrops(town({ park: 2 }))).toHaveLength(4);
    expect(nightUnlocked(town({ lighthouse: 1 }))).toBe(false);
    expect(nightUnlocked(town({ lighthouse: 2 }))).toBe(true);
  });

  it('album keeps valid photos only, newest last, capped', () => {
    const photo = (i: number): Photo => ({ id: `p${i}`, date: '2026-12-10', backdrop: 'summer', pose: 'sit', image: 'data:image/jpeg;base64,AAAA' });
    let album: Photo[] = [];
    for (let i = 0; i < ALBUM_LIMIT + 3; i++) album = addPhoto(album, photo(i));
    expect(album).toHaveLength(ALBUM_LIMIT);
    expect(album[0]!.id).toBe('p3');
    expect(removePhoto(album, 'p3')).toHaveLength(ALBUM_LIMIT - 1);
    expect(sanitizeAlbum([{ ...photo(1), image: 'javascript:alert(1)' }, { ...photo(2), backdrop: 'moon' }, 'x'])).toEqual([]);
  });
});
