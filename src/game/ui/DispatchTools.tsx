import { useState } from 'react';
import { useGame } from '../state/gameStore';
import { applyMove, remainingNeed, stateMoves } from '../engine';
import { ToolButton } from './kit';
import { useT } from '../../shared/i18n';

/** Tool bar (ART_002 bottom): 提示 / 重試 (D101: undo and auto-move removed). Rules stay in the engine. */
export function DispatchTools() {
  const game = useGame(s => s.game);
  const busy = useGame(s => s.phase !== 'idle');
  const [advice, setAdvice] = useState('');
  const t = useT();
  function hint() {
    if (!game || busy) return;
    const current = game;
    const ranked = stateMoves(current).map(move => {
      const next = applyMove(current, move).nextState;
      return {move, score: remainingNeed(next) - next.comboCount * .01};
    }).sort((a,b) => a.score - b.score);
    const move = ranked[0]?.move;
    if (!move) return;
    const store = useGame.getState();
    store.select(move.line === 'row' ? move.index : store.selected.r, move.line === 'col' ? move.index : store.selected.c);
    const arrow = {left:'←',right:'→',up:'↑',down:'↓'}[move.direction];
    setAdvice(t(move.line === 'row' ? '第 {n} 排 {arrow}' : '第 {n} 欄 {arrow}', { n: move.index + 1, arrow }));
  }
  return <footer className="tool-bar">
    <ToolButton icon="sparkle" active={!!advice} disabled={busy} onClick={hint} aria-label={advice ? t('提示：{advice}', { advice }) : t('提示')}>{advice || t('提示')}</ToolButton>
    <ToolButton icon="retry" data-testid="restart" onClick={useGame.getState().restart}>{t('重試')}</ToolButton>
  </footer>;
}
