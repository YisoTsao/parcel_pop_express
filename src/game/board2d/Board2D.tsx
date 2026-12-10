import { useEffect, useLayoutEffect, useRef } from 'react';
import { useGame } from '../state/gameStore';
import { useLayout } from '../render3d/layoutStore';
import { decideSwipe } from '../render3d/gesture';
import { ParcelIcon, LockIcon } from '../ui/ParcelIcon';
import { unlockAudio, playSfx } from '../../shared/audio';
import type { Move, Tile } from '../engine';
import { t } from '../../shared/i18n';

/**
 * Lowest-end fallback (no WebGL, or the player picked "2D 省電"): a flat DOM board that uses
 * the very same store path (submitMove → applyMove once → finishTurn). It shows the committed
 * board after a short beat instead of replaying events, so it can never disagree with the engine.
 */
export function Board2D({ noWebGL }: { noWebGL: boolean }) {
  const game = useGame((s) => s.game);
  const pending = useGame((s) => s.pending);
  const phase = useGame((s) => s.phase);
  const selected = useGame((s) => s.selected);
  const rect = useLayout((s) => s.boardRect);
  const setAnchors = useLayout((s) => s.set);
  const reduced = useGame((s) => s.save.reducedMotion);
  const gridRef = useRef<HTMLDivElement>(null);

  const W = game?.width ?? 6;
  const H = game?.height ?? 6;
  const box = rect ?? { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
  const cell = Math.floor(Math.min((box.w - 24) / W, (box.h - 70) / H));
  const left = box.x + (box.w - cell * W) / 2;
  const top = box.y + (box.h - cell * H) / 2;

  useLayoutEffect(() => {
    setAnchors(
      Array.from({ length: H }, (_, r) => ({ y: top + (r + 0.5) * cell, left: left - 8, right: left + W * cell + 8, height: cell })),
      Array.from({ length: W }, (_, c) => ({ x: left + (c + 0.5) * cell, topY: top - 8, bottomY: top + H * cell + 8, width: cell })),
    );
  }, [setAnchors, W, H, cell, left, top]);

  // complete the committed turn after a short beat (HUD + result come from the store)
  useEffect(() => {
    if (!pending) return;
    playSfx('shift');
    const id = window.setTimeout(() => {
      playSfx('pop');
      useGame.getState().finishTurn(pending.id);
    }, reduced ? 30 : 260);
    return () => window.clearTimeout(id);
  }, [pending, reduced]);

  // swipe input (same thresholds as 3D)
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    let d: { id: number; r: number; c: number; x: number; y: number } | null = null;
    const cellAt = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      const c = Math.floor((e.clientX - b.left) / (b.width / W));
      const r = Math.floor((e.clientY - b.top) / (b.height / H));
      return r >= 0 && r < H && c >= 0 && c < W ? { r, c } : null;
    };
    const down = (e: PointerEvent) => {
      unlockAudio();
      const s = useGame.getState();
      if (s.phase !== 'idle') return;
      const at = cellAt(e);
      if (!at) return;
      d = { id: e.pointerId, ...at, x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      s.select(at.r, at.c);
    };
    const up = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const cols = useGame.getState().game?.allowColumnMoves ?? false;
      const dir = decideSwipe(e.clientX - d.x, e.clientY - d.y, cols);
      const m: Move | null = !dir ? null : dir === 'left' || dir === 'right' ? { line: 'row', index: d.r, direction: dir } : { line: 'col', index: d.c, direction: dir };
      d = null;
      if (m) useGame.getState().submitMove(m);
    };
    const cancel = () => {
      d = null;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, [W, H]);

  if (!game) return null;
  // while resolving, show the board the player started from; the store swaps in nextState on finish
  const board = game.board;
  const tileView = (t: Tile) => {
    if (t.kind === 'void') return <span className="t2d hole" />;
    if (t.kind === 'crate') return <span className={`t2d crate hp${t.hp}`}>{t.hp >= 2 ? '▦' : '▢'}</span>;
    return (
      <span className={`t2d parcel ${t.ice ? 'ice' : ''} ${t.lock ? 'lock' : ''}`}>
        <ParcelIcon color={t.color} size={Math.round(cell * 0.82)} />
        {t.special && <span className="t2d-special">{t.special === 'bomb' ? '✹' : t.special === 'rocketRow' ? '⟷' : '↕'}</span>}
        {t.lock && <span className="t2d-lock"><LockIcon size={15} /></span>}
      </span>
    );
  };
  return (
    <div className="board2d-wrap" data-testid="board-canvas" data-renderer="2d">
      {noWebGL && <p className="board2d-note">{t('此裝置無法啟用 WebGL，已切換為 2D 省電版。')}</p>}
      <div
        ref={gridRef}
        className={`board2d ${phase === 'resolving' ? 'busy' : ''}`}
        style={{ left, top, width: cell * W, height: cell * H, gridTemplateColumns: `repeat(${W}, 1fr)` }}
      >
        {board.map((row, r) =>
          row.map((t, c) => (
            <div key={`${r}-${c}`} className={`cell2d ${selected.r === r ? 'sel-row' : ''}`}>
              {tileView(t)}
            </div>
          )),
        )}
      </div>
    </div>
  );
}
