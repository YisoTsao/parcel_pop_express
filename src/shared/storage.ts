import { defaultHouse, sanitizeHouse, type HouseSave } from '../game/cat/houseSave';
import { defaultWardrobe, sanitizeWardrobe, type WardrobeSave } from '../game/cat/wardrobeSave';
import { defaultProgression, sanitizeProgression, type Progression } from '../game/cat/materials';
import { defaultTown, sanitizeTown, type TownSave } from '../game/town/townSave';
import { detectLocale, isLocale, type Locale } from './i18n';
import { backupSave, loadData, saveData, takeOfflineSave } from './platform';

/** localStorage persistence (TECH_ARCHITECTURE §9; the CrazyGames data module when hosted there, see platform.ts). Every access is guarded; bad data -> safe defaults. */
/** 3D tiers + '2d': the DOM board (no WebGL at all) kept as the lowest-end fallback. */
export type Quality = 'low' | 'medium' | 'high' | '2d';
export type Stars = 1 | 2 | 3;

export interface SaveData {
  schemaVersion: 1;
  wardrobe: WardrobeSave;
  house: HouseSave;
  /** v2.6 (D83): materials, rush stamps and spent postage stamps. Missing in older saves → empty. */
  progression: Progression;
  /** D97: forest town after house Lv.6. Missing in older saves → empty town. */
  town: TownSave;
  completedLevelIds: number[];
  lastLevelId: number;
  soundEnabled: boolean;
  reducedMotion: boolean;
  graphicsQuality: Quality;
  /** Local dates (YYYY-MM-DD) whose daily order was delivered; newest last, capped. */
  dailyDone: string[];
  /** Best stars per level id (`"12"`) and per daily date (`"d2026-12-05"`). Display only. */
  stars: Record<string, Stars>;
  /** navigator.vibrate on clears/combos (never required information). */
  haptics: boolean;
  /** Device-tilt / pointer parallax of the background layers. */
  parallax: boolean;
  /** Background music (separate from sound effects). */
  musicEnabled: boolean;
  musicVolume: number;
  soundVolume: number;
  /** D102: UI language. Missing in older saves → detected from the browser. */
  locale: Locale;
  /** §4.1: the level-1 drag tutorial was finished. Missing → true once any level was cleared. */
  tutorialDone: boolean;
  /** §4.2: mechanic cards already shown (TipId). */
  seenTips: string[];
}

/** Upper bound for a shipped level id (v2.2 ships previews up to 155; the daily order uses 999 and is stored by date). */
export const MAX_LEVEL_ID = 998;
/** v2.6: the irregular-board finale moved from ids 151–155 to 96–100 (no gap after 95). */
export const LEGACY_LEVEL_IDS: Record<number, number> = { 151: 96, 152: 97, 153: 98, 154: 99, 155: 100 };
const migrateId = (n: number) => LEGACY_LEVEL_IDS[n] ?? n;
const KEY = 'parcel-pop-express.save';

export function defaultQuality(): Quality {
  try {
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    return coarse ? 'medium' : 'high';
  } catch {
    return 'medium';
  }
}

export function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function defaultSave(): SaveData {
  return {
    schemaVersion: 1,
    wardrobe: defaultWardrobe(),
    house: defaultHouse(),
    progression: defaultProgression(),
    town: defaultTown(),
    completedLevelIds: [],
    lastLevelId: 1,
    soundEnabled: true,
    reducedMotion: prefersReducedMotion(),
    graphicsQuality: defaultQuality(),
    dailyDone: [],
    stars: {},
    haptics: true,
    parallax: true,
    musicEnabled: true,
    musicVolume: 1,
    soundVolume: 1,
    locale: detectLocale(),
    tutorialDone: false,
    seenTips: [],
  };
}

function sanitizeStars(raw: unknown): Record<string, Stars> {
  const out: Record<string, Stars> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^(\d{1,3}|d\d{4}-\d{2}-\d{2})$/.test(k)) continue;
    if (v !== 1 && v !== 2 && v !== 3) continue;
    const key = /^\d+$/.test(k) ? String(LEGACY_LEVEL_IDS[Number(k)] ?? k) : k;
    out[key] = Math.max(out[key] ?? 0, v) as Stars;
  }
  return out;
}

function volume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

export function sanitize(raw: unknown): SaveData {
  const d = defaultSave();
  if (typeof raw !== 'object' || raw === null) return d;
  const o = raw as Record<string, unknown>;
  if (o.schemaVersion !== 1) return d;
  const dailyDone = Array.isArray(o.dailyDone) ? o.dailyDone.filter((x): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(-60) : [];
  const house = sanitizeHouse(o.house);
  return {
    schemaVersion: 1,
    wardrobe: sanitizeWardrobe(o.wardrobe),
    house,
    progression: sanitizeProgression(o.progression, dailyDone.length),
    town: sanitizeTown(o.town, house.level),
    completedLevelIds: Array.isArray(o.completedLevelIds)
      ? [...new Set(o.completedLevelIds.filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_LEVEL_ID).map(migrateId))]
      : d.completedLevelIds,
    lastLevelId: Number.isInteger(o.lastLevelId) && (o.lastLevelId as number) >= 1 && (o.lastLevelId as number) <= MAX_LEVEL_ID ? migrateId(o.lastLevelId as number) : 1,
    soundEnabled: typeof o.soundEnabled === 'boolean' ? o.soundEnabled : d.soundEnabled,
    reducedMotion: typeof o.reducedMotion === 'boolean' ? o.reducedMotion : d.reducedMotion,
    graphicsQuality: o.graphicsQuality === 'low' || o.graphicsQuality === 'medium' || o.graphicsQuality === 'high' || o.graphicsQuality === '2d' ? o.graphicsQuality : d.graphicsQuality,
    dailyDone,
    stars: sanitizeStars(o.stars),
    haptics: typeof o.haptics === 'boolean' ? o.haptics : d.haptics,
    parallax: typeof o.parallax === 'boolean' ? o.parallax : d.parallax,
    musicEnabled: typeof o.musicEnabled === 'boolean' ? o.musicEnabled : d.musicEnabled,
    musicVolume: volume(o.musicVolume, d.musicVolume),
    soundVolume: volume(o.soundVolume, d.soundVolume),
    locale: isLocale(o.locale) ? o.locale : d.locale,
    // players who already cleared a level know how to drag; only brand-new saves get the tutorial
    tutorialDone: typeof o.tutorialDone === 'boolean' ? o.tutorialDone : Array.isArray(o.completedLevelIds) && o.completedLevelIds.length > 0,
    seenTips: Array.isArray(o.seenTips) ? [...new Set(o.seenTips.filter((x): x is string => typeof x === 'string' && x.length < 32))].slice(0, 64) : [],
  };
}

/**
 * Two saves for one player (a visit whose portal SDK failed was saved on the device): keep the one that got
 * further — more levels cleared, then more stars. Ties keep the cloud save.
 */
export function furtherSave(cloud: string, device: string): string {
  const score = (raw: string): [number, number] => {
    try {
      const save = sanitize(JSON.parse(raw));
      return [save.completedLevelIds.length, Object.values(save.stars).reduce<number>((n, v) => n + v, 0)];
    } catch {
      return [-1, 0];
    }
  };
  const [a, b] = [score(cloud), score(device)];
  return b[0] > a[0] || (b[0] === a[0] && b[1] > a[1]) ? device : cloud;
}

let firstRun = false;
/** No save existed when the game loaded (a brand-new player on this device / account). */
export const isFirstRun = () => firstRun;

/**
 * §7.2: a missing, unreadable or corrupt save never blocks the game — it starts from a fresh save.
 * The key is versioned by `schemaVersion` inside the JSON; `sanitize` migrates older shapes field by field.
 */
export function loadSave(): SaveData {
  let s: string | null = null;
  try {
    s = loadData(KEY);
    const device = takeOfflineSave(KEY);
    if (device !== null) {
      const cloud = s;
      s = cloud === null ? device : furtherSave(cloud, device);
      if (cloud !== null && cloud !== device) backupSave(KEY, s === device ? cloud : device);
      if (s !== cloud) saveData(KEY, s);
    }
  } catch {
    /* storage blocked (private mode, sandboxed iframe): play without a save */
  }
  firstRun = s === null;
  if (s === null) return defaultSave();
  try {
    return sanitize(JSON.parse(s));
  } catch {
    console.warn('[save] unreadable save ignored; starting fresh');
    // treat as a new player so the first-run flow (tutorial, level 1) still works
    firstRun = true;
    return defaultSave();
  }
}

export function writeSave(data: SaveData): void {
  try {
    saveData(KEY, JSON.stringify(data));
  } catch {
    /* storage unavailable: play on without saving */
  }
}

/** Consecutive days up to `today` with a delivered daily order. */
export function dailyStreak(done: string[], today: string): number {
  const set = new Set(done);
  let n = 0;
  const d = new Date(`${today}T12:00:00`);
  for (;;) {
    const p = (x: number) => String(x).padStart(2, '0');
    const k = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    if (!set.has(k)) return n;
    n++;
    d.setDate(d.getDate() - 1);
  }
}
