import { mkdir } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';

const evidence = process.env.HOUSE_EVIDENCE_DIR;
const saveKey = 'parcel-pop-express.save';
test.use({ actionTimeout: 15_000 });

async function capture(page: Page, name: string) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.waitForTimeout(460);
  await page.screenshot({ path: `${evidence}/${name}.png`, scale: 'css', animations: 'disabled', timeout: 25_000 });
}

test('shop unlocks, stock, furniture and wardrobe persist with the same wallet', async ({ page }) => {
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, graphicsQuality: '2d', completedLevelIds: [1], wardrobe: { coins: 350 },
    }));
  }, saveKey);
  await page.goto('/');
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await page.getByRole('button', { name: '配件', exact: true }).click();
  await expect(page.getByRole('button', { name: '購買圓框眼鏡，60 金幣' })).toBeDisabled();
  await page.getByRole('button', { name: '試穿隨身郵包', exact: true }).click();
  await expect(page.getByRole('button', { name: '儲存裝備' })).toBeDisabled();
  await page.getByRole('button', { name: '購買隨身郵包，50 金幣' }).click();
  await page.getByRole('button', { name: '套裝', exact: true }).click();
  await page.getByRole('button', { name: '購買蜂蜜郵差套裝，85 金幣' }).click();
  await page.getByRole('button', { name: '儲存裝備' }).click();

  await page.getByRole('button', { name: '消耗品', exact: true }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: '購買貓掌餅乾，15 金幣' }).click();
  await expect(page.getByText('已售完')).toBeVisible();
  await expect(page.getByRole('button', { name: '購買貓掌餅乾，15 金幣' })).toBeDisabled();

  await page.getByRole('button', { name: '家具', exact: true }).click();
  await page.getByRole('button', { name: '預覽蜂蜜睡窩', exact: true }).click();
  await page.getByRole('button', { name: '購買蜂蜜睡窩，55 金幣' }).click();
  await page.getByRole('button', { name: '布置蜂蜜睡窩', exact: true }).click();
  await page.getByRole('button', { name: '換裝模式', exact: true }).click();
  await page.getByText('套裝收藏').click();
  await page.getByRole('textbox', { name: '套裝名稱' }).fill('出門配送');
  await page.getByRole('button', { name: '收藏目前造型' }).click();
  await expect(page.getByLabel('85 金幣')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
  await expect(page.getByRole('button', { name: '餵食餅乾 · 5' })).toBeVisible();
  await page.getByRole('button', { name: '布置模式', exact: true }).click();
  await expect(page.getByRole('button', { name: '布置蜂蜜睡窩', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '換裝模式', exact: true }).click();
  await expect(page.getByRole('button', { name: '卸下蜂蜜工作圍裙' })).toBeVisible();
  await page.getByText('套裝收藏').click();
  await expect(page.getByRole('button', { name: '出門配送', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '還原預設' }).click();
  await page.getByRole('button', { name: '儲存裝備' }).click();
  await expect(page.getByRole('button', { name: '卸下森林郵務帽' })).toBeVisible();
});

async function pressModel(page: Page, canvas: Locator, key: string, mobile: boolean) {
  const bounds = (await canvas.boundingBox())!;
  const [x, y] = (await canvas.getAttribute(`data-target-${key}`))!.split(',').map(Number);
  const px = bounds.x + (1 + x!) / 2 * bounds.width;
  const py = bounds.y + (1 - y!) / 2 * bounds.height;
  if (mobile) await page.touchscreen.tap(px, py);
  else await page.mouse.click(px, py);
}

test('3D home, routed furniture interaction, fitting and responsive evidence', async ({ page, isMobile }) => {
  test.setTimeout(180_000);
  const key = isMobile ? 'mobile-portrait' : 'desktop';
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, graphicsQuality: 'medium', wardrobe: { coins: 380 },
    }));
  }, saveKey);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?e2e=1');
  await expect(page.locator('.home-diorama canvas')).toHaveAttribute('data-scene-ready', 'true', { timeout: 35_000 });
  await capture(page, `${key}-home`);
  await pressModel(page, page.locator('.home-diorama canvas'), 'cottage', isMobile);
  const canvas = page.locator('.cat-view canvas');
  await expect(canvas).toHaveAttribute('data-scene-ready', 'true', { timeout: 35_000 });
  await capture(page, `${key}-cabin`);
  await expect(page.getByRole('button', { name: '睡覺', exact: true })).toHaveCount(0);
  await pressModel(page, canvas, 'bed', isMobile);
  await expect(canvas).toHaveAttribute('data-cat-clip', 'Walk', { timeout: 10_000 });
  await expect(canvas).toHaveAttribute('data-cat-clip', 'SleepLoop', { timeout: 20_000 });
  await page.getByRole('button', { name: '前往餐碗' }).click();
  await expect(canvas).toHaveAttribute('data-cat-clip', 'Walk', { timeout: 14_000 });
  await expect(page.getByRole('status').filter({ hasText: '橘貓抵達餐碗' })).toBeVisible({ timeout: 22_000 });

  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await page.getByRole('button', { name: '服裝', exact: true }).click();
  await page.getByRole('button', { name: '試穿蜂蜜工作圍裙' }).click();
  await page.getByRole('button', { name: '購買蜂蜜工作圍裙，55 金幣' }).click();
  await page.getByRole('button', { name: '儲存裝備' }).click();
  await page.getByRole('button', { name: '放大預覽' }).click();
  await page.getByRole('button', { name: '縮小預覽' }).click();
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: '全部', exact: true }).click();
  await capture(page, `${key}-shop`);

  await page.getByRole('button', { name: '換裝模式', exact: true }).click();
  await capture(page, `${key}-wardrobe`);
  if (isMobile) {
    const sheet = page.getByRole('button', { name: '我的衣櫃', exact: true });
    await sheet.click();
    await expect(sheet).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas).toBeVisible();
    await sheet.click();
    const before = Number(await canvas.getAttribute('data-camera-zoom'));
    const rect = (await canvas.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const points = (spacing: number) => [-1, 1].map((direction, id) => ({
      x: rect.x + rect.width / 2 + direction * spacing, y: rect.y + rect.height / 2, id,
    }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(26) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(72) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Number(await canvas.getAttribute('data-camera-zoom'))).toBeGreaterThan(before);
    await cdp.detach();
    await page.setViewportSize({ width: 851, height: 393 });
    await page.getByRole('button', { name: '生活模式' }).click();
    await capture(page, 'mobile-landscape-cabin');
  }
  await page.getByRole('button', { name: '返回首頁' }).click();
  await expect(page.locator('.home-diorama canvas')).toHaveAttribute('data-scene-ready', 'true', { timeout: 35_000 });
  if (!isMobile) {
    await pressModel(page, page.locator('.home-diorama canvas'), 'truck', false);
    await expect(page.locator('.app')).toHaveAttribute('data-screen', 'select');
    await page.goto('/?e2e=1');
    const home = page.locator('.home-diorama canvas');
    await expect(home).toHaveAttribute('data-scene-ready', 'true', { timeout: 35_000 });
    await pressModel(page, home, 'mailbox', false);
    await expect(page.locator('.app')).toHaveAttribute('data-screen', 'playing');
  }
  expect(errors).toEqual([]);
});

test('the collection fits all eight items and saves a raincoat and backpack together', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, graphicsQuality: 'medium', reducedMotion: true, wardrobe: { coins: 900 },
    }));
  }, saveKey);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?e2e=1');
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await expect(page.locator('.cat-view canvas')).toHaveAttribute('data-scene-ready', 'true', { timeout: 35_000 });
  const collection = [
    ['星星睡衣', 'star-pajamas'], ['月亮睡衣', 'moon-pajamas'],
    ['鼠尾草雨衣', 'sage-raincoat'], ['海軍藍水手服', 'navy-sailor'],
    ['珊瑚紅水手服', 'coral-sailor'], ['蜂蜜雨衣', 'honey-raincoat'],
    ['奶茶小背包', 'cream-backpack'], ['森林小背包', 'moss-backpack'],
  ] as const;
  await page.getByRole('button', { name: '服裝', exact: true }).click();
  for (const [name, id] of collection) {
    if (id === 'cream-backpack') await page.getByRole('button', { name: '配件', exact: true }).click();
    const loaded = page.waitForResponse(response => response.url().endsWith(`/collection/${id}.glb`) && response.ok());
    await page.getByRole('button', { name: `試穿${name}`, exact: true }).click();
    await loaded;
    await expect(page.getByRole('button', { name: `卸下${name}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: '儲存裝備' })).toBeDisabled();
    await expect(page.getByText('裝備預覽載入失敗，請重新試穿。')).toHaveCount(0);
    if (id === 'honey-raincoat') await page.getByRole('button', { name: '購買蜂蜜雨衣，400 金幣' }).click();
  }
  await page.getByRole('button', { name: '購買森林小背包，280 金幣' }).click();
  await page.getByRole('button', { name: '儲存裝備' }).click();
  const equipped = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).wardrobe.equipped, saveKey);
  await expect.poll(equipped).toEqual({ head: 'courier-cap', outfit: 'honey-raincoat', back: 'moss-backpack' });
  await page.getByRole('button', { name: '換裝模式', exact: true }).click();
  await page.getByRole('button', { name: '卸下蜂蜜雨衣', exact: true }).click();
  await page.getByRole('button', { name: '儲存裝備' }).click();
  await expect.poll(equipped).toEqual({ head: 'courier-cap', back: 'moss-backpack' });
  expect(errors).toEqual([]);
});
