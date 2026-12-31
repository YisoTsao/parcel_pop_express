/**
 * QA 2026-12-31 (M2): level-1 variants after the two forced tutorial moves, and a before/after table of levels
 * 1–15. "Ordinary player" = scripts/sim-lib.ts `casual`; "greedy" = the refill-blind player over 64 other seeds.
 * Usage: bun scripts/first-levels-report.ts <old levels.json> [runs]
 */
import { readFileSync } from 'node:fs';
import { applyMove, createGameState, levelMoves, stateMoves, type GameState, type LevelDefinition } from '../src/game/engine';
import { altSeeds, blindGreedyMove, playBlind, seedWinRate } from '../src/game/levelgen/analyze';
import { tutorialMoves } from '../src/game/tutorial';
import { starsFor } from '../src/shared/stars';
import { bestMove } from '../src/game/hintMove';
import { casual, play } from './sim-lib';

const load = (file: string) => (JSON.parse(readFileSync(file, 'utf8')) as { levels: LevelDefinition[] }).levels;
const now = load('src/game/data/levels.v2.json');
const old = load(process.argv[2]!);
const runs = Number(process.argv[3] ?? 400);
const pct = (x: number) => `${Math.round(x * 100)}%`;

function mulberry(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Plays the two taught moves of the shipped seed, then the policy. */
function taught(level: LevelDefinition, policy: (s: GameState) => ReturnType<typeof casual>) {
  let s = createGameState(level);
  for (const m of tutorialMoves({ ...level, seed: now[0]!.seed })!) if (s.status === 'ready') s = applyMove(s, m).nextState;
  while (s.status === 'ready') s = applyMove(s, policy(s)).nextState;
  return s;
}

console.log(`## 第 1 關方案（先走完教學兩步）\n\n| 方案 | 貪婪玩家・64 個替代種子 | 一般玩家・原種子 ${runs} 局 | 一般玩家 3★ / 2★ / 1★ | 照提示走 |\n|---|---|---|---|---|`);
const seeds = altSeeds(now[0]!.seed, 64, 0x51ed270b);
for (const [count, moveLimit] of [[27, 8], [27, 10], [22, 8], [22, 10]] as const) {
  const level = { ...now[0]!, moveLimit, objectives: [{ type: 'collectColor' as const, color: 'G' as const, count }] };
  const greedy = seeds.filter((seed) => { const lv = { ...level, seed }; return taught(lv, (s) => blindGreedyMove(s, stateMoves(s, levelMoves(lv)))).status === 'won'; }).length;
  const ends = Array.from({ length: runs }, (_, i) => { const rnd = mulberry(9000 + i); return taught(level, (s) => casual(s, rnd)); });
  const stars = [3, 2, 1].map((n) => pct(ends.filter((s) => s.status === 'won' && starsFor(moveLimit, s.remainingMoves, moveLimit === 10 && count === 22 ? 1 : undefined) === n).length / runs));
  const hint = taught(level, (s) => bestMove(s)!);
  console.log(`| ${count} 綠／${moveLimit} 步 | ${greedy}/64 | ${pct(ends.filter((s) => s.status === 'won').length / runs)} | ${stars.join(' / ')} | ${hint.status === 'won' ? '勝' : '敗'}，用 ${moveLimit - hint.remainingMoves}/${moveLimit} 步 |`);
}

const goal = (l: LevelDefinition) => l.objectives.map((o) => `${o.type === 'collectColor' ? o.color : o.type}×${o.count}`).join('+');
console.log(`\n## 第 1–15 關（不含教學）\n\n| 關 | 目標／步數（前） | 目標／步數（後） | 原種子貪婪 | 貪婪・64 種子（前 → 後） | 一般玩家（前 → 後） | 一般玩家 3★（後） |\n|---|---|---|---|---|---|---|`);
for (const l of now.slice(0, 15)) {
  const o = old.find((x) => x.id === l.id)!;
  const same = JSON.stringify(o) === JSON.stringify(l);
  const run = (lv: LevelDefinition) => Array.from({ length: runs }, (_, i) => play(lv, casual, 5000 + i));
  const S = altSeeds(l.seed, 64, 0x51ed270b);
  const after = run(l);
  const before = same ? after : run(o);
  const win = (r: typeof after) => pct(r.filter((x) => x.won).length / runs);
  const own = playBlind(l);
  const g = seedWinRate(l, S);
  console.log(`| ${l.id} | ${goal(o)}／${o.moveLimit} | ${same ? '不變' : `${goal(l)}／${l.moveLimit}`} | ${own.won ? '勝' : '敗'} ${own.turnsUsed}/${l.moveLimit} | ${pct(same ? g : seedWinRate(o, S))} → ${pct(g)} | ${win(before)} → ${win(after)} | ${pct(after.filter((x) => x.stars === 3).length / runs)} |`);
}
