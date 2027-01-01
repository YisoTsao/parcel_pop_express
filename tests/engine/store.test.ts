import { beforeEach, describe, expect, it } from 'vitest';
import { visualTestLevel } from '../../src/game/data/visualTest';
import { useGame } from '../../src/game/state/gameStore';
import { getLevel, isLevelUnlocked, LEVELS, setTestUnlockAll } from '../../src/game/data/levels';
import { applyMove, createGameState, type Move } from '../../src/game/engine';
import { winReward } from '../../src/game/cat/wardrobeSave';
import { defaultProgression, lootFor } from '../../src/game/cat/materials';
import { TIPS } from '../../src/game/tips';

const L1 = getLevel(1)!;
const witness = L1.witnessMoves as Move[];

/** Submit and immediately complete a turn, as the presenter would. */
function play(move: Move) {
  expect(useGame.getState().submitMove(move)).toBe(true);
  useGame.getState().finishTurn(useGame.getState().pending!.id);
}

describe('game store flow', () => {
  beforeEach(() => {
    setTestUnlockAll(false);
    // these tests drive moves directly: skip the level-1 tutorial and the mechanic cards (tested in coach.test.ts)
    const save = useGame.getState().save;
    useGame.setState({ save: { ...save, tutorialDone: true, seenTips: TIPS.map((tip) => tip.id) } });
    useGame.getState().startLevel(1);
  });

  it('U03 locks input while resolving: a second submit is ignored', () => {
    const s = useGame.getState();
    expect(s.submitMove({ line: 'row', index: 0, direction: 'left' })).toBe(true);
    expect(useGame.getState().phase).toBe('resolving');
    expect(useGame.getState().submitMove({ line: 'row', index: 0, direction: 'left' })).toBe(false);
    expect(useGame.getState().game!.remainingMoves).toBe(L1.moveLimit - 1);
  });

  it('D100: level 1 already accepts column moves', () => {
    expect(L1.allowColumnMoves).toBe(true);
    expect(useGame.getState().submitMove({ line: 'col', index: 0, direction: 'up' })).toBe(true);
    expect(useGame.getState().game!.remainingMoves).toBe(L1.moveLimit - 1);
  });

  it('D100: levels open in order; a locked level cannot be started', () => {
    const save = useGame.getState().save;
    useGame.setState({ save: { ...save, completedLevelIds: [] } });
    useGame.getState().startLevel(6);
    expect(useGame.getState().levelId).toBe(1);
    useGame.setState({ save: { ...save, completedLevelIds: [1, 2, 3, 4, 5] } });
    useGame.getState().startLevel(6);
    expect(useGame.getState().levelId).toBe(6);
    useGame.getState().startLevel(LEVELS[LEVELS.length - 1]!.id);
    expect(useGame.getState().levelId).toBe(6);
    useGame.setState({ save });
  });

  it('D100 unlock rule: first level, next after a clear, replays, and anything below an old save\'s furthest clear', () => {
    expect(isLevelUnlocked(1, [])).toBe(true);
    expect(isLevelUnlocked(2, [])).toBe(false);
    expect(isLevelUnlocked(2, [1])).toBe(true);
    expect(isLevelUnlocked(3, [1])).toBe(false);
    expect(isLevelUnlocked(50, [100])).toBe(true);
    expect(isLevelUnlocked(101, [100])).toBe(true);
    expect(isLevelUnlocked(102, [100])).toBe(false);
    expect(isLevelUnlocked(999, [])).toBe(false);
  });

  it('accepts column moves where the level allows them and selects that column', () => {
    setTestUnlockAll(true);
    useGame.getState().startLevel(6);
    expect(useGame.getState().submitMove({ line: 'col', index: 4, direction: 'down' })).toBe(true);
    expect(useGame.getState().selected.c).toBe(4);
  });

  it('HUD only advances through presenter callbacks, then syncs on finish', () => {
    for (const m of witness.slice(0, -1)) play(m);
    const before = useGame.getState().hud!.remainingMoves;
    useGame.getState().submitMove(witness[witness.length - 1]!);
    const { pending } = useGame.getState();
    expect(useGame.getState().hud!.remainingMoves).toBe(before);
    expect(useGame.getState().game!.status).toBe('won');
    useGame.getState().onHudProgress(pending!.id, pending!.nextState.progress);
    expect(useGame.getState().hud!.progress.every((p) => p.done)).toBe(true);
    useGame.getState().finishTurn(pending!.id);
    expect(useGame.getState().phase).toBe('result');
    expect(useGame.getState().hud!.remainingMoves).toBe(before - 1);
    expect(useGame.getState().save.completedLevelIds).toContain(1);
  });

  it('U04 restart cancels the pending turn and ignores stale callbacks', () => {
    useGame.getState().submitMove({ line: 'row', index: 0, direction: 'left' });
    const stale = useGame.getState().pending!.id;
    const sessionBefore = useGame.getState().session;
    useGame.getState().restart();
    expect(useGame.getState().session).toBe(sessionBefore + 1);
    useGame.getState().onHudMoves(stale, 0);
    useGame.getState().finishTurn(stale);
    expect(useGame.getState().phase).toBe('idle');
    expect(useGame.getState().hud!.remainingMoves).toBe(L1.moveLimit);
    expect(useGame.getState().game).toEqual(createGameState(L1));
  });

  it('store result equals a direct engine replay (no rules in the store)', () => {
    let s = createGameState(L1);
    for (const m of witness) {
      play(m);
      s = applyMove(s, m).nextState;
    }
    expect(useGame.getState().game).toEqual(s);
  });

  it('undo restores the committed state and HUD after a cascading turn', () => {
    const before = useGame.getState();
    play(witness[0]!);
    expect(useGame.getState().game!.rngState).not.toBe(before.game!.rngState);
    useGame.getState().undo();
    expect(useGame.getState().game).toEqual(before.game);
    expect(useGame.getState().hud).toEqual(before.hud);
    expect(useGame.getState().previous).toBeNull();
  });

  it('the visual test can be won without writing campaign or daily progression', () => {
    const save = useGame.getState().save;
    useGame.getState().startVisualTest();
    for (const move of visualTestLevel.witnessMoves) play(move);
    expect(useGame.getState().game?.status).toBe('won');
    expect(useGame.getState().save).toBe(save);
  });

  it('nextLevel advances and wraps to select after the last level', () => {
    setTestUnlockAll(true);
    useGame.getState().nextLevel();
    expect(useGame.getState().levelId).toBe(2);
    useGame.getState().startLevel(LEVELS[LEVELS.length - 1]!.id);
    useGame.getState().nextLevel();
    expect(useGame.getState().screen).toBe('select');
  });

  it('D84 pays a first-clear bonus once, then the lower replay rate', () => {
    const base = useGame.getState().save;
    useGame.setState({ save: { ...base, completedLevelIds: base.completedLevelIds.filter((id) => id !== 1), wardrobe: { ...base.wardrobe, coins: 0 } } });
    useGame.getState().startLevel(1);
    for (const m of witness) play(m);
    const first = useGame.getState();
    const left = first.game!.remainingMoves;
    expect(first.lastReward).toEqual(winReward(true, left));
    expect(first.lastReward!.total).toBe(30 + left * 10);
    expect(first.save.wardrobe.coins).toBe(30 + left * 10);

    useGame.getState().restart();
    for (const m of witness) play(m);
    const replay = useGame.getState();
    expect(replay.lastReward).toEqual(winReward(false, left));
    expect(replay.save.wardrobe.coins).toBe(30 + left * 10 + left * 5);
  });

  it('D83 a win opens a package: materials every time, stamps only for new stars', () => {
    const base = useGame.getState().save;
    const stars = { ...base.stars };
    delete stars['1'];
    useGame.setState({ save: { ...base, stars, completedLevelIds: base.completedLevelIds.filter((id) => id !== 1), progression: defaultProgression() } });
    useGame.getState().startLevel(1);
    for (const m of witness) play(m);
    const first = useGame.getState();
    const expected = lootFor(first.game!.progress.collected, first.game!.maxCombo);
    expect(first.lastLoot).toEqual({ loot: expected, stamps: first.lastStars, construction: null });
    expect(first.save.progression.materials).toEqual(expected.materials);

    useGame.getState().restart();
    for (const m of witness) play(m);
    const replay = useGame.getState();
    expect(replay.lastLoot).toEqual({ loot: expected, stamps: 0, construction: null });
    expect(replay.save.progression.materials.brick).toBe(expected.materials.brick * 2);
  });

  it('the result screen can send the player straight to the house overview', () => {
    const { save } = useGame.getState();
    useGame.setState({ save: { ...save, completedLevelIds: [1, 2, 3], lastLevelId: 4 } });
    useGame.getState().openHouseOverview();
    expect(useGame.getState().screen).toBe('playing');
    expect(useGame.getState().takeHouseIntent()).toBe(false);
    useGame.setState({ save: { ...save, completedLevelIds: [1, 2, 3, 4] } });
    useGame.getState().openHouseOverview();
    expect(useGame.getState().screen).toBe('cat');
    expect(useGame.getState().takeHouseIntent()).toBe(true);
    expect(useGame.getState().takeHouseIntent()).toBe(false);
  });

  it('D86 every delivered level moves the house construction one step', () => {
    const base = useGame.getState().save;
    useGame.setState({ save: { ...base, house: { ...base.house, level: 1, construction: { level: 2, remaining: 2, total: 2 } } } });
    useGame.getState().startLevel(1);
    for (const m of witness) play(m);
    expect(useGame.getState().save.house.construction).toEqual({ level: 2, remaining: 1, total: 2 });
    expect(useGame.getState().lastLoot?.construction).toEqual({ level: 2, remaining: 1, total: 2 });
    expect(useGame.getState().finishConstruction()).toBe(false);
    useGame.getState().restart();
    for (const m of witness) play(m);
    expect(useGame.getState().finishConstruction()).toBe(true);
    expect(useGame.getState().save.house).toMatchObject({ level: 2, construction: null });
  });

  it('D97 every delivered level also moves the town construction, and the slot blocks the house', () => {
    const base = useGame.getState().save;
    const town = { version: 1 as const, levels: {}, construction: { building: 'bakery' as const, level: 1, remaining: 2, total: 3 }, lastClaim: {} };
    useGame.setState({ save: { ...base, house: { ...base.house, level: 1, construction: null }, town } });
    expect(useGame.getState().expandHouse(1)).toBe(false);
    useGame.getState().startLevel(1);
    for (const m of witness) play(m);
    expect(useGame.getState().save.town.construction?.remaining).toBe(1);
    expect(useGame.getState().finishTownConstruction()).toBe(false);
    useGame.getState().restart();
    for (const m of witness) play(m);
    expect(useGame.getState().finishTownConstruction()).toBe(true);
    expect(useGame.getState().save.town).toMatchObject({ levels: { bakery: 1 }, construction: null });
  });

  it('D99 today\'s depot order pays its bonus once, inside the package', () => {
    const base = useGame.getState().save;
    const town = { version: 1 as const, levels: { bakery: 1, depot: 1 }, construction: null, lastClaim: {} };
    useGame.setState({ save: { ...base, completedLevelIds: [1], town } });
    useGame.getState().startLevel(1);
    for (const m of witness) play(m);
    const first = useGame.getState().lastLoot!;
    expect(first.depot).toEqual({ rush: 1, materials: 0 });
    expect(first.loot.rush).toBeGreaterThanOrEqual(1);
    useGame.getState().restart();
    for (const m of witness) play(m);
    expect(useGame.getState().lastLoot!.depot).toBeUndefined();
  });

  it('D99 the bakery gives biscuits once a day', () => {
    const base = useGame.getState().save;
    useGame.setState({ save: { ...base, house: { ...base.house, supplies: 0, biscuitsGifted: 0 }, town: { version: 1, levels: { bakery: 2 }, construction: null, lastClaim: {} } } });
    expect(useGame.getState().claimBakery('2026-12-10')).toBe(2);
    expect(useGame.getState().claimBakery('2026-12-10')).toBe(0);
    expect(useGame.getState().save.house.supplies).toBe(2);
  });
});
