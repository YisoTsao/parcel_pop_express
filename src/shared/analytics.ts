/**
 * Local-only event log for the Basic Launch (shop spec §2): nothing leaves the device. Each event bumps a
 * counter and the last few events are kept for QA, under one localStorage key separate from the save.
 * Full Launch can forward `track` to the platform's analytics without touching the call sites.
 */
export type AnalyticsEvent =
  | 'shop_enter' | 'shop_try_on' | 'shop_buy' | 'shop_buy_fail_insufficient'
  | 'shop_guide_step' | 'shop_set_reward'
  | 'wardrobe_wear' | 'wardrobe_save_look' | 'wardrobe_apply_look' | 'wardrobe_delete_look';

export type EventData = Record<string, string | number | boolean | null>;

const KEY = 'parcel-pop-express.stats';
const RECENT = 50;

interface Stats {
  counts: Partial<Record<AnalyticsEvent, number>>;
  recent: { e: AnalyticsEvent; t: number; d?: EventData }[];
}

function read(): Stats {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stats | null;
    if (raw && typeof raw.counts === 'object' && Array.isArray(raw.recent)) return raw;
  } catch { /* blocked or corrupt: start over */ }
  return { counts: {}, recent: [] };
}

export function track(event: AnalyticsEvent, data?: EventData): void {
  try {
    const stats = read();
    stats.counts[event] = (stats.counts[event] ?? 0) + 1;
    stats.recent = [...stats.recent, { e: event, t: Date.now(), ...(data ? { d: data } : {}) }].slice(-RECENT);
    localStorage.setItem(KEY, JSON.stringify(stats));
  } catch { /* storage unavailable: analytics is best effort */ }
  if (import.meta.env.DEV) console.debug('[track]', event, data ?? '');
}

/** QA helper: the counters so far (e.g. from the console). */
export const trackedCounts = () => read().counts;
