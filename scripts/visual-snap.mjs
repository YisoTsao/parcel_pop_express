// Before/After visual capture for the art refactor (docs/VISUAL_REFACTOR_PLAN.md §驗收迴圈).
// usage: node scripts/visual-snap.mjs <label> [baseUrl] [only=home,play]
// Needs a running dev/preview server; uses system Chrome when PW_CHROMIUM_PATH is set.
import { chromium } from '@playwright/test';

const label = process.argv[2] ?? 'snap';
const base = process.argv[3] ?? 'http://localhost:5199/';
const only = (process.argv[4] ?? 'home,play').split(',');
const level = Number(process.env.SNAP_LEVEL ?? 6);
const views = (process.env.SNAP_VIEWS ?? 'desktop:1920x1080,laptop:1366x768,mobile:390x844').split(',').map((s) => {
  const [name, wh] = s.split(':');
  const [w, h] = wh.split('x').map(Number);
  return { name, w, h };
});
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});
for (const v of views) {
  const mobile = v.w < 700;
  const page = await browser.newPage({ viewport: { width: v.w, height: v.h }, hasTouch: mobile, deviceScaleFactor: Number(process.env.SNAP_DPR ?? 1) });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  const shot = (what) => page.screenshot({ path: `docs/screenshots/refactor/${label}-${what}-${v.name}.jpg`, quality: 85, timeout: 180000 });
  await page.goto(base + '?e2e');
  await page.waitForFunction(() => window.__ppe, null, { timeout: 60000 }); // app boots after the portal SDK check
  if (only.includes('home')) {
    const t0 = Date.now();
    await page.waitForFunction(() => !document.querySelector('.home-diorama') || document.querySelector('.home-diorama canvas[data-scene-ready]'), null, { timeout: 180000 }).catch(() => {});
    await page.waitForTimeout(800);
    await shot('home');
    console.log(v.name, 'home', Date.now() - t0, 'ms');
  }
  if (only.includes('play')) {
    const t0 = Date.now();
    await page.evaluate((id) => window.__ppe.state().startLevel(id), level);
    await page.waitForFunction(() => window.__ppeGl?.info.render.calls > 0 && window.__ppe.rows()?.length, null, { timeout: 240000 });
    await page.waitForTimeout(1200);
    await shot('play');
    console.log(v.name, 'play', Date.now() - t0, 'ms');
  }
  if (only.includes('result')) {
    // dev server only: force the result panels through the store (display check, no rules)
    for (const won of [true, false]) {
      await page.evaluate(async (won) => {
        const { useGame } = await import('/src/game/state/gameStore.ts');
        const s = useGame.getState();
        if (!s.game) s.startLevel(6);
        const g = useGame.getState().game;
        useGame.setState({ phase: 'result', lastStars: won ? 3 : null, game: { ...g, status: won ? 'won' : 'lost', remainingMoves: won ? 4 : 0 } });
      }, won);
      await page.waitForTimeout(1500);
      await shot(won ? 'won' : 'lost');
    }
  }
  for (const [screen, what] of [['select', 'map'], ['calendar', 'calendar']]) {
    if (!only.includes(what)) continue;
    await page.evaluate((sc) => window.__ppe.state().goto(sc), screen);
    await page.waitForTimeout(800);
    await shot(what);
  }
  await page.close();
}
await browser.close();
