import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../game/state/gameStore';
import { LevelTitle, MoveCounter, ObjectiveBar } from '../game/ui/Hud';
import { hasWebGL } from '../game/render3d/webgl';
import { useLayout } from '../game/render3d/layoutStore';
import { Board2D } from '../game/board2d/Board2D';
import { themeFor } from '../shared/theme';
import { ComboToast } from '../game/ui/ComboToast';
import { GoalFlyers } from '../game/ui/GoalFlyers';
import { ResultModal } from '../game/ui/ResultModal';
import { DispatchTools } from '../game/ui/DispatchTools';
import { StationNote } from '../game/ui/StationNote';
import { GameLogo, GameModal, Icon, PostalIconButton } from '../game/ui/kit';
import { unlockAudio } from '../shared/audio';
import { t } from '../shared/i18n';
import { TipCard, TutorialGoalCard, TutorialOverlay } from '../game/ui/Coach';
import { requestFastForward } from '../game/render3d/fastForward';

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
              {t('正在把貨箱搬上棧板…')}
            </div>
          }
        >
          <GameCanvas onFallback={() => setForced2d(true)} />
        </Suspense>
      )}
      <div className="stage-overlay">
        <GoalFlyers />
        <ComboToast />
        <TutorialOverlay />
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
      const w = r.width;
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

/** Playing screen: DOM HUD on top, the WebGL board in the middle, controls below. */
export function GameShell() {
  const { restart, goto, toggleSettings, select, submitMove } = useGame.getState();
  const turn = useGame(s => s.turnSeq);
  const session = useGame(s => s.session);
  const engineError = useGame((s) => s.engineError);
  const boardRef = useBoardRect();
  const [confirmLeave, setConfirmLeave] = useState(false);
  // §7.2: leaving mid-level loses the attempt, so ask first once a move has been made
  const leave = () => {
    const s = useGame.getState();
    if (s.game && s.game.turn > 0 && s.game.status === 'ready' && !s.tutorial) setConfirmLeave(true);
    else goto(s.dailyDate ? 'home' : 'select');
  };

  // Keyboard (UI_UX_SPEC §4, v2): ←/→ shift the selected row; ↑/↓ shift the selected column
  // when the level allows it (otherwise they pick a row); W/A/S/D move the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useGame.getState();
      if (s.showSettings || s.phase === 'result') return;
      if (e.target instanceof HTMLElement && e.target.closest('input, .modal')) return;
      if (s.phase === 'resolving') {
        requestFastForward();
        return;
      }
      unlockAudio();
      const { r, c } = s.selected;
      const cols = s.game?.allowColumnMoves ?? false;
      // W/A/S/D by physical key position (e.code), so AZERTY's Z/Q/S/D works too (CrazyGames controls guideline)
      const WASD: Record<string, string> = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' };
      const k = WASD[e.code] ?? (e.key.length === 1 ? e.key.toLowerCase() : e.key);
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
    // §5.2: tapping anywhere while a chain plays hurries it along (the result is already decided)
    <div className="screen playing" onPointerDown={() => useGame.getState().phase === 'resolving' && requestFastForward()}>
      <Stage />
      <header className="play-top">
        <div className="play-top-left">
          <PostalIconButton icon="back" label={t('返回')} onClick={leave} />
          <LevelTitle />
        </div>
        <div className="hud-row">
          <ObjectiveBar />
          <MoveCounter />
        </div>
        <div className="play-top-right">
          <GameLogo compact width={176} className="play-logo" />
          <PostalIconButton icon="gear" label={t('暫停・設定')} data-testid="pause" onClick={() => toggleSettings(true)} />
        </div>
      </header>
      <StationNote />
      <main className="board-area" ref={boardRef} aria-label={t('棋盤')} />
      <div className="dock">
        <DispatchTools key={session + '-' + turn} />
      </div>
      <ResultModal />
      <TipCard />
      <TutorialGoalCard />
      {confirmLeave && (
        <div className="coach-layer">
          <GameModal title={t('離開這一關？')} tone="cocoa" labelledBy="leave-title" className="coach-card" testId="leave-confirm">
            <p className="coach-card-sub">{t('這一關的進度不會保存，下次要從頭開始。')}</p>
            <div className="result-actions">
              <button className="kit-modal-btn primary result-next" autoFocus onClick={() => setConfirmLeave(false)}>
                {t('繼續遊玩')}
                <Icon name="play" size={20} />
              </button>
              <button className="kit-modal-btn secondary result-map" data-testid="leave-yes" onClick={() => { setConfirmLeave(false); goto(useGame.getState().dailyDate ? 'home' : 'select'); }}>
                {t('離開')}
              </button>
            </div>
          </GameModal>
        </div>
      )}
      {engineError && (
        <div className="modal-backdrop" role="alertdialog">
          <div className="modal">
            <h2>{t('引擎錯誤（開發用）')}</h2>
            <pre className="err">{engineError}</pre>
            <div className="modal-actions">
              <button className="btn primary" onClick={() => restart()}>
                {t('重新開始')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
