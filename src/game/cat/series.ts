import manifest from '../../../docs/CAT_ASSET_MANIFEST.json';
import { localizeFields, t } from '../../shared/i18n';

/**
 * Staged clothing rollout (docs/FOREST_STORE_PLAN.md §6.3): each series goes on sale on the first clear of its level.
 * Pure: derived from the delivered campaign levels (and the calendar month for seasonal series), so there is no save
 * field and an older save that is past a level sees that series as already in stock. Nothing owned is ever taken away.
 */
export type Series = { id: string; name: string; unlock: number; season?: number[] };

export const SERIES: readonly Series[] = manifest.series.map(series => localizeFields({ ...series }, ['name']));
export const SERIES_BY_ID = new Map(SERIES.map(series => [series.id, series]));
if (SERIES.some((series, i) => i > 0 && series.unlock <= SERIES[i - 1]!.unlock)) throw new Error('Series must be listed by unlock level');

/** A seasonal series opens early in its months (首發), and stays on sale once its level is reached (過季後常駐). */
export const inSeason = (series: Series, now: Date) => !!series.season?.includes(now.getMonth() + 1);
export const seriesOpen = (series: Series, completed: readonly number[], now = new Date()) =>
  completed.includes(series.unlock) || inSeason(series, now);

/** Why a clothing item or outfit set cannot be bought yet, or null when it is on sale. */
export function itemLock(entry: { series?: string; unlock?: number }, completed: readonly number[], now = new Date()): string | null {
  const series = entry.series ? SERIES_BY_ID.get(entry.series) : undefined;
  if (series && !seriesOpen(series, completed, now)) return t('第 {n} 關到貨', { n: series.unlock });
  if (entry.unlock && !completed.includes(entry.unlock)) return t('第 {n} 關解鎖', { n: entry.unlock });
  return null;
}

/** The series still to come that opens soonest (the shop's 即將到貨 card), if any. */
export const nextSeries = (completed: readonly number[], now = new Date()) =>
  SERIES.find(series => !seriesOpen(series, completed, now)) ?? null;

/** 新到貨: the latest series opened by level, plus any seasonal series in its months. */
export function newArrivals(completed: readonly number[], now = new Date()): Series[] {
  const latest = SERIES.filter(series => completed.includes(series.unlock)).at(-1);
  return SERIES.filter(series => series === latest || inSeason(series, now));
}

/** The series a first clear of `levelId` puts on sale. The shop's own opening (D117) already announces the first. */
export const seriesLaunchedBy = (levelId: number) =>
  SERIES.find((series, i) => i > 0 && series.unlock === levelId) ?? null;

/** UTC week number, weeks starting Monday, so every player sees the same rotation. */
export const weekOf = (now: Date) => Math.floor((Math.floor(now.getTime() / 86_400_000) + 3) / 7);

/** 每週精選: `count` entries from the pool, shuffled by a seed of the week (stable within a week). */
export function weeklyPicks<T extends { id: string }>(pool: readonly T[], now = new Date(), count = 6): T[] {
  let seed = weekOf(now) * 2654435761 >>> 0;
  const random = () => {
    seed = seed + 0x6D2B79F5 >>> 0;
    let x = Math.imul(seed ^ seed >>> 15, seed | 1);
    x ^= x + Math.imul(x ^ x >>> 7, x | 61);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
  const sorted = [...pool].sort((a, b) => a.id < b.id ? -1 : 1);
  for (let i = sorted.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [sorted[i], sorted[j]] = [sorted[j]!, sorted[i]!];
  }
  return sorted.slice(0, count);
}
