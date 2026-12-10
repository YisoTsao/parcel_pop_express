import { describe, expect, it } from 'vitest';
import { getLevel } from '../../src/game/data/levels';
import { applyMove, createGameState, type Move } from '../../src/game/engine';
import { emptyColorCount } from '../../src/game/engine/objectives';
import { stageCost, expandHouse, defaultHouse } from '../../src/game/cat/houseSave';
import { defaultWardrobe } from '../../src/game/cat/wardrobeSave';
import {
  addLoot, defaultProgression, earnedStamps, lootFor, payBuild, rushNeeded, sanitizeProgression, stampBalance,
} from '../../src/game/cat/materials';
import { sanitize } from '../../src/shared/storage';

const counts = (r: number, b: number, g: number, y: number) => ({ ...emptyColorCount(), R: r, B: b, G: g, Y: y });

describe('D83 materials', () => {
  it('turns every 5 cleared parcels of a colour into one material, capped at 6 per colour', () => {
    expect(lootFor(counts(4, 5, 14, 60), 2)).toEqual({ materials: { brick: 0, glass: 1, wood: 2, lamp: 6 }, rush: 0 });
    expect(lootFor(counts(0, 0, 0, 0), 3).rush).toBe(1);
  });

  it('the engine total it reads equals the colours of every MATCH_REMOVED event', () => {
    const level = getLevel(1)!;
    let state = createGameState(level);
    const fromEvents = emptyColorCount();
    for (const move of level.witnessMoves as Move[]) {
      const turn = applyMove(state, move);
      for (const event of turn.events) if (event.type === 'MATCH_REMOVED') for (const color of event.colors) fromEvents[color]++;
      state = turn.nextState;
    }
    expect(state.progress.collected).toEqual(fromEvents);
    // Same seed + same moves → same package.
    expect(lootFor(state.progress.collected, state.maxCombo)).toEqual(lootFor({ ...fromEvents }, state.maxCombo));
  });

  it('rush stamps cover any shortfall, and nothing is spent when the build cannot be paid', () => {
    const cost = { coins: 0, stamps: 6, materials: 4 };
    const stock = addLoot(defaultProgression(), { materials: { brick: 4, glass: 3, wood: 4, lamp: 2 }, rush: 3 });
    expect(rushNeeded(stock, cost)).toBe(3);
    const paid = payBuild(stock, 6, cost)!;
    expect(paid).toMatchObject({ materials: { brick: 0, glass: 0, wood: 0, lamp: 0 }, rush: 0, stampsSpent: 6 });
    expect(payBuild({ ...stock, rush: 2 }, 6, cost)).toBeNull();
    expect(payBuild(stock, 5, cost)).toBeNull();
  });
});

describe('D83 stamps', () => {
  it('count stars per campaign level, daily orders and finished chapters, minus what was spent', () => {
    const progression = { ...defaultProgression(2), stampsSpent: 4 };
    const source = { stars: { '1': 3, '2': 1, 'd2026-12-01': 3 } as Record<string, number>, completedLevelIds: [1, 2], progression };
    expect(earnedStamps(source)).toBe(3 + 1 + 2);
    expect(stampBalance(source)).toBe(2);
    const chapterOne = Array.from({ length: 50 }, (_, i) => i + 1);
    expect(earnedStamps({ ...source, completedLevelIds: chapterOne })).toBe(6 + 3);
  });

  it('old saves without progression are credited from their stars and delivered dailies', () => {
    const save = sanitize({ schemaVersion: 1, stars: { '1': 3, '2': 2 }, completedLevelIds: [1, 2], dailyDone: ['2026-12-01', '2026-12-02'] });
    expect(save.progression).toEqual(defaultProgression(2));
    expect(stampBalance(save)).toBe(7);
    expect(sanitizeProgression({ materials: { brick: -3, glass: 2.5, wood: 'x', lamp: 7 }, rush: 2 }, 0).materials)
      .toEqual({ brick: 0, glass: 0, wood: 0, lamp: 7 });
  });

  it('house stages now need materials and stamps, not only coins', () => {
    expect(stageCost(1)).toEqual({ coins: 160, stamps: 6, materials: 6 });
    const coinsOnly = expandHouse(defaultHouse(), { ...defaultWardrobe(), coins: 999 }, defaultProgression(), 99, [1, 2, 3], 1);
    expect(coinsOnly).toBeNull();
  });
});
