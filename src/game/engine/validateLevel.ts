import { countTiles, parseToken } from './board';
import { findMatches } from './findMatches';
import { isValidSeed } from './rng';
import { isValidMove, lineCanShift, replay } from './applyMove';
import { objectiveKey } from './objectives';
import { COLORS, COMPATIBLE_RULE_VERSIONS, DEFAULT_COLOR_COUNT, MAX_BOARD, MAX_COLORS, MIN_BOARD, MIN_COLORS, type LevelDefinition, type LevelFile, type Move, type StableBoard } from './types';

export interface LevelIssue {
  levelId: number | null;
  field: string;
  message: string;
}

export const MAX_LEVELS = 999;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Structural + rule validation of one level (LEVEL_DATA_SPEC v2, GAME_RULES §8). */
export function validateLevel(raw: unknown, opts: { checkWitness?: boolean } = {}): LevelIssue[] {
  const issues: LevelIssue[] = [];
  if (!isObj(raw)) return [{ levelId: null, field: '(root)', message: 'level must be an object' }];
  const id = typeof raw.id === 'number' ? raw.id : null;
  const bad = (field: string, message: string) => issues.push({ levelId: id, field, message });

  if (!(typeof raw.id === 'number' && Number.isInteger(raw.id) && raw.id >= 1 && raw.id <= MAX_LEVELS)) bad('id', `must be integer 1–${MAX_LEVELS}`);
  if (!(typeof raw.name === 'string' && raw.name.length >= 1 && raw.name.length <= 40)) bad('name', 'must be 1–40 chars');
  const dimOk = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= MIN_BOARD && v <= MAX_BOARD;
  if (!dimOk(raw.width)) bad('width', `must be integer ${MIN_BOARD}–${MAX_BOARD}`);
  if (!dimOk(raw.height)) bad('height', `must be integer ${MIN_BOARD}–${MAX_BOARD}`);
  const W = dimOk(raw.width) ? (raw.width as number) : 6;
  const H = dimOk(raw.height) ? (raw.height as number) : 6;
  const colors = raw.colors === undefined ? DEFAULT_COLOR_COUNT : raw.colors;
  if (!(typeof colors === 'number' && Number.isInteger(colors) && colors >= MIN_COLORS && colors <= MAX_COLORS)) bad('colors', `must be integer ${MIN_COLORS}–${MAX_COLORS}`);
  const palette = new Set<string>(COLORS.slice(0, typeof colors === 'number' ? colors : DEFAULT_COLOR_COUNT));
  if (!(typeof raw.moveLimit === 'number' && Number.isInteger(raw.moveLimit) && raw.moveLimit >= 1 && raw.moveLimit <= 99)) bad('moveLimit', 'must be integer 1–99');
  if (!isValidSeed(raw.seed)) bad('seed', 'must be integer 1..4294967295');
  if (typeof raw.allowColumnMoves !== 'boolean') bad('allowColumnMoves', 'must be boolean');

  let grid: StableBoard | null = null;
  if (!Array.isArray(raw.board) || raw.board.length !== H) bad('board', `must have ${H} rows`);
  else {
    let ok = true;
    raw.board.forEach((row, r) => {
      if (typeof row !== 'string' || row.length !== W) {
        bad(`board[${r}]`, `must be a ${W}-char string`);
        ok = false;
      } else if (![...row].every((ch) => parseToken(ch) && (/[12#]/.test(ch) || palette.has(ch.toUpperCase())))) {
        bad(`board[${r}]`, `only ${[...palette].join('/')} (lowercase = frozen), 1/2 (tape crate), # (hole) allowed`);
        ok = false;
      }
    });
    if (ok) {
      grid = (raw.board as string[]).map((s) => [...s].map((ch) => parseToken(ch)!));
      const holes = countTiles(grid, (t) => t.kind === 'void');
      if (holes > (W * H) / 3) bad('board', 'at most a third of the cells may be holes');
      // v2.2 locks
      if (raw.locks !== undefined) {
        if (!Array.isArray(raw.locks)) bad('locks', 'must be an array of {r,c}');
        else {
          const seenLock = new Set<string>();
          raw.locks.forEach((p, i) => {
            const t = isObj(p) && Number.isInteger(p.r) && Number.isInteger(p.c) ? grid![p.r as number]?.[p.c as number] : undefined;
            if (!t || t.kind !== 'parcel' || t.ice) return bad(`locks[${i}]`, 'must point at a plain (non-frozen) parcel');
            const k = `${p.r},${p.c}`;
            if (seenLock.has(k)) bad(`locks[${i}]`, 'duplicate lock');
            seenLock.add(k);
            t.lock = true;
          });
        }
      }
      const m = findMatches(grid);
      if (m.length > 0) bad('board', `initial board has ${m.length} matched cells (must be stable)`);
    }
  }

  // v2.2 conveyors: any row/column (columns are allowed even when the player cannot slide columns)
  if (raw.conveyors !== undefined) {
    if (!Array.isArray(raw.conveyors) || raw.conveyors.length > 4) bad('conveyors', 'must be an array of at most 4 belts');
    else {
      const seenBelt = new Set<string>();
      raw.conveyors.forEach((m, i) => {
        if (!isValidMove(m, true, W, H)) return bad(`conveyors[${i}]`, 'must be {line,index,direction} inside the board');
        const mv = m as Move;
        const k = `${mv.line}${mv.index}`;
        if (seenBelt.has(k)) bad(`conveyors[${i}]`, 'one belt per line');
        seenBelt.add(k);
        if (grid && !lineCanShift(grid, mv)) bad(`conveyors[${i}]`, 'belt line needs at least 2 movable cells');
      });
    }
  }

  if (!Array.isArray(raw.objectives) || raw.objectives.length < 1 || raw.objectives.length > 3) bad('objectives', 'must have 1–3 objectives');
  else {
    const seen = new Set<string>();
    raw.objectives.forEach((o, i) => {
      if (!isObj(o)) return bad(`objectives[${i}]`, 'must be an object');
      if (!(typeof o.count === 'number' && Number.isInteger(o.count) && o.count > 0)) bad(`objectives[${i}].count`, 'must be positive integer');
      if (o.type === 'collectColor') {
        if (!palette.has(o.color as string)) bad(`objectives[${i}].color`, 'colour not in this level\'s palette');
      } else if (o.type === 'clearCrates') {
        if (grid && typeof o.count === 'number' && o.count > countTiles(grid, (t) => t.kind === 'crate'))
          bad(`objectives[${i}].count`, 'more crates required than exist on the board');
      } else if (o.type === 'openLocks') {
        if (grid && typeof o.count === 'number' && o.count > countTiles(grid, (t) => t.kind === 'parcel' && !!t.lock))
          bad(`objectives[${i}].count`, 'more locks required than exist on the board');
      } else if (o.type === 'breakIce') {
        if (grid && typeof o.count === 'number' && o.count > countTiles(grid, (t) => t.kind === 'parcel' && !!t.ice))
          bad(`objectives[${i}].count`, 'more ice required than exists on the board');
      } else return bad(`objectives[${i}]`, 'type must be collectColor | clearCrates | breakIce | openLocks');
      const k = objectiveKey(o as never);
      if (seen.has(k)) bad(`objectives[${i}]`, 'duplicate objective');
      seen.add(k);
    });
  }

  if (!Array.isArray(raw.witnessMoves)) bad('witnessMoves', 'must be an array');
  else {
    raw.witnessMoves.forEach((m, i) => {
      if (!isValidMove(m, raw.allowColumnMoves === true, W, H)) bad(`witnessMoves[${i}]`, 'invalid move for this level');
    });
    if (typeof raw.moveLimit === 'number' && raw.witnessMoves.length > raw.moveLimit) bad('witnessMoves', 'longer than moveLimit');
  }

  if (issues.length === 0 && opts.checkWitness !== false) {
    const level = raw as unknown as LevelDefinition;
    try {
      const a = replay(level, level.witnessMoves);
      if (a.state.status !== 'won') bad('witnessMoves', `witness replay ended with status=${a.state.status}`);
      const b = replay(level, level.witnessMoves);
      if (JSON.stringify(a) !== JSON.stringify(b)) bad('witnessMoves', 'replay is not deterministic');
    } catch (e) {
      bad('witnessMoves', `engine error during replay: ${(e as Error).message}`);
    }
  }
  return issues;
}

export function validateLevelFile(raw: unknown, opts: { checkWitness?: boolean } = {}): LevelIssue[] {
  if (!isObj(raw)) return [{ levelId: null, field: '(root)', message: 'file must be an object' }];
  const issues: LevelIssue[] = [];
  if (!(COMPATIBLE_RULE_VERSIONS as readonly unknown[]).includes(raw.ruleVersion))
    issues.push({ levelId: null, field: 'ruleVersion', message: `must be one of ${COMPATIBLE_RULE_VERSIONS.join(', ')}` });
  if (!Array.isArray(raw.levels) || raw.levels.length === 0) {
    issues.push({ levelId: null, field: 'levels', message: 'must be a non-empty array' });
    return issues;
  }
  const ids = new Set<unknown>();
  for (const l of raw.levels) {
    if (isObj(l)) {
      if (ids.has(l.id)) issues.push({ levelId: Number(l.id), field: 'id', message: 'duplicate id' });
      ids.add(l.id);
    }
    issues.push(...validateLevel(l, opts));
  }
  return issues;
}

/** App loader: rejects the file if anything structural is invalid. */
export function loadLevelFile(raw: unknown): LevelFile {
  const issues = validateLevelFile(raw, { checkWitness: false });
  if (issues.length > 0) throw new Error('Invalid level data:\n' + issues.map((i) => `  [L${i.levelId ?? '-'}] ${i.field}: ${i.message}`).join('\n'));
  return raw as LevelFile;
}
