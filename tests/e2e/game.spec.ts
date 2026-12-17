import { expect, test, type Page } from '@playwright/test';
import { applyMove, applyShift, createGameState, findMatches, parseBoardRows, type LevelDefinition, type Move as EMove } from '../../src/game/engine';
import { readFileSync } from 'node:fs';

const LV = (JSON.parse(readFileSync('src/game/data/levels.v2.json', 'utf8')) as { levels: LevelDefinition[] }).levels;
/** First move of the given kind that makes no line on the level's opening board (engine-checked). */
function quietMove(lv: LevelDefinition, line: 'row' | 'col', dir: EMove['direction']): EMove {
  const n = line === 'row' ? lv.height : lv.width;
  for (let i = 0; i < n; i++) {
    const m = { line, index: i, direction: dir } as EMove;
    if (findMatches(applyShift(parseBoardRows(lv.board), m)).length === 0) return m;
  }
  throw new Error('no quiet move');
}
/** A full-length move list that loses (engine-checked). */
function losingSequence(lv: LevelDefinition): EMove[] {
  for (let r = 0; r < lv.height; r++)
    for (const d of ['left', 'right'] as const) {
      let st = createGameState(lv);
      const seq: EMove[] = [];
      while (st.status === 'ready') {
        const m: EMove = { line: 'row', index: r, direction: d };
        seq.push(m);
        st = applyMove(st, m).nextState;
      }
      if (st.status === 'lost') return seq;
    }
  throw new Error('no losing sequence');
}

interface Snapshot {
  phase: string;
  status: string;
  moves: number;
  board: string[];
  levelId: number;
}

async function snap(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const s = (window as any).__ppe.state();
    return { phase: s.phase, status: s.game?.status, moves: s.game?.remainingMoves, board: (window as any).__ppe.board(), levelId: s.levelId };
  });
}

type Move = { line: 'row'; index: number; direction: 'left' | 'right' } | { line: 'col'; index: number; direction: 'up' | 'down' };

/** Screen point at the centre of board cell (r, c). */
async function cellPoint(page: Page, r: number, c: number) {
  const rows = await page.evaluate(() => (window as any).__ppe.rows());
  const cols = await page.evaluate(() => (window as any).__ppe.cols());
  const box = (await page.getByTestId('board-canvas').boundingBox())!;
  const row = rows[r];
  const col = cols[c];
  return { x: box.x + col.x, y: box.y + row.y };
}

async function swipeAt(page: Page, r: number, c: number, dx: number, dy = 0) {
  const p = await cellPoint(page, r, c);
  const isTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (isTouch) {
    // dispatch real pointer events of type touch on the canvas
    await page.evaluate(
      ({ p, dx, dy }) => {
        const el = document.querySelector('[data-testid="board-canvas"] canvas')!;
        const fire = (type: string, x: number, y: number) =>
          el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, button: 0, buttons: 1 }));
        fire('pointerdown', p.x, p.y);
        for (let i = 1; i <= 6; i++) fire('pointermove', p.x + (dx * i) / 6, p.y + (dy * i) / 6);
        fire('pointerup', p.x + dx, p.y + dy);
      },
      { p, dx, dy },
    );
  } else {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(p.x + (dx * i) / 6, p.y + (dy * i) / 6);
    await page.mouse.up();
  }
}

/** Play a move with the keyboard: W/A/S/D move the selection, arrows shift. */
async function keyMove(page: Page, m: Move) {
  const want = m.line === 'row' ? { key: 'r', fwd: 's', back: 'w' } : { key: 'c', fwd: 'd', back: 'a' };
  for (;;) {
    const cur: number = await page.evaluate((k) => (window as any).__ppe.state().selected[k], want.key);
    if (cur === m.index) break;
    await page.keyboard.press(cur < m.index ? want.fwd : want.back);
  }
  const key = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[m.direction];
  await page.keyboard.press(key);
}

async function waitIdle(page: Page) {
  await expect.poll(async () => (await snap(page)).phase, { timeout: 15_000 }).not.toBe('resolving');
}

/** A new player who has already done the drag tutorial and read every mechanic card (those have their own tests). */
const TAUGHT = JSON.stringify({ schemaVersion: 1, tutorialDone: true, seenTips: ['belt', 'rocket', 'bomb', 'twoGoals', 'crate', 'conveyor', 'ice', 'lock', 'hole', 'bigBoard'] });

test.beforeEach(async ({ page }) => {
  await page.goto('/?e2e=1');
  await page.evaluate((save) => { localStorage.clear(); localStorage.setItem('parcel-pop-express.save', save); }, TAUGHT);
  await page.goto('/?e2e=1');
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('board-canvas').locator('canvas')).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!(window as any).__ppe?.rows())).toBe(true);
});

test('U01: horizontal swipe shifts exactly one row by one cell and costs one move', async ({ page }) => {
  const before = await snap(page);
  const m = quietMove(LV[0]!, 'row', 'left'); // makes no line, so the result is the plain one-cell shift
  await swipeAt(page, m.index, 2, -160); // long drag still = one cell
  await waitIdle(page);
  const after = await snap(page);
  expect(after.moves).toBe(before.moves - 1);
  const r1 = before.board[m.index]!;
  expect(after.board[m.index]).toBe(r1.slice(1) + r1[0]);
});

test('U02: tiny drags do not commit a move; level 1 already allows column moves (D100)', async ({ page }) => {
  const before = await snap(page);
  await swipeAt(page, 2, 2, 12, 0);
  await swipeAt(page, 2, 2, 0, 12);
  await page.waitForTimeout(300);
  const after = await snap(page);
  expect(after.moves).toBe(before.moves);
  expect(after.board).toEqual(before.board);
  expect(await page.evaluate(() => (window as any).__ppe.state().game.allowColumnMoves)).toBe(true);
});

test('U10: vertical swipe shifts exactly one column by one cell where columns are allowed', async ({ page }) => {
  await page.evaluate(() => (window as any).__ppe.unlockAll());
  await page.evaluate(() => (window as any).__ppe.state().startLevel(6));
  expect(await page.evaluate(() => (window as any).__ppe.state().game.allowColumnMoves)).toBe(true);
  const before = await snap(page);
  const m = quietMove(LV[5]!, 'col', 'down');
  const k = m.index;
  await swipeAt(page, 2, k, 0, 170);
  await waitIdle(page);
  const after = await snap(page);
  expect(after.moves).toBe(before.moves - 1);
  const col = (b: string[]) => b.map((row) => row[k]).join('');
  const c0 = col(before.board);
  expect(col(after.board)).toBe(c0[c0.length - 1] + c0.slice(0, -1));
  // other columns untouched
  const others = (b: string[]) => b.map((row) => row.slice(0, k) + row.slice(k + 1));
  expect(others(after.board)).toEqual(others(before.board));
});

test('win flow: level 1 witness -> result -> next level -> restart restores initial board', async ({ page }) => {
  const lv1 = await page.evaluate(() => (window as any).__ppe.levels()[0]);
  for (const m of lv1.witnessMoves as Move[]) {
    await keyMove(page, m);
    await waitIdle(page);
  }
  await expect(page.getByTestId('result-won')).toBeVisible({ timeout: 15_000 });
  const target = lv1.objectives[0].count;
  await expect(page.getByTestId(`goal-${lv1.objectives[0].color}`)).toContainText(`${target}/${target}`);
  await expect(page.getByTestId('move-bonus')).toBeVisible();
  await page.getByTestId('next-level').click();
  const lv2 = await snap(page);
  expect(lv2.levelId).toBe(2);
  await swipeAt(page, 0, 2, 80);
  await waitIdle(page);
  await page.getByTestId('restart').click();
  const again = await snap(page);
  expect(again.board).toEqual(lv2.board);
  expect(again.moves).toBe(lv2.moves);
});

test('U09: keyboard uses the same move path as swipes; input locked while resolving', async ({ page }) => {
  const before = await snap(page);
  await page.keyboard.press('s');
  // Both presses are dispatched in the same task, so the second one is guaranteed to land while
  // the first turn is resolving (separate page.keyboard calls raced the turn on slow software GL).
  const phaseBetween = await page.evaluate(() => {
    const fire = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fire();
    const p = (window as any).__ppe.state().phase;
    fire(); // ignored while resolving
    return p;
  });
  expect(phaseBetween).toBe('resolving');
  await waitIdle(page);
  const after = await snap(page);
  expect(after.moves).toBe(before.moves - 1);
  await page.keyboard.press('ArrowLeft');
  await waitIdle(page);
  expect((await snap(page)).moves).toBe(before.moves - 2);
});

test('lose flow: run out of moves -> lost screen -> retry', async ({ page }) => {
  test.setTimeout(120_000);
  await page.evaluate(() => (window as any).__ppe.state().setSettings({ reducedMotion: true }));
  const seq = losingSequence(LV[0]!) as Move[];
  for (const m of seq) {
    await keyMove(page, m);
    await waitIdle(page);
  }
  await expect(page.getByTestId('result-lost')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('retry').click();
  expect((await snap(page)).moves).toBe(LV[0]!.moveLimit);
});

test('levels 1–100 in order, then every 5th of 101–300: witness played with the keyboard reaches the win screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-mouse', 'keyboard replay runs once, on desktop');
  test.setTimeout(2_700_000); // software-GL full-screen stage: ~25 min for 70 levels in the cloud container
  const presenterErrors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().includes('[presenter]')) presenterErrors.push(m.text());
  });
  // reduced motion + Low tier keep 70 levels of software-GL rendering inside the time budget;
  // animation/quality never change results (CLAUDE.md §8), which this replay also checks.
  await page.evaluate(() => (window as any).__ppe.state().setSettings({ reducedMotion: true, graphicsQuality: 'low' }));
  const levels: { id: number; witnessMoves: Move[] }[] = await page.evaluate(() => (window as any).__ppe.levels());
  expect(levels).toHaveLength(300);
  // D100: 1–100 are played in order, so each win must unlock the next one; the later bands are
  // sampled (every level's witness is also replayed by Vitest) with the test-only unlock.
  const played = levels.filter((lv) => lv.id <= 100 || lv.id % 5 === 1);
  for (const lv of played) {
    if (lv.id === 101) await page.evaluate(() => (window as any).__ppe.unlockAll());
    await page.evaluate((id) => (window as any).__ppe.state().startLevel(id), lv.id);
    await expect.poll(() => page.evaluate(() => (window as any).__ppe.state().levelId)).toBe(lv.id);
    for (const m of lv.witnessMoves) {
      await keyMove(page, m);
      await waitIdle(page);
    }
    await expect(page.getByTestId('result-won')).toBeVisible();
  }
  // the animated timeline must end exactly on the engine board every turn (no hard-sync fallbacks)
  expect(presenterErrors).toEqual([]);
});

test('daily order: same board for the date, generated witness wins, back to home', async ({ page }) => {
  await page.evaluate(() => (window as any).__ppe.state().setSettings({ reducedMotion: true, graphicsQuality: 'low' }));
  await page.evaluate(() => (window as any).__ppe.state().startDaily('2026-12-04'));
  await expect(page.getByTestId('level-pill')).toContainText('每日 12/04');
  const lv = await page.evaluate(() => (window as any).__ppe.state().level);
  const again = await page.evaluate(() => {
    const s = (window as any).__ppe.state();
    s.startDaily('2026-12-04');
    return (window as any).__ppe.state().level;
  });
  expect(again).toEqual(lv);
  expect((await snap(page)).board).toHaveLength(lv.height);
  for (const m of lv.witnessMoves as Move[]) {
    await keyMove(page, m);
    await waitIdle(page);
  }
  await expect(page.getByTestId('result-won')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('next-level').click();
  await expect(page.getByTestId('daily')).toBeVisible();
});

test('2D fallback board (no WebGL tier): swipe + witness reach the win screen through the same store path', async ({ page }) => {
  await page.evaluate(() => (window as any).__ppe.state().setSettings({ graphicsQuality: '2d' }));
  await expect(page.locator('[data-renderer="2d"]')).toBeVisible();
  await expect(page.getByTestId('board-canvas').locator('canvas')).toHaveCount(0);
  const before = await snap(page);
  await swipeAt2d(page, 0, 80);
  await waitIdle(page);
  expect((await snap(page)).moves).toBe(before.moves - 1);
  await page.getByTestId('restart').click();
  const lv1 = await page.evaluate(() => (window as any).__ppe.levels()[0]);
  for (const m of lv1.witnessMoves as Move[]) {
    await keyMove(page, m);
    await waitIdle(page);
  }
  await expect(page.getByTestId('result-won')).toBeVisible();
  await expect(page.getByTestId('result-stars')).toBeVisible();
});

async function swipeAt2d(page: Page, r: number, dx: number) {
  const rows = await page.evaluate(() => (window as any).__ppe.rows());
  const cols = await page.evaluate(() => (window as any).__ppe.cols());
  const p = { x: cols[2].x, y: rows[r].y };
  await page.evaluate(
    ({ p, dx }) => {
      const el = document.querySelector('.board2d')!;
      const fire = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: p.y, bubbles: true, button: 0, buttons: 1 }));
      fire('pointerdown', p.x);
      fire('pointerup', p.x + dx);
    },
    { p, dx },
  );
}

test('D83 package opening: a win stamps materials in and can send the player to expand the house', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('parcel-pop-express.save', JSON.stringify({
    schemaVersion: 1, graphicsQuality: 'medium', reducedMotion: true, lastLevelId: 1, completedLevelIds: [2, 3, 4, 5, 6, 7, 8, 9, 10],
    stars: { 2: 3, 3: 3 }, wardrobe: { coins: 400 }, progression: { materials: { brick: 4, glass: 4, wood: 4, lamp: 6 } },
  })));
  await page.goto('/?e2e=1');
  // boot.tsx loads after the loader, so wait for the hook before using it
  await page.waitForFunction(() => (window as any).__ppe);
  // Continue now points at the next uncleared stop (§3.3), so open level 1 directly
  await page.evaluate(() => (window as any).__ppe.state().startLevel(1));
  await expect.poll(() => page.evaluate(() => !!(window as any).__ppe?.rows())).toBe(true);
  const lv1 = await page.evaluate(() => (window as any).__ppe.levels()[0]);
  for (const m of lv1.witnessMoves as Move[]) {
    await keyMove(page, m);
    await waitIdle(page);
  }
  await expect(page.getByTestId('result-won')).toBeVisible({ timeout: 15_000 });
  const loot = page.getByTestId('parcel-loot');
  await expect(loot).toBeVisible();
  await expect(loot.getByRole('list', { name: '包裹內容' }).getByRole('listitem').first()).toBeVisible();
  await expect(page.getByTestId('move-bonus')).toBeVisible();
  await page.getByRole('button', { name: '回小屋擴建' }).click();
  await expect(page.getByRole('dialog', { name: /溫馨|森林郵差的小窩/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: '確認擴建' })).toBeEnabled();
});
