import { mkdir } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';

/** Shop spec §4.1: every purchase goes through the confirmation dialog. */
async function confirmBuy(page: Page) {
  await page.getByRole('dialog', { name: '確認購買' }).getByRole('button', { name: '確認購買' }).click();
}

const evidence = process.env.HOUSE_EVIDENCE_DIR;
const saveKey = 'parcel-pop-express.save';
test.use({ actionTimeout: 15_000 });
// D117: the store opens after level 2 and the cat house after level 4, so every seeded save has delivered 1–4.

async function capture(page: Page, name: string) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.waitForTimeout(460);
  await page.screenshot({ path: `${evidence}/${name}.png`, scale: 'css', animations: 'disabled', timeout: 25_000 });
}

test('shop unlocks, furniture and two-piece outfits persist with the same wallet', async ({ page }) => {
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, graphicsQuality: '2d', completedLevelIds: [1, 2, 3, 4], wardrobe: {
        coins: 350,
        owned: ['forest-post-shoes'],
        equipped: { head: 'courier-cap', outfit: 'post-office-apron', shoes: 'forest-post-shoes' },
      },
    }));
  }, saveKey);
  await page.goto('/');
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await expect(page.getByRole('list', { name: '目前試穿' }).getByRole('img', { name: '森林郵務鞋' })).toBeVisible();
  await page.getByRole('button', { name: '配件', exact: true }).click();
  // D117: the store opens after level 2, so level-2 items (round glasses) are already on sale; the lock itself is unit-tested.
  // V7: cards only select; the one Buy button sits in the action bar under the grid.
  await page.getByRole('button', { name: '試穿圓框眼鏡' }).click();
  await expect(page.getByRole('button', { name: '購買圓框眼鏡，60 金幣' })).toBeEnabled();
  await page.getByRole('button', { name: '卸下圓框眼鏡' }).click();
  await expect(page.getByRole('button', { name: '試穿隨身郵包' })).toHaveCount(0);
  await page.getByRole('button', { name: '套裝', exact: true }).click();
  await page.getByRole('button', { name: '預覽蜂蜜郵差套裝' }).click();
  // shop spec §4.2: 85 = 85% of cap 45 + apron 55; owning both pays the one-time set reward
  await page.getByRole('button', { name: '購買蜂蜜郵差套裝，85 金幣' }).click();
  await confirmBuy(page);
  await expect(page.getByRole('dialog', { name: '套裝集齊！' })).toBeVisible();
  await page.getByRole('button', { name: '太棒了' }).click();
  await expect(page.getByRole('list', { name: '目前試穿' }).getByRole('img', { name: /鞋/ })).toHaveCount(0);
  await page.getByRole('button', { name: '立即裝備' }).click();
  await page.getByTestId('look-change').getByRole('button', { name: '關閉' }).click(); // before / after card

  await page.getByRole('button', { name: '精選', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '商品分類' }).getByRole('button', { name: /^(玩具|消耗品|鞋子)$/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(預覽|試穿).*(毛線球|餅乾|鞋|靴)/ })).toHaveCount(0);

  await page.getByRole('button', { name: '家具', exact: true }).click();
  await page.getByRole('button', { name: '預覽蜂蜜睡窩', exact: true }).click();
  await page.getByRole('button', { name: '購買蜂蜜睡窩，55 金幣' }).click();
  await confirmBuy(page);
  await page.getByRole('button', { name: '布置蜂蜜睡窩', exact: true }).click();
  await page.getByRole('button', { name: '衣櫃', exact: true }).click();
  await expect(page.getByTestId('saved-looks-count')).toHaveText('0 / 12');
  await page.getByRole('textbox', { name: '套裝名稱' }).fill('出門配送');
  await page.getByRole('button', { name: '收藏目前造型' }).click();
  await expect(page.getByTestId('saved-looks-count')).toHaveText('1 / 12');
  // 350 − set 85 + set reward 40 − bed 55
  await expect(page.getByLabel('250 金幣')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
  await page.getByRole('button', { name: '布置', exact: true }).click();
  await expect(page.getByRole('button', { name: '布置蜂蜜睡窩', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '完成編輯', exact: true }).click();
  await page.getByRole('button', { name: '換裝', exact: true }).click();
  await expect(page.getByRole('button', { name: '卸下蜂蜜工作圍裙' })).toBeVisible();
  // D120: saved looks sit above the grid and start open once there is one
  await expect(page.getByRole('button', { name: '套用出門配送', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '還原預設' }).click();
  await page.getByRole('button', { name: '換上造型' }).click();
  await expect(page.getByRole('button', { name: '卸下森林郵務帽' })).toBeVisible();
});

/** V7: phones keep the furniture shortcuts in the 互動 drawer (wide screens open it by default). */
async function openInteract(page: Page) {
  const toggle = page.getByRole('button', { name: '互動', exact: true });
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
}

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
      schemaVersion: 1, completedLevelIds: [1, 2, 3, 4], graphicsQuality: 'medium', wardrobe: { coins: 380 },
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
  await openInteract(page);
  await page.getByRole('button', { name: '前往餐碗' }).click();
  await expect(canvas).toHaveAttribute('data-cat-clip', 'Walk', { timeout: 14_000 });
  await expect(page.getByRole('status').filter({ hasText: '橘貓抵達餐碗' })).toBeVisible({ timeout: 22_000 });

  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await page.getByRole('button', { name: '服裝', exact: true }).click();
  await page.getByRole('button', { name: '試穿蜂蜜工作圍裙' }).click();
  await page.getByRole('button', { name: '購買蜂蜜工作圍裙，55 金幣' }).click();
  await confirmBuy(page);
  await page.getByRole('button', { name: '立即裝備' }).click();
  await page.getByTestId('look-change').getByRole('button', { name: '關閉' }).click(); // before / after card
  // shop spec §6.1: the fitting room zooms too (buttons on desktop; phones fold camera tools and use pinch)
  if (!isMobile) {
    await expect(page.getByRole('button', { name: '放大預覽' })).toBeVisible();
    await expect(page.getByRole('button', { name: '縮小預覽' })).toBeVisible();
  }
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: '精選', exact: true }).click();
  await capture(page, `${key}-shop`);

  await page.getByRole('button', { name: '衣櫃', exact: true }).click();
  await capture(page, `${key}-wardrobe`);
  if (isMobile) {
    const sheet = page.getByRole('button', { name: '我的衣櫃', exact: true });
    await sheet.click();
    await expect(sheet).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas).toBeVisible();
    await sheet.click();
    // The sheet resizes the canvas and the fit follows; measure once the zoom has settled.
    let before = NaN;
    await expect.poll(async () => {
      const now = Number(await canvas.getAttribute('data-camera-zoom'));
      const settled = now === before;
      before = now;
      return settled;
    }, { intervals: [250] }).toBe(true);
    const rect = (await canvas.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const points = (spacing: number) => [-1, 1].map((direction, id) => ({
      x: rect.x + rect.width / 2 + direction * spacing, y: rect.y + rect.height / 2, id,
    }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(26) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(72) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // shop spec §6.1: pinching out zooms the fitting room in (it used to be locked)
    await expect.poll(async () => Number(await canvas.getAttribute('data-camera-zoom'))).toBeGreaterThan(before);
    await cdp.detach();
    await page.setViewportSize({ width: 851, height: 393 });
    await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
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
      schemaVersion: 1, completedLevelIds: Array.from({ length: 12 }, (_, i) => i + 1), graphicsQuality: 'medium', reducedMotion: true, wardrobe: { coins: 900 },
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
    // An unowned try-on offers Buy, never Wear Now (V7: try-ons are never written to the saved outfit).
    await expect(page.getByRole('button', { name: new RegExp(`^購買${name}，`) })).toBeVisible();
    await expect(page.getByRole('button', { name: '立即裝備' })).toHaveCount(0);
    await expect(page.getByText('裝備預覽載入失敗，請重新試穿。')).toHaveCount(0);
    if (id === 'honey-raincoat') {
      await page.getByRole('button', { name: '購買蜂蜜雨衣，320 金幣' }).click();
      await confirmBuy(page);
    }
  }
  await page.getByRole('button', { name: '購買森林小背包，280 金幣' }).click();
  await confirmBuy(page);
  await page.getByRole('button', { name: '立即裝備' }).click();
  await page.getByTestId('look-change').getByRole('button', { name: '關閉' }).click(); // before / after card
  const equipped = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).wardrobe.equipped, saveKey);
  await expect.poll(equipped).toEqual({ head: 'courier-cap', outfit: 'honey-raincoat', back: 'moss-backpack' });
  await page.getByRole('button', { name: '衣櫃', exact: true }).click();
  await page.getByRole('button', { name: '卸下蜂蜜雨衣', exact: true }).click();
  await page.getByRole('button', { name: '換上造型' }).click();
  await expect.poll(equipped).toEqual({ head: 'courier-cap', back: 'moss-backpack' });
  const playerLook = JSON.stringify({ head: 'courier-cap', back: 'moss-backpack' });
  await page.getByRole('button', { name: '返回首頁' }).click();
  await expect(page.locator('.home-diorama canvas')).toHaveAttribute('data-cat-look', playerLook, { timeout: 25_000 });
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('board-canvas').locator('canvas')).toHaveAttribute('data-cat-look', playerLook, { timeout: 25_000 });
  expect(errors).toEqual([]);
});

async function canvasPoint(canvas: Locator, attribute: string) {
  const box = (await canvas.boundingBox())!;
  const [x, y] = (await canvas.getAttribute(attribute))!.split(',').map(Number);
  return { x: box.x + (1 + x!) / 2 * box.width, y: box.y + (1 - y!) / 2 * box.height };
}

async function dragFurniture(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, mobile: boolean) {
  if (!mobile) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let step = 1; step <= 8; step++) {
    const fraction = step / 8;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: from.x + fraction * (to.x - from.x), y: from.y + fraction * (to.y - from.y) }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test('V2 drag, rotate, invalid drop, undo, inventory, persistence and relocated interaction', async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, completedLevelIds: [1, 2, 3, 4], graphicsQuality: 'medium', reducedMotion: false, wardrobe: { coins: 250 },
    }));
  }, saveKey);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?e2e=1');
  await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
  await page.getByRole('button', { name: '布置', exact: true }).click();
  const canvas = page.locator('.cat-view canvas');
  await expect(canvas).toHaveAttribute('data-editor-ready', 'true', { timeout: 15000 });
  const focusCat = page.getByRole('button', { name: '聚焦橘貓' });
  await focusCat.click();
  await expect(canvas).toHaveAttribute('data-camera-preset', 'CatFollowCamera');
  await focusCat.click();
  await expect(canvas).toHaveAttribute('data-camera-preset', 'FurnitureEditingCamera');
  const overflow = await page.locator('.cat-product-status small').evaluateAll(nodes => nodes.some(node => {
    const text = node.getBoundingClientRect();
    const card = node.closest('.cat-product')!.getBoundingClientRect();
    return text.width > card.width || (text.width > 0 && (text.left < card.left || text.right > card.right));
  }));
  expect(overflow).toBe(false);
  const projectedBed = 'data-target-starter-bed';
  await expect(canvas).toHaveAttribute(projectedBed, /,/);
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).house?.layout, saveKey);
  const start = await canvasPoint(canvas, projectedBed);
  const target = await canvasPoint(canvas, 'data-grid-move');
  await dragFurniture(page, start, target, isMobile);
  await expect(page.getByRole('button', { name: '確認擺放', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '旋轉 90°', exact: true }).click();
  await capture(page, isMobile ? 'v2-mobile-placement' : 'v2-desktop-placement');
  await page.getByRole('button', { name: '確認擺放', exact: true }).click();
  await page.getByRole('button', { name: '復原', exact: true }).click();
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await page.getByRole('button', { name: '儲存配置', exact: true }).click();
  await expect.poll(async () => (await saved()).find((item: { id: string }) => item.id === 'starter-bed')).toMatchObject({
    position: [-1.25, -1.5], turn: 1,
  });

  await page.getByRole('button', { name: '完成編輯', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-editor-ready', 'false');
  await openInteract(page);
  await page.getByRole('button', { name: '前往睡窩', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-cat-clip', 'SleepLoop', { timeout: 18_000 });
  const [catX, catZ] = (await canvas.getAttribute('data-cat-position'))!.split(',').map(Number);
  expect(catX).toBeCloseTo(-.05, 2);
  expect(catZ).toBeCloseTo(-1.5, 2);
  await page.getByRole('button', { name: '布置', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-editor-ready', 'true');
  const moved = await canvasPoint(canvas, projectedBed);
  const entry = await canvasPoint(canvas, 'data-grid-entry');
  await dragFurniture(page, moved, entry, isMobile);
  await expect(page.getByRole('button', { name: '確認擺放', exact: true })).toBeDisabled();
  await expect(page.getByText('請保留橘貓的入口')).toBeVisible();
  await page.getByRole('button', { name: '取消擺放' }).click();

  await page.getByRole('button', { name: '布置苔綠睡窩', exact: true }).click();
  await page.getByRole('button', { name: '收回倉庫' }).click();
  await page.getByRole('button', { name: '儲存配置', exact: true }).click();
  await expect.poll(async () => (await saved()).some((item: { id: string }) => item.id === 'starter-bed')).toBe(false);
  await page.getByRole('button', { name: '布置苔綠睡窩', exact: true }).click();
  await page.getByRole('button', { name: '確認擺放', exact: true }).click();
  await page.getByRole('button', { name: '儲存配置', exact: true }).click();
  const restored = (await saved()).find((item: { productId: string }) => item.productId === 'moss-bed');
  expect(restored).toBeTruthy();

  await page.reload();
  await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
  await expect(canvas).toHaveAttribute(`data-target-${restored.id}`, /,/);
  await pressModel(page, canvas, restored.id, isMobile);
  await expect(canvas).toHaveAttribute('data-cat-clip', 'Walk', { timeout: 12_000 });
  await expect(canvas).toHaveAttribute('data-cat-clip', 'SleepLoop', { timeout: 18_000 });

  const overview = Number(await canvas.getAttribute('data-camera-zoom'));
  // Phone portrait folds follow / lighting / photo into the ⋯ menu.
  if (isMobile) await page.getByRole('button', { name: '更多視角工具' }).click();
  await page.getByRole('button', { name: '跟隨橘貓', exact: true }).click();
  await expect.poll(async () => Number(await canvas.getAttribute('data-camera-zoom'))).toBeGreaterThan(overview);
  await page.getByRole('button', { name: '恢復預設視角' }).click();
  await page.getByRole('radiogroup', { name: '光影時段' }).getByRole('radio', { name: '黃昏' }).click();
  await capture(page, isMobile ? 'v2-mobile-dusk' : 'v2-desktop-dusk');
  await page.getByRole('radiogroup', { name: '光影時段' }).getByRole('radio', { name: '夜晚' }).click();
  await page.getByRole('button', { name: '拍照', exact: true }).click();
  await expect(page.getByRole('button', { name: '下載照片' })).toBeVisible();
  await capture(page, isMobile ? 'v2-mobile-night-photo' : 'v2-desktop-night-photo');
  if (!isMobile) {
    const photo = page.waitForEvent('download');
    await page.getByRole('button', { name: '下載照片' }).click();
    expect((await photo).suggestedFilename()).toBe('meow-express-cat-house.png');
  }
  await page.getByRole('button', { name: '退出拍照' }).click();
  await expect(page.getByRole('button', { name: '貓咪小屋', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('V2 shop uses distinct previews for furniture, finishes and clothing', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    schemaVersion: 1, completedLevelIds: [1, 2, 3, 4, 5, 6], graphicsQuality: 'medium', reducedMotion: true,
  })), saveKey);
  await page.goto('/?e2e=1');
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  for (const [category, item, preview] of [
    ['家具', '蜂蜜睡窩', '貓咪小屋 3D 場景'],
    ['壁紙地板', '暖色胡桃木', '貓咪小屋 3D 場景'],
    ['家具', '亞麻吊燈', '貓咪小屋 3D 場景'],
  ]) {
    await page.getByRole('button', { name: category, exact: true }).click();
    await page.getByRole('button', { name: `預覽${item}`, exact: true }).click();
    await expect(page.locator('.cat-view')).toHaveAttribute('aria-label', preview!);
    await expect(page.locator('.cat-scene-label')).toHaveText(item!);
    await expect(page.getByRole('button', { name: '立即裝備', exact: true })).toHaveCount(0);
  }
  await page.getByRole('button', { name: '取消預覽亞麻吊燈', exact: true }).click();
  await expect(page.getByRole('button', { name: '預覽亞麻吊燈', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.cat-view')).toHaveAttribute('aria-label', /橘貓 3D 試穿/);

  await page.getByRole('button', { name: '服裝', exact: true }).click();
  const honey = page.getByRole('button', { name: /^(試穿|卸下)蜂蜜工作圍裙$/ });
  const canvas = page.locator('.cat-view canvas');
  await honey.click();
  await expect(honey).toHaveAttribute('aria-pressed', 'true');
  await expect(honey.locator('.cat-check')).toHaveCount(1);
  await expect(canvas).toHaveAttribute('data-cat-look', /"outfit":"honey-apron"/);
  await honey.click();
  await expect(honey).toHaveAttribute('aria-pressed', 'false');
  await expect(honey.locator('.cat-check')).toHaveCount(0);
  await expect(canvas).toHaveAttribute('data-cat-look', /^((?!"outfit").)*$/);

  await page.getByRole('button', { name: '套裝', exact: true }).click();
  const bundle = page.getByRole('button', { name: /^(預覽|取消預覽)蜂蜜郵差套裝$/ });
  await bundle.click();
  await expect(bundle).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas).toHaveAttribute('data-cat-look', /"head":"honey-cap".*"outfit":"honey-apron"/);
  await bundle.click();
  await expect(bundle).toHaveAttribute('aria-pressed', 'false');
  await expect(canvas).toHaveAttribute('data-cat-look', '{}');

  await page.getByRole('button', { name: '服裝', exact: true }).click();
  await page.getByRole('button', { name: '試穿星星睡衣', exact: true }).click();
  await expect(page.locator('.cat-view')).toHaveAttribute('aria-label', /橘貓 3D 試穿/);
});
