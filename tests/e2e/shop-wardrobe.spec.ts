import { expect, test, type Page } from '@playwright/test';

/** docs/PARCEL_POP_EXPRESS_SHOP_WARDROBE_OPTIMIZATION_SPEC.md acceptance flows (2D graphics keep these fast). */
const saveKey = 'parcel-pop-express.save';

async function seed(page: Page, wardrobe: Record<string, unknown>, completedLevelIds = [1, 2]) {
  await page.addInitScript(([key, value]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, [saveKey, JSON.stringify({ schemaVersion: 1, graphicsQuality: '2d', completedLevelIds, wardrobe })] as const);
  await page.goto('/');
}

const coins = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).wardrobe.coins, saveKey);

test('§5.1 first visit: New mark → guide → cancel costs nothing → first purchase → wear; shown once', async ({ page }) => {
  await seed(page, { coins: 120 });
  await expect(page.getByTestId('shop-new')).toBeVisible();
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  const guide = page.locator('.cat-guide');
  await expect(guide).toContainText('蜂蜜工作圍裙');
  await page.getByRole('button', { name: '試穿蜂蜜工作圍裙' }).click();
  await expect(guide).toContainText('很適合');

  // §4.1: the dialog shows price and balance after; cancelling charges nothing
  await page.getByRole('button', { name: '購買蜂蜜工作圍裙，55 金幣' }).click();
  const dialog = page.getByRole('dialog', { name: '確認購買' });
  await expect(dialog).toContainText('蜂蜜工作圍裙');
  await expect(dialog).toContainText('65');
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await coins(page)).toBe(120);

  await page.getByRole('button', { name: '購買蜂蜜工作圍裙，55 金幣' }).click();
  // a double tap on Confirm charges once
  await dialog.getByRole('button', { name: '確認購買' }).evaluate((button: HTMLElement) => { button.click(); button.click(); });
  await expect.poll(() => coins(page)).toBe(65);
  await expect(guide).toContainText('立即裝備');
  await page.getByRole('button', { name: '立即裝備' }).click();
  await page.getByTestId('look-change').getByRole('button', { name: '關閉' }).click(); // before / after card
  await expect(page.getByText('第一件新衣服到手')).toBeVisible();
  await expect(guide).toHaveCount(0);
  expect(await coins(page)).toBe(65);

  await page.getByRole('button', { name: '返回首頁' }).click();
  await expect(page.getByTestId('shop-new')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await expect(page.getByRole('button', { name: '精選', exact: true })).toBeVisible();
  await expect(guide).toHaveCount(0);
});

test('§4.3 saved looks count, persist, apply, delete and stop at 12', async ({ page }) => {
  await seed(page, { coins: 0, shop: { visited: true, guideDone: true, seen: {} } });
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await page.getByRole('button', { name: '衣櫃', exact: true }).click();
  const count = page.getByTestId('saved-looks-count');
  await expect(count).toHaveText('0 / 12');
  await page.getByRole('button', { name: '收藏目前造型' }).click();
  await expect(count).toHaveText('1 / 12');
  await expect(page.getByRole('button', { name: '套用造型 1' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await page.getByRole('button', { name: '衣櫃', exact: true }).click();
  await expect(count).toHaveText('1 / 12');
  await page.getByRole('button', { name: '卸下森林郵務帽' }).click();
  await page.getByRole('button', { name: '套用造型 1' }).click();
  await expect(page.getByRole('button', { name: '卸下森林郵務帽' })).toBeVisible();
  await page.getByRole('button', { name: '刪除套裝 造型 1' }).click();
  await expect(count).toHaveText('0 / 12');

  for (let i = 1; i <= 12; i++) {
    await page.getByRole('button', { name: '收藏目前造型' }).click();
    await expect(count).toHaveText(`${i} / 12`);
  }
  await expect(page.getByRole('button', { name: '收藏目前造型' })).toBeDisabled();
  await expect(page.getByText('套裝收藏已滿 12 套，請先刪除一套再收藏。')).toBeVisible();
});

test('§4.2 set credit, §5.4 progress and reward, §5.2 locked price, §6.2 tools', async ({ page }) => {
  await seed(page, { coins: 300, owned: ['honey-apron'], shop: { visited: true, guideDone: true, seen: {} } }, [1, 2, 3, 4]);
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
  await page.getByRole('button', { name: '套裝', exact: true }).click();
  await expect(page.getByRole('button', { name: '預覽蜂蜜郵差套裝' })).toContainText('已擁有 1/2 件，折抵 47');
  await page.getByRole('button', { name: '預覽蜂蜜郵差套裝' }).click();
  await expect(page.getByRole('list', { name: '套裝內容' })).toContainText('單買合計 100，套裝價 85');
  await page.getByRole('button', { name: '購買蜂蜜郵差套裝，38 金幣' }).click();
  await page.getByRole('dialog', { name: '確認購買' }).getByRole('button', { name: '確認購買' }).click();
  await expect(page.getByRole('dialog', { name: '套裝集齊！' })).toBeVisible();
  await page.getByRole('button', { name: '太棒了' }).click();
  await expect.poll(() => coins(page)).toBe(300 - 38 + 40);

  // §5.2: a house-level lock shows its condition and its price
  await page.getByRole('button', { name: '家具', exact: true }).click();
  const settee = page.getByRole('button', { name: '預覽森林閱讀沙發' });
  await expect(settee).toContainText('住宅 Lv.2 解鎖');
  await expect(settee).toContainText('95');
  // §6.2: affordable filter and wishlist goal
  // phones fold the tools behind 篩選
  if (await page.locator('.cat-tools-open').isVisible()) await page.locator('.cat-tools-open').click();
  await page.getByRole('button', { name: '買得起', exact: true }).click();
  await expect(settee).toHaveCount(0);
  await page.getByRole('button', { name: '買得起', exact: true }).click();
  await page.getByRole('button', { name: '配件', exact: true }).click();
  await page.getByRole('button', { name: '加入心願：森林小背包' }).click();
  await expect(page.locator('.cat-wish-goal')).toContainText('可以買森林小背包了！');

  await page.getByRole('button', { name: '衣櫃', exact: true }).click();
  await expect(page.getByTestId('collection-sets')).toContainText('1/');
  await expect(page.getByTestId('collection-clothes')).toContainText('2/');
});

test.describe('English shop and cottage', () => {
  test.use({ locale: 'en-US' });
  const wardrobe = { coins: 315, owned: ['honey-apron'], equipped: { outfit: 'honey-apron' },
    shop: { visited: true, guideDone: true, seen: {} } };

  test('all cottage entrances wait for the fourth clear', async ({ page }) => {
    const chunk = '**/CatRoom-*.js';
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route(chunk, async route => {
      await pending;
      await route.continue();
    });
    await seed(page, wardrobe, [1, 2, 3]);
    await expect(page.locator('.home-place').filter({ hasText: 'Cat Cottage' })).toBeDisabled();
    await page.locator('.home-place').filter({ hasText: 'Forest Store' }).click();
    try {
      await expect(page.locator('.place-loading').getByRole('status')).toHaveText('Opening the Forest Store…');
      await expect(page.getByTestId('home-still').locator('img')).toHaveJSProperty('complete', true);
      await expect(page.getByTestId('home-still')).toBeVisible();
    } finally {
      release();
    }
    await expect(page.locator('button[data-place=house]')).toBeDisabled();
    await expect(page.locator('main')).toHaveAttribute('data-mode', 'shop');
    await expect(page.getByRole('button', { name: 'Walls & Floors', exact: true })).toBeVisible();
  });

  test('bonus quote, equipped snapshot and wardrobe state', async ({ page }) => {
    await seed(page, wardrobe, [1, 2, 3, 4]);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(button('Cat Cottage')).toBeEnabled();
    await button('Forest Store').click();
    await button('Cat Cottage').click();
    await button('Decorate').click();
    await expect(button('Walls & Floors')).toBeVisible();
    await button('Forest Store').click();
    await button('Sets').click();
    await page.locator('button[aria-label*="Honey Courier Set"]').first().click();
    await page.locator('.cat-buy').click();
    const quote = page.locator('.cat-confirm-sum');
    await expect(quote.locator('dd')).toHaveText(['38', '+40', '317']);
    await expect(quote).toContainText('Set Bonus');
    expect(await coins(page)).toBe(315);
    await page.locator('.cat-confirm .cat-primary').click();
    await expect.poll(() => coins(page)).toBe(317);
    await page.locator('.cat-modal button').first().click();
    await page.locator('.cat-actions .cat-primary').click();
    const portraits = page.getByTestId('look-change').locator('figure [data-look]');
    await expect(portraits.first()).toHaveAttribute('data-look', 'honey-apron');
    await expect(portraits.last()).toHaveAttribute('data-look', 'honey-apron honey-cap');
    await page.locator('.cat-modal button').first().click();
    await button('Wardrobe').click();
    await expect(button('Equipped')).toBeDisabled();
    await page.locator('button[aria-label*="Honey Courier Cap"]').first().click();
    await expect(button('Wear')).toBeEnabled();
    await button('Wear').click();
    await expect(button('Equipped')).toBeDisabled();
    await expect(page.locator('.cat-notice')).toContainText('New look on!');
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).wardrobe.equipped, saveKey))
      .toEqual({ outfit: 'honey-apron' });
    await expect(page.locator('.cat-wallet')).toHaveText('317');
    await button('Back to Home').click();
    await expect(page.getByTestId('home-coins')).toHaveText('317');
  });
});
