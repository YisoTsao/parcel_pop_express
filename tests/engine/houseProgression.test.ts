import { expect, it } from 'vitest';
import { availableRoomInventory, defaultHouse, expandHouse, sanitizeHouse, switchRoom } from '../../src/game/cat/houseSave';
import { defaultWardrobe } from '../../src/game/cat/wardrobeSave';
import { validateLayout } from '../../src/game/cat/furniturePlacement';

it('migrates once, retains old placements, and debits each expansion exactly once', () => {
  const initial = defaultHouse();
  const legacy = { inventory: initial.inventory, layout: initial.layout, placed: initial.placed };
  const migrated = sanitizeHouse(legacy);
  expect(migrated).toEqual(initial);
  const wallet = { ...defaultWardrobe(), coins: 500 };
  const deliveries = [1,2,3,4,5,6,7];
  expect(expandHouse(migrated, wallet, [1,1,1], 1)).toBeNull();
  const second = expandHouse(migrated, wallet, deliveries, 1)!;
  expect(expandHouse(second.house, second.wardrobe, deliveries, 1)).toBeNull();
  const third = expandHouse(second.house, second.wardrobe, deliveries, 2)!;
  expect(third.wardrobe.coins).toBe(20);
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
