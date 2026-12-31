import { applyMove, remainingNeed, stateMoves, type GameState, type Move } from './engine';

/** The move a hint points at: the one that leaves the least of the order to do (ties: the longer chain). */
export function bestMove(state: GameState): Move | null {
  let best: { move: Move; score: number } | null = null;
  for (const move of stateMoves(state)) {
    const next = applyMove(state, move).nextState;
    const score = remainingNeed(next) - next.comboCount * 0.01;
    if (!best || score < best.score) best = { move, score };
  }
  return best && best.move;
}

/** §5.3: one free hint per attempt, then one every 30 s. */
export const HINT_COOLDOWN_MS = 30_000;
/** After losing a level, its next attempts wait less: a stuck player should not have to sit through a timer. */
export const HINT_COOLDOWN_AFTER_LOSS_MS = 10_000;
/** Level 1 is where the game is learned: two free hints and almost no wait. Normal limits start at level 2. */
export const FIRST_LEVEL_HINTS = { free: 2, cooldown: 5_000 };

/** Hint allowance of a new attempt; `losses` = losses in a row on this level (§5.5: two or more add a free hint). */
export function hintRules(levelId: number, losses: number): { free: number; cooldown: number } {
  const base = levelId === 1 ? FIRST_LEVEL_HINTS : { free: 1, cooldown: losses > 0 ? HINT_COOLDOWN_AFTER_LOSS_MS : HINT_COOLDOWN_MS };
  return { free: base.free + (losses >= 2 ? 1 : 0), cooldown: base.cooldown };
}
