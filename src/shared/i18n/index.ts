/**
 * Minimal i18n (DECISIONS D102). gettext style: the key is the zh-TW source text, so code stays
 * readable and zh-TW needs no dictionary. Other locales map that text to a translation; a missing
 * entry falls back to zh-TW (tests/i18n.test.ts keeps the English dictionary complete).
 *
 *   t('只剩 {n} 步，仔細看看喔！', { n: 2 })
 *
 * Components call `useT()` so they re-render when the language changes; non-React code
 * (canvas text, helpers) calls `t()` and reads the current locale at call time.
 */
import { create } from 'zustand';
import { EN } from './en';
import { documentTitle } from '../brand';
import { platformLocale } from '../platform';

export type Locale = 'zh-TW' | 'en';
export const LOCALES: { id: Locale; label: string }[] = [
  { id: 'zh-TW', label: '繁體中文' },
  { id: 'en', label: 'English' },
];

export function isLocale(x: unknown): x is Locale {
  return x === 'zh-TW' || x === 'en';
}

/**
 * First-run language (CRAZYGAMES_FIX_SPEC §3.1): on CrazyGames the SDK's `systemInfo.locale` decides (their
 * docs: use it, English as fallback); elsewhere the browser's primary language. `zh…` gets zh-TW, everything
 * else English. Saved choices always win over this.
 */
export function detectLocale(): Locale {
  try {
    const tag = (platformLocale() ?? (typeof navigator === 'undefined' ? '' : navigator.language || navigator.languages?.[0] || '')).toLowerCase();
    return tag.startsWith('zh') ? 'zh-TW' : 'en';
  } catch {
    return 'en';
  }
}

const useLocaleStore = create<{ locale: Locale }>(() => ({ locale: 'zh-TW' }));

export function getLocale(): Locale {
  return useLocaleStore.getState().locale;
}

export function setLocale(locale: Locale): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
    document.title = documentTitle(locale);
  }
  if (getLocale() !== locale) useLocaleStore.setState({ locale });
}

export type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Translate zh-TW source text into the current locale, then fill `{name}` placeholders. */
export function t(zh: string, vars?: Vars): string {
  const locale = getLocale();
  return fill(locale === 'en' ? (EN[zh] ?? zh) : zh, vars);
}

/** `t` bound to the current locale; subscribing makes the component re-render on a language change. */
export function useT(): typeof t {
  useLocaleStore((s) => s.locale);
  return t;
}

export function useLocale(): Locale {
  return useLocaleStore((s) => s.locale);
}


/** Level names/hints come from level data (zh-TW); the daily order builds its name from the date. */
export function levelName(name: string): string {
  const daily = /^每日訂單 (.+)$/.exec(name);
  return daily ? t('每日訂單 {date}', { date: daily[1]! }) : t(name);
}

export function levelHint(hint: string): string {
  return t(hint);
}

/**
 * Static data tables (catalogs, stages, buildings…) keep their zh-TW text. This swaps the named
 * string fields for getters that translate on every read, so every screen that shows
 * `product.name` follows the current language without wrapping each call site.
 */
export function localizeFields<T extends object>(obj: T, fields: readonly (keyof T)[]): T {
  for (const field of fields) {
    const zh = obj[field];
    if (typeof zh !== 'string') continue;
    Object.defineProperty(obj, field, { get: () => t(zh), enumerable: true, configurable: true });
  }
  return obj;
}

/** `localizeFields` for every value of a string record (labels keyed by id). */
export function localizeRecord<T extends Record<string, string>>(record: T): T {
  return localizeFields(record, Object.keys(record) as (keyof T)[]);
}
