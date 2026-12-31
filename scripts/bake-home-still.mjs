// Renders the live home diorama (no HUD) to the still used in 2D mode: public/art/ui/home-still-{wide,tall}.webp.
// usage: node scripts/bake-home-still.mjs [devServerUrl]   — run `bunx vite` first; re-run after changing HomeDiorama.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173/';
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
for (const [name, width, height, scale] of [['wide', 1600, 900, 1.2], ['tall', 430, 932, 2]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, locale: 'en-US' });
  await page.addInitScript(() => localStorage.setItem('parcel-pop-express.save', JSON.stringify({ schemaVersion: 1, completedLevelIds: [1, 2], reducedMotion: true, graphicsQuality: 'high', locale: 'en' })));
  await page.goto(base + '?e2e=1');
  await page.waitForSelector('.home-diorama canvas[data-scene-ready]', { timeout: 180000 });
  await page.addStyleTag({ content: '.frame, .home-placeholder, #boot { display: none !important; }' });
  await page.waitForTimeout(4000); // both characters' clothes load after the first frame
  const png = await page.screenshot({ timeout: 120000 });
  const webp = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.84).split(',')[1];
  }, png.toString('base64'));
  const out = `public/art/ui/home-still-${name}.webp`;
  writeFileSync(out, Buffer.from(webp, 'base64'));
  console.log(out, (Buffer.from(webp, 'base64').length / 1024).toFixed(0) + ' KB');
  await page.close();
}
await browser.close();
