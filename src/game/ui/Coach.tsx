import type { CSSProperties } from 'react';
import { useGame } from '../state/gameStore';
import { useLayout } from '../render3d/layoutStore';
import { goalName, CrateIcon, IceIcon, LockIcon, ParcelIcon } from './ParcelIcon';
import { GameModal, Icon } from './kit';
import { t, useT } from '../../shared/i18n';
import { tipById, unlockedTips, type TipId } from '../tips';
import { continueLevelId } from '../data/levels';
import type { Color } from '../engine';

/**
 * Coaching overlays (CRAZYGAMES_FIX_SPEC §4): the level-1 drag tutorial, the one-time mechanic cards
 * and the How-to-Play guide. They only read the store and layout anchors; moves still go through
 * submitMove, which accepts nothing but the taught move while the tutorial runs.
 */

const ARROW = { left: '←', right: '→', up: '↑', down: '↓' } as const;

/** Steps 1–2: a dashed frame on the line to drag and a hand that drags it. Pointer-transparent. */
export function TutorialOverlay() {
  const tutorial = useGame((s) => s.tutorial);
  const busy = useGame((s) => s.phase !== 'idle');
  const rows = useLayout((s) => s.rows);
  const cols = useLayout((s) => s.cols);
  useT();
  if (!tutorial || tutorial.step === 3 || busy || !rows || !cols) return null;
  const move = tutorial.moves[tutorial.step - 1]!;
  const isRow = move.line === 'row';
  let frame: CSSProperties;
  let from: { x: number; y: number };
  let to: { x: number; y: number };
  if (isRow) {
    const a = rows[move.index]!;
    frame = { left: a.left - 6, top: a.y - a.height / 2 - 4, width: a.right - a.left + 12, height: a.height + 8 };
    const mid = (a.left + a.right) / 2;
    const reach = (a.right - a.left) * 0.28;
    const sign = move.direction === 'left' ? -1 : 1;
    from = { x: mid - sign * reach, y: a.y };
    to = { x: mid + sign * reach, y: a.y };
  } else {
    const a = cols[move.index]!;
    frame = { left: a.x - a.width / 2 - 4, top: a.topY - 6, width: a.width + 8, height: a.bottomY - a.topY + 12 };
    const mid = (a.topY + a.bottomY) / 2;
    const reach = (a.bottomY - a.topY) * 0.28;
    const sign = move.direction === 'up' ? -1 : 1;
    from = { x: a.x, y: mid - sign * reach };
    to = { x: a.x, y: mid + sign * reach };
  }
  const text = isRow
    ? t('按住這一排，往 {arrow} 拖動整排！', { arrow: ARROW[move.direction] })
    : t('這次按住這一欄，往 {arrow} 拖動整欄！', { arrow: ARROW[move.direction] });
  const below = isRow ? (frame.top as number) + (frame.height as number) + 12 : (frame.top as number) + (frame.height as number) + 12;
  const bubble: CSSProperties = { left: (frame.left as number) + (frame.width as number) / 2, top: below };
  return (
    <div className="coach" data-testid="tutorial" data-step={tutorial.step} aria-live="polite">
      <span className="coach-frame" style={frame} />
      <span className="coach-hand" aria-hidden style={{ '--fx': `${from.x}px`, '--fy': `${from.y}px`, '--tx': `${to.x}px`, '--ty': `${to.y}px` } as CSSProperties}>
        <svg viewBox="0 0 48 48" width="48" height="48">
          <path d="M18 44c-4-5-9-11-11-15-1.5-3 1.5-5.5 4-3.5l4 3.5V9.5a3 3 0 0 1 6 0V22h1v-4a3 3 0 0 1 6 0v4h1v-2.5a3 3 0 0 1 6 0V23h.5a2.8 2.8 0 0 1 5.5.8V32c0 5-2 9-4 12Z" fill="#FFF8EC" stroke="#513F33" strokeWidth="2.6" strokeLinejoin="round" />
        </svg>
      </span>
      <p key={tutorial.nudge} className={`coach-bubble ${tutorial.nudge ? 'nudge' : ''}`} style={bubble}>
        <b>{t('教學 {n}/2', { n: tutorial.step })}</b>
        {tutorial.nudge ? t('差一點！請拖動發亮的那一{line}，不會扣步數。', { line: t(isRow ? '排' : '欄') }) : text}
        <small>{t('也可以用方向鍵')}</small>
      </p>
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

const Mini = ({ color, glyph }: { color: Color; glyph?: string }) => (
  <span className="tip-mini">
    <ParcelIcon color={color} size={34} />
    {glyph && <i>{glyph}</i>}
  </span>
);

/** Small picture for each mechanic, built from the game's own icons. */
export function TipArt({ id }: { id: TipId }) {
  switch (id) {
    case 'belt':
      return <span className="tip-art"><Mini color="G" /><span className="tip-badge">×6</span><span className="tip-arrow">→</span><Icon name="truck" size={34} /></span>;
    case 'rocket':
      return <span className="tip-art"><Mini color="R" /><Mini color="R" /><Mini color="R" /><Mini color="R" /><span className="tip-arrow">→</span><Mini color="R" glyph="⟷" /></span>;
    case 'bomb':
      return <span className="tip-art"><Mini color="B" /><Mini color="B" /><Mini color="B" /><Mini color="B" /><Mini color="B" /><span className="tip-arrow">→</span><Mini color="B" glyph="✹" /></span>;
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
