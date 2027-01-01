import { unreachableFurniture } from '../cat/housePath';
import { availablePosition, countPlaced, preferredPosition, validateLayout, type FurnitureInstance } from '../cat/furniturePlacement';
import { HOUSE_BY_ID } from '../cat/houseCatalog';
import { roomWidth, stageOf, type RoomId } from "../cat/houseProgression";
import { advanceConstruction, availableRoomInventory, finishConstruction, switchRoom, expandHouse, purchaseHouse, type Construction } from '../cat/houseSave';
import { addLoot, earnedStamps, lootFor, stampBalance, type Loot } from '../cat/materials';
import { advanceTownConstruction, claimBakery, deliverDepotOrder, finishTownConstruction, orderBuilding } from '../town/townSave';
import { MATERIALS } from '../cat/materials';
import type { BuildingId } from '../town/townProgression';
/**
 * Game flow store. Holds the *committed* engine state and a separate HUD view that is
 * advanced by the presenter as it plays events, so goals never fill before the board
 * shows the clear (UI_UX_SPEC §3). It calls applyMove exactly once per input and never
 * decides matches itself.
 */
import { create } from 'zustand';
import { LEVELS, getLevel, isLevelUnlocked } from '../data/levels';
import {
  applyMove,
  createGameState,
  EngineError,
  objectiveProgress,
  cloneProgress,
  type GameState,
  type LevelDefinition,
  type Move,
  type ObjectiveProgress,
  type Progress,
  type TurnEvent,
} from '../engine';
import { loadSave, writeSave, type Quality, type SaveData } from '../../shared/storage';
import { setSoundEnabled, setSoundVolume } from '../../shared/audio';
import { music } from '../../shared/music';
import { setHapticsEnabled } from '../../shared/haptics';
import { starKey, starsFor } from '../../shared/stars';
import { generateDaily, localDateKey } from '../levelgen';

import type { Loadout } from '../cat/catalog';
import { isUnlocked } from '../cat/unlocks';
import { claimSetRewards, commitLook, purchase, winReward, type ShopState, type WardrobeSave, type WinReward } from '../cat/wardrobeSave';
import { visualTestLevel } from '../data/visualTest';
import { setLocale } from '../../shared/i18n';
import { tipsForLevel, type TipId } from '../tips';
import { sameMove, tutorialMoves } from '../tutorial';
import { bestMove, hintRules } from '../hintMove';

export { HINT_COOLDOWN_MS } from '../hintMove';

export interface TutorialState {
  /** 1 = drag the row, 2 = drag the column, 3 = goal card (tap to play). */
  step: 1 | 2 | 3;
  moves: [Move, Move];
  /** Bumped on every wrong drag (the overlay shakes; no move is spent). */
  nudge: number;
}

export interface HintState {
  used: number;
  free: number;
  /** Epoch ms when the next paid (cooldown) hint is allowed. */
  readyAt: number;
  /** Wait after each hint of this attempt (hintMove.ts hintRules). */
  cooldown: number;
}

/** A suggested move, framed on the board until the next move. `guide`: offered by the game itself after losing level 1. */
export interface Advice {
  move: Move;
  guide: boolean;
}

export type Screen = 'home' | 'select' | 'playing' | 'calendar' | 'cat' | 'shop';
export type Phase = 'idle' | 'resolving' | 'result';

export interface PendingTurn {
  id: number;
  session: number;
  events: TurnEvent[];
  nextState: GameState;
}

export interface HudView {
  remainingMoves: number;
  /** Raw counters (collected colours, crates cleared, ice broken) as shown so far. */
  counters: Progress;
  progress: ObjectiveProgress[];
}

export interface Selection {
  r: number;
  c: number;
}

export interface GameStore {
  screen: Screen;
  levelId: number;
  /** The level being played (a shipped level or today's generated daily order). */
  level: LevelDefinition | null;
  /** Set while playing the daily order: its local date. */
  dailyDate: string | null;
  game: GameState | null;
  hud: HudView | null;
  phase: Phase;
  /** Bumped on start/restart; the presenter resets and stale timelines abort. */
  session: number;
  turnSeq: number;
  pending: PendingTurn | null;
  combo: { n: number; key: number } | null;
  /** Selected cell: its row (and column, when column moves are allowed) is framed. */
  selected: Selection;
  engineError: string | null;
  save: SaveData;
  showSettings: boolean;
  /** §4.1 level-1 tutorial in progress. */
  tutorial: TutorialState | null;
  /** §4.2 mechanic cards still to show before this level starts (input waits for them). */
  tipQueue: TipId[];
  hint: HintState;
  advice: Advice | null;
  /** §5.5: consecutive losses on one level (a 2nd loss earns an extra free hint next attempt). */
  failStreak: { levelId: number; n: number };
  dismissTip(): void;
  /** Close the tutorial's goal card and let the player play on. */
  finishTutorial(): void;
  /** Settings → replay the tutorial: restarts level 1 with it. */
  replayTutorial(): void;
  hintAvailable(now?: number): boolean;
  /** Spend a hint (free first, then cooldown) and frame the suggested move. False when none is available. */
  takeHint(now?: number): boolean;
  /** Input is held by an overlay (tutorial goal card, mechanic card). */
  inputBlocked(): boolean;

  goto(screen: Screen): void;
  startLevel(id: number): void;
  /** Generates (deterministically, from the local date) and starts today's daily order. */
  startDaily(date?: string): void;
  previous: GameState | null;
  undo(): void;
  startVisualTest(): void;
  restart(): void;
  nextLevel(): void;
  select(r: number, c: number): void;
  submitMove(move: Move): boolean;
  /** Presenter callbacks (ignored if stale). */
  onHudMoves(turnId: number, remainingMoves: number): void;
  onHudProgress(turnId: number, progress: Progress): void;
  onCombo(turnId: number, n: number): void;
  finishTurn(turnId: number): void;
  setSettings(patch: Partial<Pick<SaveData, 'soundEnabled' | 'musicEnabled' | 'soundVolume' | 'musicVolume' | 'reducedMotion' | 'graphicsQuality' | 'haptics' | 'parallax' | 'locale'>>): void;
  /** Stars earned by the last win (display only). */
  lastStars: 1 | 2 | 3 | null;
  /** Coins credited by the last win (display only). */
  lastReward: WinReward | null;
  /** Package opened by the last win (D83): materials, rush stamp and newly earned postage stamps. */
  lastLoot: { loot: Loot; stamps: number; construction: Construction | null; depot?: { rush: number; materials: number } } | null;
  /** Set by the result screen's 回小屋擴建 so the cat room opens straight on the house overview. */
  houseIntent: 'overview' | null;
  openHouseOverview(): void;
  takeHouseIntent(): boolean;
  /** D97: set by the result screen / commission board so the home screen opens the town map. */
  townIntent: boolean;
  openTownMap(): void;
  takeTownIntent(): boolean;
  toggleSettings(open?: boolean): void;
  buyCatItem(id: string): boolean;
  enterRoom(id: RoomId): boolean;
  expandHouse(level: number): boolean;
  /** Unveil a stage whose construction is complete. */
  finishConstruction(): boolean;
  /** D97: order a town building's next stage (shares the construction slot with the house). */
  orderBuilding(id: BuildingId, level: number): boolean;
  /** Unveil a town building whose construction is complete. */
  finishTownConstruction(): boolean;
  /** D99: today's bakery biscuits (once per local date). Returns the number given (0 = nothing). */
  claimBakery(today?: string): number;
  buyHouseItem(id: string): boolean;
  placeHouseItem(id: string): boolean;
  saveHouseLayout(layout: FurnitureInstance[]): boolean;
  feedBiscuit(): boolean;
  saveCatLook(look: Loadout, name?: string): boolean;
  deleteCatLook(name: string): void;
  /** Sets completed by the last purchase (their one-time reward is already credited); the shop celebrates them. */
  setReward: { sets: string[]; key: number } | null;
  clearSetReward(): void;
  /** Pin (or unpin with null) the shop's savings goal. */
  setWishlist(id: string | null): void;
  updateShop(patch: Partial<ShopState>): void;
}

function hudFrom(s: GameState): HudView {
  return { remainingMoves: s.remainingMoves, counters: cloneProgress(s.progress), progress: objectiveProgress(s.objectives, s.progress) };
}

const initialSave = loadSave();
setSoundEnabled(initialSave.soundEnabled);
music.setEnabled(initialSave.musicEnabled);
setSoundVolume(initialSave.soundVolume);
music.setVolume(initialSave.musicVolume);
setHapticsEnabled(initialSave.haptics);
setLocale(initialSave.locale);

export const useGame = create<GameStore>((set, get) => {
  const begin = (level: LevelDefinition, dailyDate: string | null, save: SaveData) => {
    const game = createGameState(level);
    const shipped = !dailyDate && level.id !== visualTestLevel.id;
    const taught = shipped && level.id === 1 && !save.tutorialDone ? tutorialMoves(level) : null;
    const streak = get().failStreak;
    const losses = shipped && streak.levelId === level.id ? streak.n : 0;
    // losing the very first level: the retry opens with a move that clears the goal colour already pointed out
    const guided = level.id === 1 && losses > 0 && !taught ? bestMove(game) : null;
    const tutorial: TutorialState | null = taught ? { step: 1, moves: taught, nudge: 0 } : null;
    // the tutorial row/column starts selected so the arrow keys teach the same move
    const sel = taught ? { r: taught[0].index, c: taught[1].index } : null;
    set({
      tutorial,
      tipQueue: shipped && !taught ? tipsForLevel(level.id, save.seenTips) : [],
      hint: { used: 0, readyAt: 0, ...hintRules(shipped ? level.id : 0, losses) },
      advice: guided && { move: guided, guide: true },
      previous: null,
      screen: 'playing',
      levelId: level.id,
      level,
      dailyDate,
      game,
      hud: hudFrom(game),
      phase: 'idle',
      session: get().session + 1,
      pending: null,
      combo: null,
      engineError: null,
      lastStars: null,
      lastReward: null,
      lastLoot: null,
      save,
      showSettings: false,
      selected: sel ?? { r: Math.min(get().selected.r, game.height - 1), c: Math.min(get().selected.c, game.width - 1) },
    });
  };
  const updateWardrobe = (wardrobe: WardrobeSave) => {
    const save = { ...get().save, wardrobe };
    writeSave(save);
    set({ save });
  };
  /** After any purchase: pay out sets it completed (once each) and remember them for the celebration. */
  const withSetRewards = (wardrobe: WardrobeSave) => {
    const claimed = claimSetRewards(wardrobe);
    if (claimed.sets.length) set({ setReward: { sets: claimed.sets, key: Date.now() } });
    return claimed.wardrobe;
  };
  return {
  previous: null,
  startVisualTest() { begin(visualTestLevel, null, get().save); },
  undo() {
    const { previous, phase, session } = get();
    if (previous && phase === 'idle') set({ game: previous, hud: hudFrom(previous), previous: null, combo: null, advice: null, session: session + 1 });
  },
  screen: 'home',
  levelId: initialSave.lastLevelId,
  level: null,
  dailyDate: null,
  game: null,
  hud: null,
  phase: 'idle',
  session: 0,
  turnSeq: 0,
  pending: null,
  combo: null,
  selected: { r: 3, c: 2 },
  engineError: null,
  lastStars: null,
  lastReward: null,
  lastLoot: null,
  houseIntent: null,
  townIntent: false,
  setReward: null,
  save: initialSave,
  showSettings: false,
  tutorial: null,
  tipQueue: [],
  hint: { used: 0, readyAt: 0, ...hintRules(0, 0) },
  advice: null,
  failStreak: { levelId: 0, n: 0 },

  inputBlocked() {
    const { tipQueue, tutorial } = get();
    return tipQueue.length > 0 || tutorial?.step === 3;
  },

  dismissTip() {
    const [id, ...rest] = get().tipQueue;
    if (!id) return;
    const save = get().save.seenTips.includes(id) ? get().save : { ...get().save, seenTips: [...get().save.seenTips, id] };
    if (save !== get().save) writeSave(save);
    set({ tipQueue: rest, save });
  },

  finishTutorial() {
    if (!get().tutorial) return;
    const save = { ...get().save, tutorialDone: true };
    writeSave(save);
    set({ tutorial: null, save });
  },

  replayTutorial() {
    const save = { ...get().save, tutorialDone: false };
    writeSave(save);
    set({ save });
    get().startLevel(1);
  },

  hintAvailable(now = Date.now()) {
    const { hint, tutorial, phase, game } = get();
    if (tutorial || get().inputBlocked() || phase !== 'idle' || game?.status !== 'ready') return false;
    return hint.used < hint.free || now >= hint.readyAt;
  },

  takeHint(now = Date.now()) {
    if (!get().hintAvailable(now)) return false;
    const { hint, game, selected } = get();
    const move = game && bestMove(game);
    if (!move) return false;
    set({
      hint: { ...hint, used: hint.used + 1, readyAt: now + hint.cooldown },
      advice: { move, guide: false },
      selected: move.line === 'row' ? { ...selected, r: move.index } : { ...selected, c: move.index },
    });
    return true;
  },

  goto(screen) {
    if (screen === 'cat' && !isUnlocked('house', get().save.completedLevelIds)) return;
    set({ screen, pending: null, phase: 'idle', session: get().session + 1, combo: null, showSettings: false, tutorial: null, tipQueue: [], advice: null });
  },

  startLevel(id) {
    const level = getLevel(id);
    // D100: levels open in order; a locked id is ignored (the map shows it as locked).
    if (!level || !isLevelUnlocked(id, get().save.completedLevelIds)) return;
    const save = { ...get().save, lastLevelId: id };
    writeSave(save);
    begin(level, null, save);
  },

  startDaily(date = localDateKey()) {
    begin(generateDaily(date).level, date, get().save);
  },

  restart() {
    const { level, dailyDate } = get();
    if (level) begin(level, dailyDate, get().save);
  },

  nextLevel() {
    if (get().dailyDate) return get().goto('home');
    const idx = LEVELS.findIndex((l) => l.id === get().levelId);
    const next = LEVELS[idx + 1];
    if (next) get().startLevel(next.id);
    else get().goto('select');
  },

  select(r, c) {
    const g = get().game;
    const h = g?.height ?? 6;
    const w = g?.width ?? 6;
    if (r >= 0 && r < h && c >= 0 && c < w) set({ selected: { r, c } });
  },

  submitMove(move) {
    const { game, phase, session, tutorial } = get();
    if (!game || phase !== 'idle' || game.status !== 'ready' || game.remainingMoves <= 0 || get().inputBlocked()) return false;
    // §4.1: during the tutorial only the taught move goes through; anything else is a gentle nudge, no move spent
    if (tutorial && tutorial.step < 3 && !sameMove(move, tutorial.moves[tutorial.step - 1]!)) {
      set({ tutorial: { ...tutorial, nudge: tutorial.nudge + 1 } });
      return false;
    }
    try {
      const { nextState, events } = applyMove(game, move);
      const id = get().turnSeq + 1;
      set({
        previous: game,
        game: nextState,
        phase: 'resolving',
        advice: null,
        turnSeq: id,
        pending: { id, session, events, nextState },
        selected: move.line === 'row' ? { ...get().selected, r: move.index } : { ...get().selected, c: move.index },
      });
      return true;
    } catch (e) {
      const msg = e instanceof EngineError ? `${e.message}\n${JSON.stringify({ levelId: game.levelId, ...e.detail })}` : String(e);
      console.error(e);
      set({ engineError: msg });
      return false;
    }
  },

  onHudMoves(turnId, remainingMoves) {
    const { pending, hud } = get();
    if (!pending || pending.id !== turnId || !hud) return;
    set({ hud: { ...hud, remainingMoves } });
  },

  onHudProgress(turnId, progress) {
    const { pending, hud, game } = get();
    if (!pending || pending.id !== turnId || !hud || !game) return;
    set({ hud: { ...hud, counters: cloneProgress(progress), progress: objectiveProgress(game.objectives, progress) } });
  },

  onCombo(turnId, n) {
    const { pending } = get();
    if (!pending || pending.id !== turnId) return;
    set({ combo: { n, key: Date.now() } });
  },

  finishTurn(turnId) {
    const { pending, game, save } = get();
    if (!pending || pending.id !== turnId || !game) return;
    let nextSave = save;
    const daily = get().dailyDate;
    let lastStars: 1 | 2 | 3 | null = null;
    let lastReward: WinReward | null = null;
    let lastLoot: GameStore['lastLoot'] = null;
    if (game.status === 'won' && game.levelId !== visualTestLevel.id) {
      lastStars = starsFor(game.moveLimit, game.remainingMoves, get().dailyDate ? undefined : game.levelId);
      const key = starKey(game.levelId, daily);
      const best = Math.max(save.stars[key] ?? 0, lastStars) as 1 | 2 | 3;
      const firstClear = daily ? !save.dailyDone.includes(daily) : !save.completedLevelIds.includes(game.levelId);
      lastReward = winReward(firstClear, game.remainingMoves);
      // Materials come from the engine's committed totals (sum of MATCH_REMOVED colours), never recomputed here.
      let loot = lootFor(game.progress.collected, game.maxCombo);
      let town = advanceTownConstruction(save.town);
      // D99 驛站委託: today's re-delivery of an already delivered level pays a bonus once a day.
      const depot = daily ? null : deliverDepotOrder(town, save.completedLevelIds, game.levelId, localDateKey());
      if (depot) {
        town = depot.town;
        const materials = { ...loot.materials };
        for (const id of MATERIALS) materials[id] += depot.bonus.materials;
        loot = { materials, rush: loot.rush + depot.bonus.rush };
      }
      let progression = addLoot(save.progression, loot);
      if (daily && firstClear) progression = { ...progression, dailyStamps: progression.dailyStamps + 1 };
      const house = advanceConstruction(save.house);
      nextSave = { ...save, house, town, progression, stars: { ...save.stars, [key]: best }, wardrobe: {
        ...save.wardrobe, coins: Math.min(Number.MAX_SAFE_INTEGER, save.wardrobe.coins + lastReward.total),
      } };
      if (daily) {
        if (!save.dailyDone.includes(daily)) nextSave.dailyDone = [...save.dailyDone, daily].slice(-60);
      } else if (!save.completedLevelIds.includes(game.levelId)) {
        nextSave.completedLevelIds = [...save.completedLevelIds, game.levelId].sort((a, b) => a - b);
      }
      lastLoot = { loot, stamps: earnedStamps(nextSave) - earnedStamps(save), construction: house.construction, ...(depot ? { depot: depot.bonus } : {}) };
      writeSave(nextSave);
    }
    const tutorial = get().tutorial;
    // a level that ends while the tutorial is still up counts the tutorial as done
    if (tutorial && game.status !== 'ready' && !nextSave.tutorialDone) {
      nextSave = { ...nextSave, tutorialDone: true };
      writeSave(nextSave);
    }
    let failStreak = get().failStreak;
    if (!daily && game.status === 'lost') failStreak = { levelId: game.levelId, n: failStreak.levelId === game.levelId ? failStreak.n + 1 : 1 };
    else if (game.status === 'won') failStreak = { levelId: 0, n: 0 };
    set({
      pending: null,
      hud: hudFrom(game),
      phase: game.status === 'won' || game.status === 'lost' ? 'result' : 'idle',
      save: nextSave,
      lastStars,
      lastReward,
      lastLoot,
      failStreak,
      tutorial: tutorial && game.status === 'ready' ? { ...tutorial, step: (tutorial.step + 1) as 2 | 3, nudge: 0 } : null,
      selected: tutorial?.step === 1 && game.status === 'ready' ? { r: tutorial.moves[0].index, c: tutorial.moves[1].index } : get().selected,
    });
  },

  openHouseOverview() {
    get().goto('cat');
    if (get().screen === 'cat') set({ houseIntent: 'overview' });
  },
  openTownMap() {
    get().goto('home');
    set({ townIntent: true });
  },
  takeTownIntent() {
    const open = get().townIntent;
    if (open) set({ townIntent: false });
    return open;
  },
  takeHouseIntent() {
    const open = get().houseIntent === 'overview';
    if (open) set({ houseIntent: null });
    return open;
  },

  setSettings(patch) {
    const save = { ...get().save, ...patch };
    if (patch.soundEnabled !== undefined) setSoundEnabled(patch.soundEnabled);
    if (patch.musicEnabled !== undefined) music.setEnabled(patch.musicEnabled);
    if (patch.soundVolume !== undefined) setSoundVolume(patch.soundVolume);
    if (patch.musicVolume !== undefined) music.setVolume(patch.musicVolume);
    if (patch.haptics !== undefined) setHapticsEnabled(patch.haptics);
    if (patch.locale !== undefined) setLocale(patch.locale);
    writeSave(save);
    set({ save });
  },

  buyCatItem(id) {
    const result = purchase(get().save.wardrobe, id, get().save.completedLevelIds);
    if (!result) return false;
    updateWardrobe(withSetRewards(result));
    return true;
  },

  enterRoom(id) {
    const current = get().save;
    const house = switchRoom(current.house, id);
    if (!house) return false;
    const save = { ...current, house };
    writeSave(save);
    set({ save });
    return true;
  },
  expandHouse(level) {
    const current = get().save;
    if (current.town.construction) return false; // D97: one construction slot for house and town
    const changes = expandHouse(current.house, current.wardrobe, current.progression, stampBalance(current), current.completedLevelIds, level);
    if (!changes) return false;
    const save = { ...current, ...changes };
    writeSave(save);
    set({ save });
    return true;
  },
  finishConstruction() {
    const current = get().save;
    const house = finishConstruction(current.house);
    if (!house) return false;
    const save = { ...current, house };
    writeSave(save);
    set({ save });
    return true;
  },
  orderBuilding(id, level) {
    const current = get().save;
    const changes = orderBuilding(current, id, level);
    if (!changes) return false;
    const save = { ...current, ...changes };
    writeSave(save);
    set({ save });
    return true;
  },
  finishTownConstruction() {
    const current = get().save;
    const town = finishTownConstruction(current.town);
    if (!town) return false;
    const save = { ...current, town };
    writeSave(save);
    set({ save });
    return true;
  },
  claimBakery(today = localDateKey()) {
    const current = get().save;
    const claimed = claimBakery(current.town, current.house, today);
    if (!claimed) return 0;
    const save = { ...current, town: claimed.town, house: claimed.house };
    writeSave(save);
    set({ save });
    return claimed.gift;
  },
  buyHouseItem(id) {
    const current = get().save;
    const product = HOUSE_BY_ID.get(id);
    const changes = product && purchaseHouse(current.house, current.wardrobe, product, current.completedLevelIds, current.town.levels);
    if (!changes) return false;
    const save = { ...current, ...changes, wardrobe: withSetRewards(changes.wardrobe) };
    writeSave(save);
    set({ save });
    return true;
  },

  placeHouseItem(id) {
    const current = get().save;
    const item = HOUSE_BY_ID.get(id);
    if (!item) return false;
    if (item.kind === 'furniture') {
      const { layout, level, activeRoom } = current.house;
      const inventory = availableRoomInventory(current.house);
      if (layout.length >= stageOf(level).capacity || countPlaced(layout, id) >= (inventory[id] ?? 0)) return false;
      const placement = availablePosition({ id: crypto.randomUUID(), productId: id, position: preferredPosition(id), turn: 0 }, layout, roomWidth(level, activeRoom));
      return !!placement && get().saveHouseLayout([...layout, placement]);
    }
    if (item.kind !== 'surface' || !current.house.owned.includes(id)) return false;
    const save = { ...current, house: { ...current.house, placed: { ...current.house.placed, [item.slot]: id } } };
    writeSave(save);
    set({ save });
    return true;
  },

  saveHouseLayout(layout) {
    const current = get().save;
    const width = roomWidth(current.house.level, current.house.activeRoom);
    const validated = validateLayout(layout, availableRoomInventory(current.house), width, stageOf(current.house.level).capacity);
    const otherIds = new Set(Object.values(current.house.otherRooms).flatMap(room => room.layout.map(item => item.id)));
    if (layout.some(item => otherIds.has(item.id))) return false;
    if (validated.length !== layout.length || unreachableFurniture(validated, width)) return false;
    const save = { ...current, house: { ...current.house, layout: validated } };
    writeSave(save);
    set({ save });
    return true;
  },

  feedBiscuit() {
    const current = get().save;
    if (current.house.supplies <= 0) return false;
    const save = { ...current, house: { ...current.house, supplies: current.house.supplies - 1 } };
    writeSave(save);
    set({ save });
    return true;
  },

  saveCatLook(look, name) {
    const result = commitLook(get().save.wardrobe, look, name);
    if (!result) return false;
    updateWardrobe(result);
    return true;
  },

  deleteCatLook(name) {
    const wardrobe = get().save.wardrobe;
    updateWardrobe({ ...wardrobe, collection: wardrobe.collection.filter(look => look.name !== name) });
  },

  clearSetReward() {
    set({ setReward: null });
  },

  setWishlist(id) {
    const wardrobe = get().save.wardrobe;
    if (wardrobe.wishlist !== id) updateWardrobe({ ...wardrobe, wishlist: id });
  },

  updateShop(patch) {
    const wardrobe = get().save.wardrobe;
    updateWardrobe({ ...wardrobe, shop: { ...wardrobe.shop, ...patch, seen: { ...wardrobe.shop.seen, ...patch.seen } } });
  },

  toggleSettings(open) {
    set({ showSettings: open ?? !get().showSettings });
  },
  };
});

export type { Quality };
