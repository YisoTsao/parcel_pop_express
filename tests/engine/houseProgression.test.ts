import { expect, it } from 'vitest';
import { advanceConstruction, availableRoomInventory, defaultHouse, expandHouse, finishConstruction, sanitizeHouse, switchRoom } from '../../src/game/cat/houseSave';
import { defaultWardrobe } from '../../src/game/cat/wardrobeSave';
import { defaultProgression } from '../../src/game/cat/materials';
import { validateLayout } from '../../src/game/cat/furniturePlacement';

it('migrates once, retains old placements, and debits each expansion exactly once', () => {
  const initial = defaultHouse();
  const legacy = { inventory: initial.inventory, layout: initial.layout, placed: initial.placed };
  const migrated = sanitizeHouse(legacy);
  expect(migrated).toEqual(initial);
  const wallet = { ...defaultWardrobe(), coins: 500 };
  const deliveries = Array.from({ length: 25 }, (_, i) => i + 1);
  const stock = { ...defaultProgression(), materials: { brick: 20, glass: 20, wood: 20, lamp: 20 } };
  // D86: the map milestone (level 10) must be delivered first.
  expect(expandHouse(migrated, wallet, stock, 21, [1, 2, 3, 4, 5, 6, 7, 8, 9], 1)).toBeNull();
  const ordered = expandHouse(migrated, wallet, stock, 21, deliveries, 1)!;
  expect(ordered.progression.materials).toEqual({ brick: 14, glass: 14, wood: 14, lamp: 14 });
  expect(ordered.progression.stampsSpent).toBe(6);
  expect(ordered.house.level).toBe(1);
  expect(ordered.house.construction).toEqual({ level: 2, remaining: 2, total: 2 });
  // Nothing more can be ordered or unveiled while the builders work.
  expect(expandHouse(ordered.house, ordered.wardrobe, ordered.progression, 15, deliveries, 1)).toBeNull();
  expect(finishConstruction(ordered.house)).toBeNull();
  const built = finishConstruction(advanceConstruction(advanceConstruction(ordered.house)))!;
  expect(built.level).toBe(2);
  expect(built.construction).toBeNull();
  expect(advanceConstruction(built)).toBe(built);
  expect(sanitizeHouse(JSON.parse(JSON.stringify(advanceConstruction(ordered.house)))).construction).toEqual({ level: 2, remaining: 1, total: 2 });
  const second = { house: built, wardrobe: ordered.wardrobe, progression: ordered.progression };
  expect(expandHouse(second.house, second.wardrobe, second.progression, 15, deliveries, 1)).toBeNull();
  const orderedThird = expandHouse(second.house, second.wardrobe, second.progression, 15, deliveries, 2)!;
  const third = { ...orderedThird, house: finishConstruction(advanceConstruction(advanceConstruction(advanceConstruction(orderedThird.house))))! };
  expect(third.wardrobe.coins).toBe(20);
  expect(third.progression.materials).toEqual({ brick: 0, glass: 0, wood: 0, lamp: 0 });
  expect(third.progression.stampsSpent).toBe(21);
  expect(third.house.layout).toEqual(initial.layout);
  const bedroom = switchRoom(third.house, 'bedroom')!;
  expect(bedroom.layout).toEqual([]);
  expect(availableRoomInventory(bedroom)['moss-bed']).toBe(0);
  expect(sanitizeHouse(JSON.parse(JSON.stringify(bedroom)))).toEqual(bedroom);
  expect(switchRoom(bedroom, 'living')).toEqual(third.house);
  const extension = { ...initial.layout[0]!, position: [4.75, 1] };
  expect(validateLayout([extension], initial.inventory)).toHaveLength(0);
  expect(validateLayout([extension], initial.inventory, 10)).toHaveLength(1);
});
