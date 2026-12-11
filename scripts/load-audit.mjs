// First-load network audit (docs/CRAZYGAMES_PREP.md 待辦 1).
// usage: node scripts/load-audit.mjs [baseUrl]   — needs a running preview server.
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4173/';
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
let phase = 'home';
const rows = [];
page.on('response', async (res) => {
  const url = new URL(res.url());
  if (url.origin !== new URL(base).origin) return rows.push({ phase, path: url.href, bytes: 0 });
  const len = Number(res.headers()['content-length'] ?? 0) || (await res.body().catch(() => Buffer.alloc(0))).length;
  rows.push({ phase, path: url.pathname, bytes: len });
});
const report = (name) => {
  const mine = rows.filter((r) => r.phase === name).sort((a, b) => b.bytes - a.bytes);
  const total = mine.reduce((s, r) => s + r.bytes, 0);
  console.log(`\n## ${name}: ${mine.length} requests, ${(total / 1048576).toFixed(2)} MB`);
  for (const r of mine) console.log(`${(r.bytes / 1024).toFixed(0).padStart(7)} KB  ${r.path}`);
};
await page.goto(base + '?e2e');
await page.waitForFunction(() => window.__ppe, null, { timeout: 60000 }); // app boots after the portal SDK check
await page.waitForFunction(() => !document.querySelector('.home-diorama') || document.querySelector('.home-diorama canvas[data-scene-ready]'), null, { timeout: 180000 }).catch(() => console.log('home ready timeout'));
await page.waitForTimeout(1500);
report('home');
phase = 'play';
await page.evaluate(() => window.__ppe.state().startLevel(1));
await page.waitForFunction(() => window.__ppeGl?.info.render.calls > 0 && window.__ppe.rows()?.length, null, { timeout: 240000 });
await page.waitForTimeout(1500);
report('play');
await browser.close();
