/**
 * Level-1 drag tutorial (CRAZYGAMES_FIX_SPEC §4.1). The two taught moves are found on the real level
 * with the real engine, so the tutorial keeps working if level 1 is re-tuned: step 1 is a row move that
 * clears something, step 2 a column move (on the board after step 1) that does too. Neither may finish
 * the level, and short cascades are preferred so the whole tutorial stays well under 15 seconds.
 */
import { applyMove, createGameState, stateMoves, type GameState, type LevelDefinition, type Move } from './engine';

function bestOf(state: GameState, line: Move['line']): { move: Move; next: GameState } | null {
  const target = state.objectives[0];
  let best: { move: Move; next: GameState; score: number } | null = null;
  for (const move of stateMoves(state).filter((m) => m.line === line)) {
    const { nextState: next } = applyMove(state, move);
    if (next.comboCount === 0 || next.status !== 'ready') continue;
    const gained = target?.type === 'collectColor' ? next.progress.collected[target.color] - state.progress.collected[target.color] : 0;
    // something of the goal colour, in a short, readable cascade
    const score = (gained > 0 ? 100 : 0) - next.comboCount * 10 + Math.min(gained, 9);
    if (!best || score > best.score) best = { move, next, score };
  }
  return best && { move: best.move, next: best.next };
}

/** [row move, column move] to teach on this level, or null if the level cannot host the tutorial. */
export function tutorialMoves(level: LevelDefinition): [Move, Move] | null {
  if (!level.allowColumnMoves) return null;
  const first = bestOf(createGameState(level), 'row');
  const second = first && bestOf(first.next, 'col');
  return first && second ? [first.move, second.move] : null;
}

export const sameMove = (a: Move, b: Move) => a.line === b.line && a.index === b.index && a.direction === b.direction;
