import { expect, test } from '@playwright/test';

// D115: a brand-new player skips the home screen and lands in level 1 with the move tip visible;
// once a save exists the game opens on the home screen as before.
test('first run lands in level 1; a returning player starts on the home screen', async ({ page }) => {
  await page.goto('/?e2e=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?e2e=1&firstRun=1');
  await expect.poll(() => page.evaluate(() => (window as any).__ppe?.state().screen)).toBe('playing');
  expect(await page.evaluate(() => (window as any).__ppe.state().levelId)).toBe(1);
  await expect(page.getByTestId('board-canvas').locator('canvas')).toBeVisible();
  await expect(page.getByTestId('level-hint')).toBeVisible();

  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).__ppe?.state().screen)).toBe('home');
});

test('the move tip stays visible in a short 907×510 portal iframe', async ({ page }) => {
  await page.setViewportSize({ width: 907, height: 510 });
  await page.goto('/?e2e=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?e2e=1&firstRun=1');
  await expect.poll(() => page.evaluate(() => (window as any).__ppe?.state().screen)).toBe('playing');
  await expect(page.getByTestId('level-hint')).toBeVisible();
});

// D117: places stay visible but locked until their level is delivered; Daily is a single entry.
test('home keeps locked places visible with the level that opens them', async ({ page }) => {
  await page.goto('/?e2e=1');
  await page.evaluate(() => localStorage.setItem('parcel-pop-express.save', JSON.stringify({ schemaVersion: 1, completedLevelIds: [1], lastLevelId: 2 })));
  await page.goto('/?e2e=1');
  await expect(page.getByRole('button', { name: /森林百貨/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /貓咪小屋/ })).toContainText('第 4 關解鎖');
  await expect(page.getByTestId('daily')).toBeDisabled();
  await expect(page.getByTestId('daily-calendar')).toHaveCount(0);
});

// D118: tapping a map stop opens its card; Play starts that level.
test('map stop opens a level card whose Play starts the level', async ({ page }) => {
  await page.goto('/?e2e=1');
  await page.evaluate(() => localStorage.setItem('parcel-pop-express.save', JSON.stringify({ schemaVersion: 1, completedLevelIds: [1, 2], lastLevelId: 3, stars: { 1: 3, 2: 1 } })));
  await page.goto('/?e2e=1');
  await page.getByTestId('open-map').click();
  await page.getByTestId('level-2').click();
  await expect(page.getByTestId('level-pop')).toContainText('再挑戰');
  await page.getByTestId('level-play').click();
  await expect.poll(() => page.evaluate(() => (window as any).__ppe.state().levelId)).toBe(2);
  await expect.poll(() => page.evaluate(() => (window as any).__ppe.state().screen)).toBe('playing');
});
