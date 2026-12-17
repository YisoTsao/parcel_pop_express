import { isFirstRun, writeSave } from './shared/storage';
import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import { App } from './app/App';
import { useGame } from './game/state/gameStore';
import { useLayout } from './game/render3d/layoutStore';
import { LEVELS, setTestUnlockAll } from './game/data/levels';
import { boardToRows } from './game/engine';
import { happytime, isPlatformPaused, onGameplayStart, onGameplayStop, onPause, platformLoadingDone } from './shared/platform';
import { bootProgress, hideBootLoader } from './shared/bootLoader';

// Note: no <StrictMode>; its dev-only double mount would dispose the imperative
// BoardView/GPU resources created in useMemo. Effects are written to be cleanup-safe.
if (location.pathname === '/visual-test') useGame.getState().startVisualTest();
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
const params = new URLSearchParams(location.search);
if (isFirstRun() && !houseTest && location.pathname !== '/visual-test' && (!params.has('e2e') || params.has('firstRun'))) {
  useGame.getState().startLevel(1);
}
// Portal lifecycle (platform.ts): gameplay runs only while a level is on screen and not paused or finished.
const houseMilestones = (s: ReturnType<typeof useGame.getState>) =>
  s.save.house.level + Object.values(s.save.town.levels).reduce<number>((n, v) => n + (v ?? 0), 0);
let milestones = houseMilestones(useGame.getState());
const syncGameplay = (s: ReturnType<typeof useGame.getState>) => {
  // mechanic cards and the tutorial's goal card are menus too (§7.3: menus are not gameplay)
  if (s.screen === 'playing' && s.phase !== 'result' && !s.showSettings && !!s.game && !s.inputBlocked() && !isPlatformPaused()) onGameplayStart();
  else onGameplayStop();
};
// §7.3 platform pause (hidden tab; ads on Full Launch): stop gameplay and freeze the hint cooldown
let pausedAt = 0;
onPause((paused) => {
  if (paused) pausedAt = Date.now();
  else {
    const away = Date.now() - pausedAt;
    const { hint } = useGame.getState();
    if (hint.readyAt > pausedAt) useGame.setState({ hint: { ...hint, readyAt: hint.readyAt + away } });
  }
  syncGameplay(useGame.getState());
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
const boardShown = () => useGame.getState().screen === 'playing' && !!useLayout.getState().rows;
if (boardShown()) hideBootLoader();
const stopBoot = useLayout.subscribe(() => {
  if (boardShown()) {
    hideBootLoader();
    stopBoot();
  }
});
setTimeout(hideBootLoader, 25000);

createRoot(document.getElementById('root')!).render(<>
  <App />
  {HouseTestPanel && <Suspense fallback={null}><HouseTestPanel /></Suspense>}
</>);

// Read-only debug/E2E hook (dev server or ?e2e=1). Exposes store snapshots, never rules.
if (import.meta.env.DEV || new URLSearchParams(location.search).has('e2e')) {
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
