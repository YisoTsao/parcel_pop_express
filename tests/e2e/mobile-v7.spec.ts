import { expect, test, type Page } from '@playwright/test';

/** Shop spec §4.1: every purchase goes through the confirmation dialog. */
async function confirmBuy(page: Page) {
  await page.getByRole('dialog', { name: '確認購買' }).getByRole('button', { name: '確認購買' }).click();
}

// V7 mobile layout (docs/MOBILE_V7.md): bottom-sheet shop, camera presets per viewport, no page overflow.
const saveKey = 'parcel-pop-express.save';
const seed = {
  schemaVersion: 1, completedLevelIds: [1, 2, 3, 4, 5, 6], graphicsQuality: 'medium', reducedMotion: true,
  wardrobe: { coins: 900 },
};

async function open(page: Page, screen: 'shop' | 'cat') {
  await page.addInitScript(([key, save]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, save); }, [saveKey, JSON.stringify(seed)] as const);
  await page.goto('/?e2e=1');
  await page.waitForFunction(() => (window as any).__ppe);
  await page.evaluate(sc => (window as any).__ppe.state().goto(sc), screen);
  await expect(page.locator('.cat-view canvas')).toHaveAttribute('data-camera-zoom', /\d/, { timeout: 35_000 });
}

const noPageScroll = (page: Page) => page.evaluate(() => ({
  y: document.documentElement.scrollHeight - innerHeight, x: document.documentElement.scrollWidth - innerWidth,
}));

/** Cards wholly inside the catalogue's scroll box. */
const fullCards = (page: Page) => page.evaluate(() => {
  const box = document.querySelector('.cat-catalog-scroll')!.getBoundingClientRect();
  return [...document.querySelectorAll('.cat-products > li')].filter(card => {
    const r = card.getBoundingClientRect();
    return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
  }).length;
});

test('phone shop: two full rows by default, the sheet drags between stops and the canvas follows', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'shop');
  const room = page.locator('.cat-room');
  await expect(room).toHaveAttribute('data-snap', 'shop');
  expect(await fullCards(page)).toBeGreaterThanOrEqual(6);
  expect(await noPageScroll(page)).toEqual({ x: 0, y: 0 });
  const bar = page.locator('.cat-action-bar');
  await expect(bar).toBeInViewport({ ratio: 1 });

  const canvas = page.locator('.cat-view canvas');
  const height = async () => (await canvas.boundingBox())!.height;
  const shopHeight = await height();
  const handle = page.locator('.cat-sheet-handle');
  const h = (await handle.boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2, 120, { steps: 8 });
  await page.mouse.up();
  await expect(room).toHaveAttribute('data-snap', 'browse');
  await expect.poll(height).toBeLessThan(shopHeight - 80);
  expect(await fullCards(page)).toBeGreaterThan(6);

  await handle.click();
  await expect(room).toHaveAttribute('data-snap', 'peek');
  await expect.poll(height).toBeGreaterThan(shopHeight + 80);
  await expect(bar).toBeInViewport({ ratio: 1 });
  await handle.press('ArrowUp');
  await expect(room).toHaveAttribute('data-snap', 'shop');

  // Selecting a card tries it on; the single Buy lives in the action bar.
  await expect(page.locator('.cat-product .cat-buy')).toHaveCount(0);
  await page.getByRole('button', { name: '試穿蜂蜜雨衣' }).click();
  await page.getByRole('button', { name: '購買蜂蜜雨衣，320 金幣' }).click();
  await confirmBuy(page);
  await page.getByRole('button', { name: '立即裝備' }).click();
  await page.getByTestId('look-change').getByRole('button', { name: '關閉' }).click(); // before / after card
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).wardrobe.equipped.outfit, saveKey)).toBe('honey-raincoat');
});

test('house camera presets refit on rotation and in edit mode', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'cat');
  const canvas = page.locator('.cat-view canvas');
  await expect(canvas).toHaveAttribute('data-camera-preset', 'MobilePortraitLivingCamera');
  const portrait = Number(await canvas.getAttribute('data-camera-zoom'));
  await expect(page.getByRole('navigation', { name: '小屋功能' }).getByRole('button')).toHaveCount(4);
  for (const button of await page.getByRole('navigation', { name: '小屋功能' }).getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(canvas).toHaveAttribute('data-camera-preset', 'MobileLandscapeLivingCamera');
  await expect.poll(async () => Number(await canvas.getAttribute('data-camera-zoom'))).not.toBe(portrait);
  expect(await noPageScroll(page)).toEqual({ x: 0, y: 0 });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '布置', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-camera-preset', 'FurnitureEditingCamera');
  expect(await noPageScroll(page)).toEqual({ x: 0, y: 0 });
});

for (const [width, height] of [[320, 568], [375, 667], [430, 932], [1366, 768], [1920, 1080]] as const) {
  test(`shop and house fit ${width}×${height} without page scroll`, async ({ page, isMobile }) => {
    test.skip(isMobile !== width < 700, 'each size runs on its matching project');
    await page.setViewportSize({ width, height });
    await open(page, 'shop');
    expect(await fullCards(page)).toBeGreaterThanOrEqual(width < 700 ? 6 : 8);
    await expect(page.locator('.cat-action-bar')).toBeInViewport({ ratio: 1 });
    expect(await noPageScroll(page)).toEqual({ x: 0, y: 0 });
    await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
    await expect(page.locator('.cat-life-nav')).toBeInViewport({ ratio: 1 });
    expect(await noPageScroll(page)).toEqual({ x: 0, y: 0 });
  });
}
