import { expect, test } from '@playwright/test';

// D102: the language follows the browser on first run, can be switched in Settings and is saved.
test.describe('language', () => {
  test.use({ locale: 'en-US' });

  test('English browser starts in English; switching to 繁體中文 is saved across reloads', async ({ page }) => {
    await page.goto('/?e2e=1');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/?e2e=1');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('continue')).toHaveText('Play');
    await expect(page.getByTestId('open-map')).toContainText('Delivery Map');

    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByTestId('language').getByRole('radio', { name: '繁體中文' }).click();
    await expect(page.getByRole('heading', { name: '設定' })).toBeVisible();
    await page.getByRole('button', { name: '完成', exact: true }).click();
    await expect(page.getByTestId('continue')).toHaveText('開始配送');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
    await expect(page.getByTestId('continue')).toHaveText('開始配送');
  });

  test('the playing HUD and tools are translated', async ({ page }) => {
    await page.goto('/?e2e=1');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/?e2e=1');
    await page.getByTestId('continue').click();
    await expect(page.getByTestId('level-pill')).toHaveText('Level 1');
    await expect(page.getByTestId('restart')).toContainText('Retry');
    await expect(page.getByText('Moves Left').first()).toBeVisible();
  });
});
