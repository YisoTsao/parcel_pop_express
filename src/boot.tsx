import { isFirstRun, writeSave } from './shared/storage';
import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import { App } from './app/App';
import { useGame } from './game/state/gameStore';
import { useLayout } from './game/render3d/layoutStore';
import { LEVELS, setTestUnlockAll } from './game/data/levels';
import { boardToRows } from './game/engine';
import { happytime, onGameplayStart, onGameplayStop, onPause, platformLoadingDone } from './shared/platform';
import { bootLoaderHidden, bootProgress, hideBootLoader } from './shared/bootLoader';
import { TEST_BUILD, testFlag } from './shared/testMode';

// Note: no <StrictMode>; its dev-only double mount would dispose the imperative
// BoardView/GPU resources created in useMemo. Effects are written to be cleanup-safe.
const visualTest = TEST_BUILD && location.pathname === '/visual-test';
if (visualTest) useGame.getState().startVisualTest();
if (import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  const value = new URLSearchParams(location.search).get('testCoins');
  if (value && /^\d+$/.test(value) && Number.isSafeInteger(Number(value))) {
    const current = useGame.getState().save;
    const save = { ...current, wardrobe: { ...current.wardrobe, coins: Number(value) } };
    writeSave(save);
    useGame.setState({ save });
    const url = new URL(location.href);
    url.searchParams.delete('testCoins');
    history.replaceState(history.state, '', url);
  }
}
// DEV-only house test page (`/house-test`): starts with 1,000,000 coins and a floating control panel.
const houseTest = import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && location.pathname === '/house-test';
const HouseTestPanel = houseTest ? lazy(() => import('./game/dev/HouseTestPanel')) : null;
if (houseTest) void import('./game/dev/houseTest').then(m => m.setTestCoins());
// New players land straight in level 1 (CrazyGames: at most one click to gameplay; D115). E2E pages keep the
// home screen unless they ask for the first-run flow with `firstRun`.
if (isFirstRun() && !houseTest && !visualTest && (!testFlag() || new URLSearchParams(location.search).has('firstRun'))) {
  useGame.getState().startLevel(1);
}
// Portal lifecycle (platform.ts): gameplay runs only while a level's board is drawn and accepts moves — never
// behind the boot screen, a menu, the pause panel or the result sheet. A hidden tab is NOT a stop: CrazyGames
// handles focus loss itself and asks games not to report it (docs.crazygames.com/sdk/game).
const houseMilestones = (s: ReturnType<typeof useGame.getState>) =>
  s.save.house.level + Object.values(s.save.town.levels).reduce<number>((n, v) => n + (v ?? 0), 0);
let milestones = houseMilestones(useGame.getState());
const syncGameplay = (s: ReturnType<typeof useGame.getState>) => {
  // mechanic cards and the tutorial's goal card are menus too (§7.3: menus are not gameplay)
  if (s.screen === 'playing' && s.phase !== 'result' && !s.showSettings && !!s.game && !s.inputBlocked() && useLayout.getState().boardReady && bootLoaderHidden()) onGameplayStart();
  else onGameplayStop();
};
// §7.3 platform pause (hidden tab; ads on Full Launch): freeze the hint cooldown, the game's only clock
let pausedAt = 0;
onPause((paused) => {
  if (paused) pausedAt = Date.now();
  else {
    const away = Date.now() - pausedAt;
    const { hint } = useGame.getState();
    if (hint.readyAt > pausedAt) useGame.setState({ hint: { ...hint, readyAt: hint.readyAt + away } });
  }
});
useGame.subscribe((s) => {
  syncGameplay(s);
  const next = houseMilestones(s);
  if (next > milestones) happytime();
  milestones = next;
});
// Normally the home scene reports its first frame; this covers the WebGL fallback and slow devices.
setTimeout(platformLoadingDone, 20000);
// Boot screen (§6.1): a level opened at start-up keeps it up until its board has been laid out.
bootProgress(0.55);
// Drawing the board is not a game-store change, so gameplay is synced from here too: the first playable frame
// reports gameplayStart by itself, without waiting for the player's first tap.
const boardShown = () => useGame.getState().screen === 'playing' && useLayout.getState().boardReady;
const onBoard = () => {
  if (boardShown()) hideBootLoader();
  syncGameplay(useGame.getState());
};
useLayout.subscribe((s, before) => {
  if (s.boardReady !== before.boardReady) onBoard();
});
onBoard();
setTimeout(() => {
  hideBootLoader();
  syncGameplay(useGame.getState());
}, 25000);

createRoot(document.getElementById('root')!).render(<>
  <App />
  {HouseTestPanel && <Suspense fallback={null}><HouseTestPanel /></Suspense>}
</>);

// Read-only debug/E2E hook (dev server or a VITE_E2E build only; see testMode.ts). Exposes store snapshots, never rules.
if (TEST_BUILD) {
  (window as unknown as { __ppe: unknown }).__ppe = {
    state: () => useGame.getState(),
    rows: () => useLayout.getState().rows,
    cols: () => useLayout.getState().cols,
    board: () => {
      const g = useGame.getState().game;
      return g ? boardToRows(g.board) : null;
    },
    levels: () => LEVELS,
    /** Opens every level for this page session (D100 progression is sequential). */
    unlockAll: () => setTestUnlockAll(true),
  };
}
