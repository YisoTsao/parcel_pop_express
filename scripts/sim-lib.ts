/** Shared player models for scripts/difficulty-sim.ts and scripts/tune-early-levels.ts (§5.1). */
import { applyMove, createGameState, objectiveHave, remainingNeed, stateMoves, type GameState, type LevelDefinition, type Move } from '../src/game/engine';
import { starsFor } from '../src/shared/stars';

/** Small deterministic RNG for the policies (not the game's). */
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const goalHave = (s: GameState) => s.objectives.reduce((n, o) => n + Math.min(objectiveHave(o, s.progress), o.count), 0);

export type Policy = (s: GameState, rnd: () => number) => Move;
const pick = <T>(xs: T[], rnd: () => number) => xs[Math.floor(rnd() * xs.length)]!;
export const random: Policy = (s, rnd) => pick(stateMoves(s), rnd);
export const hintMove = (s: GameState): Move =>
  stateMoves(s).map((move) => { const next = applyMove(s, move).nextState; return { move, score: remainingNeed(next) - next.comboCount * 0.01 }; }).sort((a, b) => a.score - b.score)[0]!.move;
/**
 * The "ordinary player" (§5.1): reads the order and goes for matches that contain the goal colour, but
 * does not look for the best one — it picks uniformly among them; with none on offer it takes any
 * match, and with no match at all a random move.
 */
export const casual: Policy = (s, rnd) => {
  const tried = stateMoves(s).map((move) => ({ move, next: applyMove(s, move).nextState }));
  const goal = tried.filter((x) => goalHave(x.next) > goalHave(s));
  if (goal.length) return pick(goal, rnd).move;
  const matching = tried.filter((x) => x.next.comboCount > 0);
  return pick(matching.length ? matching : tried, rnd).move;
};

export interface Run { won: boolean; stars: number; used: number; gains: number[] }
export function play(level: LevelDefinition, policy: Policy, seed: number): Run {
  const rnd = mulberry(seed);
  let s = createGameState(level);
  const gains: number[] = [];
  while (s.status === 'ready') {
    const before = goalHave(s);
    s = applyMove(s, policy(s, rnd)).nextState;
    gains.push(goalHave(s) - before);
  }
  const won = s.status === 'won';
  return { won, stars: won ? starsFor(level.moveLimit, s.remainingMoves, level.id) : 0, used: level.moveLimit - s.remainingMoves, gains };
}

