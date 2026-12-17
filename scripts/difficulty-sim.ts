/**
 * Difficulty simulation for CRAZYGAMES_FIX_SPEC §5.1 (early-level ramp). Plays every level with three
 * policies on the real engine and reports win rate, 3★ rate, moves used and the per-move goal-gain spread.
 *
 *   random  — any legal move, uniformly
 *   casual  — the "ordinary player": any move that makes a match right now (uniformly), else random;
 *             with 35 % chance takes the move that grabs the most goal parcels immediately
 *   hint    — follows the in-game Hint every move (deterministic: one run)
 *
 * Levels are deterministic (seeded refill), so the spread comes from the players' choices.
 * Usage: bun scripts/difficulty-sim.ts [from] [to] [runs] [--json out.json] [--file levels.json]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { loadLevelFile } from '../src/game/engine';
import { casual, hintMove, play, random } from './sim-lib';

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const nums = args.filter((a, i) => /^\d+$/.test(a) && !args[i - 1]?.startsWith('--')).map(Number);
const [from = 1, to = 10, runs = 400] = nums;
const file = flag('--file') ?? 'src/game/data/levels.v2.json';
const levels = loadLevelFile(JSON.parse(readFileSync(file, 'utf8'))).levels.filter((l) => l.id >= from && l.id <= to).sort((a, b) => a.id - b.id);

const pct = (x: number) => `${Math.round(x * 100)}%`;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };

const rows: Record<string, unknown>[] = [];
console.log(`file ${file}, ${runs} runs per policy\n`);
console.log('| 關 | 盤面/色 | 步數 | 目標 | 隨機 勝率 | 一般 勝率 | 一般 3★ | 一般 平均步數 | 每步收集 平均±標準差 | 提示 結果 | 提示 用步 |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|');
for (const l of levels) {
  const R = Array.from({ length: runs }, (_, i) => play(l, random, 1000 + i));
  const C = Array.from({ length: runs }, (_, i) => play(l, casual, 5000 + i));
  const H = play(l, (s) => hintMove(s), 1);
  const cGains = C.flatMap((r) => r.gains);
  const goal = l.objectives.map((o) => (o.type === 'collectColor' ? `${o.color}×${o.count}` : `${o.type}×${o.count}`)).join('+');
  const row = {
    id: l.id, board: `${l.width}×${l.height}/${l.colors ?? 4}`, moves: l.moveLimit, goal,
    randomWin: mean(R.map((r) => +r.won)), casualWin: mean(C.map((r) => +r.won)), casual3: mean(C.map((r) => +(r.stars === 3))),
    casualUsed: mean(C.filter((r) => r.won).map((r) => r.used)), gainMean: mean(cGains), gainSd: sd(cGains),
    hintWon: H.won, hintUsed: H.used, hintRatio: H.used / l.moveLimit, hintGains: H.gains,
  };
  rows.push(row);
  console.log(`| ${l.id} | ${row.board} | ${l.moveLimit} | ${goal} | ${pct(row.randomWin)} | ${pct(row.casualWin)} | ${pct(row.casual3)} | ${row.casualUsed.toFixed(1)} | ${row.gainMean.toFixed(1)}±${row.gainSd.toFixed(1)} | ${H.won ? '勝' : '敗'} ${H.gains.join('/')} | ${H.used}/${l.moveLimit} (${pct(row.hintRatio)}) |`);
}
const out = flag('--json');
if (out) writeFileSync(out, JSON.stringify({ file, runs, rows }, null, 2));
