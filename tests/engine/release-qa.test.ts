/** QA report 2026-12-31: bubble placement, first-level hints, wishlist delivery, 2D outfits, SDK switch, offline saves. */
import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { placeBubble, type Box } from '../../src/game/ui/coachPlacement';
import { bestMove, FIRST_LEVEL_HINTS, HINT_COOLDOWN_AFTER_LOSS_MS, HINT_COOLDOWN_MS, hintRules } from '../../src/game/hintMove';
import { applyMove, createGameState } from '../../src/game/engine';
import { getLevel } from '../../src/game/data/levels';
import { tutorialMoves } from '../../src/game/tutorial';
import { currentWish, deliveriesLeft, suggestWish } from '../../src/game/cat/wish';
import { commissions } from '../../src/game/cat/commissions';
import { ITEMS } from '../../src/game/cat/catalog';
import { lookLayers } from '../../src/game/cat/lookLayers';
import { defaultSave, furtherSave } from '../../src/shared/storage';
import { starsFor } from '../../src/shared/stars';
import { wantsSdk } from '../../src/shared/platform';
import { useGame } from '../../src/game/state/gameStore';

const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('tutorial bubble placement (QA-03)', () => {
  // [viewport, board, HUD on top, tools below, bubble]; the taught line is a column, the case that used to cover the tools
  it.each([
    ['800×450', { w: 800, h: 450 }, { x: 247, y: 77, w: 306, h: 306 }, { x: 280, y: 0, w: 240, h: 56 }, { x: 255, y: 408, w: 290, h: 36 }, { w: 200, h: 122 }],
    ['390×844', { w: 390, h: 844 }, { x: 35, y: 330, w: 320, h: 320 }, { x: 0, y: 0, w: 390, h: 210 }, { x: 10, y: 776, w: 370, h: 60 }, { w: 270, h: 72 }],
    ['1366×768', { w: 1366, h: 768 }, { x: 414, y: 110, w: 539, h: 560 }, { x: 500, y: 0, w: 370, h: 90 }, { x: 450, y: 690, w: 460, h: 60 }, { w: 260, h: 130 }],
  ])('%s: stays on screen, off the HUD, off the tools and off the taught column', (_n, view, board, hud, tools, size) => {
    const column = { x: board.x + board.w * 0.2, y: board.y - 6, w: board.w * 0.2, h: board.h + 12 };
    const at = { ...placeBubble(size, column, board, [hud, tools], view), ...size };
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.y).toBeGreaterThanOrEqual(0);
    expect(at.x + at.w).toBeLessThanOrEqual(view.w);
    expect(at.y + at.h).toBeLessThanOrEqual(view.h);
    for (const box of [hud, tools, column]) expect(hits(at, box)).toBe(false);
  });
});

describe('first level (QA-04)', () => {
  it('asks for 22 green in 10 moves and the two taught moves do not finish it', () => {
    const level = getLevel(1)!;
    expect(level.moveLimit).toBe(10);
    expect(level.objectives).toEqual([{ type: 'collectColor', color: 'G', count: 22 }]);
    const [row, col] = tutorialMoves(level)!;
    expect([row.line, col.line]).toEqual(['row', 'col']);
    const after = applyMove(applyMove(createGameState(level), row).nextState, col).nextState;
    expect(after.status).toBe('ready');
    expect(after.remainingMoves).toBe(8);
  });
  it('leaves 3★ for a replay: the witness earns it, a tutorial run cannot', () => {
    const level = getLevel(1)!;
    expect(starsFor(level.moveLimit, level.moveLimit - level.witnessMoves.length, 1)).toBe(3);
    expect(starsFor(level.moveLimit, 5, 1)).toBe(2);
    expect(starsFor(level.moveLimit, 0, 1)).toBe(1);
  });
  it('gives level 1 two hints with almost no wait and normal limits from level 2', () => {
    expect(hintRules(1, 0)).toEqual(FIRST_LEVEL_HINTS);
    expect(hintRules(2, 0)).toEqual({ free: 1, cooldown: HINT_COOLDOWN_MS });
    expect(hintRules(2, 1)).toEqual({ free: 1, cooldown: HINT_COOLDOWN_AFTER_LOSS_MS });
    expect(hintRules(2, 2).free).toBe(2);
  });
  it('points out a move by itself after level 1 was lost, and drops it once a move is made', () => {
    const store = useGame.getState();
    useGame.setState({ failStreak: { levelId: 1, n: 1 }, save: { ...store.save, tutorialDone: true } });
    store.startLevel(1);
    const { advice, game } = useGame.getState();
    expect(advice).toEqual({ move: bestMove(game!), guide: true });
    useGame.getState().submitMove(advice!.move);
    expect(useGame.getState().advice).toBeNull();
    useGame.setState({ failStreak: { levelId: 0, n: 0 } });
    useGame.getState().goto('home');
  });
});

describe('wishlist as a delivery', () => {
  const at = (coins: number, wishlist: string | null, done = [1, 2, 3]) => {
    const save = defaultSave();
    return { ...save, completedLevelIds: done, wardrobe: { ...save.wardrobe, coins, wishlist } };
  };
  const ticket = (save: ReturnType<typeof at>) => commissions(save, '2026-12-31').find((c) => c.id === 'wish');
  it('counts coins towards the pinned product and estimates the deliveries left', () => {
    const price = ITEMS.find((i) => i.id === 'cream-backpack')!.price;
    expect(currentWish(at(100, 'cream-backpack'))).toMatchObject({ price, gap: price - 100 });
    expect(deliveriesLeft(121)).toBe(3);
    expect(currentWish(at(100, null))).toBeNull();
    expect(currentWish(at(100, 'post-office-apron'))).toBeNull(); // already owned
  });
  it('the board ticket plays on while saving, opens the store when affordable, and suggests a goal when none is pinned', () => {
    expect(ticket(at(100, 'cream-backpack'))).toMatchObject({ ready: false, action: { type: 'level', id: 4 } });
    expect(ticket(at(9999, 'cream-backpack'))).toMatchObject({ ready: true, action: { type: 'shop' } });
    const idea = suggestWish(at(100, null))!;
    expect(idea.price).toBeGreaterThan(100);
    expect(ticket(at(100, null))).toMatchObject({ action: { type: 'wish', id: idea.id, level: 4 } });
  });
  it('stays hidden until the store is open', () => expect(ticket(at(100, 'cream-backpack', [1]))).toBeUndefined());
});

describe('2D outfits (QA-02)', () => {
  it('has a picture for the bare cat and for every item', () => {
    for (const id of ['bare', ...ITEMS.map((i) => i.id)]) expect(existsSync(`public/art/cat/looks/${id}.webp`), id).toBe(true);
  });
  it('shows exactly the look: outfit replaces the bare cat, a hood hides the hat', () => {
    const ids = (look: Parameters<typeof lookLayers>[0]) => lookLayers(look).map((l) => l.id);
    expect(ids({})).toEqual(['bare']);
    expect(ids({ head: 'honey-cap', face: 'round-glasses', outfit: 'honey-apron' })).toEqual(['honey-apron', 'round-glasses', 'honey-cap']);
    const hooded = ITEMS.find((i) => i.slot === 'outfit' && i.mode === 'skinned' && i.coversHead)!;
    expect(ids({ head: 'honey-cap', outfit: hooded.id })).toEqual([hooded.id]);
  });
});

describe('CrazyGames SDK switch (CG-01)', () => {
  const on = (hostname: string, search = '', embedded = false, ancestors: string[] = []) => wantsSdk({ hostname, search, embedded, ancestors });
  it('is on for the portal and for a CrazyGames iframe, off for the self-hosted site', () => {
    expect(on('parcel-pop.game-files.crazygames.com')).toBe(true);
    expect(on('example.vercel.app', '?portal=crazygames', true)).toBe(true);
    expect(on('example.vercel.app', '', true, ['https://www.crazygames.com'])).toBe(true);
    expect(on('localhost', '?useLocalSdk=true')).toBe(true);
    expect(on('example.vercel.app')).toBe(false);
    expect(on('example.vercel.app', '?portal=crazygames')).toBe(false); // opened directly, not in an iframe
    expect(on('example.vercel.app', '', true, ['https://notcrazygames.com'])).toBe(false);
  });
  it('gives up on a script that never answers, once, after the deadline', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const win: Record<string, unknown> = {};
    win.self = win.top = win;
    vi.stubGlobal('window', win);
    vi.stubGlobal('location', { hostname: 'x.crazygames.com', search: '' });
    vi.stubGlobal('document', { createElement: () => ({}), head: { appendChild: () => {} }, addEventListener: () => {} });
    const platform = await import('../../src/shared/platform');
    let done = false;
    const start = platform.initPlatform().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(platform.SDK_DEADLINE_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await start;
    expect(platform.platformActive()).toBe(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});

describe('two saves for one player', () => {
  const save = (levels: number[], stars: Record<string, number> = {}) => JSON.stringify({ ...defaultSave(), completedLevelIds: levels, stars });
  beforeEach(() => vi.restoreAllMocks());
  it('keeps the one that got further; ties and broken device saves keep the cloud', () => {
    expect(furtherSave(save([1]), save([1, 2]))).toBe(save([1, 2]));
    expect(furtherSave(save([1, 2], { 1: 1 }), save([1, 2], { 1: 3 }))).toBe(save([1, 2], { 1: 3 }));
    expect(furtherSave(save([1, 2]), save([1, 2]))).toBe(save([1, 2]));
    expect(furtherSave(save([1]), '{broken')).toBe(save([1]));
  });
});
