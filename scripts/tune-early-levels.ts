/**
 * §5.1 tuning search for the early levels (single collectColor goal). For each level and each candidate
 * move limit / colour count, the player models play full trajectories with an unreachable target; a level
 * with target T is then won at the first move where the goal colour reached T (refills are seeded, so the
 * trajectory does not depend on T). Prints the candidates that meet the spec bands, closest to the current
 * level first. Usage: bun scripts/tune-early-levels.ts [from] [to] [runs]
 */
import raw from '../src/game/data/levels.v2.json';
import { applyMove, createGameState, loadLevelFile, stateMoves, type GameState, type LevelDefinition } from '../src/game/engine';
import { starsFor } from '../src/shared/stars';
import { casual, hintMove, type Policy } from './sim-lib';

const [from = 1, to = 10, runs = 300] = process.argv.slice(2).map(Number);
const LEVELS = loadLevelFile(raw).levels.filter((l) => l.id >= from && l.id <= to);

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

/** Goal-colour total after each move (index k = after k+1 moves). */
function trajectory(level: LevelDefinition, policy: Policy, seed: number, steps: number): number[] {
  const rnd = mulberry(seed);
  const o = level.objectives[0]!;
  if (o.type !== 'collectColor') throw new Error('single collectColor levels only');
  let s: GameState = createGameState({ ...level, moveLimit: steps, objectives: [{ ...o, count: 99999 }] });
  const out: number[] = [];
  while (s.status === 'ready' && stateMoves(s).length) {
    s = applyMove(s, policy(s, rnd)).nextState;
    out.push(s.progress.collected[o.color]);
  }
  return out;
}

/** Spec bands per level (CRAZYGAMES_FIX_SPEC §5.1). */
function band(id: number) {
  if (id === 1) return { win: [0.85, 1], three: [0, 1], hint: [0.6, 0.8] };
  if (id <= 5) return { win: [0.8, 0.9], three: [0.3, 0.5], hint: [0.45, 1] };
  return { win: [0.7, 0.85], three: [0.1, 0.45], hint: [0.45, 1] };
}

for (const level of LEVELS) {
  const o = level.objectives[0]!;
  if (o.type !== 'collectColor' || level.objectives.length > 1) continue;
  const b = band(level.id);
  const colorOptions = (level.colors ?? 4) === 3 ? [3, 4] : [level.colors ?? 4];
  const found: { score: number; line: string }[] = [];
  for (const colors of colorOptions) {
    const maxMoves = level.moveLimit + (level.id <= 2 ? 3 : 2);
    const lv = { ...level, colors };
    const C = Array.from({ length: runs }, (_, i) => trajectory(lv, casual, 7000 + i, maxMoves));
    const H = trajectory(lv, (s) => hintMove(s), 1, maxMoves);
    for (let moves = Math.max(5, level.moveLimit - 1); moves <= maxMoves; moves++) {
      if (level.id === 1 && moves > 10) continue;
      for (let count = Math.round(o.count * 0.4); count <= Math.round(o.count * 1.8); count++) {
        let wins = 0, threes = 0;
        const gains: number[] = [];
        for (const tr of C) {
          const k = tr.findIndex((v, i) => i < moves && v >= count);
          if (k >= 0) { wins++; if (starsFor(moves, moves - (k + 1)) === 3) threes++; }
          for (let i = 0; i < Math.min(moves, tr.length); i++) gains.push(tr[i]! - (i ? tr[i - 1]! : 0));
        }
        const hk = H.findIndex((v, i) => i < moves && v >= count);
        const win = wins / runs, three = threes / runs, hint = hk < 0 ? 2 : (hk + 1) / moves;
        if (win < b.win[0]! || win > b.win[1]! || three < b.three[0]! || three > b.three[1]! || hint < b.hint[0]! || hint > b.hint[1]!) continue;
        const m = gains.reduce((a, x) => a + x, 0) / gains.length;
        const cv = Math.sqrt(gains.reduce((a, x) => a + (x - m) ** 2, 0) / gains.length) / m;
        // closest to today's level; fewer moves changes and the same colours preferred; lower spread breaks ties
        const score = Math.abs(count - o.count) / o.count + Math.abs(moves - level.moveLimit) * 0.15 + (colors !== (level.colors ?? 4) ? 0.25 : 0) + cv * 0.1;
        found.push({ score, line: `L${level.id} colors=${colors} moves=${moves} count=${count} | casual win ${(win * 100).toFixed(0)}% 3★ ${(three * 100).toFixed(0)}% | hint ${hk + 1}/${moves} | gain cv ${cv.toFixed(2)}` });
      }
    }
  }
  found.sort((a, b) => a.score - b.score);
  console.log(`\nL${level.id} now: colors=${level.colors ?? 4} moves=${level.moveLimit} count=${o.count}`);
  for (const f of found.slice(0, 5)) console.log('  ' + f.line);
  if (!found.length) console.log('  (no candidate inside the bands)');
}
