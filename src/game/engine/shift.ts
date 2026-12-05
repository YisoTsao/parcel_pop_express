import { isFixed } from './board';
import type { Board, Cell, Move, Pos } from './types';

/** Cyclic shift of a list by exactly one cell. 'back' = towards index 0 (left/up). */
export function shiftCells<T>(cells: readonly T[], toward: 'back' | 'forward'): T[] {
  if (cells.length === 0) return [];
  if (toward === 'back') return [...cells.slice(1), cells[0] as T];
  return [cells[cells.length - 1] as T, ...cells.slice(0, -1)];
}

/** Kept for v1 naming: row shift by one. */
export function shiftRowCells<T>(row: readonly T[], direction: 'left' | 'right'): T[] {
  return shiftCells(row, direction === 'left' ? 'back' : 'forward');
}

/** Cells of a line in reading order (left→right or top→bottom). */
export function lineCells(move: Pick<Move, 'line' | 'index'>, width: number, height: number): Pos[] {
  return move.line === 'row'
    ? Array.from({ length: width }, (_, c) => ({ r: move.index, c }))
    : Array.from({ length: height }, (_, r) => ({ r, c: move.index }));
}

export interface Slide {
  from: Pos;
  to: Pos;
  /** True for the one tile that leaves one end of the loop and re-enters at the other. */
  wrap: boolean;
}

/**
 * v2.2 shift plan (GAME_RULES §2): the movable cells of the line (not holes, not locked)
 * form one loop in reading order; every tile on it steps one place along the loop.
 * Fixed cells stay put. With no fixed cells this is exactly the v2.0 cyclic shift.
 */
export function shiftPlan<T>(grid: readonly (readonly T[])[], move: Move, fixed: (t: T) => boolean): Slide[] {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const slots = lineCells(move, w, h).filter((p) => !fixed(grid[p.r]![p.c] as T));
  const n = slots.length;
  if (n < 2) return [];
  const back = move.direction === 'left' || move.direction === 'up';
  return slots.map((from, i) => {
    const j = back ? (i - 1 + n) % n : (i + 1) % n;
    return { from, to: slots[j]!, wrap: back ? i === 0 : i === n - 1 };
  });
}

/** Number of tiles that a shift of this line would move. */
export function movableCount<T>(grid: readonly (readonly T[])[], move: Pick<Move, 'line' | 'index'>, fixed: (t: T) => boolean): number {
  return lineCells(move, grid[0]?.length ?? 0, grid.length).filter((p) => !fixed(grid[p.r]![p.c] as T)).length;
}

/** Applies a shift plan to any grid (engine board or presenter piece grid). */
export function applyShiftWith<T>(grid: readonly (readonly T[])[], move: Move, fixed: (t: T) => boolean): T[][] {
  const out = grid.map((row) => row.slice());
  for (const s of shiftPlan(grid, move, fixed)) out[s.to.r]![s.to.c] = grid[s.from.r]![s.from.c] as T;
  return out;
}

/** Returns a new board with one row or column shifted by one along its movable cells (GAME_RULES §2). Tiles are moved, not copied. */
export function applyShift(board: Board, move: Move): Board {
  return applyShiftWith<Cell>(board, move, isFixed);
}
