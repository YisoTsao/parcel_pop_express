/**
 * Daily order (P1): the date string alone decides the level, so every player gets the same
 * board on the same day and nobody has to author content. Pure + deterministic.
 */
import { generateLevel, type GeneratedLevel } from './generate';
import { levelProfile, type LevelProfile } from './ramp';

export const DAILY_LEVEL_ID = 999;

/** FNV-1a 32-bit over the date text, never 0 (a valid xorshift32 seed). */
export function dailySeed(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`daily date must be YYYY-MM-DD, got ${date}`);
  let h = 0x811c9dc5;
  for (let i = 0; i < date.length; i++) {
    h ^= date.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h || 1;
}

/** Local calendar date as YYYY-MM-DD (the player's day, not UTC). */
export function localDateKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Weekly rhythm: Monday easy → Sunday hardest, all on mechanics the engine supports today. */
const WEEKDAY_LEVEL = [118, 12, 22, 36, 44, 58, 95] as const; // Sun..Sat

export function dailyProfile(date: string): LevelProfile {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const base = levelProfile(WEEKDAY_LEVEL[weekday]!);
  return { ...base, pendingMechanics: [] };
}

const cache = new Map<string, GeneratedLevel>();

export function generateDaily(date: string): GeneratedLevel {
  const hit = cache.get(date);
  if (hit) return hit;
  const g = generateLevel(dailyProfile(date), DAILY_LEVEL_ID, dailySeed(date), {
    calibrationSeeds: 16,
    holdoutSeeds: 12,
    maxTries: 30,
    name: `每日訂單 ${date.slice(5).replace('-', '/')}`,
    hint: '今天的訂單人人相同，明天會換新的！',
  });
  cache.set(date, g);
  return g;
}
