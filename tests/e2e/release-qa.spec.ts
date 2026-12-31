import { expect, test, type Page } from '@playwright/test';

/** QA report 2026-12-31. Everything here runs in 2D quality, so it needs no GPU and finishes in seconds. */
const KEY = 'parcel-pop-express.save';
const seed = (page: Page, save: object) => page.addInitScript(([key, value]) => {
  if (!localStorage.getItem(key!)) localStorage.setItem(key!, value!);
}, [KEY, JSON.stringify({ schemaVersion: 1, locale: 'en', graphicsQuality: '2d', ...save })]);
const state = <T>(page: Page, pick: string) => page.evaluate(`(() => { const s = window.__ppe.state(); return ${pick}; })()`) as Promise<T>;
const ready = (page: Page) => page.waitForFunction(() => !!(window as any).__ppe);

/** Text nodes smaller than `min` CSS px on screen (transforms and zoom included). */
const smallText = (page: Page, min: number) => page.evaluate((limit) => {
  const found: string[] = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement!;
    if (!n.textContent!.trim() || el.closest('.sr-only, svg, script, style, [aria-hidden=true]')) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || box.bottom < 0 || box.top > innerHeight || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    let zoom = 1;
    for (let p: Element | null = el; p; p = p.parentElement) zoom *= Number((getComputedStyle(p) as any).zoom) || 1;
    const size = parseFloat(getComputedStyle(el).fontSize) * zoom;
    if (size < limit - 0.05) found.push(`${size.toFixed(1)}px "${n.textContent!.trim().slice(0, 24)}" .${el.className}`);
  }
  return [...new Set(found)];
}, min);

const SIZES: [number, number][] = [[800, 450], [821, 462], [907, 510], [1216, 684], [1366, 768], [390, 844], [844, 390], [320, 568], [430, 932]];
for (const [width, height] of SIZES) {
  test(`${width}×${height}: tutorial bubble clear of HUD and tools, text ≥ 11px, home has its scene`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null })); // no WebGL at all
    await page.goto('/?e2e=1&firstRun=1');
    await ready(page);
    await page.evaluate(() => (window as any).__ppe.state().setSettings({ locale: 'en' }));
    for (const step of [0, 1]) {
      await expect(page.getByTestId('coach-bubble')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(200);
      const bad = await page.evaluate(() => {
        const a = document.querySelector('[data-testid=coach-bubble]')!.getBoundingClientRect();
        const out = a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight ? ['off screen'] : [];
        for (const el of document.querySelectorAll('.play-top-left, .play-top-right > *, .order-ticket, .move-stamp, .tool-bar, .station-note, .board2d-toast, .coach-frame')) {
          const b = el.getBoundingClientRect();
          if (b.width && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(String(el.className));
        }
        return out;
      });
      expect(bad).toEqual([]);
      expect(await smallText(page, 11)).toEqual([]);
      await page.evaluate((i) => { const s = (window as any).__ppe.state(); s.submitMove(s.tutorial.moves[i]); }, step);
      await page.waitForFunction(() => (window as any).__ppe.state().phase !== 'resolving');
    }
    expect(await state(page, 's.phase')).toBe('idle'); // the taught moves never end the level
    await page.evaluate(() => (window as any).__ppe.state().goto('home'));
    const still = page.getByTestId('home-still').locator('img');
    await expect(still).toBeVisible();
    await expect.poll(() => still.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(400);
    expect(await smallText(page, 11)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('2D store: try on, buy (240 → 185), wear, reload keep the visible outfit right; then back to the next level', async ({ page }) => {
  await seed(page, { completedLevelIds: [1, 2], wardrobe: { coins: 240, owned: [] } });
  await page.goto('/?e2e=1');
  await ready(page);
  await page.evaluate(() => (window as any).__ppe.state().goto('shop'));
  const look = page.locator('.cat-window').getByTestId('look-portrait');
  await expect(look).toHaveAttribute('data-look', 'post-office-apron courier-cap');
  await page.getByRole('button', { name: 'Try It On' }).click();
  await expect(look).toHaveAttribute('data-look', 'honey-apron courier-cap');
  expect(await state(page, 's.save.wardrobe.equipped.outfit')).toBe('post-office-apron'); // trying on is not wearing
  await page.locator('.cat-buy').click();
  await expect(page.locator('.cat-confirm')).toContainText('185');
  await page.locator('.cat-confirm .cat-primary').click();
  expect(await state(page, 's.save.wardrobe.coins')).toBe(185);
  await page.getByRole('button', { name: 'Wear Now' }).click();
  const change = page.getByTestId('look-change');
  await expect(change.getByTestId('look-portrait').first()).toHaveAttribute('data-look', /post-office-apron/);
  await expect(change.getByTestId('look-portrait').last()).toHaveAttribute('data-look', /honey-apron/);
  await page.getByTestId('look-deliver').click();
  expect(await state(page, '[s.screen, s.levelId]')).toEqual(['playing', 3]);
  await page.reload();
  await ready(page);
  await page.evaluate(() => (window as any).__ppe.state().goto('shop'));
  await expect(look).toHaveAttribute('data-look', 'honey-apron courier-cap');
  expect(await look.locator('img').evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth === 512))).toBe(true);
});

test('wishlist delivery: board ticket → level note → truck on the result', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await seed(page, { completedLevelIds: [1, 2], reducedMotion: true, seenTips: ['belt', 'rocket', 'bomb'], wardrobe: { coins: 100, owned: [], wishlist: 'cream-backpack' } });
  await page.goto('/?e2e=1');
  await ready(page);
  await page.getByTestId('commission-wish').click();
  expect(await state(page, '[s.screen, s.levelId]')).toEqual(['playing', 3]);
  await expect(page.getByTestId('note-wish')).toContainText('100/280');
  await page.evaluate(async () => {
    const s = () => (window as any).__ppe.state();
    while (s().tipQueue.length) s().dismissTip();
    for (const m of s().level.witnessMoves) {
      s().submitMove(m);
      while (s().phase === 'resolving') await new Promise((r) => setTimeout(r, 30));
    }
  });
  await expect(page.getByTestId('wish-delivery')).toBeVisible();
  const coins = await state<number>(page, 's.save.wardrobe.coins');
  await expect(page.getByTestId('wish-delivery').getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(coins));
});

test('2D board: the line follows the pointer, a small drag is taken back, a full one plays; cancel never plays', async ({ page }) => {
  await seed(page, { completedLevelIds: Array.from({ length: 19 }, (_, i) => i + 1), seenTips: ['belt', 'rocket', 'bomb', 'twoGoals'] });
  await page.goto('/?e2e=1');
  await ready(page);
  await page.evaluate(() => { const s = (window as any).__ppe.state(); s.startLevel(20); while ((window as any).__ppe.state().tipQueue.length) s.dismissTip(); });
  const board = page.locator('.board2d');
  await expect(board).toBeVisible();
  const box = (await board.boundingBox())!;
  const cell = box.width / 6;
  const x = box.x + cell * 2.5, y = box.y + cell * 3.5;
  const turns = () => state<number>(page, 's.game.turn');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + cell * 0.6, y, { steps: 5 });
  await expect(page.locator('.loop2d')).toHaveCount(2);
  await expect(page.locator('.t2d.ghost')).toHaveCount(1);
  await page.mouse.move(x, y, { steps: 5 });
  await page.mouse.up();
  expect(await turns()).toBe(0);
  await page.mouse.down();
  await page.mouse.move(x + cell * 0.6, y, { steps: 5 });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  expect(await turns()).toBe(0);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + cell * 0.9, y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(turns).toBe(1);
  await page.waitForFunction(() => (window as any).__ppe.state().phase !== 'resolving');
});

test.describe('CrazyGames SDK (a recorder stands in for the real script)', () => {
  const FAKE = `window.__sdk=[];const log=(n)=>()=>{window.__sdk.push(n)};
    window.CrazyGames={SDK:{init:async()=>{log('init')()},environment:'local',game:{settings:{muteAudio:false},addSettingsChangeListener:(f)=>{window.__mute=f},
    loadingStart:log('loadingStart'),loadingStop:log('loadingStop'),gameplayStart:log('gameplayStart'),gameplayStop:log('gameplayStop'),happytime:log('happytime')},
    data:{getItem:(k)=>localStorage.getItem('cloud.'+k),setItem:(k,v)=>{localStorage.setItem('cloud.'+k,v)},removeItem:(k)=>localStorage.removeItem('cloud.'+k)}}};`;
  const events = (page: Page) => page.evaluate(() => (window as any).__sdk as string[]);

  test('gameplayStart comes from the first playable board, once, without a tap; pause pairs; saves go to the SDK', async ({ page }) => {
    await page.route('https://sdk.crazygames.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
    await page.addInitScript(() => Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }));
    await page.goto('/?e2e=1&firstRun=1&useLocalSdk=true');
    await expect.poll(() => events(page)).toEqual(['init', 'loadingStart', 'loadingStop', 'gameplayStart']);
    expect(await page.evaluate(() => document.getElementById('boot') === null || getComputedStyle(document.getElementById('boot')!).pointerEvents === 'none')).toBe(true);
    await page.getByTestId('pause').click();
    await expect.poll(async () => (await events(page)).at(-1)).toBe('gameplayStop');
    await page.evaluate(() => (window as any).__ppe.state().toggleSettings(false));
    await expect.poll(async () => (await events(page)).at(-1)).toBe('gameplayStart');
    // focus loss is the portal's business: no stop is reported
    const before = (await events(page)).length;
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    expect((await events(page)).length).toBe(before);
    await page.evaluate(() => (window as any).__ppe.state().goto('home'));
    expect((await events(page)).filter((e) => e === 'gameplayStart').length).toBe((await events(page)).filter((e) => e === 'gameplayStop').length);
    await page.evaluate(() => (window as any).__ppe.state().setSettings({ reducedMotion: true }));
    expect(await page.evaluate((k) => [!!localStorage.getItem('cloud.' + k), !!localStorage.getItem(k)], KEY)).toEqual([true, false]);
  });

  test('an SDK script that never answers does not hold the game', async ({ page }) => {
    await page.route('https://sdk.crazygames.com/**', () => { /* never answered */ });
    const t0 = Date.now();
    await page.goto('/?e2e=1&firstRun=1&useLocalSdk=true', { waitUntil: 'commit' });
    await page.waitForFunction(() => (window as any).__ppe?.state().screen === 'playing', null, { timeout: 15_000 });
    expect(Date.now() - t0).toBeLessThan(14_000);
  });

  test('the self-hosted page never contacts the SDK', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => { if (new URL(r.url()).hostname.endsWith('crazygames.com')) asked.push(r.url()); });
    await page.goto('/?e2e=1&portal=crazygames');
    await ready(page);
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);
  });
});
