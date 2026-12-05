import { describe, expect, it } from 'vitest';
import {
  applyGravity,
  applyMove,
  applyShift,
  boardToRows,
  createGameState,
  EngineError,
  findMatches,
  parseBoardRows,
  refill,
  replay,
  resolveBoard,
  validateLevel,
  type MatchEvent,
  type TurnEvent,
} from '../../src/game/engine';
import { grid, level, STABLE } from './helpers';

const rows = (b: Parameters<typeof boardToRows>[0]) => boardToRows(b);
const matchEvents = (ev: TurnEvent[]) => ev.filter((e): e is MatchEvent => e.type === 'MATCH_REMOVED');

describe('v2.2 holes (irregular boards)', () => {
  it('# parses to a hole that never matches and breaks lines', () => {
    const b = parseBoardRows(['RR#R', 'BGYB']);
    expect(b[0]![2]).toEqual({ kind: 'void' });
    expect(findMatches(b)).toHaveLength(0);
    expect(rows(b)).toEqual(['RR#R', 'BGYB']);
  });

  it('a row shift loops over the movable cells only; holes stay put', () => {
    const b = parseBoardRows(['RB#GY']);
    // R B # G Y  -- left: B G # Y R
    expect(rows(applyShift(b, { line: 'row', index: 0, direction: 'left' }))).toEqual(['BG#YR']);
    expect(rows(applyShift(b, { line: 'row', index: 0, direction: 'right' }))).toEqual(['YR#BG']);
  });

  it('gravity drops tiles past a hole to the next free slot; refill skips holes', () => {
    const b = grid(['R', '#', '.', 'G', '.']);
    const g = applyGravity(b);
    expect(rows(g.board)).toEqual(['.', '#', '.', 'R', 'G']);
    expect(g.falls).toContainEqual({ from: { r: 0, c: 0 }, to: { r: 3, c: 0 } });
    expect(g.falls).toContainEqual({ from: { r: 3, c: 0 }, to: { r: 4, c: 0 } });
    const f = refill(g.board, 7, 4);
    expect(f.spawns.map((s) => s.position)).toEqual([{ r: 0, c: 0 }, { r: 2, c: 0 }]);
    expect(rows(f.board)[1]).toBe('#');
  });

  it('a line with < 2 movable cells cannot be shifted (no move spent)', () => {
    const s = createGameState(level(['R#####', ...STABLE.slice(1)]));
    expect(() => applyMove(s, { line: 'row', index: 0, direction: 'left' })).toThrow(EngineError);
    expect(s.remainingMoves).toBe(5);
  });
});

describe('v2.2 locked parcels', () => {
  const L = (b: string[], locks: { r: number; c: number }[]) => parseBoardRows(b, locks);

  it('locks are pinned: the shift loops around them', () => {
    const b = L(['RBGYP'], [{ r: 0, c: 2 }]);
    expect(rows(applyShift(b, { line: 'row', index: 0, direction: 'left' }))).toEqual(['BY[G]PR']);
  });

  it('locks never fall; tiles above drop past them', () => {
    const b = L(['R', 'G', 'B'], [{ r: 1, c: 0 }]);
    b[2]![0] = null as never;
    const g = applyGravity(b);
    expect(rows(g.board)).toEqual(['.', '[G]', 'R']);
  });

  it('a lock inside a line opens and stays; the rest of the line leaves; counts locksOpened', () => {
    const b = L(['RRRB', 'GBYG'], [{ r: 0, c: 1 }]);
    const res = resolveBoard(b, 99, 1, null, 64, 4);
    const ev = matchEvents(res.events)[0]!;
    expect(ev.unlocked).toEqual([{ r: 0, c: 1 }]);
    expect(ev.cells).toEqual([{ r: 0, c: 0 }, { r: 0, c: 2 }]);
    expect(res.gained.locksOpened).toBe(1);
    expect(res.gained.collected.R).toBeGreaterThanOrEqual(2);
    // the opened parcel is a normal tile now (no lock on any cell)
    expect(rows(res.board).join('')).not.toContain('[');
  });

  it('blasts open locks without removing them', () => {
    const b = grid(['RR|B', 'BYGY', 'YBGB']) as ReturnType<typeof parseBoardRows>;
    (b[2]![2] as { lock?: boolean }).lock = true;
    const res = resolveBoard(b, 99, 1, null, 64, 4);
    const ev = matchEvents(res.events)[0]!;
    expect(ev.blasts[0]!.special).toBe('rocketCol');
    expect(ev.unlocked).toContainEqual({ r: 2, c: 2 });
    expect(ev.cells).toContainEqual({ r: 1, c: 2 });
    expect(ev.cells).not.toContainEqual({ r: 2, c: 2 });
  });

  it('validation: locks must sit on plain parcels and openLocks may not exceed them', () => {
    const base = level(STABLE, { locks: [{ r: 0, c: 0 }], objectives: [{ type: 'openLocks', count: 2 }] });
    expect(validateLevel(base, { checkWitness: false }).map((i) => i.field)).toContain('objectives[0].count');
    const onCrate = level(['1BGYRB', ...STABLE.slice(1)], { locks: [{ r: 0, c: 0 }] });
    expect(validateLevel(onCrate, { checkWitness: false }).map((i) => i.field)).toContain('locks[0]');
  });
});

describe('v2.2 conveyors', () => {
  const belt = { line: 'row', index: 5, direction: 'right' } as const;

  it('after the player move settles the belt shifts one cell and emits CONVEYOR_SHIFTED', () => {
    const lv = level(STABLE, { conveyors: [belt], objectives: [{ type: 'collectColor', color: 'R', count: 99 }] });
    const s = createGameState(lv);
    const { nextState, events } = applyMove(s, { line: 'row', index: 0, direction: 'left' });
    const i = events.findIndex((e) => e.type === 'CONVEYOR_SHIFTED');
    expect(i).toBeGreaterThan(0);
    expect(events[i]).toMatchObject({ moves: [belt] });
    // bottom row GYRBGY shifted right once -> YGYRBG (no match possible with this alternating board)
    expect(rows(nextState.board)[5]).toBe('YGYRBG');
    expect(nextState.remainingMoves).toBe(4); // the belt costs nothing
  });

  it('the belt can trigger a cascade, numbered after the player cascade', () => {
    // row 1 = R R B R ; the belt (row 1, left) makes R R R? no — use right: R R B R -> R R R B
    const board = ['GBYG', 'RRBR', 'BGYB', 'YBGY'];
    const lv = level(board, { width: 4, height: 4, board, conveyors: [{ line: 'row', index: 1, direction: 'right' }], objectives: [{ type: 'collectColor', color: 'Y', count: 99 }], allowColumnMoves: true });
    const s = createGameState(lv);
    // a quiet player move elsewhere
    const { events } = applyMove(s, { line: 'row', index: 3, direction: 'left' });
    const types = events.map((e) => e.type);
    const ci = types.indexOf('CONVEYOR_SHIFTED');
    expect(ci).toBeGreaterThan(0);
    const after = matchEvents(events.slice(ci));
    expect(after.length).toBeGreaterThan(0);
    expect(after[0]!.cascadeIndex).toBe(matchEvents(events.slice(0, ci)).length + 1);
  });

  it('no belt tick once the delivery is complete', () => {
    const board = ['GBYG', 'RRBR', 'BGYB', 'YBGY'];
    const lv = level(board, { width: 4, height: 4, board, conveyors: [{ line: 'row', index: 3, direction: 'left' }], objectives: [{ type: 'collectColor', color: 'R', count: 3 }] });
    const s = createGameState(lv);
    // row 1 right: R R B R -> R R R B  => 3 red, won before the belt
    const { nextState, events } = applyMove(s, { line: 'row', index: 1, direction: 'right' });
    expect(nextState.status).toBe('won');
    expect(events.some((e) => e.type === 'CONVEYOR_SHIFTED')).toBe(false);
  });

  it('is deterministic and validates belts', () => {
    const lv = level(STABLE, { conveyors: [belt, { line: 'col', index: 0, direction: 'down' }], allowColumnMoves: false });
    const moves = [{ line: 'row', index: 2, direction: 'left' }, { line: 'row', index: 4, direction: 'right' }] as const;
    expect(JSON.stringify(replay(lv, [...moves]))).toBe(JSON.stringify(replay(lv, [...moves])));
    expect(validateLevel(lv, { checkWitness: false }).filter((i) => i.field.startsWith('conveyors'))).toEqual([]);
    const dup = level(STABLE, { conveyors: [belt, belt] });
    expect(validateLevel(dup, { checkWitness: false }).map((i) => i.field)).toContain('conveyors[1]');
  });
});
