import { expect, test, type Page } from '@playwright/test';

/** Shop spec §4.1: every purchase goes through the confirmation dialog. */
async function confirmBuy(page: Page) {
  await page.getByRole('dialog', { name: '確認購買' }).getByRole('button', { name: '確認購買' }).click();
}

// FOREST_STORE_PLAN §6.3: clothing goes on sale one series at a time; the next one is teased as 即將到貨.
const saveKey = 'parcel-pop-express.save';
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

async function openShop(page: Page, completedLevelIds: number[], coins: number) {
  // June, so the seasonal winter series is not open early.
  await page.clock.setFixedTime(new Date('2026-06-10T10:00:00'));
  await page.addInitScript(([key, save]) => localStorage.setItem(key, save),
    [saveKey, JSON.stringify({ schemaVersion: 1, graphicsQuality: '2d', completedLevelIds, wardrobe: { coins } })] as const);
  await page.goto('/');
  await page.getByRole('button', { name: '森林百貨', exact: true }).click();
}

test('a new shop shows the postal series and teases the next one; level 12 brings the sailors', async ({ page }) => {
  await openShop(page, upTo(2), 100);
  await expect(page.getByRole('button', { name: '精選', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '試穿蜂蜜郵務帽' })).toBeVisible();
  const coming = page.getByTestId('coming-soon');
  await expect(coming).toHaveAccessibleName('即將到貨：居家與雨天，第 6 關到貨');
  await expect(coming.getByRole('button')).toHaveCount(0);

  await page.getByRole('button', { name: '服裝', exact: true }).click();
  await expect(page.getByRole('button', { name: '試穿蜂蜜工作圍裙' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^試穿(海軍藍水手服|蜂蜜雨衣|櫻花粉和服)$/ })).toHaveCount(0);
  await expect(coming).toBeVisible();

  // Coins short: the price turns red and the action bar says how many coins are missing.
  await page.getByRole('button', { name: '配件', exact: true }).click();
  await page.getByRole('button', { name: '試穿森林小背包' }).click();
  await expect(page.locator('.cat-product[data-short=true]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: '購買森林小背包，280 金幣' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '購買森林小背包，280 金幣' })).toContainText('還差 180 金幣');
});

test('a veteran save sees every series that has arrived, and the next teaser moves on', async ({ page }) => {
  await openShop(page, upTo(12), 900);
  await page.getByRole('button', { name: '服裝', exact: true }).click();
  await expect(page.getByRole('button', { name: '試穿海軍藍水手服' })).toBeVisible();
  await expect(page.getByRole('button', { name: '試穿蜂蜜雨衣' })).toBeVisible();
  await expect(page.getByRole('button', { name: '試穿森林探險外套' })).toHaveCount(0);
  await expect(page.getByTestId('coming-soon')).toHaveAccessibleName('即將到貨：森林探險，第 20 關到貨');
  await page.getByRole('button', { name: '試穿海軍藍水手服' }).click();
  await page.getByRole('button', { name: '購買海軍藍水手服，500 金幣' }).click();
  await confirmBuy(page);
  await expect(page.getByLabel('400 金幣')).toBeVisible();
});
