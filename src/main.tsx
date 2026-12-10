import { writeSave } from './shared/storage';
import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import { App } from './app/App';
import { useGame } from './game/state/gameStore';
import { useLayout } from './game/render3d/layoutStore';
import { LEVELS, setTestUnlockAll } from './game/data/levels';
import { boardToRows } from './game/engine';
import './styles/tokens.css';
import './styles/game.css';
import './styles/kit.css';
import './styles/screens.css';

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
