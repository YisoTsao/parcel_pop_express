import { expect, test } from '@playwright/test';

// CRAZYGAMES_FIX_SPEC §4.1 / §3.3: a brand-new player is walked through one row and one column drag in
// level 1 (keyboard here: the same store path as swipes), a wrong move costs nothing, and after the win
// Continue points at level 2.
const state = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const s = (window as any).__ppe?.state();
  if (!s) return { screen: 'booting' } as Record<string, unknown>;
  return { screen: s.screen, levelId: s.levelId, step: s.tutorial?.step ?? 0, nudge: s.tutorial?.nudge ?? 0, moves: s.game?.remainingMoves, phase: s.phase, done: s.save.tutorialDone };
});

test('first-run tutorial teaches a row and a column drag, then Continue moves on', async ({ page }) => {
  await page.goto('/?e2e=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?e2e=1&firstRun=1');
  await expect.poll(async () => (await state(page)).screen).toBe('playing');
  await expect(page.getByTestId('tutorial')).toHaveAttribute('data-step', '1');
  const { moves } = await state(page);
  const taught = await page.evaluate(() => (window as any).__ppe.state().tutorial.moves);

  // a move that isn't the taught one: nudge, no move spent
  const wrong = { line: 'row', index: (taught[0].index + 1) % 5, direction: taught[0].direction };
  expect(await page.evaluate((m) => (window as any).__ppe.state().submitMove(m), wrong)).toBe(false);
  expect(await state(page)).toMatchObject({ step: 1, nudge: 1, moves });

  for (const [i, m] of taught.entries()) {
    // the selection already sits on the taught line, so one arrow key plays it
    await page.keyboard.press({ left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[m.direction as string]!);
    await expect.poll(async () => (await state(page)).phase, { timeout: 15_000 }).toBe('idle');
    expect((await state(page)).step).toBe(i + 2);
  }
  await page.getByTestId('tutorial-go').click();
  expect(await state(page)).toMatchObject({ step: 0, done: true });

  // restart (no tutorial the second time) and win level 1 with its witness, then go home: Continue is level 2
  await page.getByTestId('restart').click();
  expect((await state(page)).step).toBe(0);
  const witness = await page.evaluate(() => (window as any).__ppe.levels()[0].witnessMoves);
  for (const m of witness) {
    await page.evaluate((m) => (window as any).__ppe.state().submitMove(m), m);
    await expect.poll(async () => (await state(page)).phase, { timeout: 15_000 }).not.toBe('resolving');
  }
  await expect(page.getByTestId('result-won')).toBeVisible({ timeout: 15_000 });
  // after a reload (save only) the home screen's Continue opens level 2
  await page.reload();
  await page.getByTestId('continue').click();
  await expect.poll(async () => (await state(page)).levelId).toBe(2);
});
