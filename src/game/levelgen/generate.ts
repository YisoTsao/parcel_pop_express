/**
 * Level Generator. Deterministic: same (profile, id, seed) → byte-identical level.
 *
 * For each candidate seed:
 *  1. build a stable board for the profile (size, palette, crates, ice);
 *  2. play the refill-blind greedy policy on K seeds with goals lifted, recording what it delivers;
 *  3. pick targets as a quantile of those deliveries so that the policy still wins on at least
 *     `targetWinRate` of the seeds (multi-goal levels are checked jointly — every goal must be met);
 *  4. use a seed the policy wins on as the level seed, and its move list as the witness
 *     (a real replay to `won` = proof of solvability with the actual refill sequence).
 * Runs in the browser too (daily challenge) — no Node APIs here.
 */
import {
  COLORS,
  findMatches,
  objectiveHave,
  parseBoardRows,
  replay,
  validateLevel,
  xorshift32,
  type Color,
  type LevelDefinition,
  type Objective,
  type Pos,
  type Progress,
} from '../engine';
import { altSeeds, playBlind, seedWinRate } from './analyze';
import type { LevelProfile } from './ramp';

export interface GenerateOptions {
  /** Seeds used for calibration (more = more robust, slower). */
  calibrationSeeds?: number;
  /** Candidate boards to try before giving up. */
  maxTries?: number;
  /** Extra held-out seeds; the level is rejected if the blind player's win rate there drops below bar − 0.1. */
  holdoutSeeds?: number;
  name?: string;
  hint?: string;
}

export interface GeneratedLevel {
  level: LevelDefinition;
  /** Joint win rate of the blind policy over the calibration seeds with the final targets. */
  calibratedWinRate: number;
  tries: number;
}

function makeRng(seed: number) {
  let s = seed >>> 0 || 1;
  return (n: number) => {
    s = xorshift32(s);
    return s % n;
  };
}

export interface BoardDraft {
  board: string[];
  locks: Pos[];
}

export function makeBoard(p: LevelProfile, seed: number): BoardDraft | null {
  const rnd = makeRng(seed);
  const palette = COLORS.slice(0, p.colors);
  const g: string[][] = Array.from({ length: p.height }, (_, r) =>
    Array.from({ length: p.width }, (_, c) => (p.holes?.[r]?.[c] === '#' ? '#' : palette[rnd(palette.length)]!)),
  );
  const locks: Pos[] = [];
  const locked = (r: number, c: number) => locks.some((l) => l.r === r && l.c === c);
  const plain = (lo: number) => {
    const out: [number, number][] = [];
    for (let r = lo; r < p.height; r++) for (let c = 0; c < p.width; c++) if (/[A-Z]/.test(g[r]![c]!) && !locked(r, c)) out.push([r, c]);
    return out;
  };
  // obstacles sit in the lower 2/3 so early moves can reach them
  const lo = Math.floor(p.height / 3);
  if (p.crates) {
    for (let i = 0; i < p.crates.n; i++) {
      const cells = plain(lo);
      if (!cells.length) return null;
      const [r, c] = cells[rnd(cells.length)]!;
      g[r]![c] = String(p.crates.hp);
    }
  }
  if (p.ice) {
    for (let i = 0; i < p.ice.n; i++) {
      const cells = plain(1);
      if (!cells.length) return null;
      const [r, c] = cells[rnd(cells.length)]!;
      g[r]![c] = g[r]![c]!.toLowerCase();
    }
  }
  if (p.locks) {
    for (let i = 0; i < p.locks.n; i++) {
      const cells = plain(1);
      if (!cells.length) return null;
      const [r, c] = cells[rnd(cells.length)]!;
      locks.push({ r, c });
    }
    locks.sort((a, b) => a.r - b.r || a.c - b.c);
  }
  for (let guard = 0; guard < 800; guard++) {
    const m = findMatches(parseBoardRows(g.map((row) => row.join('')), locks));
    if (m.length === 0) return { board: g.map((row) => row.join('')), locks };
    const at = m[rnd(m.length)]!;
    const cur = g[at.r]![at.c]!;
    const col = palette[rnd(palette.length)]!;
    g[at.r]![at.c] = cur === cur.toUpperCase() ? col : col.toLowerCase();
  }
  return null;
}

function pickGoalColors(p: LevelProfile, board: string[], seed: number): Color[] {
  const rnd = makeRng(seed ^ 0x51ed270b);
  const palette = [...COLORS.slice(0, p.colors)];
  // prefer colours that are common on the board, with a seeded shuffle for variety
  const count = (c: string) => board.join('').split('').filter((ch) => ch === c).length;
  const ranked = palette.map((c) => ({ c, k: count(c) * 4 + rnd(7) })).sort((a, b) => b.k - a.k);
  return ranked.slice(0, Math.min(p.collectGoals, palette.length)).map((x) => x.c);
}

function delivered(o: Objective, pr: Progress): number {
  return objectiveHave(o, pr);
}

/** Quantile with q in [0,1] over an ascending-sorted copy. */
function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))]!;
}

export function generateLevel(p: LevelProfile, id: number, baseSeed: number, opts: GenerateOptions = {}): GeneratedLevel {
  const K = opts.calibrationSeeds ?? 24;
  const maxTries = opts.maxTries ?? 40;
  const policy = { specialWeight: p.specialsFocus ? 3.5 : 2 };
  const reasons: Record<string, number> = {};
  const fail = (k: string) => (reasons[k] = (reasons[k] ?? 0) + 1);

  for (let t = 0; t < maxTries; t++) {
    const candSeed = xorshift32((baseSeed + t * 0x9e3779b1) >>> 0 || 1);
    const draft = makeBoard(p, candSeed ^ 0x5bd1e995);
    if (!draft) {
      fail('board');
      continue;
    }
    const board = draft.board;
    const goalColors = pickGoalColors(p, board, candSeed);
    const obstacles: Objective[] = [
      ...(p.crates ? [{ type: 'clearCrates', count: p.crates.n } as Objective] : []),
      ...(p.ice ? [{ type: 'breakIce', count: p.ice.n } as Objective] : []),
      ...(p.locks ? [{ type: 'openLocks', count: p.locks.n } as Objective] : []),
    ];
    // keep at least one delivery (colour) goal: it is what the truck carries away
    const shape: Objective[] = [
      ...obstacles.slice(0, 3 - Math.min(1, goalColors.length)),
      ...goalColors.map((color) => ({ type: 'collectColor', color, count: 1 }) as Objective),
    ].slice(0, 3);
    const base: LevelDefinition = {
      id,
      name: opts.name ?? `${p.chapter} ${p.levelNumber}`,
      width: p.width,
      height: p.height,
      colors: p.colors,
      moveLimit: p.moveLimit,
      seed: candSeed,
      allowColumnMoves: p.allowColumnMoves,
      board,
      ...(draft.locks.length ? { locks: draft.locks } : {}),
      ...(p.conveyors.length ? { conveyors: p.conveyors.map((m) => ({ ...m })) } : {}),
      objectives: shape,
      witnessMoves: [],
      ...(opts.hint ? { hint: opts.hint } : {}),
    };
    if (validateLevel(base, { checkWitness: false }).length) {
      fail('invalid');
      continue;
    }

    // 2. what the blind player delivers on K seeds when it plays the full move budget
    const seeds = [candSeed, ...altSeeds(candSeed, K - 1)];
    const runs = seeds.map((seed) => playBlind({ ...base, seed }, { ...policy, untilEnd: true }).progress);

    // 3. targets: highest quantile whose joint win rate still meets the profile's bar
    let found: Objective[] | null = null;
    let joint = 0;
    for (let q = 1 - p.targetWinRate; q >= 0; q -= 0.05) {
      const cand = shape.map((o) => {
        const v = quantile(runs.map((pr) => delivered(o, pr)), q);
        return { ...o, count: o.type === 'collectColor' ? Math.floor(v * 0.95) : v };
      });
      if (cand.some((o) => o.count < 1)) continue;
      joint = runs.filter((pr) => cand.every((o) => delivered(o, pr) >= o.count)).length / runs.length;
      if (joint >= p.targetWinRate) {
        found = cand;
        break;
      }
    }
    if (!found) {
      fail('calibration');
      continue;
    }
    // tighten: quantiles are coarse with few seeds, so raise each colour goal one by one while the joint rate holds
    let objectives: Objective[] = found;
    const jointOf = (objs: Objective[]) => runs.filter((pr) => objs.every((o) => delivered(o, pr) >= o.count)).length / runs.length;
    for (let i = 0; i < objectives.length; i++) {
      if (objectives[i]!.type !== 'collectColor') continue;
      for (;;) {
        const up: Objective[] = objectives.map((o, j) => (j === i ? { ...o, count: o.count + 1 } : o));
        // keep a safety margin: calibration seeds over-fit, held-out seeds score a bit lower
        if (jointOf(up) < Math.min(1, p.targetWinRate + 0.07)) break;
        objectives = up;
      }
    }
    joint = jointOf(objectives);
    // obstacle goals must ask for a meaningful share of the obstacles on the board
    const onBoard = (o: Objective) => (o.type === 'clearCrates' ? p.crates!.n : o.type === 'breakIce' ? p.ice!.n : p.locks!.n);
    if (objectives.some((o) => o.type !== 'collectColor' && o.count < Math.ceil(onBoard(o) * 0.6))) {
      fail('obstaclesTooHard');
      continue;
    }
    // collect goals must need more than the opening board can give (so chains/refills matter) except in the tutorial band
    const minCollect = p.levelNumber <= 5 ? 6 : 10;
    if (objectives.some((o) => o.type === 'collectColor' && o.count < minCollect)) {
      fail('tooEasy');
      continue;
    }

    // 4. level seed = first calibration seed the policy wins on; its path is the witness
    for (const seed of seeds) {
      const lv: LevelDefinition = { ...base, seed, objectives };
      const play = playBlind(lv, policy);
      if (!play.won) continue;
      const r = replay(lv, play.path);
      if (r.state.status !== 'won') continue;
      const level: LevelDefinition = { ...lv, witnessMoves: play.path.slice(0, r.state.turn) };
      if (validateLevel(level).length) {
        fail('witnessInvalid');
        break;
      }
      if (opts.holdoutSeeds) {
        const held = seedWinRate(level, altSeeds(seed, opts.holdoutSeeds, 0x3c6ef372), policy);
        if (held < Math.max(0.5, p.targetWinRate - 0.1)) {
          fail('holdout');
          break;
        }
      }
      return { level, calibratedWinRate: joint, tries: t + 1 };
    }
    fail('noWinningSeed');
  }
  throw new Error(`could not generate level ${id} (profile ${p.band} #${p.levelNumber}): ${JSON.stringify(reasons)}`);
}
