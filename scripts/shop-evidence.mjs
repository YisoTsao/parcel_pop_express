// Captures shop/wardrobe evidence screenshots from a running `vite preview` (usage: node scripts/shop-evidence.mjs http://localhost:4173 docs/evidence/shop-wardrobe)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const key = 'parcel-pop-express.save';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-gl=angle', '--use-angle=metal'] });

async function session(name, save, viewport, run) {
  const context = await browser.newContext({ viewport, locale: 'zh-TW', deviceScaleFactor: 1, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 });
  const page = await context.newPage();
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [key, JSON.stringify(save)]);
  await page.goto(base + '/?e2e=1');
  const shot = async (label) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}-${label}.png` }); };
  try { await run(page, shot); } catch (error) { console.error(name, error.message); await shot('error'); }
  await context.close();
}

const fresh = { schemaVersion: 1, graphicsQuality: 'medium', completedLevelIds: [1, 2], wardrobe: { coins: 120 } };
for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  await session(`${name}-first-visit`, fresh, viewport, async (page, shot) => {
    await page.waitForSelector('.home-diorama canvas[data-scene-ready=true]', { timeout: 40_000 });
    await shot('1-home-new');
    await page.getByRole('button', { name: '森林百貨', exact: true }).click();
    await page.waitForTimeout(150);
    await shot('2-loading');
    await page.waitForSelector('.cat-view[data-ready=true]', { timeout: 40_000 });
    await shot('3-guide-try');
    await page.getByRole('button', { name: '試穿蜂蜜工作圍裙' }).click();
    await shot('4-guide-buy');
    await page.getByRole('button', { name: '購買蜂蜜工作圍裙，55 金幣' }).click();
    await shot('5-confirm');
    await page.getByRole('dialog', { name: '確認購買' }).getByRole('button', { name: '確認購買' }).click();
    await shot('6-guide-wear');
    await page.getByRole('button', { name: '立即裝備' }).click();
    await page.waitForTimeout(800);
    await shot('7-worn');
    await page.getByRole('button', { name: /金幣$/ }).first().click();
    await shot('8-wallet');
  });
  await session(`${name}-sets`, { schemaVersion: 1, graphicsQuality: 'medium', completedLevelIds: [1, 2, 3, 4], wardrobe: { coins: 300, owned: ['honey-apron'],
    collection: [{ name: '出門配送', slots: { head: 'courier-cap', outfit: 'honey-apron' } }], shop: { visited: true, guideDone: true, seen: { clothes: 1 } } } }, viewport, async (page, shot) => {
    await page.getByRole('button', { name: '森林百貨', exact: true }).click();
    await page.waitForSelector('.cat-view[data-ready=true]', { timeout: 40_000 });
    await page.getByRole('button', { name: '套裝', exact: true }).click();
    await page.getByRole('button', { name: '預覽蜂蜜郵差套裝' }).click();
    await shot('1-set-credit');
    await page.getByRole('button', { name: '購買蜂蜜郵差套裝，38 金幣' }).click();
    await shot('2-set-confirm');
    await page.getByRole('dialog', { name: '確認購買' }).getByRole('button', { name: '確認購買' }).click();
    await shot('3-set-reward');
    await page.getByRole('button', { name: '太棒了' }).click();
    await page.getByRole('button', { name: '家具', exact: true }).click();
    await page.getByRole('button', { name: '預覽森林閱讀沙發' }).click();
    await shot('4-locked-price');
    await page.getByRole('button', { name: '配件', exact: true }).click();
    await page.getByRole('button', { name: '加入心願：森林小背包' }).click();
    await shot('5-wishlist');
    await page.getByRole('button', { name: '衣櫃', exact: true }).click();
    await page.getByRole('button', { name: '收藏目前造型' }).click();
    await shot('6-wardrobe-progress-looks');
  });
}
await browser.close();
