import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { useGame } from './game/state/gameStore';
import { useLayout } from './game/render3d/layoutStore';
import { LEVELS } from './game/data/levels';
import { boardToRows } from './game/engine';
import './styles/tokens.css';
import './styles/game.css';
import './styles/kit.css';
import './styles/screens.css';

// Note: no <StrictMode>; its dev-only double mount would dispose the imperative
// BoardView/GPU resources created in useMemo. Effects are written to be cleanup-safe.
if (location.pathname === '/visual-test') useGame.getState().startVisualTest();
createRoot(document.getElementById('root')!).render(<App />);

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
  };
}
