// V7 mobile layout capture: shop / house / decorate / wardrobe at the acceptance viewports.
// usage: node scripts/mobile-snap.mjs <label> [baseUrl] [screens=shop,house,decorate,wardrobe]
// Writes docs/screenshots/mobile-v7/<label>-<screen>-<w>x<h>.jpg (docs images are git-ignored).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const label = process.argv[2] ?? 'snap';
const base = process.argv[3] ?? 'http://localhost:5173/';
const screens = (process.argv[4] ?? 'shop,house,decorate,wardrobe').split(',');
const sizes = (process.env.SNAP_SIZES ?? '320x568,375x667,390x844,430x932,844x390,1366x768,1920x1080')
  .split(',').map(s => s.split('x').map(Number));
const out = 'docs/screenshots/mobile-v7';
mkdirSync(out, { recursive: true });
const save = {
  schemaVersion: 1, completedLevelIds: [1, 2, 3, 4, 5, 6, 7, 8], lastLevelId: 9,
  wardrobe: { coins: 2400, owned: ['courier-cap', 'post-office-apron'], equipped: { head: 'courier-cap', outfit: 'post-office-apron' }, collection: [] },
};
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});
for (const [w, h] of sizes) {
  const touch = Math.min(w, h) < 700;
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log('pageerror', String(e)));
  await page.goto(base + '?e2e');
  await page.evaluate(s => { localStorage.clear(); localStorage.setItem('parcel-pop-express.save', JSON.stringify(s)); }, save);
  for (const screen of screens) {
    await page.goto(base + '?e2e');
    await page.waitForFunction(() => window.__ppe, null, { timeout: 60000 });
    await page.evaluate(sc => window.__ppe.state().goto(sc === 'shop' || sc === 'wardrobe' ? 'shop' : 'cat'), screen);
    await page.waitForSelector('.cat-room', { timeout: 30000 });
    if (screen === 'decorate') await ((await page.locator('.cat-life-nav').count()) ? page.locator('.cat-life-nav button').nth(1) : page.getByRole('button', { name: '編輯小屋', exact: true })).click().catch(() => {});
    if (screen === 'interact') await page.locator('.cat-life-nav button').first().click().catch(() => {});
    if (screen === 'wardrobe') await page.locator('.cat-shop-tabs button').nth(1).click().catch(() => {});
    await page.waitForFunction(() => { const c = document.querySelector('.cat-view canvas'); return !c || c.dataset.cameraZoom || c.dataset.sceneReady; }, null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1800);
    const scroll = await page.evaluate(() => ({ doc: document.documentElement.scrollHeight - innerHeight, docX: document.documentElement.scrollWidth - innerWidth }));
    if (scroll.doc > 1 || scroll.docX > 1) console.log(`${w}x${h} ${screen} page overflow`, scroll);
    await page.screenshot({ path: `${out}/${label}-${screen}-${w}x${h}.jpg`, quality: 80 });
  }
  await page.close();
}
await browser.close();
