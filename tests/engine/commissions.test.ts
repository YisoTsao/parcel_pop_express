import { describe, expect, it } from 'vitest';
import { commissions, levelForColor } from '../../src/game/cat/commissions';
import { defaultHouse } from '../../src/game/cat/houseSave';
import { defaultProgression } from '../../src/game/cat/materials';
import { defaultWardrobe } from '../../src/game/cat/wardrobeSave';
import { LEVELS } from '../../src/game/data/levels';
import { defaultTown } from '../../src/game/town/townSave';

const base = () => ({
  house: defaultHouse(), wardrobe: { ...defaultWardrobe(), coins: 999 }, progression: defaultProgression(), town: defaultTown(),
  stars: {} as Record<string, number>, completedLevelIds: [1, 2, 3] as number[], lastLevelId: 1, dailyDone: [] as string[],
});
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('commission board', () => {
  it('always shows the main route, the house and today\'s order, pointing at the next milestone', () => {
    // §3.3: the main route follows the cleared list (next level 4), not the last level played (1)
    const board = commissions(base(), '2026-12-10');
    expect(board.map(c => c.id)).toEqual(['main', 'house', 'daily']);
    expect(board[0]).toMatchObject({ action: { type: 'level', id: 4 }, detail: expect.stringContaining('第 10 關') });
    expect(board[1]).toMatchObject({ tag: '里程碑', action: { type: 'level', id: 4 } });
    expect(board[2]).toMatchObject({ ready: true, action: { type: 'daily' } });
    expect(commissions({ ...base(), dailyDone: ['2026-12-10'] }, '2026-12-10')[2]!.ready).toBe(false);
  });

  it('recommends a level whose order asks for the most missing material', () => {
    const save = { ...base(), completedLevelIds: range(10), lastLevelId: 11, stars: Object.fromEntries(range(10).map(id => [id, 3])),
      progression: { ...defaultProgression(), materials: { brick: 9, glass: 9, wood: 9, lamp: 1 } } };
    const house = commissions(save, '2026-12-10')[1]!;
    expect(house).toMatchObject({ tag: '材料', title: '收集燈飾五金 ×5' });
    const id = levelForColor('Y', save)!;
    expect(house.action).toEqual({ type: 'level', id });
    expect(LEVELS.find(l => l.id === id)!.objectives.some(o => o.type === 'collectColor' && o.color === 'Y')).toBe(true);
  });

  it('tracks construction and asks the player to unveil a finished stage', () => {
    const building = { ...base(), house: { ...defaultHouse(), construction: { level: 2, remaining: 1, total: 2 } } };
    expect(commissions(building, '2026-12-10')[1]).toMatchObject({ tag: '施工中', ready: false });
    const done = { ...base(), house: { ...defaultHouse(), construction: { level: 2, remaining: 0, total: 2 } } };
    expect(commissions(done, '2026-12-10')[1]).toMatchObject({ tag: '完工', ready: true, action: { type: 'house' } });
  });

  it('says so when the house can be ordered', () => {
    const ready = { ...base(), completedLevelIds: range(10), stars: Object.fromEntries(range(2).map(id => [id, 3])),
      progression: { ...defaultProgression(), materials: { brick: 6, glass: 6, wood: 6, lamp: 6 } } };
    expect(commissions(ready, '2026-12-10')[1]).toMatchObject({ tag: '擴建', ready: true, action: { type: 'house' } });
  });

  it('D97 after house Lv.6 the house ticket follows the town', () => {
    const finished = { ...base(), house: { ...defaultHouse(), level: 6 } };
    expect(commissions(finished, '2026-12-10')[1]).toMatchObject({ tag: '小鎮', title: '準備興建麵包坊', action: { type: 'town' }, ready: false });
    const rich = { ...finished, wardrobe: { ...defaultWardrobe(), coins: 5000 }, stars: Object.fromEntries(range(10).map(id => [id, 3])),
      progression: { ...defaultProgression(), materials: { brick: 20, glass: 20, wood: 20, lamp: 20 } } };
    expect(commissions(rich, '2026-12-10')[1]).toMatchObject({ title: '可以興建：麵包坊', ready: true, action: { type: 'town' } });
    const depot = { ...rich, town: { ...defaultTown(), levels: { bakery: 1 } } };
    expect(commissions(depot, '2026-12-10')[1]).toMatchObject({ title: '每日訂單 0/3', action: { type: 'daily' } });
    const building = { ...finished, town: { ...defaultTown(), construction: { building: 'bakery' as const, level: 1, remaining: 0, total: 3 } } };
    expect(commissions(building, '2026-12-10')[1]).toMatchObject({ tag: '完工', title: '麵包坊完工了！', ready: true, action: { type: 'town' } });
  });
});
