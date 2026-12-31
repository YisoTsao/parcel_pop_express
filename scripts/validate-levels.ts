/**
 * Level QA (LEVEL_SOLVER_SPEC §6, rules v2.1): schema, stable board, witness replay + determinism,
 * exhaustive "no quick win", refill dependence, and seed-robust win rate of a refill-blind player.
 * Runs in worker processes (one per CPU core); every level is independent and seeded, so the result is identical.
 * Usage: bun scripts/validate-levels.ts [--report docs/LEVEL_REPORT.md]
 */
import { createHash } from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import raw from '../src/game/data/levels.v2.json';
import { replay, validateLevelFile, type LevelDefinition } from '../src/game/engine';
import { analyzeLevel, levelProfile } from '../src/game/levelgen';

const levels = (raw as unknown as { levels: LevelDefinition[] }).levels;
const FILE = 'src/game/data/levels.v2.json';
const git = (...args: string[]) => { try { return execFileSync('git', args, { encoding: 'utf8' }).trim(); } catch { return 'unknown'; } };
const sha = createHash('sha256').update(readFileSync(FILE)).digest('hex');
const reportAt = process.argv.indexOf('--report');

const goal = (l: LevelDefinition) =>
  l.objectives.map((o) => (o.type === 'collectColor' ? `${o.color}×${o.count}` : `${o.type === 'clearCrates' ? '木箱' : o.type === 'openLocks' ? '鎖鏈' : '冰'}×${o.count}`)).join(' + ');
interface Row { id: number; line: string; problems: string[]; replays: boolean; ownSeed: boolean }
function check(l: LevelDefinition): Row {
  const problems: string[] = [];
  const p = levelProfile(l.id);
  const a = analyzeLevel(l, { seeds: 64, randomRuns: 100, quickDepth: p.minMoves - 1, specialWeight: p.specialsFocus ? 3.5 : 2 });
  const supply = a.supply.map((s) => `${s.onBoard}/${s.objective.count}`).join(', ');
  const refill = a.supply.some((s) => s.needsRefill) ? '是' : '否';
  const quick = a.quickWin === 'none' ? '否（窮舉）' : a.quickWin === 'found' ? '**是**' : '未確定';
  if (!a.witnessValid) problems.push(`L${l.id}: witness does not win`);
  if (a.quickWin !== 'none') problems.push(`L${l.id}: can be won in ≤${a.quickDepth} moves (${a.quickWin})`);
  if (a.seedWinRate < 0.4) problems.push(`L${l.id}: seed-robust win rate ${(a.seedWinRate * 100).toFixed(0)}% < 40% (luck-dependent)`);
  const once = JSON.stringify(replay(l, l.witnessMoves));
  const replays = once === JSON.stringify(replay(l, l.witnessMoves));
  if (!replays) problems.push(`L${l.id}: witness replay is not deterministic`);
  return { id: l.id, problems, replays, ownSeed: a.blindWinsOwnSeed,
    line: `| ${l.id} | ${l.name} | ${l.width}×${l.height} | ${l.colors ?? 4} | ${l.moveLimit} | ${goal(l)} | ${supply} | ${refill} | ${a.witnessLength} | ${quick} | ${(a.seedWinRate * 100).toFixed(0)}% | ${(a.randomWinRate * 100).toFixed(0)}% | ${a.difficulty} |` };
}

// worker: `--shard i/n` checks every n-th level and prints JSON
const shardAt = process.argv.indexOf('--shard');
if (shardAt > 0) {
  const [i, n] = process.argv[shardAt + 1]!.split('/').map(Number) as [number, number];
  console.log(JSON.stringify(levels.filter((_, k) => k % n === i).map(check)));
  process.exit(0);
}

const issues = validateLevelFile(raw);
const jobs = Math.min(8, availableParallelism());
const rows = (await Promise.all(Array.from({ length: jobs }, async (_, i) => {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(import.meta.url), '--shard', `${i}/${jobs}`], { maxBuffer: 1 << 26 });
  return JSON.parse(stdout) as Row[];
}))).flat().sort((a, b) => a.id - b.id);
if (rows.length !== levels.length) throw new Error('some levels were not checked');
const problems = rows.flatMap((r) => r.problems);
const lines = [
  '| 關 | 名稱 | 盤面 | 色 | 步數 | 目標 | 盤面現有 / 目標 | 需補貨 | 見證解 | 2 步內可勝 | 盲玩換種子勝率 | 隨機勝率 | 難度 |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map((r) => r.line),
];
console.log(lines.join('\n'));
if (reportAt > 0) {
  const out = process.argv[reportAt + 1] ?? 'docs/LEVEL_REPORT.md';
  writeFileSync(
    out,
    `# LEVEL_REPORT — 自動產生（bun run validate:levels -- --report）\n\n` +
      `- 關卡檔 \`${FILE}\` 的 SHA-256：\`${sha}\`（共 ${levels.length} 關，規則 ${(raw as { ruleVersion: string }).ruleVersion}）。這個雜湊與發布版的關卡檔不同時，本報告就不適用。\n` +
      `- 產生時的 commit：\`${git('rev-parse', 'HEAD')}\`${git('status', '--porcelain', '--', FILE) ? '（關卡檔有尚未提交的修改，以上方雜湊為準）' : ''}\n` +
      `- 結果：見證解過關 ${rows.filter((r) => !r.problems.some((p) => p.includes('witness does not win'))).length}/${levels.length}；重播兩次完全相同 ${rows.filter((r) => r.replays).length}/${levels.length}；原種子盲玩過關 ${rows.filter((r) => r.ownSeed).length}/${levels.length}。\n` +
      `- 「盲玩換種子勝率」：同一盤面換 64 個不同補箱種子，用只看得到眼前連線、看不到未來補箱的貪婪玩家去玩的勝率。數字低代表要靠運氣。\n` +
      `- 「需補貨」：目標數量大於開局盤面上的數量，必須靠補箱（種子）才能完成；所有關卡都已用真實補箱序列的見證解證明可過關。\n` +
      `- 「2 步內可勝」：窮舉搜尋（第 1–2 關為 1 步）證明不能太快過關。\n\n` +
      lines.join('\n') +
      '\n',
  );
  console.log(`\nreport → ${out}`);
}
if (issues.length || problems.length) {
  console.error('\nFAIL');
  for (const i of issues) console.error(`  [L${i.levelId ?? '-'}] ${i.field}: ${i.message}`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`\nPASS: ${levels.length} levels valid; every witness replays to won deterministically; none luck-dependent.`);
