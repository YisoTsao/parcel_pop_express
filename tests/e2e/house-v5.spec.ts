import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const KEY = 'parcel-pop-express.save';

/** Deliver level 1 `times` times through the real store/presenter (the construction advances per win). */
async function deliver(page: Page, times: number) {
  for (let k = 0; k < times; k++) {
    await page.evaluate(() => (window as any).__ppe.state().startLevel(1));
    await expect.poll(() => page.evaluate(() => !!(window as any).__ppe?.rows())).toBe(true);
    const moves = await page.evaluate(() => (window as any).__ppe.levels()[0].witnessMoves);
    for (const move of moves) {
      await expect.poll(() => page.evaluate(() => (window as any).__ppe.state().phase), { timeout: 15_000 }).toBe('idle');
      await page.evaluate((m) => (window as any).__ppe.state().submitMove(m), move);
    }
    await expect(page.getByTestId('result-won')).toBeVisible({ timeout: 20_000 });
  }
}

test('orders a stage at its map milestone, builds it by delivering, unveils it and switches rooms', async ({ page, isMobile }) => {
  test.setTimeout(180000);
  const sizes = isMobile ? [[390,844],[844,390]] : [[1920,1080],[1366,768]];
  for (const [width,height] of sizes) {
    await page.setViewportSize({ width: width!, height: height! });
    await page.goto('/');
    await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, graphicsQuality: 'medium', reducedMotion: true, wardrobe: { coins: 700 },
      // D86 milestones (levels 10 and 25) are delivered; D83 costs: 6 + 14 of each material, 6 + 15 stamps.
      completedLevelIds: Array.from({ length: 25 }, (_, i) => i + 1),
      stars: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 7: 3 }, progression: { materials: { brick: 20, glass: 20, wood: 20, lamp: 20 } },
    })), KEY);
    await page.goto('/?e2e=1');
    await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
    const canvas = page.locator('.cat-view canvas');
    await expect(canvas).toHaveAttribute('data-cat-look', /outfit/, {timeout:30000});
    async function photo(scene: string) {
      const dir = process.env.HOUSE_EVIDENCE_DIR;
      if (dir) {
        await mkdir(dir,{recursive:true});
        await page.screenshot({path:dir + '/' + width + 'x' + height + '-' + scene + '.png',scale:'css',animations:'disabled'});
      }
    }
    await photo('starter');
    await page.getByRole('button',{name:'布置',exact:true}).click();
    // Low landscape opens the editor with the catalog collapsed so the room stays visible.
    const sheet = page.getByRole('button',{name:'家具倉庫',exact:true});
    if (await sheet.isVisible() && await sheet.getAttribute('aria-expanded') === 'false') await sheet.click();
    await page.getByRole('button',{name:'布置苔綠睡窩',exact:true}).click();
    await expect(page.getByRole('toolbar',{name:'家具操作'})).toBeVisible();
    await photo('decorate');
    await page.getByRole('button',{name:'取消擺放'}).click();
    await page.getByRole('button',{name:'完成編輯',exact:true}).click();

    // Order Lv.2: paid now, built by the next two deliveries.
    await expect(page.locator('.cat-scene-label')).toContainText('客廳');
    await page.getByTestId('house-overview').click();
    await photo('upgrade');
    await page.getByRole('button',{name:'確認擴建'}).click();
    await expect(page.getByRole('region',{name:'施工進度'})).toContainText('溫馨森林小屋施工中');
    await expect(page.getByRole('button',{name:'完工揭幕'})).toHaveCount(0);
    await page.getByRole('button',{name:'關閉住宅總覽'}).click();
    await deliver(page, 2);
    await page.getByRole('button',{name:'回小屋揭幕'}).click();
    await page.getByRole('button',{name:'完工揭幕'}).click();
    await expect(page.getByText('溫馨森林小屋',{exact:true})).toBeVisible();

    // Lv.3 is ordered the same way; its three deliveries are covered by the unit tests, so the save marks them done.
    await page.getByRole('button',{name:'確認擴建'}).click();
    await expect(page.getByRole('region',{name:'施工進度'})).toContainText('森林雙室住宅施工中');
    await page.evaluate((key) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      save.house.construction.remaining = 0;
      localStorage.setItem(key, JSON.stringify(save));
    }, KEY);
    await page.goto('/?e2e=1');
    await page.getByRole('button', { name: '貓咪小屋', exact: true }).click();
    await expect(page.locator('.cat-scene-label')).toContainText('客廳');
    await page.getByTestId('house-overview').click();
    await page.getByRole('button',{name:'完工揭幕'}).click();
    await expect(page.getByText('森林雙室住宅',{exact:true})).toBeVisible();
    await photo('overview');
    await page.getByRole('button',{name:'進入臥室',exact:true}).click();
    await expect(page.locator('.cat-scene-label')).toContainText('臥室');
    await expect(page.getByRole('button',{name:'前往睡窩'})).toHaveCount(0);
    await page.getByTestId('house-overview').click();
    await page.getByRole('button',{name:'進入客廳',exact:true}).click();
    await expect(canvas).toHaveAttribute('data-cat-look', /outfit/, {timeout:30000});
    const interact = page.getByRole('button',{name:'互動',exact:true});
    if (await interact.getAttribute('aria-expanded') === 'false') await interact.click();
    await expect(page.getByRole('button',{name:'前往睡窩'})).toBeVisible();
    await photo('expanded');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  }
});

test('home commission board points at the next step and opens the house when a stage is finished', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({
    schemaVersion: 1, graphicsQuality: 'medium', reducedMotion: true, lastLevelId: 4, completedLevelIds: [1, 2, 3, 4], // D117: the house ticket shows once the house is open
    house: { version: 5, level: 1, construction: { level: 2, remaining: 0, total: 2 } },
  })), KEY);
  await page.goto('/?e2e=1');
  const toggle = page.getByRole('region', { name: '委託板' }).getByRole('button', { name: /委託板/ });
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await expect(page.getByTestId('commission-main')).toContainText('第 5 關'); // §3.3: the next uncleared stop
  await expect(page.getByTestId('commission-house')).toContainText('完工了');
  await page.getByTestId('commission-house').click();
  await expect(page.getByRole('button', { name: '完工揭幕' })).toBeVisible({ timeout: 15_000 });
});
