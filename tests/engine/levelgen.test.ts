import { describe, expect, it } from 'vitest';
import {
  applyMove,
  blastArea,
  createGameState,
  legalMoves,
  nextColor,
  refill,
  replay,
  validateLevel,
  type Board,
} from '../../src/game/engine';
import {
  altSeeds,
  analyzeLevel,
  dailyProfile,
  dailySeed,
  generateDaily,
  generateLevel,
  levelProfile,
  irregularProfile,
  objectiveSupply,
} from '../../src/game/levelgen';
import { level } from './helpers';

describe('rules v2.1: board size and palette', () => {
  it('colorCount 4 draws exactly like v2.0; 3 and 5 use the palette prefix', () => {
    let s = 777;
    for (let i = 0; i < 200; i++) {
      const four = nextColor(s);
      expect(nextColor(s, 4)).toEqual(four);
      expect(['R', 'B', 'G'][four.state % 3]).toBe(nextColor(s, 3).color);
      expect(['R', 'B', 'G', 'Y', 'P'][four.state % 5]).toBe(nextColor(s, 5).color);
      s = four.state;
    }
  });
  it('refill on a 5×5 board with 3 colours never spawns Y or P', () => {
    const empty: Board = Array.from({ length: 5 }, () => new Array(5).fill(null));
    const r = refill(empty, 99, 3);
    expect(r.spawns).toHaveLength(25);
    expect(r.board.flat().every((t) => t.kind === 'parcel' && 'RBG'.includes(t.color))).toBe(true);
  });
  it('blast areas follow the board size', () => {
    expect(blastArea('rocketRow', { r: 1, c: 1 }, 8, 8)).toHaveLength(8);
    expect(blastArea('rocketCol', { r: 1, c: 1 }, 5, 5)).toHaveLength(5);
    expect(blastArea('bomb', { r: 4, c: 4 }, 5, 5)).toHaveLength(4);
  });
  it('legal moves and move validation use the board size', () => {
    expect(legalMoves(true, 7, 7)).toHaveLength(28);
    expect(legalMoves(false, 5, 5)).toHaveLength(10);
    const st = createGameState(level(['RBGRB', 'GRBGR', 'BGRBG', 'RBGRB', 'GRBGR'], { width: 5, height: 5, colors: 3 }));
    expect(st.width).toBe(5);
    expect(() => applyMove(st, { line: 'row', index: 5, direction: 'left' })).toThrow(/ENGINE_INVALID_MOVE/);
    expect(() => applyMove(st, { line: 'row', index: 4, direction: 'left' })).not.toThrow();
  });
  it('validator: size, palette and objective colour must agree', () => {
    const five = ['RBGRB', 'GRBGR', 'BGRBG', 'RBGRB', 'GRBGR'];
    const f = (o: object) => validateLevel({ ...level(five, { width: 5, height: 5, colors: 3 }), ...o }, { checkWitness: false }).map((i) => i.field);
    expect(f({})).toEqual([]);
    expect(f({ board: ['RBGRY', ...five.slice(1)] })).toContain('board[0]'); // Y not in a 3-colour palette
    expect(f({ objectives: [{ type: 'collectColor', color: 'Y', count: 3 }] })).toContain('objectives[0].color');
    expect(f({ width: 9 })).toContain('width');
    expect(f({ colors: 6 })).toContain('colors');
    expect(f({ height: 6 })).toContain('board');
  });
});

describe('difficulty ramp', () => {
  it('matches the producer plan per band', () => {
    const at = (n: number) => levelProfile(n);
    expect([at(1).width, at(1).colors, at(1).allowColumnMoves]).toEqual([5, 4, true]); // D100; §5.1 four colours
    expect([at(6).width, at(6).colors, at(6).allowColumnMoves]).toEqual([6, 4, true]);
    expect(at(20).specialsFocus).toBe(true);
    expect(at(31).crates).not.toBeNull();
    // v2.2: conveyors / locks / holes are real mechanics now
    expect([at(51).width, at(51).colors, at(51).conveyors]).toEqual([7, 5, [{ line: 'col', index: 1, direction: 'down' }]]);
    expect(at(70).conveyors).toHaveLength(2);
    expect([at(80).width, at(80).ice !== null, (at(80).locks?.n ?? 0) > 0]).toEqual([7, true, true]);
    expect([at(120).width, at(120).collectGoals >= 2, at(120).conveyors, at(120).holes]).toEqual([8, true, [], null]);
    // D100 bands 101–300
    expect(at(130).conveyors.every((m) => m.line === 'row')).toBe(true);
    expect([at(160).ice !== null, at(160).holes]).toEqual([true, null]);
    expect([at(210).holes?.length, at(210).colors, at(210).crates?.hp]).toEqual([8, 4, 2]);
    expect([at(240).holes?.length, at(240).conveyors.map((m) => m.line)]).toEqual([8, ['row', 'col']]);
    expect([at(290).holes?.length, at(290).crates !== null, at(290).ice !== null, at(290).locks !== null]).toEqual([8, true, true, true]);
    // 301+ cycles the old irregular profile; shipped 96–100 still come from irregularProfile(151..155)
    expect(at(301).holes).toHaveLength(8);
    expect(at(301).pendingMechanics).toEqual(['sixthColor']);
    expect(irregularProfile(151).band).toBe('151+');
  });
  it('win-rate bar falls inside each band (harder later)', () => {
    expect(levelProfile(6).targetWinRate).toBeGreaterThan(levelProfile(15).targetWinRate);
    expect(levelProfile(31).targetWinRate).toBeGreaterThan(levelProfile(50).targetWinRate);
  });
});

describe('generator + solver', () => {
  it('is deterministic and every output is valid with a winning witness', () => {
    for (const n of [1, 7, 33, 60, 120]) {
      const a = generateLevel(levelProfile(n), n, n * 31);
      const b = generateLevel(levelProfile(n), n, n * 31);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(validateLevel(a.level)).toEqual([]);
      expect(replay(a.level, a.level.witnessMoves).state.status).toBe('won');
      expect(a.level.board).toHaveLength(levelProfile(n).height);
    }
  });
  it('alternative seeds are independent (not one xorshift stream shifted by a draw)', () => {
    const seeds = altSeeds(1234, 50);
    expect(new Set(seeds).size).toBe(50);
    const shifted = seeds.slice(1).filter((s, i) => s === nextColor(seeds[i]!).state);
    expect(shifted).toHaveLength(0);
  });
  it('flags objectives that need refills', () => {
    const l = level(['RBGYRB', 'GYRBGY', 'RBGYRB', 'GYRBGY', 'RBGYRB', 'GYRBGY'], { objectives: [{ type: 'collectColor', color: 'R', count: 20 }] });
    expect(objectiveSupply(l)[0]).toMatchObject({ onBoard: 9, needsRefill: true });
  });
  it('analyzeLevel reports witness, quick-win proof and seed win rate', () => {
    const g = generateLevel(levelProfile(8), 8, 4242).level;
    const a = analyzeLevel(g, { seeds: 12, randomRuns: 10, quickDepth: 2 });
    expect(a.witnessValid).toBe(true);
    expect(a.seedWinRate).toBeGreaterThanOrEqual(0);
    expect(['none', 'found', 'unknown']).toContain(a.quickWin);
  });
});

describe('daily order', () => {
  it('same date → same seed and same level; different date → different level', () => {
    expect(dailySeed('2026-12-04')).toBe(dailySeed('2026-12-04'));
    expect(dailySeed('2026-12-04')).not.toBe(dailySeed('2026-12-05'));
    const a = generateDaily('2026-12-04').level;
    const b = generateDaily('2026-12-04').level;
    expect(a).toEqual(b);
    expect(a.board).not.toEqual(generateDaily('2026-12-05').level.board);
    expect(validateLevel(a)).toEqual([]);
  });
  it('rejects malformed dates and only uses implemented mechanics', () => {
    expect(() => dailySeed('2026/12/04')).toThrow();
    for (const d of ['2026-12-06', '2026-12-07', '2026-12-12']) expect(dailyProfile(d).pendingMechanics).toEqual([]);
  });
});
