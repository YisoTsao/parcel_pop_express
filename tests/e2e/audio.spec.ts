import { expect, test } from '@playwright/test';

test.use({ locale: 'en-US' });

test('music starts on interaction, follows tabs, pauses when hidden and previews SFX', async ({ page, isMobile }) => {
  if (isMobile) await page.route('**/audio/*.ogg', route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('parcel-pop-express.save', JSON.stringify({
      schemaVersion: 1, completedLevelIds: [1,2,3,4], graphicsQuality: '2d',
      wardrobe: { coins: 315, shop: { visited: true, guideDone: true, seen: {} } },
    }));
    const records = { loops: [] as AudioBufferSourceNode[], tones: 0 };
    Object.assign(window, { records });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop) records.loops.push(this);
      return start.apply(this, args);
    };
    const tone = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      records.tones++;
      return tone.apply(this, args);
    };
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const loops = () => page.evaluate(() => (window as any).records.loops.map((s: AudioBufferSourceNode) => Math.round(s.buffer!.duration)));
  const tones = () => page.evaluate(() => (window as any).records.tones as number);
  const state = () => page.evaluate(() => (window as any).records.loops.at(-1).context.state);
  await page.goto('/');
  await expect(page.getByTestId('home-coins')).toHaveText('315');
  expect(await loops()).toEqual([]);
  await button('Settings').click();
  await expect.poll(loops).toEqual([40]);
  await page.locator('#music-volume').fill('35');
  const before = await tones();
  await page.locator('#sound-volume').fill('65');
  await expect.poll(tones).toBeGreaterThan(before);
  await expect(page.locator('.volume-value')).toHaveText(['35%', '65%']);
  const after = await tones();
  await page.getByRole('button', { name: /Preview/ }).click();
  await expect.poll(tones).toBeGreaterThan(after);
  for (const hidden of [true, false]) {
    await page.evaluate(value => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await expect.poll(state).toBe(hidden ? 'suspended' : 'running');
  }
  await button('Done').click();
  await button('Forest Store').click();
  await expect(button('Wardrobe')).toBeVisible();
  expect(await loops()).toEqual([40]);
  await button('Wardrobe').click();
  await expect.poll(loops).toEqual([40, 48]);
  await page.locator('.cat-arrivals summary').click();
  await expect(page.locator('.cat-arrivals')).toContainText('Arrives at level 6');
  await button('Cat Cottage').click();
  await expect(button('Decorate')).toBeVisible();
  expect(await loops()).toEqual([40, 48]);
  await button('Forest Store').click();
  await expect.poll(loops).toEqual([40, 48, 40]);
  await page.getByRole('button', { name: /Back to Home/i }).click();
  await page.getByRole('button', { name: /Continue/ }).click();
  await expect.poll(loops).toEqual([40, 48, 40, 36]);
});
