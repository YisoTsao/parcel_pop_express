import { describe, expect, it } from 'vitest';
import { COLUMN_GAP, ROW_DEPTH, floorPlan, hasWholeHouse, sceneOffset, visibleOnCutWalls } from '../../src/game/cat/houseFloorPlan';
import { HOUSE_STAGES, roomWidth } from '../../src/game/cat/houseProgression';
import { defaultHouse } from '../../src/game/cat/houseSave';

describe('whole-house floor plan (D96)', () => {
  it('lists exactly the rooms each stage unlocks', () => {
    HOUSE_STAGES.forEach((stage, index) => {
      expect(floorPlan(index + 1).rooms.map(room => room.id).sort()).toEqual([...stage.rooms].sort());
    });
    expect(hasWholeHouse(1)).toBe(false);
    expect(hasWholeHouse(2)).toBe(false);
    expect(hasWholeHouse(3)).toBe(true);
  });

  it('places rooms on a grid whose floor slabs never overlap', () => {
    const plan = floorPlan(6);
    const slab = (id: string) => {
      const room = plan.rooms.find(entry => entry.id === id)!;
      return { x0: room.origin[0] - 4 - .115, x1: room.origin[0] + room.width - 4 + .115, z0: room.origin[1] - 3.61, z1: room.origin[1] + 3.61 };
    };
    const ids = plan.rooms.map(room => room.id);
    for (const a of ids) for (const b of ids) {
      if (a >= b) continue;
      const p = slab(a), q = slab(b);
      const overlap = p.x0 < q.x1 && q.x0 < p.x1 && p.z0 < q.z1 && q.z0 < p.z1;
      expect(overlap, `${a} / ${b}`).toBe(false);
    }
    expect(plan.rooms.find(room => room.id === 'playroom')!.origin).toEqual([roomWidth(6, 'living') + COLUMN_GAP, -ROW_DEPTH]);
  });

  it('cuts only walls that face another room, never the outer walls', () => {
    const plan = floorPlan(6);
    const cut = Object.fromEntries(plan.rooms.map(room => [room.id, [room.cutNorth, room.cutWest]]));
    expect(cut).toEqual({ living: [true, false], bedroom: [false, false], playroom: [false, true], garden: [true, true] });
    // Lv.3 has no room behind the garden yet, but the bedroom already sits behind the living room.
    expect(floorPlan(3).rooms.find(room => room.id === 'living')!.cutNorth).toBe(true);
    expect(floorPlan(2).rooms[0]).toMatchObject({ cutNorth: false, cutWest: false });
  });

  it('keeps the hallway behind the living-room door', () => {
    const plan = floorPlan(4);
    const [x0, x1] = plan.hallway!;
    const door = roomWidth(4, 'living') - 4.95;
    expect(door).toBeGreaterThan(x0);
    expect(door).toBeLessThan(x1);
    expect(floorPlan(2).hallway).toBeNull();
  });

  it('puts the active room at the scene origin', () => {
    const plan = floorPlan(6);
    expect(sceneOffset(plan, 'playroom', 'playroom')).toEqual([0, 0]);
    const [lx, lz] = sceneOffset(plan, 'living', 'playroom');
    const [px, pz] = sceneOffset(plan, 'playroom', 'living');
    expect([lx, lz]).toEqual([-px, -pz]);
  });

  it('hides wall pictures only on the walls that are cut down', () => {
    const { layout } = defaultHouse();
    const pictures = (items: typeof layout) => items.filter(item => item.productId === 'postal-picture').map(item => item.turn);
    expect(pictures(layout).sort()).toEqual([0, 1]);
    expect(pictures(visibleOnCutWalls(layout, true, false))).toEqual([1]);
    expect(pictures(visibleOnCutWalls(layout, false, true))).toEqual([0]);
    expect(visibleOnCutWalls(layout, false, false)).toBe(layout);
    expect(visibleOnCutWalls(layout, true, true).length).toBe(layout.length - 2);
  });
});
