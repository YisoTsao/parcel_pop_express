/**
 * Level Solver / analyser on top of the real engine (LEVEL_SOLVER_SPEC §1: never re-implements rules).
 *
 * Refills come from the level seed, so "solvable" has two meanings:
 *  - provably solvable for THIS seed: a concrete witness move list replays to `won`;
 *  - fair for a human who cannot see future refills: a refill-blind policy still wins
 *    on most *other* seeds for the same board (`seedWinRate`). Low values mean the level
 *    only works because of lucky refills.
 */
import {
  applyMove,
  COLORS,
  createGameState,
  levelMoves,
  stateMoves,
  objectiveHave,
  objectivesMet,
  replay,
  solve,
  xorshift32,
  type Color,
  type GameState,
  type LevelDefinition,
  type MatchEvent,
  type Move,
  type Objective,
  type Progress,
} from '../engine';

/** Any fixed non-zero state: the blind player imagines refills from this, i.e. ignores the real future. */
const DECOY_RNG = 0x2545f491;

export interface PolicyOptions {
  /** Reward for creating a rocket/bomb (teaches specials in the 16–30 band). */
  specialWeight?: number;
}

function need(o: Objective, p: Progress): number {
  return Math.max(0, o.count - objectiveHave(o, p));
}

/**
 * Refill-blind greedy: scores each move by the first clearing round only (what a player can see
 * on the board before letting go). Ties keep the fixed legal-move order, so it is deterministic.
 */
export function blindGreedyMove(state: GameState, moves: Move[], opts: PolicyOptions = {}): Move {
  const sw = opts.specialWeight ?? 2;
  const open = state.objectives.filter((o) => need(o, state.progress) > 0);
  const wantColor = new Set<Color>(open.flatMap((o) => (o.type === 'collectColor' ? [o.color] : [])));
  const wantCrates = open.some((o) => o.type === 'clearCrates');
  const wantIce = open.some((o) => o.type === 'breakIce');
  const wantLocks = open.some((o) => o.type === 'openLocks');
  const probe: GameState = { ...state, rngState: DECOY_RNG, remainingMoves: Math.max(2, state.remainingMoves) };
  let best = moves[0]!;
  let bestV = -Infinity;
  for (const m of moves) {
    const { events } = applyMove(probe, m);
    const first = events.find((e): e is MatchEvent => e.type === 'MATCH_REMOVED' && e.cascadeIndex === 1);
    let v = 0;
    if (first) {
      for (const c of first.colors) v += wantColor.has(c) ? 1 : 0.15;
      v += first.created.length * sw;
      v += first.crateHits.length * (wantCrates ? 2.5 : 0.3);
      v += first.thawed.length * (wantIce ? 2.5 : 0.3);
      v += first.blasts.length * 0.5;
      v += first.unlocked.length * (wantLocks ? 2.5 : 0.3);
    }
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return best;
}

export interface Playout {
  won: boolean;
  path: Move[];
  /** Progress after the whole run (moves keep being played after the goals are met when `untilEnd`). */
  progress: Progress;
  turnsUsed: number;
  maxCombo: number;
  specials: number;
}

/** Plays a level with the blind policy. With `untilEnd` the objectives are lifted so the run measures raw capacity. */
export function playBlind(level: LevelDefinition, opts: PolicyOptions & { untilEnd?: boolean } = {}): Playout {
  const lv: LevelDefinition = opts.untilEnd ? { ...level, objectives: level.objectives.map((o) => ({ ...o, count: 9999 })) } : level;
  const moves = levelMoves(level);
  let st = createGameState(lv);
  const path: Move[] = [];
  while (st.status === 'ready') {
    const m = blindGreedyMove(st, stateMoves(st, moves), opts);
    path.push(m);
    st = applyMove(st, m).nextState;
  }
  const won = objectivesMet(level.objectives, st.progress);
  return { won, path, progress: st.progress, turnsUsed: st.turn, maxCombo: st.maxCombo, specials: st.specialsCreated };
}

/** 32-bit integer hash (murmur3 finaliser). */
export function mix32(x: number): number {
  x = (x ^ (x >>> 16)) >>> 0;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x = (x ^ (x >>> 13)) >>> 0;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * Deterministic alternative seeds derived from a base value. Each one is hashed independently:
 * consecutive xorshift32 states would NOT be independent, because the game itself advances the
 * same xorshift32 stream (seed k+1 would just replay seed k's refills shifted by one draw).
 */
export function altSeeds(base: number, n: number, salt = 0x9e3779b9): number[] {
  const out: number[] = [];
  for (let i = 0; out.length < n; i++) {
    const s = mix32((mix32((base ^ salt) >>> 0) + Math.imul(i + 1, 0x9e3779b1)) >>> 0);
    if (s !== 0) out.push(s);
  }
  return out;
}

export function randomWinRate(level: LevelDefinition, runs: number): number {
  const moves = levelMoves(level);
  let wins = 0;
  let s = 0x9e3779b9;
  for (let i = 0; i < runs; i++) {
    let st = createGameState(level);
    while (st.status === 'ready') {
      s = xorshift32(s);
      const ms = stateMoves(st, moves);
      st = applyMove(st, ms[s % ms.length]!).nextState;
    }
    if (st.status === 'won') wins++;
  }
  return wins / runs;
}

export function seedWinRate(level: LevelDefinition, seeds: number[], opts: PolicyOptions = {}): number {
  let wins = 0;
  for (const seed of seeds) if (playBlind({ ...level, seed }, opts).won) wins++;
  return seeds.length ? wins / seeds.length : 0;
}

export interface ObjectiveSupply {
  objective: Objective;
  /** How many of this target are on the starting board. */
  onBoard: number;
  /** True when the board alone cannot satisfy it: refills (and so the seed) are required. */
  needsRefill: boolean;
}

export function objectiveSupply(level: LevelDefinition): ObjectiveSupply[] {
  const tokens = level.board.join('');
  return level.objectives.map((o) => {
    let onBoard = o.type === 'openLocks' ? (level.locks?.length ?? 0) : 0;
    for (const ch of tokens) {
      if (o.type === 'collectColor' && ch.toUpperCase() === o.color) onBoard++;
      else if (o.type === 'clearCrates' && (ch === '1' || ch === '2')) onBoard++;
      else if (o.type === 'breakIce' && ch !== ch.toUpperCase()) onBoard++;
    }
    return { objective: o, onBoard, needsRefill: o.count > onBoard };
  });
}

export type Difficulty = 'easy' | 'normal' | 'hard' | 'very hard' | 'luck-dependent';

export interface LevelAnalysis {
  id: number;
  witnessValid: boolean;
  witnessLength: number;
  /** Exhaustive search result for "win in fewer than minMoves". */
  quickWin: 'none' | 'found' | 'unknown';
  quickDepth: number;
  supply: ObjectiveSupply[];
  /** Blind greedy on the level's real seed. */
  blindWinsOwnSeed: boolean;
  /** Blind greedy over alternative seeds (refill luck removed). */
  seedWinRate: number;
  randomWinRate: number;
  difficulty: Difficulty;
}

export function classify(seedRate: number): Difficulty {
  if (seedRate >= 0.9) return 'easy';
  if (seedRate >= 0.7) return 'normal';
  if (seedRate >= 0.5) return 'hard';
  if (seedRate >= 0.3) return 'very hard';
  return 'luck-dependent';
}

export function analyzeLevel(
  level: LevelDefinition,
  opts: { seeds?: number; randomRuns?: number; quickDepth?: number; quickNodes?: number; specialWeight?: number } = {},
): LevelAnalysis {
  // held-out seeds: a different salt from the generator's calibration seeds
  const seeds = altSeeds(level.seed, opts.seeds ?? 24, 0x6a09e667);
  const policy = { specialWeight: opts.specialWeight };
  const w = replay(level, level.witnessMoves);
  const quickDepth = Math.min(opts.quickDepth ?? 2, level.moveLimit);
  const quick = quickDepth > 0 ? solve({ ...level, moveLimit: quickDepth }, { maxNodes: opts.quickNodes ?? 300_000, maxMs: 30_000 }) : null;
  const sr = seedWinRate(level, seeds, policy);
  return {
    id: level.id,
    witnessValid: w.state.status === 'won',
    witnessLength: level.witnessMoves.length,
    quickWin: !quick ? 'none' : quick.status === 'unsolvable' ? 'none' : quick.status === 'solvable' ? 'found' : 'unknown',
    quickDepth,
    supply: objectiveSupply(level),
    blindWinsOwnSeed: playBlind(level, policy).won,
    seedWinRate: sr,
    randomWinRate: randomWinRate(level, opts.randomRuns ?? 100),
    difficulty: classify(sr),
  };
}

export const ALL_COLORS = COLORS;
