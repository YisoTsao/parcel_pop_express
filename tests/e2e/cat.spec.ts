import { expect, test } from '@playwright/test';

test('cat wardrobe previews locked items, saves purchases and restores the default look', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'parcel-pop-express.save';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, graphicsQuality: '2d' }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
  await page.getByRole('button', { name: '商店', exact: true }).click();
  await page.getByRole('button', { name: '試穿隨身郵包', exact: true }).click();
  await expect(page.getByRole('button', { name: '儲存裝備' })).toBeDisabled();
  await page.getByRole('button', { name: '購買隨身郵包，50 金幣' }).click();
  await page.getByRole('button', { name: '購買焦糖虎斑，70 金幣' }).click();
  await page.getByRole('button', { name: '儲存裝備' }).click();

  await page.getByRole('button', { name: '衣櫃', exact: true }).click();
  await page.getByRole('textbox', { name: '套裝名稱' }).fill('出門配送');
  await page.getByRole('button', { name: '收藏目前造型' }).click();
  await page.getByRole('button', { name: '小屋', exact: true }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '隨身郵包' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: '焦糖虎斑' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '焦糖虎斑' })).toBeVisible();
  await page.getByRole('button', { name: '衣櫃', exact: true }).click();
  await expect(page.getByRole('button', { name: '出門配送', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '還原預設' }).click();
  await page.getByRole('button', { name: '儲存裝備' }).click();
  await page.getByRole('button', { name: '小屋', exact: true }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '森林郵務帽' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: '郵務工作圍裙' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: '焦糖虎斑' })).toHaveCount(0);
});

test('3D fitting and zoom keep the active preview canvas', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('parcel-pop-express.save', JSON.stringify({
      schemaVersion: 1, graphicsQuality: 'medium', reducedMotion: true,
    }));
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
  await page.getByRole('button', { name: '商店', exact: true }).click();
  const canvas = page.locator('.cat-view canvas');
  await expect(canvas).toBeVisible();
  await canvas.evaluate(element => { element.dataset.originalPreview = 'true'; });

  const mapLoaded = page.waitForResponse(response => response.url().endsWith('/art/cat/ginger-tabby.jpg') && response.ok());
  await page.getByRole('button', { name: '試穿蜜柑虎斑', exact: true }).click();
  await mapLoaded;
  await expect(page.getByRole('button', { name: '卸下蜜柑虎斑', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '放大預覽' }).click();
  await page.getByRole('button', { name: '縮小預覽' }).click();
  await page.getByRole('button', { name: '小屋', exact: true }).click();
  await page.getByRole('button', { name: '睡覺', exact: true }).click();
  await page.getByRole('button', { name: '起身', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-original-preview', 'true');
  expect(errors).toEqual([]);
});
