import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../game/state/gameStore';
import { MoveCounter, ObjectiveBar } from '../game/ui/Hud';
import { hasWebGL } from '../game/render3d/webgl';
import { useLayout } from '../game/render3d/layoutStore';
import { Board2D } from '../game/board2d/Board2D';
import { themeFor } from '../shared/theme';
import { RowArrows } from '../game/ui/RowArrows';
import { ComboToast } from '../game/ui/ComboToast';
import { ResultModal } from '../game/ui/ResultModal';
import { unlockAudio } from '../shared/audio';

// Three.js / R3F / drei live in their own chunk: menus never download them.
const GameCanvas = lazy(() => import('../game/render3d/GameCanvas'));

/**
 * Full-screen stage behind the DOM HUD: the WebGL scene (or the 2D fallback board) plus an
 * overlay for the DOM arrow buttons and combo toast, both positioned from stage anchors.
 */
function Stage() {
  const quality = useGame((s) => s.save.graphicsQuality);
  const levelId = useGame((s) => s.levelId);
  const daily = useGame((s) => s.dailyDate);
  const [forced2d, setForced2d] = useState(false);
  const use2d = quality === '2d' || forced2d || !hasWebGL();
  return (
    <div className="stage" data-theme={themeFor(levelId, daily)}>
      {use2d ? (
        <Board2D noWebGL={!hasWebGL()} />
      ) : (
        <Suspense
          fallback={
            <div className="stage-loading" role="status">
              <span className="spinner-box" aria-hidden />
              正在把貨箱搬上棧板…
            </div>
          }
        >
          <GameCanvas onFallback={() => setForced2d(true)} />
        </Suspense>
      )}
      <div className="stage-overlay">
        <RowArrows />
        <ComboToast />
      </div>
    </div>
  );
}

/** Reports the free board rectangle (between HUD and controls) in stage pixels. */
function useBoardRect() {
  const ref = useRef<HTMLElement>(null);
  const setRect = useLayout((s) => s.setBoardRect);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      // On wide screens the tray may grow past the narrow HUD column (the stage is full-width).
      const w = Math.min(window.innerWidth - 16, Math.max(r.width, r.height * 1.1));
      setRect({ x: r.left + r.width / 2 - w / 2, y: r.top, w, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [setRect]);
  return ref;
}

function LevelHint() {
  const cols = useGame((s) => s.game?.allowColumnMoves ?? false);
  const hint = useGame((s) => s.level?.hint);
  return (
    <p className="hint" data-testid="level-hint">
      <span aria-hidden>{cols ? '✥' : '⟷'}</span> {hint ?? (cols ? '左右滑動整排、上下滑動整欄，湊出 3 個同色' : '左右滑動整排貨箱，湊出 3 個同色')}
    </p>
  );
}

/** Playing screen: DOM HUD on top, the WebGL board in the middle, controls below. */
export function GameShell() {
  const { restart, goto, toggleSettings, select, submitMove } = useGame.getState();
  const sound = useGame((s) => s.save.soundEnabled);
  const engineError = useGame((s) => s.engineError);
  const boardRef = useBoardRect();

  // Keyboard (UI_UX_SPEC §4, v2): ←/→ shift the selected row; ↑/↓ shift the selected column
  // when the level allows it (otherwise they pick a row); W/A/S/D move the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useGame.getState();
      if (s.showSettings || s.phase === 'result') return;
      if (e.target instanceof HTMLElement && e.target.closest('input, .modal')) return;
      unlockAudio();
      const { r, c } = s.selected;
      const cols = s.game?.allowColumnMoves ?? false;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight') submitMove({ line: 'row', index: r, direction: k === 'ArrowLeft' ? 'left' : 'right' });
      else if ((k === 'ArrowUp' || k === 'ArrowDown') && cols) submitMove({ line: 'col', index: c, direction: k === 'ArrowUp' ? 'up' : 'down' });
      else if (k === 'ArrowUp' || k === 'w') select(Math.max(0, r - 1), c);
      else if (k === 'ArrowDown' || k === 's') select(Math.min((useGame.getState().game?.height ?? 6) - 1, r + 1), c);
      else if (k === 'a') select(r, Math.max(0, c - 1));
      else if (k === 'd') select(r, Math.min((useGame.getState().game?.width ?? 6) - 1, c + 1));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select, submitMove]);

  return (
    <div className="screen playing">
      <Stage />
      <header className="topbar">
        <button className="icon-btn" aria-label="返回" onClick={() => goto(useGame.getState().dailyDate ? 'home' : 'select')}>
          ‹
        </button>
        <h1 className="brand">轉轉物流局</h1>
        <button className="icon-btn" aria-label="設定" onClick={() => toggleSettings(true)}>
          ⚙
        </button>
      </header>
      <div className="hud-row">
        <ObjectiveBar />
        <MoveCounter />
      </div>
      <main className="board-area" ref={boardRef} aria-label="棋盤" />
      <LevelHint />
      <footer className="controls">
        <button className="btn secondary" data-testid="restart" onClick={() => restart()}>
          ↺ 重新開始
        </button>
        <button
          className="btn ghost"
          aria-pressed={sound}
          onClick={() => {
            unlockAudio();
            useGame.getState().setSettings({ soundEnabled: !sound });
          }}
        >
          {sound ? '🔊 音效開' : '🔇 音效關'}
        </button>
      </footer>
      <ResultModal />
      {engineError && (
        <div className="modal-backdrop" role="alertdialog">
          <div className="modal">
            <h2>引擎錯誤（開發用）</h2>
            <pre className="err">{engineError}</pre>
            <div className="modal-actions">
              <button className="btn primary" onClick={() => restart()}>
                重新開始
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
