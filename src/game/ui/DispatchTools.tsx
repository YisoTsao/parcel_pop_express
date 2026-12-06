import { useState } from 'react';
import { useGame } from '../state/gameStore';
import { applyMove, remainingNeed, stateMoves } from '../engine';
import { ToolButton } from './kit';

/** Tool bar (ART_002 bottom): 復原 / 提示 / 貓咪代送 / 重試. Rules stay in the engine. */
export function DispatchTools() {
  const game = useGame(s => s.game);
  const previous = useGame(s => s.previous);
  const busy = useGame(s => s.phase !== 'idle');
  const [advice, setAdvice] = useState('');
  function assist(dispatch: boolean) {
    if (!game || busy) return;
    const current = game;
    const moves = stateMoves(current);
    const ranked = moves.map(move => {
      const next = applyMove(current, move).nextState;
      return {move, score: remainingNeed(next) - next.comboCount * .01};
    }).sort((a,b) => a.score - b.score);
    const move = ranked[0]?.move;
    if (!move) return;
    const store = useGame.getState();
    if (dispatch) { store.submitMove(move); setAdvice(''); return; }
    store.select(move.line === 'row' ? move.index : store.selected.r, move.line === 'col' ? move.index : store.selected.c);
    const arrow = {left:'←',right:'→',up:'↑',down:'↓'}[move.direction];
    setAdvice(`第 ${move.index + 1} ${move.line === 'row' ? '排' : '欄'} ${arrow}`);
  }
  return <footer className="tool-bar">
    <ToolButton icon="undo" disabled={!previous || busy} onClick={useGame.getState().undo}>復原</ToolButton>
    <ToolButton icon="sparkle" active={!!advice} disabled={busy} onClick={() => assist(false)} aria-label={advice ? `提示：${advice}` : '提示'}>{advice || '提示'}</ToolButton>
    <ToolButton icon="paw" accent title="貓咪代為移動一步，消耗正常步數" disabled={busy} onClick={() => assist(true)}>貓咪代送</ToolButton>
    <ToolButton icon="retry" data-testid="restart" onClick={useGame.getState().restart}>重試</ToolButton>
  </footer>;
}
