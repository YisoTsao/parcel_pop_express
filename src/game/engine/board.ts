import { COLORS, type Board, type Cell, type Color, type Pos, type StableBoard, type Tile } from './types';

const COLOR_SET = new Set<string>(COLORS);

/** Token grammar for level boards (LEVEL_DATA_SPEC v2). */
export function parseToken(ch: string): Tile | null {
  if (COLOR_SET.has(ch)) return { kind: 'parcel', color: ch as Color };
  const up = ch.toUpperCase();
  if (ch !== up && COLOR_SET.has(up)) return { kind: 'parcel', color: up as Color, ice: true };
  if (ch === '1' || ch === '2') return { kind: 'crate', hp: Number(ch) };
  if (ch === '#') return { kind: 'void' };
  return null;
}

/** Inverse of parseToken for plain tiles; specials use * (rocketRow) | (rocketCol) @ (bomb) suffix-free debug form. */
export function tileToken(t: Cell): string {
  if (!t) return '.';
  if (t.kind === 'void') return '#';
  if (t.kind === 'crate') return String(t.hp);
  const base = t.ice ? t.color.toLowerCase() : t.color;
  if (t.lock) return `[${base}]`;
  if (!t.special) return base;
  return t.special === 'bomb' ? '@' : t.special === 'rocketRow' ? '-' : '|';
}

export function parseBoardRows(rows: string[], locks: readonly Pos[] = []): StableBoard {
  const board = rows.map((row, r) =>
    row.split('').map((ch, c) => {
      const t = parseToken(ch);
      if (!t) throw new Error(`invalid board token '${ch}' at ${r},${c}`);
      return t;
    }),
  );
  for (const p of locks) {
    const t = board[p.r]?.[p.c];
    if (!t || t.kind !== 'parcel' || t.ice) throw new Error(`lock at ${p.r},${p.c} must sit on a plain parcel`);
    t.lock = true;
  }
  return board;
}

/** v2.2: cells that never move with a line shift and never fall: holes and locked parcels. */
export function isFixed(t: Cell): boolean {
  return !!t && (t.kind === 'void' || (t.kind === 'parcel' && !!t.lock));
}
export function isVoid(t: Cell): boolean {
  return !!t && t.kind === 'void';
}

export function boardToRows(board: Board): string[] {
  return board.map((row) => row.map(tileToken).join(''));
}

export function cloneTile<T extends Tile>(t: T): T {
  return { ...t };
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => row.map((t) => (t ? cloneTile(t) : null)));
}

export function isStable(board: Board): board is StableBoard {
  const w = board[0]?.length ?? 0;
  return board.length > 0 && board.every((row) => row.length === w && row.every((c) => c !== null));
}

/** A tile that can take part in a colour line. */
export function matchColor(t: Cell): Color | null {
  return t && t.kind === 'parcel' && !t.ice ? t.color : null;
}

export function countTiles(board: Board, pred: (t: Tile) => boolean): number {
  let n = 0;
  for (const row of board) for (const t of row) if (t && pred(t)) n++;
  return n;
}
