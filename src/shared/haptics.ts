/**
 * Phone vibration as an extra (never required) cue. Silently no-ops where the Vibration API
 * is missing (iOS Safari) or when the player turned it off. Patterns grow with the chain.
 */
let enabled = true;

export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}

export type Haptic = 'tap' | 'clear' | 'combo' | 'win' | 'lose';

export function buzz(kind: Haptic, chain = 1): void {
  if (!enabled) return;
  try {
    const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
    if (typeof nav.vibrate !== 'function') return;
    const c = Math.min(4, Math.max(1, chain));
    const pattern: Record<Haptic, number | number[]> = {
      tap: 6,
      clear: 12,
      combo: c >= 4 ? [18, 30, 18, 30, 34] : c === 3 ? [16, 30, 26] : [14, 24, 14],
      win: [20, 40, 20, 40, 60],
      lose: [40, 60, 40],
    };
    nav.vibrate(pattern[kind]);
  } catch {
    /* ignore */
  }
}
