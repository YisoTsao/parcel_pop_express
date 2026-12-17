import { describe, expect, it } from 'vitest';
import { HOUSE_BY_ID } from '../../src/game/cat/houseCatalog';
import { defaultHouse, isHouseOwned, purchaseHouse } from '../../src/game/cat/houseSave';
import {
  BUNDLES, collectionProgress, COLLECTIBLES, completeSets, partsTotal, priceFor, recommendFirstBuy, SET_REWARD, setListPrice, setOffer, type Bundle,
} from '../../src/game/cat/shopEconomy';
import { claimSetRewards, commitLook, defaultWardrobe, MAX_COLLECTION, nextLookName, purchase, sanitizeWardrobe } from '../../src/game/cat/wardrobeSave';
import { sanitize } from '../../src/shared/storage';

const honey = HOUSE_BY_ID.get('sunny-delivery') as Bundle;

describe('§4.2 outfit set pricing', () => {
  it('prices every set at 85% of its parts, rounded to 5 (within 8–9 折)', () => {
    for (const bundle of BUNDLES) {
      expect(bundle.price, bundle.id).toBe(setListPrice(bundle));
      if (partsTotal(bundle) > 0) {
        const rate = bundle.price / partsTotal(bundle);
        expect(rate, bundle.id).toBeGreaterThanOrEqual(.8);
        expect(rate, bundle.id).toBeLessThanOrEqual(.9);
      }
    }
    expect(honey.price).toBe(85);
  });

  it('credits owned pieces by their share of the set price', () => {
    expect(setOffer(honey, [])).toMatchObject({ price: 85, credit: 0, owned: 0, total: 2 });
    // apron 55 of 100 → 47 credit, 38 to pay (cheaper than the 45 cap bought alone)
    expect(setOffer(honey, ['honey-apron'])).toMatchObject({ price: 38, credit: 47, owned: 1 });
    expect(setOffer(honey, ['honey-apron', 'honey-cap']).price).toBe(0);
    expect(priceFor(honey, ['honey-cap'])).toBe(85 - Math.round(85 * 45 / 100));
  });

  it('charges the credited price and adds the missing piece; a complete set cannot be bought again', () => {
    const house = defaultHouse();
    const apron = purchase({ ...defaultWardrobe(), coins: 200 }, 'honey-apron', [1, 2])!;
    expect(apron.coins).toBe(145);
    const set = purchaseHouse(house, apron, honey, [1, 2])!;
    expect(set.wardrobe.coins).toBe(145 - 38);
    expect(set.wardrobe.owned).toEqual(expect.arrayContaining(['honey-apron', 'honey-cap']));
    expect(isHouseOwned(honey, house, set.wardrobe)).toBe(true);
    expect(purchaseHouse(house, set.wardrobe, honey, [1, 2])).toBeNull();
  });
});

describe('§5.4 collection progress and set rewards', () => {
  it('counts owned pieces per category and complete paid sets', () => {
    const start = collectionProgress(defaultWardrobe().owned);
    expect(start.groups.clothes.owned).toBe(1);
    expect(start.groups.headwear.owned).toBe(1);
    expect(start.groups.sets).toEqual({ owned: 0, total: BUNDLES.filter(b => b.price > 0).length });
    expect(start.total).toBe(COLLECTIBLES.length);
    const more = collectionProgress([...defaultWardrobe().owned, 'honey-cap', 'honey-apron']);
    expect(more.owned).toBe(start.owned + 2);
    expect(more.groups.sets.owned).toBe(1);
  });

  it('pays a set reward exactly once, however the pieces were bought', () => {
    let wardrobe = { ...defaultWardrobe(), coins: 500 };
    wardrobe = purchase(wardrobe, 'honey-cap', [1, 2])!;
    expect(claimSetRewards(wardrobe).sets).toEqual([]);
    wardrobe = purchase(wardrobe, 'honey-apron', [1, 2])!;
    const first = claimSetRewards(wardrobe);
    expect(first.sets).toEqual(['sunny-delivery']);
    expect(first.wardrobe.coins).toBe(wardrobe.coins + SET_REWARD);
    expect(claimSetRewards(first.wardrobe).sets).toEqual([]);
    // the record survives a reload
    const reloaded = sanitizeWardrobe(JSON.parse(JSON.stringify(first.wardrobe)));
    expect(claimSetRewards(reloaded).sets).toEqual([]);
  });

  it('does not pay old saves for sets they had already completed', () => {
    const old = sanitizeWardrobe({ coins: 10, owned: ['honey-cap', 'honey-apron'] });
    expect(old.setRewards).toEqual(completeSets(old.owned));
    expect(claimSetRewards(old).wardrobe.coins).toBe(10);
  });
});

describe('§4.3 saved looks', () => {
  it('quick-saves under the next free name and refuses a 13th look', () => {
    let wardrobe = defaultWardrobe();
    for (let i = 0; i < MAX_COLLECTION; i++) {
      wardrobe = commitLook(wardrobe, wardrobe.equipped, nextLookName(wardrobe.collection, 'Look'))!;
      expect(wardrobe.collection).toHaveLength(i + 1);
    }
    expect(wardrobe.collection.map(look => look.name).slice(0, 3)).toEqual(['Look 1', 'Look 2', 'Look 3']);
    expect(commitLook(wardrobe, wardrobe.equipped, nextLookName(wardrobe.collection, 'Look'))).toBeNull();
    const reloaded = sanitize(JSON.parse(JSON.stringify({ schemaVersion: 1, wardrobe }))).wardrobe;
    expect(reloaded.collection).toEqual(wardrobe.collection);
  });
});

describe('§5.1 first purchase and shop state', () => {
  it('recommends an affordable outfit in the 40–65 band, or nothing when broke', () => {
    const pick = recommendFirstBuy(defaultWardrobe().owned, 120, [1, 2]);
    expect(pick?.id).toBe('honey-apron');
    expect(recommendFirstBuy(defaultWardrobe().owned, 20, [1, 2])).toBeNull();
    expect(recommendFirstBuy([...defaultWardrobe().owned, 'honey-apron'], 50, [1, 2])?.price).toBeLessThanOrEqual(50);
  });

  it('treats players who already bought something as having visited the store', () => {
    expect(sanitizeWardrobe({ coins: 5, owned: [] }).shop).toEqual({ visited: false, guideDone: false, seen: {} });
    expect(sanitizeWardrobe({ coins: 5, owned: ['honey-cap'] }).shop).toMatchObject({ visited: true, guideDone: true });
    expect(sanitizeWardrobe({ coins: 5, shop: { visited: true, guideDone: false, seen: { clothes: 3, BAD: 1 } } }).shop)
      .toEqual({ visited: true, guideDone: false, seen: { clothes: 3 } });
    expect(sanitizeWardrobe({ wishlist: 'navy-sailor' }).wishlist).toBe('navy-sailor');
    expect(sanitizeWardrobe({ wishlist: '<script>' }).wishlist).toBeNull();
  });
});
