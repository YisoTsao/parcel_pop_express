/**
 * CRAZYGAMES_FIX_SPEC §5.1: applies the early-level tuning (chosen with scripts/tune-early-levels.ts and
 * verified with scripts/difficulty-sim.ts; numbers and reasons in docs/DIFFICULTY_TUNING.md) and finds a
 * fresh witness for each changed level with the real engine. Boards and seeds stay as they were.
 * Usage: bun scripts/apply-early-tuning.ts [--dry] [--only 1,2]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { beamSearch, replay, type LevelDefinition } from '../src/game/engine';

const FILE = 'src/game/data/levels.v2.json';
/** id → colours, move limit, goal count (the single collectColor goal keeps its colour). */
const TUNING: Record<number, { colors: number; moveLimit: number; count: number; hint?: string }> = {
  // 2026-12-31 QA: the tutorial spends two moves, so the first win needs more room (docs/DIFFICULTY_TUNING.md)
  1: { colors: 4, moveLimit: 10, count: 22 },
  2: { colors: 4, moveLimit: 10, count: 20 },
  3: { colors: 4, moveLimit: 10, count: 25 },
  4: { colors: 4, moveLimit: 10, count: 28 },
  5: { colors: 4, moveLimit: 11, count: 25 },
  6: { colors: 4, moveLimit: 10, count: 36 },
  7: { colors: 4, moveLimit: 10, count: 38, hint: '先看清楚訂單要哪一色，再決定滑哪一排。' },
  8: { colors: 4, moveLimit: 11, count: 33 },
  9: { colors: 4, moveLimit: 10, count: 34 },
  10: { colors: 4, moveLimit: 13, count: 34 },
};

const file = JSON.parse(readFileSync(FILE, 'utf8')) as { ruleVersion: string; levels: LevelDefinition[] };
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1]!.split(',').map(Number) : null;
for (const level of file.levels) {
  if (only && !only.includes(level.id)) continue;
  const t = TUNING[level.id];
  if (!t) continue;
  const goal = level.objectives[0]!;
  if (goal.type !== 'collectColor' || level.objectives.length !== 1) throw new Error(`L${level.id}: expected one collectColor goal`);
  level.colors = t.colors;
  level.moveLimit = t.moveLimit;
  level.objectives = [{ ...goal, count: t.count }];
  if (t.hint) level.hint = t.hint;
  const witness = beamSearch(level, 400);
  if (!witness) throw new Error(`L${level.id}: no witness found`);
  level.witnessMoves = witness;
  const end = replay(level, witness).state;
  if (end.status !== 'won') throw new Error(`L${level.id}: witness does not win`);
  console.log(`L${level.id}: colors ${t.colors}, ${t.moveLimit} moves, ${goal.color}×${t.count}, witness ${witness.length} moves`);
}
if (!process.argv.includes('--dry')) {
  // same layout as the generator (2-space JSON)
  writeFileSync(FILE, JSON.stringify(file, null, 2) + '\n');
  console.log(`wrote ${FILE}`);
}
