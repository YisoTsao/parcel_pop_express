import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useGame } from '../state/gameStore';
import { useLayout } from '../render3d/layoutStore';
import { decideSwipe, previewOffset } from '../render3d/gesture';
import { buildTimeline, gridFromBoard, gridRows, IdSource, type PieceGrid } from '../render3d/timelineModel';
import { setFastForwardHandler } from '../render3d/fastForward';
import { CrateIcon, LockIcon, ParcelIcon, SpecialMark } from '../ui/ParcelIcon';
import { useFlyers } from '../ui/GoalFlyers';
import { Icon } from '../ui/kit';
import { unlockAudio, playSfx } from '../../shared/audio';
import { applyShiftWith, blastArea, boardToRows, emptyProgress, findMatches, isFixed, shiftPlan, type Move, type Pos, type Tile } from '../engine';
import { t } from '../../shared/i18n';
import { Player2D } from './Player2D';

/** The "no WebGL" notice is shown once per visit, never during the tutorial. */
let noticeShown = false;
const NOTICE_MS = 4500;

interface DragPreview {
  line: 'row' | 'col';
  index: number;
  /** The move a release right now would play; null while the finger has not gone far enough. */
  move: Move | null;
  /** Direction the finger pulls (the loop arrows follow it before the move is certain). */
  back: boolean;
  hot: Set<number>;
  blast: Set<string>;
}

const key = (p: Pos) => `${p.r},${p.c}`;

/** What releasing this drag would do: parcels that match, and what their special parcels would clear. Engine functions only. */
function previewMove(grid: PieceGrid, move: Move): Pick<DragPreview, 'hot' | 'blast'> {
  const shifted = applyShiftWith(grid, move, (p) => isFixed(p ? p.tile : null));
  const board = shifted.map((row) => row.map((p) => p?.tile ?? null));
  const hot = new Set<number>();
  const blast = new Set<string>();
  for (const at of findMatches(board)) {
    const piece = shifted[at.r]![at.c]!;
    hot.add(piece.id);
    if (piece.tile.kind === 'parcel' && piece.tile.special) for (const p of blastArea(piece.tile.special, at, board.length, board[0]!.length)) blast.add(key(p));
  }
  return { hot, blast };
}

/**
 * 2D board (no WebGL, or the player picked "2D 省電"): the same input rules, store path and turn timeline as the
 * 3D board, drawn with DOM elements. Player2D plays the engine's events; the store commits the turn afterwards.
 */
export function Board2D({ noWebGL }: { noWebGL: boolean }) {
  const game = useGame((s) => s.game);
  const session = useGame((s) => s.session);
  const pending = useGame((s) => s.pending);
  const phase = useGame((s) => s.phase);
  const selected = useGame((s) => s.selected);
  const tutorial = useGame((s) => !!s.tutorial);
  const allowCols = game?.allowColumnMoves ?? false;
  const rect = useLayout((s) => s.boardRect);
  const setAnchors = useLayout((s) => s.set);
  const gridRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const truckRef = useRef<HTMLDivElement>(null);
  const pieces = useRef(new Map<number, HTMLElement>());
  const ids = useRef(new IdSource());
  const [grid, setGrid] = useState<PieceGrid>([]);
  const live = useRef<PieceGrid>(grid);
  live.current = grid;
  const [drag, setDrag] = useState<DragPreview | null>(null);
  /** Px the dragged line has been pulled; read once by the turn that follows. */
  const pulled = useRef(0);
  const [notice, setNotice] = useState(false);

  const W = game?.width ?? 6;
  const H = game?.height ?? 6;
  const box = rect ?? { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
  // room for the belt around the board
  const cell = Math.max(24, Math.floor(Math.min((box.w - 40) / W, (box.h - 44) / H)));
  const left = Math.round(box.x + (box.w - cell * W) / 2);
  const top = Math.round(box.y + (box.h - cell * H) / 2);
  const size = useRef({ cell, W, H });
  size.current = { cell, W, H };

  useLayoutEffect(() => {
    setAnchors(
      Array.from({ length: H }, (_, r) => ({ y: top + (r + 0.5) * cell, left: left - 8, right: left + W * cell + 8, height: cell })),
      Array.from({ length: W }, (_, c) => ({ x: left + (c + 0.5) * cell, topY: top - 8, bottomY: top + H * cell + 8, width: cell })),
    );
  }, [setAnchors, W, H, cell, left, top]);

  // first painted frame with a board: the loading screen may go and gameplay counts as started
  useEffect(() => {
    const id = requestAnimationFrame(() => useLayout.setState({ boardReady: true }));
    return () => {
      cancelAnimationFrame(id);
      useLayout.setState({ boardReady: false });
    };
  }, []);

  // new session (start / restart / level change)
  useLayoutEffect(() => {
    const g = useGame.getState().game;
    if (g) setGrid(gridFromBoard(g.board, ids.current));
    setDrag(null);
    useFlyers.setState({ items: [] });
  }, [session]);

  // play a committed turn (layout effect: the slide starts in the frame the finger lets go)
  useLayoutEffect(() => {
    const fx = fxRef.current;
    const board = gridRef.current;
    if (!pending || !fx || !board) return;
    const finish = () => {
      if (boardToRows(pending.nextState.board).join() !== gridRows(live.current).join()) setGrid(gridFromBoard(pending.nextState.board, ids.current));
      useGame.getState().finishTurn(pending.id);
    };
    const { cell, W, H } = size.current;
    const reduced = useGame.getState().save.reducedMotion;
    const startOffset = pulled.current;
    pulled.current = 0;
    let player: Player2D | null = null;
    try {
      const { steps, grids } = buildTimeline(live.current, pending.events, ids.current);
      player = new Player2D({
        cell, width: W, height: H, reduced, startOffset, fx,
        piece: (id) => pieces.current.get(id),
        commit: (next) => flushSync(() => setGrid(next)),
      });
      const running = player;
      setFastForwardHandler(() => running.fastForward());
      const store = useGame.getState();
      void running.play(steps, grids, store.hud?.counters ?? emptyProgress(), {
        onShift: () => useGame.getState().onHudMoves(pending.id, pending.nextState.remainingMoves),
        onProgress: (p) => useGame.getState().onHudProgress(pending.id, p),
        onCombo: (n) => useGame.getState().onCombo(pending.id, n),
        onCleared: (color, n, x, y) => {
          if (reduced) return;
          const b = board.getBoundingClientRect();
          const s = useGame.getState();
          if (s.game?.objectives.some((o) => o.type === 'collectColor' && o.color === color)) useFlyers.getState().push({ color, n, x: b.left + x, y: b.top + y });
          loadTruck(truckRef.current, n);
        },
      }).then((done) => { if (done) finish(); }, (e: unknown) => {
        console.error('[presenter] 2D timeline failed; hard-syncing', e);
        finish();
      });
    } catch (e) {
      console.error('[presenter] 2D timeline failed; hard-syncing', e);
      finish();
    }
    return () => {
      player?.cancel();
      setFastForwardHandler(null);
    };
  }, [pending]);

  useEffect(() => {
    if (!noWebGL || tutorial || noticeShown) return;
    setNotice(true);
    const id = window.setTimeout(() => { noticeShown = true; setNotice(false); }, NOTICE_MS);
    return () => window.clearTimeout(id);
  }, [noWebGL, tutorial]);

  // ---------- pointer input (same thresholds and axis lock as BoardScene) ----------
  const board = !!game;
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    let d: { id: number; r: number; c: number; x: number; y: number; axis: 'row' | 'col' | null; want: string } | null = null;
    const colsAllowed = () => useGame.getState().game?.allowColumnMoves ?? false;
    const canInput = () => {
      const s = useGame.getState();
      return s.phase === 'idle' && s.game?.status === 'ready' && !s.inputBlocked();
    };
    const lineIds = (line: 'row' | 'col', index: number) => {
      const g = live.current;
      const refs = line === 'row' ? g[index] ?? [] : g.map((row) => row[index] ?? null);
      return refs.flatMap((p) => (p && !isFixed(p.tile) ? [p.id] : []));
    };
    /** Pull the line with the finger; the ghost shows the parcel that is coming in from the other side. */
    const pull = (line: 'row' | 'col', index: number, px: number) => {
      pulled.current = px;
      for (const id of lineIds(line, index)) {
        const piece = pieces.current.get(id);
        if (piece) piece.style.translate = line === 'row' ? `${px}px 0` : `0 ${px}px`;
      }
      el.style.setProperty('--pull', `${px}px`);
    };
    const rest = () => {
      if (d?.axis) pull(d.axis, d.axis === 'row' ? d.r : d.c, 0);
      pulled.current = 0;
    };
    const release = () => {
      rest();
      d = null;
      setDrag(null);
    };
    const moveOf = (from: NonNullable<typeof d>, e: PointerEvent): Move | null => {
      const dir = decideSwipe(e.clientX - from.x, e.clientY - from.y, colsAllowed());
      if (!dir) return null;
      const move: Move = dir === 'left' || dir === 'right' ? { line: 'row', index: from.r, direction: dir } : { line: 'col', index: from.c, direction: dir };
      // a swipe only counts along the axis the drag locked onto
      return !from.axis || from.axis === move.line ? move : null;
    };

    const down = (e: PointerEvent) => {
      unlockAudio();
      if (d || !canInput() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const { W, H } = size.current;
      const b = el.getBoundingClientRect();
      const c = Math.floor((e.clientX - b.left) / (b.width / W));
      const r = Math.floor((e.clientY - b.top) / (b.height / H));
      if (r < 0 || r >= H || c < 0 || c >= W) return;
      d = { id: e.pointerId, r, c, x: e.clientX, y: e.clientY, axis: null, want: '' };
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      useGame.getState().select(r, c);
      playSfx('tap');
    };
    const move = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      if (!canInput()) return release();
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.axis && Math.hypot(dx, dy) > 8) d.axis = Math.abs(dx) > Math.abs(dy) || !colsAllowed() ? 'row' : 'col';
      if (!d.axis) return;
      const index = d.axis === 'row' ? d.r : d.c;
      const along = d.axis === 'row' ? dx : dy;
      const { cell } = size.current;
      pull(d.axis, index, previewOffset(along / cell) * cell);
      const want = moveOf(d, e);
      const stamp = `${want?.direction ?? ''}/${along < 0}`;
      if (stamp === d.want) return;
      d.want = stamp;
      const seen = want ? previewMove(live.current, want) : { hot: new Set<number>(), blast: new Set<string>() };
      if (seen.hot.size) playSfx('tap');
      setDrag({ line: d.axis, index, move: want, back: along < 0, ...seen });
    };
    const up = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const want = canInput() ? moveOf(d, e) : null;
      const offset = pulled.current;
      const lifted = d;
      // the turn starts from where the finger left the line
      release();
      if (want) {
        pulled.current = lifted.axis ? offset : 0;
        if (!useGame.getState().submitMove(want)) pulled.current = 0;
      }
    };
    const cancel = (e: PointerEvent) => {
      if (d && e.pointerId === d.id) release();
    };
    const blur = () => { if (d) release(); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('lostpointercapture', cancel);
    window.addEventListener('blur', blur);
    window.addEventListener('resize', blur);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('lostpointercapture', cancel);
      window.removeEventListener('blur', blur);
      window.removeEventListener('resize', blur);
      rest();
    };
  }, [board, session]);

  if (!game) return null;
  const idle = phase === 'idle';
  const tileView = (tile: Tile) => {
    if (tile.kind === 'void') return null;
    if (tile.kind === 'crate') return <><CrateIcon size={Math.round(cell * 0.88)} />{tile.hp >= 2 && <b className="t2d-hp">{tile.hp}</b>}</>;
    return <>
      <ParcelIcon color={tile.color} size={Math.round(cell * 0.88)} plain={!!tile.special} />
      {tile.special && <SpecialMark special={tile.special} color={tile.color} size={Math.round(cell * 0.76)} />}
      {tile.lock && <span className="t2d-lock"><LockIcon size={Math.round(cell * 0.4)} /></span>}
    </>;
  };
  // the parcel that wraps around, drawn again just outside the edge it will come in from
  let ghost: { tile: Tile; at: Pos } | null = null;
  if (drag) {
    const wrap = shiftPlan(grid, { line: drag.line, index: drag.index, direction: drag.line === 'row' ? (drag.back ? 'left' : 'right') : drag.back ? 'up' : 'down' } as Move, (p) => isFixed(p ? p.tile : null)).find((s) => s.wrap);
    const tile = wrap && grid[wrap.from.r]?.[wrap.from.c]?.tile;
    const step = drag.back ? 1 : -1;
    if (wrap && tile) ghost = { tile, at: drag.line === 'row' ? { r: wrap.to.r, c: wrap.to.c + step } : { r: wrap.to.r + step, c: wrap.to.c } };
  }
  const place = (p: Pos) => `translate(${p.c * cell}px, ${p.r * cell}px)`;
  const frame = drag ?? null;
  const flat = grid.flatMap((row, r) => row.flatMap((p, c) => (p && p.tile.kind !== 'void' ? [{ ...p, at: { r, c } }] : []))).sort((a, b) => a.id - b.id);
  return (
    <div className="board2d-wrap" data-testid="board-canvas" data-renderer="2d">
      {/* the outer belt and the truck the parcels leave with (the "belt" tip explains it) */}
      <div className="board2d-belt" data-busy={phase === 'resolving' || undefined} style={{ left: left - 16, top: top - 16, width: cell * W + 32, height: cell * H + 32 }} aria-hidden />
      <div ref={truckRef} className="board2d-truck" style={{ left: left + cell * W - 30, top: top + cell * H - 6 }} aria-hidden><Icon name="truck" size={30} /><b /></div>
      <div ref={gridRef} className={`board2d ${phase === 'resolving' ? 'busy' : ''}`} style={{ left, top, width: cell * W, height: cell * H, '--cell': `${cell}px` } as React.CSSProperties}>
        {game.board.map((row, r) => row.map((tile, c) => (
          <span key={`${r}-${c}`} className={`cell2d ${tile.kind === 'void' ? 'hole' : ''}`} data-blast={drag?.blast.has(`${r},${c}`) || undefined} style={{ transform: place({ r, c }) }} />
        )))}
        {idle && !frame && <span className="line2d" style={{ transform: place({ r: selected.r, c: 0 }), width: cell * W, height: cell }} />}
        {idle && !frame && allowCols && <span className="line2d col" style={{ transform: place({ r: 0, c: selected.c }), width: cell, height: cell * H }} />}
        {frame && <span className="line2d on" style={frame.line === 'row' ? { transform: place({ r: frame.index, c: 0 }), width: cell * W, height: cell } : { transform: place({ r: 0, c: frame.index }), width: cell, height: cell * H }} />}
        {flat.map((p) => (
          <span key={p.id} ref={(el) => { if (el) pieces.current.set(p.id, el); else pieces.current.delete(p.id); }}
            className={`t2d ${p.tile.kind} ${p.tile.kind === 'parcel' && p.tile.ice ? 'ice' : ''} ${drag?.hot.has(p.id) ? 'hot' : ''}`} style={{ transform: place(p.at) }}>
            {tileView(p.tile)}
          </span>
        ))}
        {ghost && <span className="t2d ghost" style={{ transform: place(ghost.at), translate: drag!.line === 'row' ? 'var(--pull) 0' : '0 var(--pull)' }}>{tileView(ghost.tile)}</span>}
        <div ref={fxRef} className="fx2d" />
      </div>
      {/* the line is a loop: arrows at both ends point the way it will turn */}
      {frame && <LoopArrows line={frame.line} back={frame.back} index={frame.index} cell={cell} left={left} top={top} W={W} H={H} />}
      {frame?.move && frame.hot.size === 0 && <p className="board2d-toast quiet" style={{ left: left + (cell * W) / 2, top: top - 14 }}>{t('這步還湊不成 3 個')}</p>}
      {notice && <p className="board2d-toast" role="status" style={{ left: left + (cell * W) / 2, top: top - 14 }}>{t('此裝置無法啟用 WebGL，已切換為 2D 省電版。')}</p>}
    </div>
  );
}

function LoopArrows({ line, back, index, cell, left, top, W, H }: { line: 'row' | 'col'; back: boolean; index: number; cell: number; left: number; top: number; W: number; H: number }) {
  const glyph = line === 'row' ? (back ? '‹' : '›') : back ? '︿' : '﹀';
  const ends = line === 'row'
    ? [{ left: left - 10, top: top + (index + 0.5) * cell }, { left: left + W * cell + 10, top: top + (index + 0.5) * cell }]
    : [{ left: left + (index + 0.5) * cell, top: top - 10 }, { left: left + (index + 0.5) * cell, top: top + H * cell + 10 }];
  return <>{ends.map((at, i) => <span key={i} className="loop2d" style={at} aria-hidden>{glyph}</span>)}</>;
}

/** The truck takes a batch: a hop and a "+n" on its side. */
function loadTruck(el: HTMLElement | null, n: number): void {
  if (!el) return;
  el.querySelector('b')!.textContent = `+${n}`;
  el.animate([{ transform: 'none' }, { transform: 'translateY(-5px) rotate(-3deg)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  el.querySelector('b')!.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 1, offset: 0.6 }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 700, fill: 'both' });
}
