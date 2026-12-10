import { describe, expect, it } from 'vitest';
import { defaultWardrobe } from '../../src/game/cat/wardrobeSave';
import { defaultProgression, type Progression } from '../../src/game/cat/materials';
import { BUILDING_IDS, TOWN_BUILDINGS, TOWN_HOUSE_LEVEL } from '../../src/game/town/townProgression';
import {
  advanceTownConstruction, buildingStatus, defaultTown, finishTownConstruction, nextTownGoal, orderBuilding,
  sanitizeTown, totalStars, type TownSource,
} from '../../src/game/town/townSave';
import { defaultSave, sanitize } from '../../src/shared/storage';

const rich = (): Progression => ({ ...defaultProgression(), materials: { brick: 500, glass: 500, wood: 500, lamp: 500 }, rush: 0, dailyStamps: 500 });
/** 100 campaign levels at 3★ = 300 stars. */
const allStars = () => Object.fromEntries(Array.from({ length: 100 }, (_, i) => [String(i + 1), 3]));

function source(patch: Partial<TownSource> = {}): TownSource {
  return {
    town: defaultTown(),
    house: { level: TOWN_HOUSE_LEVEL, construction: null },
    wardrobe: { ...defaultWardrobe(), coins: 100_000 },
    progression: rich(),
    stars: allStars(),
    completedLevelIds: [],
    ...patch,
  };
}

describe('D97 town table', () => {
  it('has five buildings with two stages each, Lv.2 derived from Lv.1', () => {
    expect(BUILDING_IDS).toHaveLength(5);
    for (const id of BUILDING_IDS) {
      const [open, up] = TOWN_BUILDINGS[id].stages;
      expect(TOWN_BUILDINGS[id].stages).toHaveLength(2);
      expect(up!.price).toBe(Math.round(open!.price * 1.5));
      expect(up!.stars).toBe(open!.stars + 10);
      expect(up!.stars).toBeLessThanOrEqual(300); // reachable with the 100 shipped levels
    }
    // Each opening needs the previous building; the first needs the finished house.
    expect(TOWN_BUILDINGS.bakery.requires).toEqual({ building: 'house', level: TOWN_HOUSE_LEVEL });
    BUILDING_IDS.slice(1).forEach((id, i) => expect(TOWN_BUILDINGS[id].requires).toEqual({ building: BUILDING_IDS[i], level: 1 }));
  });

  it('counts campaign stars only, not daily-order stars', () => {
    expect(totalStars({ '1': 3, '2': 2, 'd2026-12-01': 3 })).toBe(5);
  });
});

describe('D97 town gates and payment', () => {
  it('stays locked until house Lv.6', () => {
    expect(buildingStatus(source({ house: { level: 5, construction: null } }), 'bakery')).toBeNull();
    expect(buildingStatus(source(), 'bakery')?.ready).toBe(true);
  });

  it('checks the previous building, stars and daily orders', () => {
    const blocked = buildingStatus(source(), 'depot')!;
    expect(blocked.requires.met).toBe(false);
    const town = { ...defaultTown(), levels: { bakery: 1 } };
    const poor = buildingStatus(source({ town, stars: { '1': 3 }, progression: { ...rich(), dailyStamps: 2 } }), 'depot')!;
    expect(poor).toMatchObject({ requires: { met: true }, stars: { have: 3, need: 200, met: false }, dailies: { have: 2, need: 3, met: false }, ready: false });
    expect(buildingStatus(source({ town }), 'depot')!.ready).toBe(true);
  });

  it('debits coins, materials and stamps in one transaction and starts construction', () => {
    const s = source();
    const result = orderBuilding(s, 'bakery', 1)!;
    expect(result.wardrobe.coins).toBe(100_000 - 600);
    expect(result.progression.materials.brick).toBe(480);
    expect(result.progression.stampsSpent).toBe(20);
    expect(result.town.construction).toEqual({ building: 'bakery', level: 1, remaining: 3, total: 3 });
  });

  it('pays nothing when anything is short or the level is stale', () => {
    expect(orderBuilding(source({ wardrobe: { ...defaultWardrobe(), coins: 599 } }), 'bakery', 1)).toBeNull();
    expect(orderBuilding(source({ stars: {}, progression: { ...rich(), dailyStamps: 19 } }), 'bakery', 1)).toBeNull(); // 19 stamps < 20
    const short = { ...rich(), materials: { brick: 19, glass: 20, wood: 20, lamp: 20 }, rush: 0 };
    expect(orderBuilding(source({ progression: short }), 'bakery', 1)).toBeNull();
    expect(orderBuilding(source({ progression: { ...short, rush: 1 } }), 'bakery', 1)?.progression.rush).toBe(0);
    expect(orderBuilding(source(), 'bakery', 2)).toBeNull(); // double tap / stale UI
  });

  it('shares one construction slot with the house', () => {
    const houseBusy = source({ house: { level: TOWN_HOUSE_LEVEL, construction: { level: 7, remaining: 1, total: 2 } } });
    expect(buildingStatus(houseBusy, 'bakery')).toMatchObject({ slotBusy: true, ready: false });
    const ordered = orderBuilding(source(), 'bakery', 1)!;
    const second = source({ town: { ...ordered.town, levels: { bakery: 1 } } });
    // Pretend bakery Lv.2 is building: depot cannot be ordered meanwhile.
    second.town.construction = { building: 'bakery', level: 2, remaining: 3, total: 3 };
    expect(buildingStatus(second, 'depot')).toMatchObject({ slotBusy: true, ready: false });
  });
});

describe('D97 construction', () => {
  it('advances one step per delivery and unveils only when finished', () => {
    let town = orderBuilding(source(), 'bakery', 1)!.town;
    expect(finishTownConstruction(town)).toBeNull();
    for (let i = 0; i < 3; i++) town = advanceTownConstruction(town);
    expect(town.construction?.remaining).toBe(0);
    expect(advanceTownConstruction(town)).toBe(town); // never below zero
    const done = finishTownConstruction(town)!;
    expect(done.levels.bakery).toBe(1);
    expect(done.construction).toBeNull();
    expect(advanceTownConstruction(done)).toBe(done);
    expect(nextTownGoal(done)).toBe('depot');
  });

  it('walks the whole town to the top', () => {
    let s = source();
    for (const id of [...BUILDING_IDS, ...BUILDING_IDS]) {
      const status = buildingStatus(s, id)!;
      const paid = orderBuilding(s, id, status.level)!;
      expect(paid).not.toBeNull();
      let town = paid.town;
      for (let i = 0; i < town.construction!.total; i++) town = advanceTownConstruction(town);
      s = { ...s, ...paid, town: finishTownConstruction(town)! };
    }
    for (const id of BUILDING_IDS) expect(buildingStatus(s, id)).toBeNull(); // maxed
    expect(nextTownGoal(s.town)).toBeNull();
  });
});

describe('D97 town save', () => {
  it('old saves without a town load as an empty town', () => {
    const { town: _, ...old } = defaultSave();
    expect(sanitize(JSON.parse(JSON.stringify(old))).town).toEqual(defaultTown());
  });

  it('round-trips a valid town', () => {
    const town = { version: 1 as const, levels: { bakery: 2, depot: 1 }, construction: { building: 'park' as const, level: 1, remaining: 2, total: 4 }, lastClaim: { bakery: '2026-12-10' } };
    expect(sanitizeTown(JSON.parse(JSON.stringify(town)), 6)).toEqual(town);
  });

  it('drops impossible data', () => {
    expect(sanitizeTown({ version: 1, levels: { bakery: 1 } }, 5).levels).toEqual({}); // house not finished
    expect(sanitizeTown({ version: 1, levels: { depot: 1 } }, 6).levels).toEqual({}); // bakery missing
    expect(sanitizeTown({ version: 1, levels: { bakery: 9 } }, 6).levels).toEqual({ bakery: 2 });
    const bad = sanitizeTown({ version: 1, levels: { bakery: 1 }, construction: { building: 'bakery', level: 3, remaining: 1, total: 3 }, lastClaim: { depot: '2026-12-10', bakery: 'nope' } }, 6);
    expect(bad.construction).toBeNull();
    expect(bad.lastClaim).toEqual({});
    expect(sanitizeTown({ version: 1, construction: { building: 'bakery', level: 1, remaining: 5, total: 3 } }, 6).construction).toBeNull();
    expect(sanitizeTown('garbage', 6)).toEqual(defaultTown());
  });
});
