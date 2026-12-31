import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useGame } from '../state/gameStore';
import { useLayout, type ColAnchor, type RowAnchor } from '../render3d/layoutStore';
import { goalName, CrateIcon, IceIcon, LockIcon, ParcelIcon, SpecialMark } from './ParcelIcon';
import { GameModal, Icon } from './kit';
import { placeBubble, type Box } from './coachPlacement';
import { t, useT } from '../../shared/i18n';
import { tipById, unlockedTips, type TipId } from '../tips';
import { continueLevelId } from '../data/levels';
import type { Color, Move, Special } from '../engine';

/**
 * Coaching overlays (CRAZYGAMES_FIX_SPEC §4): the level-1 drag tutorial, the one-time mechanic cards
 * and the How-to-Play guide. They only read the store and layout anchors; moves still go through
 * submitMove, which accepts nothing but the taught move while the tutorial runs.
 */

const ARROW = { left: '←', right: '→', up: '↑', down: '↓' } as const;

/** DOM the bubble must leave readable and tappable. */
const HUD_PARTS = '.play-top-left, .play-top-right > *, .order-ticket, .move-stamp, .tool-bar, .station-note';

/** The instruction bubble, measured and placed clear of the HUD (coachPlacement.ts) at any screen size. */
function CoachBubble({ nudge, frame, board, children }: { nudge: number; frame: Box; board: Box; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [layout, relayout] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    // the webfont and late HUD layout change sizes after the first paint
    void document.fonts?.ready.then(relayout);
    window.addEventListener('resize', relayout);
    // its own size also changes with the language
    const own = new ResizeObserver(relayout);
    if (ref.current) own.observe(ref.current);
    return () => {
      own.disconnect();
      window.removeEventListener('resize', relayout);
    };
  }, [nudge]);
  const key = [frame.x, frame.y, frame.w, frame.h, board.x, board.y, board.w, board.h].map(Math.round).join();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const hud = [...document.querySelectorAll<HTMLElement>(HUD_PARTS)].flatMap((part) => {
      const r = part.getBoundingClientRect();
      return r.width && r.height ? [{ x: r.left - 4, y: r.top - 4, w: r.width + 8, h: r.height + 8 }] : [];
    });
    setAt(placeBubble({ w: el.offsetWidth, h: el.offsetHeight }, frame, board, hud, { w: window.innerWidth, h: window.innerHeight }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nudge, layout]);
  return (
    <div ref={ref} key={nudge} className={`coach-bubble ${nudge ? 'nudge' : ''}`} data-testid="coach-bubble" style={at ? { left: at.x, top: at.y } : { visibility: 'hidden' }}>
      {children}
    </div>
  );
}

/** Dashed frame around a move's line and the hand that drags it, from the board's layout anchors. */
function linePointer(move: Move, rows: RowAnchor[], cols: ColAnchor[]) {
  if (move.line === 'row') {
    const a = rows[move.index]!;
    const mid = (a.left + a.right) / 2;
    const reach = (a.right - a.left) * 0.28 * (move.direction === 'left' ? -1 : 1);
    return { frame: { x: a.left - 6, y: a.y - a.height / 2 - 4, w: a.right - a.left + 12, h: a.height + 8 }, from: { x: mid - reach, y: a.y }, to: { x: mid + reach, y: a.y } };
  }
  const a = cols[move.index]!;
  const mid = (a.topY + a.bottomY) / 2;
  const reach = (a.bottomY - a.topY) * 0.28 * (move.direction === 'up' ? -1 : 1);
  return { frame: { x: a.x - a.width / 2 - 4, y: a.topY - 6, w: a.width + 8, h: a.bottomY - a.topY + 12 }, from: { x: a.x, y: mid - reach }, to: { x: a.x, y: mid + reach } };
}

function LinePointer({ at: { frame, from, to } }: { at: ReturnType<typeof linePointer> }) {
  return <>
    <span className="coach-frame" style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }} />
    <span className="coach-hand" aria-hidden style={{ '--fx': `${from.x}px`, '--fy': `${from.y}px`, '--tx': `${to.x}px`, '--ty': `${to.y}px` } as CSSProperties}>
      <svg viewBox="0 0 48 48" width="48" height="48">
        <path d="M18 44c-4-5-9-11-11-15-1.5-3 1.5-5.5 4-3.5l4 3.5V9.5a3 3 0 0 1 6 0V22h1v-4a3 3 0 0 1 6 0v4h1v-2.5a3 3 0 0 1 6 0V23h.5a2.8 2.8 0 0 1 5.5.8V32c0 5-2 9-4 12Z" fill="#FFF8EC" stroke="#513F33" strokeWidth="2.6" strokeLinejoin="round" />
      </svg>
    </span>
  </>;
}

/** The board as one box, from the same anchors. */
const boardBox = (rows: RowAnchor[], cols: ColAnchor[]): Box =>
  ({ x: rows[0]!.left, y: cols[0]!.topY, w: rows[0]!.right - rows[0]!.left, h: cols[0]!.bottomY - cols[0]!.topY });

/** A suggested move (hint button, or the guide after losing level 1), framed on the board until the next move. */
export function HintOverlay() {
  const advice = useGame((s) => s.advice);
  const ready = useGame((s) => s.phase === 'idle' && !s.tutorial && s.tipQueue.length === 0);
  const rows = useLayout((s) => s.rows);
  const cols = useLayout((s) => s.cols);
  useT();
  if (!advice || !ready || !rows || !cols || !(advice.move.line === 'row' ? rows : cols)[advice.move.index]) return null;
  const at = linePointer(advice.move, rows, cols);
  return (
    <div className="coach" data-testid="hint-move" data-guide={advice.guide || undefined}>
      <LinePointer at={at} />
      {advice.guide && <CoachBubble nudge={0} frame={at.frame} board={boardBox(rows, cols)}><span>{t('試試這一步：會消掉訂單要的顏色！')}</span></CoachBubble>}
    </div>
  );
}

/** Steps 1–2 of the level-1 tutorial. Pointer-transparent apart from the skip button. */
export function TutorialOverlay() {
  const tutorial = useGame((s) => s.tutorial);
  const busy = useGame((s) => s.phase !== 'idle');
  const rows = useLayout((s) => s.rows);
  const cols = useLayout((s) => s.cols);
  useT();
  if (!tutorial || tutorial.step === 3 || busy || !rows || !cols) return null;
  const move = tutorial.moves[tutorial.step - 1]!;
  const isRow = move.line === 'row';
  const at = linePointer(move, rows, cols);
  const text = isRow
    ? t('按住這一排，往 {arrow} 拖動整排！', { arrow: ARROW[move.direction] })
    : t('這次按住這一欄，往 {arrow} 拖動整欄！', { arrow: ARROW[move.direction] });
  return (
    <div className="coach" data-testid="tutorial" data-step={tutorial.step} aria-live="polite">
      <LinePointer at={at} />
      <CoachBubble nudge={tutorial.nudge} frame={at.frame} board={boardBox(rows, cols)}>
        <b>{t('教學 {n}/2', { n: tutorial.step })}</b>
        <span>{tutorial.nudge ? t('差一點！請拖動發亮的那一{line}，不會扣步數。', { line: t(isRow ? '排' : '欄') }) : text}</span>
        <small className="coach-keys">{t('也可以用方向鍵')}</small>
        <button type="button" className="coach-skip" data-testid="tutorial-skip" onClick={() => useGame.getState().finishTutorial()}>{t('跳過教學')}</button>
      </CoachBubble>
    </div>
  );
}

/** Step 3: one line about the goal, then free play. */
export function TutorialGoalCard() {
  const tutorial = useGame((s) => s.tutorial);
  const game = useGame((s) => s.game);
  const busy = useGame((s) => s.phase !== 'idle');
  useT();
  if (!tutorial || tutorial.step !== 3 || busy || !game) return null;
  const goal = game.objectives[0];
  const color = goal?.type === 'collectColor' ? goal.color : undefined;
  const line = goal
    ? t('在 {moves} 步內收集 {n} 個這種貨箱！', { moves: game.moveLimit, n: goal.count })
    : t('完成訂單上的目標！');
  return (
    <div className="coach-layer">
      <GameModal title={t('上手了！')} tone="forest" labelledBy="coach-goal-title" className="coach-card" testId="tutorial-goal">
        {color && <span className="coach-goal-icon" title={goalName(goal!.type, color)}><ParcelIcon color={color} size={56} /></span>}
        <p className="coach-card-line">{line}</p>
        <p className="coach-card-sub">{t('還剩 {n} 步，接下來自由發揮。', { n: game.remainingMoves })}</p>
        <div className="result-actions">
          <button className="kit-modal-btn primary result-next" data-testid="tutorial-go" autoFocus onClick={() => useGame.getState().finishTutorial()}>
            {t('開始配送')}
            <Icon name="play" size={20} />
          </button>
        </div>
      </GameModal>
    </div>
  );
}

const Mini = ({ color, special }: { color: Color; special?: Special }) => (
  <span className="tip-mini">
    <ParcelIcon color={color} size={34} plain={!!special} />
    {special && <i><SpecialMark special={special} color={color} size={26} /></i>}
  </span>
);

/** Small picture for each mechanic, built from the game's own icons. */
export function TipArt({ id }: { id: TipId }) {
  switch (id) {
    case 'belt':
      return <span className="tip-art"><Mini color="G" /><span className="tip-badge">×6</span><span className="tip-arrow">→</span><Icon name="truck" size={34} /></span>;
    case 'rocket':
      return <span className="tip-art"><Mini color="R" /><Mini color="R" /><Mini color="R" /><Mini color="R" /><span className="tip-arrow">→</span><Mini color="R" special="rocketRow" /></span>;
    case 'bomb':
      return <span className="tip-art"><Mini color="B" /><Mini color="B" /><Mini color="B" /><Mini color="B" /><Mini color="B" /><span className="tip-arrow">→</span><Mini color="B" special="bomb" /></span>;
    case 'twoGoals':
      return <span className="tip-art"><Mini color="Y" /><b className="tip-plus">+</b><Mini color="G" /></span>;
    case 'crate':
      return <span className="tip-art"><Mini color="G" /><Mini color="G" /><Mini color="G" /><CrateIcon size={36} /></span>;
    case 'conveyor':
      return <span className="tip-art tip-belt"><Mini color="R" /><Mini color="B" /><Mini color="Y" /><span className="tip-arrow">⇢</span></span>;
    case 'ice':
      return <span className="tip-art"><IceIcon size={36} /><span className="tip-arrow">→</span><Mini color="B" /></span>;
    case 'lock':
      return <span className="tip-art"><span className="tip-mini"><ParcelIcon color="P" size={34} /><span className="tip-lock"><LockIcon size={18} /></span></span><span className="tip-arrow">→</span><Mini color="P" /></span>;
    case 'hole':
      return <span className="tip-art"><Mini color="R" /><span className="tip-hole" /><Mini color="G" /></span>;
    case 'bigBoard':
      return <span className="tip-art"><span className="tip-grid">8×8</span></span>;
  }
}

/** §4.2: the first mechanic card in the queue; the level waits until it is dismissed. */
export function TipCard() {
  const id = useGame((s) => s.tipQueue[0]);
  useT();
  if (!id) return null;
  const tip = tipById(id);
  return (
    <div className="coach-layer">
      <GameModal title={t('新機制')} tone="red" labelledBy="tip-title" className="coach-card tip-card" testId={`tip-${id}`}>
        <TipArt id={id} />
        <p className="coach-card-line">{t(tip.title)}</p>
        <p className="coach-card-sub">{t(tip.body)}</p>
        <div className="result-actions">
          <button className="kit-modal-btn primary result-next" data-testid="tip-ok" autoFocus onClick={() => useGame.getState().dismissTip()}>
            {t('知道了')}
          </button>
        </div>
      </GameModal>
    </div>
  );
}

/** How to Play (settings): the drag basics plus every mechanic the player has reached. */
export function GuideModal({ close }: { close(): void }) {
  const seen = useGame((s) => s.save.seenTips);
  const reach = useGame((s) => continueLevelId(s.save.completedLevelIds));
  const screen = useGame((s) => s.screen);
  useT();
  const tips = unlockedTips(reach, seen);
  return (
    <div className="coach-layer" onClick={(e) => (e.target as HTMLElement).classList.contains('kit-backdrop') && close()} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <GameModal title={t('遊戲說明')} tone="forest" labelledBy="guide-title" className="coach-card guide" testId="guide">
        <ul className="guide-list">
          <li>
            <span className="tip-art"><Mini color="G" /><span className="tip-arrow">⇆</span><Mini color="G" /><span className="tip-arrow">⇅</span></span>
            <span><b>{t('滑動整排、整欄')}</b><small>{t('按住任一貨箱拖動，整排（或整欄）會一起循環滑動。湊出 3 個以上同色就會出貨。')}</small></span>
          </li>
          {tips.map((tip) => (
            <li key={tip.id} data-tip={tip.id}>
              <TipArt id={tip.id} />
              <span><b>{t(tip.title)}</b><small>{t(tip.body)}</small></span>
            </li>
          ))}
        </ul>
        <div className="result-actions">
          <button className="kit-modal-btn secondary" data-testid="replay-tutorial" disabled={screen === 'playing'} title={screen === 'playing' ? t('請先離開關卡') : undefined}
            onClick={() => { close(); useGame.getState().replayTutorial(); }}>
            <Icon name="retry" size={18} />{t('重看教學')}
          </button>
          <button className="kit-modal-btn primary" autoFocus onClick={close}>{t('完成')}</button>
        </div>
      </GameModal>
    </div>
  );
}
