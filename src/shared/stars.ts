/**
 * Clear rating (display only; never changes win/lose). Stars come from the moves left
 * when the level is won: 1★ for any win, 2★ with ≥ 15 % of the move limit left,
 * 3★ with ≥ 30 % left (at least 1 / 2 moves so short levels still need spare moves).
 */
import type { Stars } from './storage';

/**
 * Level 1 has generous moves so the first win is easy (QA 2026-12-31). A first run through the tutorial ends with
 * 4–5 moves left = 2★; 3★ needs a win in 4 moves, which leaves something to come back for.
 */
const FIRST_LEVEL = { two: 3, three: 6 };

export function starThresholds(moveLimit: number, levelId?: number): { two: number; three: number } {
  if (levelId === 1) return FIRST_LEVEL;
  return { two: Math.max(1, Math.ceil(moveLimit * 0.15)), three: Math.max(2, Math.ceil(moveLimit * 0.3)) };
}

export function starsFor(moveLimit: number, remainingMoves: number, levelId?: number): Stars {
  const t = starThresholds(moveLimit, levelId);
  if (remainingMoves >= t.three) return 3;
  if (remainingMoves >= t.two) return 2;
  return 1;
}

export function starKey(levelId: number, dailyDate: string | null): string {
  return dailyDate ? `d${dailyDate}` : String(levelId);
}
