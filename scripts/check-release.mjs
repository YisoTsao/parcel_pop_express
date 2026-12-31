// Checks the release build in dist/ against the CrazyGames limits and writes its file list.
// usage: bun run build && node scripts/check-release.mjs [--report docs/RELEASE_FILES.md]
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const MB = 1048576;
const LIMIT = { total: 250 * MB, files: 1500 }; // docs.crazygames.com/requirements/technical (read 2026-12-31)
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk('dist').map((path) => ({ path: path.slice(5), bytes: statSync(path).size })).sort((a, b) => b.bytes - a.bytes);
const total = files.reduce((n, f) => n + f.bytes, 0);
const problems = [];
if (total > LIMIT.total) problems.push(`total ${(total / MB).toFixed(1)} MB > 250 MB`);
if (files.length > LIMIT.files) problems.push(`${files.length} files > 1500`);
// test hooks must not reach players (src/shared/testMode.ts)
for (const { path } of files.filter((f) => /\.(js|html)$/.test(f.path))) {
  const text = readFileSync(join('dist', path), 'utf8');
  for (const word of ['__ppe', 'visual-test', 'unlockAll', 'houseTest', 'testCoins']) if (text.includes(word)) problems.push(`${path} contains "${word}"`);
}
for (const f of files) if (/\.(map|psd|blend|ts|tsx)$/.test(f.path) || f.path.includes('art-source')) problems.push(`source file shipped: ${f.path}`);

const groups = new Map();
for (const f of files) {
  const key = f.path.startsWith('assets/') ? `assets/*${extname(f.path)}` : f.path.split('/').slice(0, -1).join('/') || '(root)';
  const g = groups.get(key) ?? { n: 0, bytes: 0 };
  groups.set(key, { n: g.n + 1, bytes: g.bytes + f.bytes });
}
const mb = (n) => (n / MB).toFixed(2);
const lines = [`總計 ${files.length} 檔、${mb(total)} MB（上限 1500 檔、250 MB）`, '', '| 目錄 | 檔數 | MB |', '|---|---|---|',
  ...[...groups].sort((a, b) => b[1].bytes - a[1].bytes).map(([k, g]) => `| ${k} | ${g.n} | ${mb(g.bytes)} |`)];
console.log(lines.join('\n'));
const at = process.argv.indexOf('--report');
if (at > 0) {
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  writeFileSync(process.argv[at + 1], `# 發布包檔案清單 — 自動產生（node scripts/check-release.mjs --report）\n\n產生時的 commit：\`${sha}\`\n\n${lines.join('\n')}\n\n## 全部檔案\n\n| 檔案 | KB |\n|---|---|\n${files.map((f) => `| ${f.path} | ${(f.bytes / 1024).toFixed(1)} |`).join('\n')}\n`);
}
if (problems.length) {
  console.error('\nFAIL\n' + problems.join('\n'));
  process.exit(1);
}
console.log('\nPASS: size, file count, no test hooks, no source files');
