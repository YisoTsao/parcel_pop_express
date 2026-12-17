/** CRAZYGAMES_FIX_SPEC: Continue target (§3.3), first-run language (§3.1), tutorial (§4.1), mechanic cards (§4.2), hint limits (§5.3), loss assist (§5.5), corrupt saves (§7.2). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGame, HINT_COOLDOWN_MS } from '../../src/game/state/gameStore';
import { continueLevelId, allLevelsCleared, getLevel, LEVELS, setTestUnlockAll } from '../../src/game/data/levels';
import { applyMove, createGameState, type Move } from '../../src/game/engine';
import { detectLocale } from '../../src/shared/i18n';
import { defaultSave, loadSave, sanitize } from '../../src/shared/storage';
import { TIPS, TIP_FIRST_LEVEL, tipsForLevel, unlockedTips } from '../../src/game/tips';
import { tutorialMoves } from '../../src/game/tutorial';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('§3.3 Continue', () => {
  it('points at the highest unlocked level that is not cleared', () => {
    expect(continueLevelId([])).toBe(1);
    expect(continueLevelId([1])).toBe(2);
    expect(continueLevelId(range(1, 12))).toBe(13);
  });
  it('ignores the last level played: replaying an old level does not pull it back', () => {
    // the old bug: lastLevelId stayed 1 after clearing level 1; Continue no longer reads it
    const old = sanitize({ schemaVersion: 1, completedLevelIds: [1], lastLevelId: 1 });
    expect(continueLevelId(old.completedLevelIds)).toBe(2);
  });
  it('keeps pre-D100 saves that skipped ahead at their furthest point', () => {
    expect(continueLevelId([1, 2, 5])).toBe(6);
  });
  it('turns into Replay of the last level once everything is cleared', () => {
    const all = LEVELS.map((l) => l.id);
    expect(allLevelsCleared(all)).toBe(true);
    expect(continueLevelId(all)).toBe(LEVELS[LEVELS.length - 1]!.id);
  });
});

describe('§3.1 first-run language', () => {
  afterEach(() => vi.stubGlobal('navigator', { ...globalThis.navigator, language: 'zh-TW', languages: ['zh-TW'] }));
  it.each([
    ['en-US', 'en'],
    ['ja-JP', 'en'],
    ['de', 'en'],
    ['zh-TW', 'zh-TW'],
    ['zh-CN', 'zh-TW'],
    ['zh-Hant-HK', 'zh-TW'],
  ])('%s → %s', (lang, want) => {
    vi.stubGlobal('navigator', { language: lang, languages: [lang] });
    expect(detectLocale()).toBe(want);
  });
  it('a saved language always wins', () => {
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] });
    expect(sanitize({ ...defaultSave(), locale: 'zh-TW' }).locale).toBe('zh-TW');
  });
});

describe('§7.2 corrupt saves never block start-up', () => {
  it('garbage in every field falls back to defaults', () => {
    const s = sanitize({ schemaVersion: 1, house: 'x', wardrobe: 5, town: [], progression: null, completedLevelIds: 'a', stars: 7, seenTips: {}, locale: 3 });
    expect(s.completedLevelIds).toEqual([]);
    expect(s.seenTips).toEqual([]);
  });
  it('unreadable storage or JSON starts a fresh save', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{"schemaVersion":1,"completed', setItem: () => {} });
    expect(loadSave().completedLevelIds).toEqual([]);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => {} });
    expect(() => loadSave()).not.toThrow();
    vi.unstubAllGlobals();
    vi.stubGlobal('navigator', { ...globalThis.navigator, language: 'zh-TW', languages: ['zh-TW'] });
  });
  it('old saves that already cleared a level skip the tutorial', () => {
    expect(sanitize({ schemaVersion: 1, completedLevelIds: [1] }).tutorialDone).toBe(true);
    expect(sanitize({ schemaVersion: 1, completedLevelIds: [] }).tutorialDone).toBe(false);
  });
});

describe('§4.1 level-1 tutorial', () => {
  beforeEach(() => {
    setTestUnlockAll(false);
    useGame.setState({ save: { ...defaultSave(), tutorialDone: false } });
    useGame.getState().startLevel(1);
  });

  it('teaches a row move, then a column move, each clearing parcels without winning', () => {
    const moves = tutorialMoves(getLevel(1)!)!;
    expect(moves[0].line).toBe('row');
    expect(moves[1].line).toBe('col');
    const s1 = applyMove(createGameState(getLevel(1)!), moves[0]).nextState;
    expect(s1.comboCount).toBeGreaterThan(0);
    const s2 = applyMove(s1, moves[1]).nextState;
    expect(s2.comboCount).toBeGreaterThan(0);
    expect(s2.status).toBe('ready');
  });

  it('rejects other moves without spending one, then advances on the taught moves', () => {
    const s = useGame.getState();
    expect(s.tutorial?.step).toBe(1);
    const [row, col] = s.tutorial!.moves;
    const wrong: Move = { ...row, direction: row.direction === 'left' ? 'right' : 'left' } as Move;
    expect(s.submitMove(wrong)).toBe(false);
    expect(useGame.getState().tutorial!.nudge).toBe(1);
    expect(useGame.getState().game!.remainingMoves).toBe(getLevel(1)!.moveLimit);
    expect(useGame.getState().hintAvailable()).toBe(false); // §4.1 hint locked
    expect(useGame.getState().submitMove(row)).toBe(true);
    useGame.getState().finishTurn(useGame.getState().pending!.id);
    expect(useGame.getState().tutorial!.step).toBe(2);
    expect(useGame.getState().selected.c).toBe(col.index);
    expect(useGame.getState().submitMove(col)).toBe(true);
    useGame.getState().finishTurn(useGame.getState().pending!.id);
    expect(useGame.getState().tutorial!.step).toBe(3);
    expect(useGame.getState().inputBlocked()).toBe(true);
    useGame.getState().finishTutorial();
    expect(useGame.getState().tutorial).toBeNull();
    expect(useGame.getState().save.tutorialDone).toBe(true);
  });

  it('shows only once; leaving mid-way replays it; settings can replay it', () => {
    useGame.getState().goto('select');
    useGame.getState().startLevel(1);
    expect(useGame.getState().tutorial?.step).toBe(1); // not finished → again
    useGame.getState().finishTutorial();
    useGame.getState().startLevel(1);
    expect(useGame.getState().tutorial).toBeNull();
    useGame.getState().replayTutorial();
    expect(useGame.getState().tutorial?.step).toBe(1);
  });
});

describe('§4.2 mechanic cards', () => {
  it('each mechanic has one first level, in a sensible order', () => {
    expect(TIP_FIRST_LEVEL.belt).toBe(2);
    expect(TIP_FIRST_LEVEL.rocket).toBe(4);
    expect(TIP_FIRST_LEVEL.bomb).toBe(5);
    for (const tip of TIPS) expect(TIP_FIRST_LEVEL[tip.id]).toBeLessThan(Infinity);
    expect(tipsForLevel(4, [])).toEqual(['rocket']);
    expect(tipsForLevel(4, ['rocket'])).toEqual([]);
    expect(unlockedTips(5, []).map((t) => t.id)).toEqual(['belt', 'rocket', 'bomb']);
  });

  it('holds the level until dismissed, then never shows again', () => {
    setTestUnlockAll(true);
    useGame.setState({ save: { ...defaultSave(), tutorialDone: true, seenTips: [] } });
    useGame.getState().startLevel(4);
    expect(useGame.getState().tipQueue).toEqual(['rocket']);
    expect(useGame.getState().submitMove({ line: 'row', index: 0, direction: 'left' })).toBe(false);
    useGame.getState().dismissTip();
    expect(useGame.getState().save.seenTips).toContain('rocket');
    expect(useGame.getState().submitMove({ line: 'row', index: 0, direction: 'left' })).toBe(true);
    useGame.getState().restart();
    expect(useGame.getState().tipQueue).toEqual([]);
    setTestUnlockAll(false);
  });
});

describe('§5.3 hint limits and §5.5 loss assist', () => {
  beforeEach(() => {
    setTestUnlockAll(true);
    useGame.setState({ save: { ...defaultSave(), tutorialDone: true, seenTips: TIPS.map((t) => t.id) }, failStreak: { levelId: 0, n: 0 } });
    useGame.getState().startLevel(3);
  });
  afterEach(() => setTestUnlockAll(false));

  it('one free hint, then one per cooldown', () => {
    const t0 = 1_000_000;
    expect(useGame.getState().takeHint(t0)).toBe(true);
    expect(useGame.getState().takeHint(t0 + 1000)).toBe(false);
    expect(useGame.getState().takeHint(t0 + HINT_COOLDOWN_MS - 1)).toBe(false);
    expect(useGame.getState().takeHint(t0 + HINT_COOLDOWN_MS)).toBe(true);
    useGame.getState().restart();
    expect(useGame.getState().takeHint(t0)).toBe(true); // a new attempt gets its free hint back
  });

  it('two losses in a row on the same level give the next attempt a second free hint', () => {
    const lose = () => {
      const s = useGame.getState();
      useGame.setState({ game: { ...s.game!, remainingMoves: 1 } });
      // any move from 1 move left that does not win ends the level lost
      const move = { line: 'row', index: 0, direction: 'left' } as Move;
      expect(useGame.getState().submitMove(move)).toBe(true);
      useGame.getState().finishTurn(useGame.getState().pending!.id);
      expect(useGame.getState().game!.status).toBe('lost');
    };
    lose();
    useGame.getState().restart();
    expect(useGame.getState().hint.free).toBe(1);
    lose();
    useGame.getState().restart();
    expect(useGame.getState().hint.free).toBe(2);
  });
});
