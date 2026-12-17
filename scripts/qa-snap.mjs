// QA screenshots for docs/PARCEL_POP_EXPRESS_CRAZYGAMES_FIX_SPEC.md (§8 驗收總表).
// usage: node scripts/qa-snap.mjs <label> [baseUrl] [shots=map,home]
// Needs a running dev/preview server. Output: docs/screenshots/cg-fix/<label>-<shot>-<view>.jpg
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const label = process.argv[2] ?? 'snap';
const base = process.argv[3] ?? 'http://localhost:5199/';
const shots = (process.argv[4] ?? 'map,home').split(',');
const locale = process.env.QA_LOCALE ?? 'en-US';
const views = (process.env.QA_VIEWS ?? 'desktop:1920x1080,mobile:390x844').split(',').map((s) => {
  const [name, wh] = s.split(':');
  const [w, h] = wh.split('x').map(Number);
  return { name, w, h };
});
const out = 'docs/screenshots/cg-fix';
mkdirSync(out, { recursive: true });
/** A save that has cleared `n` levels (3★ each), so the map and home show progress. */
const saveWith = (n) => JSON.stringify({ schemaVersion: 1, completedLevelIds: Array.from({ length: n }, (_, i) => i + 1), lastLevelId: 1,
  stars: Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i + 1), 3])), tutorialDone: true, seenTips: ['belt', 'rocket', 'bomb', 'crate'] });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
for (const v of views) {
  const mobile = v.w < 700;
  const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, hasTouch: mobile, locale });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  ctx.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  page.on('console', (m) => m.type() === 'error' && m.location()?.url && errors.push('at ' + m.location().url));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const cjkSeen = new Set();
  const shot = async (what) => {
    await page.screenshot({ path: `${out}/${label}-${what}-${v.name}.jpg`, quality: 80 });
    // English mode must not leak Chinese: collect CJK text on every captured screen
    for (const m of await page.evaluate(() => document.body.innerText.match(/[\u3400-\u9fff]+/g) ?? [])) cjkSeen.add(`${what}: ${m}`);
  };
  const progress = Number(process.env.QA_PROGRESS ?? 12);
  await page.addInitScript(([s, fresh]) => { if (!fresh && !sessionStorage.qaSeeded) { localStorage.setItem('parcel-pop-express.save', s); sessionStorage.qaSeeded = 1; } }, [saveWith(progress), shots.includes('fresh')]);
  await page.goto(base + '?e2e');
  await page.waitForFunction(() => window.__ppe, null, { timeout: 60000 });
  await page.evaluate(() => window.__ppe.unlockAll());
  for (const what of shots) {
    if (what === 'home' || what === 'fresh') {
      await page.waitForFunction(() => !document.querySelector('.home-diorama') || document.querySelector('.home-diorama canvas[data-scene-ready]'), null, { timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(1200);
      await shot(what);
    } else if (what === 'map') {
      await page.evaluate(() => window.__ppe.state().goto('select'));
      await page.waitForTimeout(1200);
      await shot('map');
      for (const [i, from] of [[2, 51], [3, 76], [4, 101], [5, 151], [6, 201], [7, 251]]) {
        if (!process.env.QA_ALL_CHAPTERS) break;
        await page.evaluate((id) => document.querySelector(`[data-testid="level-${id}"]`)?.closest('.chapter')?.scrollIntoView(), from);
        await page.waitForTimeout(500);
        await shot(`map-ch${i}`);
      }
    } else if (what.startsWith('level')) {
      const id = Number(what.slice(5)) || 1;
      await page.evaluate((id) => window.__ppe.state().startLevel(id), id);
      await page.waitForFunction(() => window.__ppe.rows()?.length || document.querySelector('[data-renderer="2d"]'), null, { timeout: 120000 });
      await page.waitForTimeout(1500);
      await shot(what);
    } else if (what === 'settings') {
      await page.evaluate(() => window.__ppe.state().toggleSettings(true));
      await page.waitForTimeout(500);
      await shot('settings');
      await page.evaluate(() => window.__ppe.state().toggleSettings(false));
    }
  }
  console.log(v.name, 'cjk:', locale.startsWith('en') ? [...cjkSeen].slice(0, 30) : '(zh)', 'errors:', errors.slice(0, 5));
  await ctx.close();
}
await browser.close();
