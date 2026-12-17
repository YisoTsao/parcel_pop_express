import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EN } from '../../src/shared/i18n/en';
import { detectLocale, getLocale, levelName, localizeFields, setLocale, t } from '../../src/shared/i18n';
import { sanitize, defaultSave } from '../../src/shared/storage';
import { LEVELS } from '../../src/game/data/levels';
import { ITEMS, SLOT_LABELS } from '../../src/game/cat/catalog';
import { HOUSE_PRODUCTS, ROOMS, SHOP_CATEGORIES } from '../../src/game/cat/houseCatalog';
import { HOUSE_STAGES, ROOM_NAMES } from '../../src/game/cat/houseProgression';
import { TOWN_BUILDINGS } from '../../src/game/town/townProgression';
import { MATERIAL_INFO } from '../../src/game/cat/materials';
import { CHAPTERS } from '../../src/shared/theme';
import { PARCEL_NAME } from '../../src/shared/parcelStyle';
import { TIPS } from '../../src/game/tips';

const HAN = /[一-鿿]/;
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.tsx?$/.test(f) && !p.includes('/dev/')) out.push(p);
  }
  return out;
}

afterEach(() => setLocale('zh-TW'));

describe('D102 i18n: English dictionary coverage', () => {
  it('every literal passed to t() has an English entry', () => {
    // t('…'), and both branches of t(cond ? '…' : '…')
    const re = /\bt\(\s*(?:[^'"`()]*\?\s*)?'((?:[^'\\]|\\.)*)'(?:\s*:\s*'((?:[^'\\]|\\.)*)')?/g;
    const missing = new Set<string>();
    for (const file of sourceFiles('src')) {
      for (const m of readFileSync(file, 'utf8').matchAll(re)) {
        for (const key of [m[1], m[2]]) if (key && HAN.test(key) && !(key in EN)) missing.add(key);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('every level name and hint is translated', () => {
    const texts = LEVELS.flatMap((l) => [l.name, l.hint ?? '']).filter(Boolean);
    expect(texts.filter((s) => !(s in EN))).toEqual([]);
  });

  it('catalogs, stages, buildings and labels are translated', () => {
    const texts = [
      ...ITEMS.flatMap((i) => [i.name, i.description]),
      ...HOUSE_PRODUCTS.flatMap((p) => [p.name, p.description]),
      ...Object.values(SLOT_LABELS), ...Object.values(SHOP_CATEGORIES), ...Object.values(ROOM_NAMES),
      ...Object.values(ROOMS).map((r) => r.label),
      ...HOUSE_STAGES.map((s) => s.name),
      ...Object.values(TOWN_BUILDINGS).flatMap((b) => [b.name, ...b.stages.map((s) => s.note)]),
      ...Object.values(MATERIAL_INFO).flatMap((m) => [m.name, m.use]),
      ...CHAPTERS.flatMap((c) => [c.title, c.subtitle]),
      ...Object.values(PARCEL_NAME),
      ...TIPS.flatMap((tip) => [tip.title, tip.body]),
    ];
    expect(texts.filter((s) => HAN.test(s) && !(s in EN))).toEqual([]);
  });

  it('translations keep the same {placeholders} and contain no Chinese', () => {
    const bad = Object.entries(EN).filter(([zh, en]) => placeholders(zh).join() !== placeholders(en).join() || HAN.test(en));
    expect(bad).toEqual([]);
  });

  it('chapter titles keep the 「・」 separator the map splits on', () => {
    setLocale('en');
    for (const c of CHAPTERS) expect(t(c.title).split('・')).toHaveLength(2);
  });
});

describe('D102 i18n: runtime', () => {
  it('t() fills placeholders and follows the current locale', () => {
    expect(t('只剩 {n} 步，仔細看看喔！', { n: 2 })).toBe('只剩 2 步，仔細看看喔！');
    setLocale('en');
    expect(getLocale()).toBe('en');
    expect(t('只剩 {n} 步，仔細看看喔！', { n: 2 })).toBe('Only 2 moves left. Look carefully!');
    // unknown text falls back to the zh-TW source rather than disappearing
    expect(t('沒有這句')).toBe('沒有這句');
  });

  it('level names translate, including the generated daily name', () => {
    setLocale('en');
    expect(levelName('火箭出動')).toBe('Rockets Away');
    expect(levelName('每日訂單 12/10')).toBe('Daily Order 12/10');
  });

  it('localized data fields read in the current language', () => {
    const product = HOUSE_PRODUCTS.find((p) => p.id === 'honey-bed')!;
    expect(product.name).toBe('蜂蜜睡窩');
    setLocale('en');
    expect(product.name).toBe('Honey Bed');
    expect(TOWN_BUILDINGS.bakery.name).toBe('Bakery');
    const row = localizeFields({ label: '全部' }, ['label']);
    expect(row.label).toBe('All');
  });

  it('save keeps a valid locale and drops unknown ones', () => {
    expect(sanitize({ ...defaultSave(), locale: 'en' }).locale).toBe('en');
    expect(['zh-TW', 'en']).toContain(sanitize({ ...defaultSave(), locale: 'fr' }).locale);
    expect(detectLocale()).toBe('zh-TW'); // tests/setup.ts stubs a zh-TW browser
  });
});
