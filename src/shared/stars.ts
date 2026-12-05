/**
 * Clear rating (display only; never changes win/lose). Stars come from the moves left
 * when the level is won: 1★ for any win, 2★ with ≥ 15 % of the move limit left,
 * 3★ with ≥ 30 % left (at least 1 / 2 moves so short levels still need spare moves).
 */
import type { Stars } from './storage';

export function starThresholds(moveLimit: number): { two: number; three: number } {
  return { two: Math.max(1, Math.ceil(moveLimit * 0.15)), three: Math.max(2, Math.ceil(moveLimit * 0.3)) };
}

export function starsFor(moveLimit: number, remainingMoves: number): Stars {
  const t = starThresholds(moveLimit);
  if (remainingMoves >= t.three) return 3;
  if (remainingMoves >= t.two) return 2;
  return 1;
}

export function starKey(levelId: number, dailyDate: string | null): string {
  return dailyDate ? `d${dailyDate}` : String(levelId);
}
