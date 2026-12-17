import { useEffect, useState } from 'react';
import { useGame } from '../state/gameStore';
import { applyMove, remainingNeed, stateMoves } from '../engine';
import { ToolButton } from './kit';
import { useT } from '../../shared/i18n';

/**
 * Tool bar (ART_002 bottom): 提示 / 重試 (D101: undo and auto-move removed). Rules stay in the engine.
 * §5.3: hints are limited — one free per attempt, then one every 30 s; the button shows which.
 * §4.1: both tools are locked while the tutorial runs.
 */
export function DispatchTools() {
  const game = useGame(s => s.game);
  const busy = useGame(s => s.phase !== 'idle');
  const tutorial = useGame(s => !!s.tutorial);
  const blocked = useGame(s => s.tipQueue.length > 0);
  const hint = useGame(s => s.hint);
  const [advice, setAdvice] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const t = useT();
  const freeLeft = Math.max(0, hint.free - hint.used);
  const wait = freeLeft > 0 ? 0 : Math.max(0, Math.ceil((hint.readyAt - now) / 1000));
  // tick the countdown only while cooling down
  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [wait > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  function showHint() {
    if (!game || busy) return;
    const store = useGame.getState();
    if (!store.takeHint()) return;
    setNow(Date.now());
    const current = game;
    const ranked = stateMoves(current).map(move => {
      const next = applyMove(current, move).nextState;
      return {move, score: remainingNeed(next) - next.comboCount * .01};
    }).sort((a,b) => a.score - b.score);
    const move = ranked[0]?.move;
    if (!move) return;
    store.select(move.line === 'row' ? move.index : store.selected.r, move.line === 'col' ? move.index : store.selected.c);
    const arrow = {left:'←',right:'→',up:'↑',down:'↓'}[move.direction];
    setAdvice(t(move.line === 'row' ? '第 {n} 排 {arrow}' : '第 {n} 欄 {arrow}', { n: move.index + 1, arrow }));
  }

  const locked = tutorial || blocked;
  const cooling = !advice && wait > 0;
  const label = advice || (cooling ? `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` : t('提示'));
  const status = locked ? t('教學中無法使用') : cooling ? t('提示冷卻中，{n} 秒後可再用', { n: wait }) : freeLeft > 0 ? t('免費提示 {n} 次', { n: freeLeft }) : t('提示');
  return <footer className="tool-bar">
    <ToolButton icon="sparkle" active={!!advice} disabled={busy || locked || cooling} data-testid="hint" data-cooling={cooling || undefined}
      onClick={showHint} aria-label={advice ? t('提示：{advice}', { advice }) : status} title={status}>
      {label}
      {!advice && !locked && freeLeft > 0 && <span className="hint-free" aria-hidden>{t('免費')}</span>}
    </ToolButton>
    <ToolButton icon="retry" data-testid="restart" disabled={locked} onClick={useGame.getState().restart}>{t('重試')}</ToolButton>
  </footer>;
}
