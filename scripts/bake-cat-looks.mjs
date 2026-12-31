// Renders the 2D-mode dress-up layers: public/art/cat/looks/{bare,<item id>}.webp (see scripts/art/cat-looks.ts).
// usage: node scripts/bake-cat-looks.mjs [devServerUrl] [item ids…]   — run `bunx vite` first; re-run after changing a garment.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173/';
const only = process.argv.slice(3);
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  await page.route(`${base}__cat_looks`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Cat looks</title>' }));
  await page.goto(`${base}__cat_looks`);
  const webp = await page.evaluate(async (ids) => (await import('/scripts/art/cat-looks.ts')).renderLooks(ids), only);
  mkdirSync('public/art/cat/looks', { recursive: true });
  let bytes = 0;
  for (const [id, data] of Object.entries(webp)) {
    const file = Buffer.from(data, 'base64');
    bytes += file.length;
    writeFileSync(`public/art/cat/looks/${id}.webp`, file);
  }
  console.log(`${Object.keys(webp).length} layers, ${(bytes / 1024).toFixed(0)} KB`);
} finally {
  await browser.close();
}
