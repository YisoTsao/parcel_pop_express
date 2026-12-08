import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test('expands a legacy home and switches rooms without duplicating furnishings', async ({ page, isMobile }) => {
  test.setTimeout(120000);
  const sizes = isMobile ? [[390,844],[844,390]] : [[1920,1080],[1366,768]];
  for (const [width,height] of sizes) {
    await page.setViewportSize({ width: width!, height: height! });
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('parcel-pop-express.save', JSON.stringify({
      schemaVersion: 1, graphicsQuality: 'medium', completedLevelIds: [1,2,3,4,5,6,7], wardrobe: { coins: 700 },
    })));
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
    await page.getByRole('button',{name:'布置模式',exact:true}).click();
    await page.getByRole('button',{name:'布置苔綠睡窩',exact:true}).click();
    await expect(page.getByRole('toolbar',{name:'家具操作'})).toBeVisible();
    await photo('decorate');
    await page.getByRole('button',{name:'取消擺放'}).click();
    await page.getByRole('button',{name:'生活模式'}).click();
    await page.getByRole('button',{name:/客廳 · 住宅總覽/}).click();
    await photo('upgrade');
    await page.getByRole('button',{name:'確認擴建'}).click();
    await page.getByRole('button',{name:'確認擴建'}).click();
    await expect(page.getByText('森林雙室住宅',{exact:true})).toBeVisible();
    await photo('overview');
    await page.getByRole('button',{name:'進入臥室',exact:true}).click();
    await expect(page.getByRole('button',{name:/臥室 · 住宅總覽/})).toBeVisible();
    await expect(page.getByRole('button',{name:'前往睡窩'})).toHaveCount(0);
    await page.getByRole('button',{name:/臥室 · 住宅總覽/}).click();
    await page.getByRole('button',{name:'進入客廳',exact:true}).click();
    await expect(canvas).toHaveAttribute('data-cat-look', /outfit/, {timeout:30000});
    await expect(page.getByRole('button',{name:'前往睡窩'})).toBeVisible();
    await photo('expanded');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  }
});
