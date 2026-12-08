// Run the project's Vite dev server, then run this script from the repository root.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const base = process.env.HOUSE_PREVIEW_URL ?? 'http://127.0.0.1:4173';
const collectionOnly = process.argv.includes('--collection');
const only = process.argv.slice(2).filter(argument => !argument.startsWith('--'));
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
  args: ['--use-gl=angle', '--use-angle=' + (process.env.PW_ANGLE ?? 'metal'), '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  await page.route(`${base}/__house_art`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>House merchandise</title>' }));
  await page.goto(`${base}/__house_art`);
  if (process.argv.includes('--furniture')) {
    const { files, definitions } = await page.evaluate(async () =>
      (await import('/scripts/art/house-merchandise.ts')).exportFurniture());
    for (const [id,data] of Object.entries(files)) await writeFile('public/art/cat/house/' + id + '.glb',Buffer.from(data));
    const path = 'docs/ASSET_MANIFEST.json';
    const manifest = JSON.parse(await readFile(path,'utf8'));
    manifest.furniture = definitions;
    await writeFile(path,JSON.stringify(manifest,null,2) + '\n');
  } else {
    const { png, glb } = await page.evaluate(async ({ collectionOnly, only }) => {
      const { renderMerchandise } = await import('/scripts/art/house-merchandise.ts');
      return renderMerchandise(collectionOnly, only);
    }, { collectionOnly, only });
    const dir = 'public/art/cat/house';
    await mkdir(dir, { recursive: true });
    const collection = 'public/art/cat/collection';
    await mkdir(collection, { recursive: true });
    for (const [id, data] of Object.entries(png)) {
      const target = collectionOnly || /-(pajamas|raincoat|sailor|backpack)$/.test(id) ? collection : dir;
      await writeFile(`${target}/${id}.png`, Buffer.from(data, 'base64'));
    }
    for (const [id, data] of Object.entries(glb)) await writeFile(`${dir}/${id}.glb`, Buffer.from(data));
    console.log(`Rendered ${Object.keys(png).length} thumbnails and exported ${Object.keys(glb).length} accessory models.`);
  }
} finally {
  await browser.close();
}
