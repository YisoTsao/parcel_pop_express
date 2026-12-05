/**
 * Difficulty ramp (levels 1..∞). Pure data + math; no RNG, no DOM.
 *
 * Bands follow the producer's plan (2026-12-04):
 *   1–5     5×5, 3 colours, row slides only
 *   6–15    6×6, 4 colours, column slides + chains
 *   16–30   6×6, 4 colours, special crates (rockets / bombs) as the focus
 *   31–50   6×6, 4 colours, wooden (tape) crate obstacles
 *   51–75   7×7, 5 colours, vertical conveyors          (rules v2.2: auto belts on 1–2 columns)
 *   76–100  7×7, 5 colours, frozen + locked crates      (rules v2.2: locked parcels)
 *   101–150 8×8, 5 colours, multiple delivery targets
 *   151+    irregular boards, 4–5 colours, mixed rules  (rules v2.2 holes; 6th colour: NOT IMPLEMENTED yet)
 *
 * Mechanics the engine does not have yet are listed in `pendingMechanics`; the generator
 * still produces a valid, solvable level for the band using the mechanics that exist.
 */

import type { Move } from '../engine';

export type PendingMechanic = 'sixthColor';

export interface LevelProfile {
  levelNumber: number;
  band: string;
  chapter: string;
  width: number;
  height: number;
  colors: number;
  allowColumnMoves: boolean;
  moveLimit: number;
  /** Number of collectColor objectives. */
  collectGoals: number;
  crates: { n: number; hp: 1 | 2 } | null;
  ice: { n: number } | null;
  /** v2.2 locked parcels to place. */
  locks: { n: number } | null;
  /** v2.2 automatic belts. */
  conveyors: Move[];
  /** v2.2 irregular board: `height` strings, '#' = hole, anything else = cell. */
  holes: string[] | null;
  /** Fraction of seeds on which a refill-blind greedy player must still win (higher = easier). */
  targetWinRate: number;
  /** Exhaustive check: no win in fewer than this many moves. */
  minMoves: number;
  /** Rewards special crates in the calibration policy (16–30 focus band). */
  specialsFocus: boolean;
  pendingMechanics: PendingMechanic[];
}

interface Band {
  from: number;
  to: number;
  band: string;
  chapter: string;
  size: [number, number];
  colors: number;
  cols: boolean;
  moves: [number, number];
  goals: [number, number];
  crates?: { n: [number, number]; hp2From: number };
  ice?: { n: [number, number] };
  locks?: { n: [number, number] };
  /** Belt columns; the second belt joins at t >= 0.2 of the band (level 56). */
  belts?: Move[];
  win: [number, number];
  specialsFocus?: boolean;
  pending: PendingMechanic[];
}

const BANDS: Band[] = [
  { from: 1, to: 5, band: '1-5', chapter: '新手倉庫', size: [5, 5], colors: 3, cols: false, moves: [8, 10], goals: [1, 1], win: [0.95, 0.8], pending: [] },
  { from: 6, to: 15, band: '6-15', chapter: '縱橫轉運', size: [6, 6], colors: 4, cols: true, moves: [10, 14], goals: [1, 2], win: [0.9, 0.7], pending: [] },
  { from: 16, to: 30, band: '16-30', chapter: '特殊貨箱', size: [6, 6], colors: 4, cols: true, moves: [12, 16], goals: [1, 2], win: [0.85, 0.65], specialsFocus: true, pending: [] },
  { from: 31, to: 50, band: '31-50', chapter: '木箱障礙', size: [6, 6], colors: 4, cols: true, moves: [14, 18], goals: [1, 1], crates: { n: [4, 10], hp2From: 0.4 }, win: [0.85, 0.6], pending: [] },
  {
    from: 51, to: 75, band: '51-75', chapter: '輸送帶區', size: [7, 7], colors: 5, cols: true, moves: [16, 20], goals: [1, 2], crates: { n: [3, 8], hp2From: 0.5 }, win: [0.85, 0.6], pending: [],
    belts: [{ line: 'col', index: 1, direction: 'down' }, { line: 'col', index: 5, direction: 'up' }],
  },
  { from: 76, to: 100, band: '76-100', chapter: '冷凍倉', size: [7, 7], colors: 5, cols: true, moves: [18, 22], goals: [1, 1], ice: { n: [5, 12] }, locks: { n: [2, 6] }, win: [0.8, 0.6], pending: [] },
  { from: 101, to: 150, band: '101-150', chapter: '大型訂單', size: [8, 8], colors: 5, cols: true, moves: [20, 25], goals: [2, 3], crates: { n: [0, 8], hp2From: 0.5 }, win: [0.8, 0.55], pending: [] },
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function levelProfile(levelNumber: number): LevelProfile {
  if (!Number.isInteger(levelNumber) || levelNumber < 1) throw new Error(`level number must be a positive integer, got ${levelNumber}`);
  const band = BANDS.find((b) => levelNumber >= b.from && levelNumber <= b.to);
  if (!band) return lateProfile(levelNumber);
  const span = Math.max(1, band.to - band.from);
  const t = (levelNumber - band.from) / span;
  // every 5th level inside a band is a small "breather" (easier) to avoid a monotone wall
  const breather = (levelNumber - band.from) % 5 === 4 && levelNumber !== band.to;
  const win = breather ? Math.min(0.95, lerp(band.win[0], band.win[1], t) + 0.1) : lerp(band.win[0], band.win[1], t);
  const goals = Math.round(lerp(band.goals[0], band.goals[1], t));
  const crates = band.crates ? Math.round(lerp(band.crates.n[0], band.crates.n[1], t)) : 0;
  const belts = band.belts ? band.belts.slice(0, t >= 0.2 ? 2 : 1) : [];
  return {
    levelNumber,
    band: band.band,
    chapter: band.chapter,
    width: band.size[0],
    height: band.size[1],
    colors: band.colors,
    allowColumnMoves: band.cols,
    moveLimit: Math.round(lerp(band.moves[0], band.moves[1], t)),
    collectGoals: Math.max(1, goals),
    crates: band.crates && crates > 0 ? { n: crates, hp: t >= band.crates.hp2From ? 2 : 1 } : null,
    ice: band.ice ? { n: Math.round(lerp(band.ice.n[0], band.ice.n[1], t)) } : null,
    locks: band.locks ? { n: Math.round(lerp(band.locks.n[0], band.locks.n[1], t)) } : null,
    conveyors: belts.map((m) => ({ ...m })),
    holes: null,
    targetWinRate: Math.round(win * 100) / 100,
    minMoves: levelNumber <= 2 ? 2 : 3,
    specialsFocus: !!band.specialsFocus,
    pendingMechanics: band.pending,
  };
}

/** Hole masks for 8×8 irregular boards (151+), cycled. Symmetric so both slide directions feel fair. */
export const HOLE_MASKS: string[][] = [
  ['##....##', '#......#', '........', '........', '........', '........', '#......#', '##....##'],
  ['........', '........', '...##...', '..####..', '..####..', '...##...', '........', '........'],
  ['#......#', '........', '..#..#..', '........', '........', '..#..#..', '........', '#......#'],
  ['###..###', '#......#', '........', '........', '........', '........', '#......#', '###..###'],
  ['........', '.#....#.', '........', '...##...', '...##...', '........', '.#....#.', '........'],
];

/** 151+: mixed rules on irregular 8×8 boards. Cycles 4 → 5 colours, crate/ice/lock mixes and hole shapes. */
function lateProfile(n: number): LevelProfile {
  const k = (n - 151) % 10;
  const colors = k < 5 ? 4 : 5;
  return {
    levelNumber: n,
    band: '151+',
    chapter: '混合挑戰',
    width: 8,
    height: 8,
    colors,
    allowColumnMoves: true,
    moveLimit: 22 + (k % 4),
    collectGoals: 1 + (k % 2),
    crates: { n: 4 + (k % 5), hp: k >= 5 ? 2 : 1 },
    ice: k % 3 === 0 ? null : { n: 4 + k },
    locks: k % 2 === 1 ? { n: 2 + (k % 3) } : null,
    conveyors: k % 4 === 3 ? [{ line: 'row', index: 4, direction: 'right' }] : [],
    holes: HOLE_MASKS[k % HOLE_MASKS.length]!,
    targetWinRate: k === 9 ? 0.7 : 0.6,
    minMoves: 3,
    specialsFocus: false,
    pendingMechanics: ['sixthColor'],
  };
}

export const BAND_RANGES = BANDS.map((b) => ({ from: b.from, to: b.to, band: b.band, chapter: b.chapter }));
