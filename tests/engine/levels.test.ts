import { describe, expect, it } from 'vitest';
import raw from '../../src/game/data/levels.v2.json';
import { LEVELS } from '../../src/game/data/levels';
import { loadLevelFile, replay, solve, validateLevel, validateLevelFile, type LevelDefinition } from '../../src/game/engine';
import { level, STABLE } from './helpers';

const MAIN = LEVELS.filter((l) => l.id <= 50);
const get = (id: number) => LEVELS.find((l) => l.id === id)!;
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const hasHoles = (id: number) => get(id).board.join('').includes('#');
const hasIce = (id: number) => /[rbgyp]/.test(get(id).board.join(''));
const hasCrates = (id: number) => /[12]/.test(get(id).board.join(''));

describe('E17 bundled generated levels (1–50 main ramp + v2.2 band previews)', () => {
  it('file passes schema, stable-board and witness validation', () => {
    expect(validateLevelFile(raw)).toEqual([]);
  });
  it('has levels 1–300, unique and in order; every level allows column slides (D100)', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(range(1, 300));
    expect(LEVELS.filter((l) => !l.allowColumnMoves).map((l) => l.id)).toEqual([]);
  });
  it('D100 bands 101–300 use their mechanics on 8×8 boards', () => {
    for (const id of range(101, 300)) expect([get(id).width, get(id).height]).toEqual([8, 8]);
    for (const id of range(101, 300)) expect(get(id).objectives.some((o) => o.type === 'collectColor')).toBe(true);
    for (const id of range(101, 125)) expect(get(id).objectives.filter((o) => o.type === 'collectColor').length).toBeGreaterThanOrEqual(2);
    for (const id of range(126, 150)) expect(get(id).conveyors?.length && get(id).conveyors!.every((m) => m.line === 'row')).toBeTruthy();
    for (const id of range(151, 175)) expect(hasIce(id)).toBe(true);
    for (const id of range(176, 200)) expect(get(id).locks?.length && hasIce(id) && get(id).conveyors?.length).toBeTruthy();
    for (const id of range(201, 225)) expect(hasHoles(id) && hasCrates(id) && (get(id).colors ?? 4) === 4).toBe(true);
    for (const id of range(226, 250)) expect(hasHoles(id) && !!get(id).locks?.length && (get(id).conveyors?.length ?? 0) >= (id >= 231 ? 2 : 1)).toBe(true);
    for (const id of range(251, 275)) expect(hasCrates(id) && hasIce(id) && !!get(id).locks?.length).toBe(true);
    for (const id of range(276, 300)) expect(hasHoles(id) && hasCrates(id) && hasIce(id) && !!get(id).locks?.length).toBe(true);
    for (const id of range(101, 300)) expect(get(id).name).not.toMatch(/\d$/); // every level has a written name
  });
  it('later bands use their mechanics: belts 51–75, locks 76–95, holes 96–100', () => {
    for (let id = 51; id <= 75; id++) expect(get(id).conveyors?.every((m) => m.line === 'col')).toBe(true);
    for (let id = 76; id <= 95; id++) expect(get(id).locks?.length).toBeGreaterThan(0);
    for (const id of [96, 97, 98, 99, 100]) expect(get(id).board.join('')).toContain('#');
    for (const id of range(51, 100)) expect(get(id).objectives.some((o) => o.type === 'collectColor')).toBe(true);
  });
  it('follows the ramp: 1–5 are 5×5 with 3 colours, 6–50 are 6×6 with 4 colours', () => {
    for (const l of MAIN) {
      const small = l.id <= 5;
      expect([l.width, l.height, l.colors ?? 4]).toEqual(small ? [5, 5, 3] : [6, 6, 4]);
      expect(l.board).toHaveLength(l.height);
      expect(l.board.every((r) => r.length === l.width)).toBe(true);
    }
  });
  it('introduces wooden crates at level 31 and no ice before level 76', () => {
    const firstWith = (ch: RegExp) => LEVELS.find((l) => l.board.some((r) => ch.test(r)))?.id;
    expect(LEVELS.find((l) => l.board.some((r) => /[rbgyp]/.test(r)))?.id).toBe(76);
    expect(firstWith(/[12]/)).toBe(31);
    expect(MAIN.some((l) => l.board.some((r) => /[rbgyp]/.test(r)))).toBe(false);
  });
  it.each(LEVELS.map((l) => [l.id, l] as const))('level %i: witness wins deterministically within the move limit', (_id, l) => {
    const a = replay(l, l.witnessMoves);
    expect(a.state.status).toBe('won');
    expect(l.witnessMoves.length).toBeLessThanOrEqual(l.moveLimit);
    expect(JSON.stringify(replay(l, l.witnessMoves))).toBe(JSON.stringify(a));
  });
  it.each(MAIN.filter((l) => l.id % 5 === 0).map((l) => [l.id, l] as const))('level %i cannot be won in 2 moves (exhaustive)', (_id, l) => {
    expect(solve({ ...l, moveLimit: 2 }, { maxNodes: 400_000, maxMs: 60_000 }).status).toBe('unsolvable');
  });
});

describe('E14/E15 loader rejects bad data', () => {
  const ok = level(STABLE);
  const f = (l: object) => validateLevel(l, { checkWitness: false }).map((i) => i.field);
  it('E14 initial match is rejected', () => {
    expect(f({ ...ok, board: ['RRRYGB', ...STABLE.slice(1)] })).toContain('board');
  });
  it('E15 zero seed and illegal tokens are rejected', () => {
    expect(f({ ...ok, seed: 0 })).toContain('seed');
    expect(f({ ...ok, board: ['RBGYRX', ...STABLE.slice(1)] })).toContain('board[0]');
    expect(f({ ...ok, board: ['RBGYR3', ...STABLE.slice(1)] })).toContain('board[0]');
  });
  it('rejects impossible obstacle objectives and duplicates', () => {
    expect(f({ ...ok, objectives: [{ type: 'clearCrates', count: 1 }] })).toContain('objectives[0].count');
    expect(f({ ...ok, objectives: [{ type: 'breakIce', count: 1 }] })).toContain('objectives[0].count');
    expect(f({ ...ok, board: ['1BGYRB', ...STABLE.slice(1)], objectives: [{ type: 'clearCrates', count: 1 }] })).toEqual([]);
    expect(f({ ...ok, objectives: [ok.objectives[0], ok.objectives[0]] })).toContain('objectives[1]');
    expect(f({ ...ok, objectives: [{ type: 'score', count: 3 }] })).toContain('objectives[0]');
  });
  it('rejects a column witness on a row-only level, and a non-winning witness', () => {
    expect(f({ ...ok, allowColumnMoves: false, witnessMoves: [{ line: 'col', index: 0, direction: 'up' }] })).toContain('witnessMoves[0]');
    const l: LevelDefinition = { ...ok, witnessMoves: [{ line: 'row', index: 0, direction: 'left' }] };
    expect(validateLevel(l).map((i) => i.field)).toContain('witnessMoves');
  });
  it('rejects unknown ruleVersion', () => {
    expect(() => loadLevelFile({ ...(raw as object), ruleVersion: '1.0.0' })).toThrow(/ruleVersion/);
  });
});

describe('solver', () => {
  it('returns unknown (never unsolvable) when the node limit is hit', () => {
    const l = level(STABLE, { moveLimit: 10, objectives: [{ type: 'collectColor', color: 'R', count: 99 }] });
    expect(solve(l, { maxNodes: 50 }).status).toBe('unknown');
  });
  it('returns unsolvable only after exhaustive search', () => {
    const l = level(STABLE, { moveLimit: 1, allowColumnMoves: false, objectives: [{ type: 'collectColor', color: 'R', count: 99 }] });
    expect(solve(l).status).toBe('unsolvable');
  });
});
