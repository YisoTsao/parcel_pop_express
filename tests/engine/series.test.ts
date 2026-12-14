import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/game/cat/catalog';
import { HOUSE_BY_ID, HOUSE_PRODUCTS } from '../../src/game/cat/houseCatalog';
import { productLock } from '../../src/game/cat/productLock';
import { defaultWardrobe, purchase } from '../../src/game/cat/wardrobeSave';
import { itemLock, newArrivals, nextSeries, SERIES, SERIES_BY_ID, seriesLaunchedBy, seriesOpen, weekOf, weeklyPicks } from '../../src/game/cat/series';
import { UNLOCK_LEVEL } from '../../src/game/cat/unlocks';

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const june = new Date(2026, 5, 10);
const december = new Date(2026, 11, 10);
const series = (id: string) => SERIES_BY_ID.get(id)!;

describe('FOREST_STORE_PLAN §6.3 staged clothing series', () => {
  it('every item on the shelf and every outfit set belongs to a series; the first opens with the shop', () => {
    const shelf = ITEMS.filter(item => item.slot !== 'shoes' && item.id !== 'delivery-parcel');
    expect(shelf.filter(item => !item.series).map(item => item.id)).toEqual([]);
    expect(HOUSE_PRODUCTS.filter(p => p.kind === 'bundle' && !p.series).map(p => p.id)).toEqual([]);
    expect(SERIES[0]!.unlock).toBe(UNLOCK_LEVEL.shop);
  });

  it('a fresh shop has only the postal series; level 12 brings the sailors', () => {
    const open = (completed: number[]) => SERIES.filter(s => seriesOpen(s, completed, june)).map(s => s.id);
    expect(open(upTo(2))).toEqual(['postal']);
    expect(open(upTo(11))).toEqual(['postal', 'rainy-day']);
    expect(open(upTo(12))).toEqual(['postal', 'rainy-day', 'harbor']);
    expect(open(upTo(300))).toHaveLength(SERIES.length);
  });

  it('locks name the arrival level, and item-level locks still apply inside an open series', () => {
    const sailor = ITEMS.find(item => item.id === 'navy-sailor')!;
    expect(itemLock(sailor, upTo(11), june)).toBe('第 12 關到貨');
    expect(itemLock(sailor, upTo(12), june)).toBeNull();
    const tiara = ITEMS.find(item => item.id === 'woodland-gem-tiara')!;
    expect(itemLock(tiara, upTo(79), june)).toBe('第 80 關到貨');
    expect(itemLock(tiara, upTo(80), june)).toBe('第 100 關解鎖');
    expect(itemLock(tiara, upTo(100), june)).toBeNull();
  });

  it('purchases follow the same rule, for single items and outfit sets', () => {
    const rich = { ...defaultWardrobe(), coins: 5000 };
    expect(purchase(rich, 'navy-sailor', upTo(11), june)).toBeNull();
    expect(purchase(rich, 'navy-sailor', upTo(12), june)?.owned).toContain('navy-sailor');
    const set = HOUSE_BY_ID.get('navy-sailor-set')!;
    expect(productLock(set, 1, upTo(11), {}, june)).toBe('第 12 關到貨');
    expect(productLock(set, 1, upTo(12), {}, june)).toBeNull();
  });

  it('the winter series opens early in December and stays on sale from its level all year', () => {
    const winter = series('winter');
    expect(seriesOpen(winter, upTo(10), june)).toBe(false);
    expect(seriesOpen(winter, upTo(10), december)).toBe(true);
    expect(seriesOpen(winter, upTo(45), june)).toBe(true);
  });

  it('the coming-soon card names the next series to open', () => {
    expect(nextSeries(upTo(2), june)?.id).toBe('rainy-day');
    expect(nextSeries(upTo(30), june)?.id).toBe('winter');
    expect(nextSeries(upTo(30), december)?.id).toBe('festival');
    expect(nextSeries(upTo(300), june)).toBeNull();
  });

  it('new arrivals are the latest series by level plus whatever is in season', () => {
    expect(newArrivals(upTo(12), june).map(s => s.id)).toEqual(['harbor']);
    expect(newArrivals(upTo(12), december).map(s => s.id)).toEqual(['harbor', 'winter']);
    expect(newArrivals([1], june)).toEqual([]);
  });

  it('result NEW cards: one per series launch level, none for the shop opening (D117 announces it)', () => {
    expect(seriesLaunchedBy(UNLOCK_LEVEL.shop)).toBeNull();
    expect(seriesLaunchedBy(12)?.id).toBe('harbor');
    expect(seriesLaunchedBy(13)).toBeNull();
  });

  it('weekly picks are the same for everyone within a week and change between weeks', () => {
    const pool = ITEMS.filter(item => item.price > 0);
    const monday = new Date(Date.UTC(2026, 11, 14, 1));
    const sunday = new Date(Date.UTC(2026, 11, 20, 22));
    expect(weekOf(monday)).toBe(weekOf(sunday));
    expect(weeklyPicks(pool, monday).map(i => i.id)).toEqual(weeklyPicks([...pool].reverse(), sunday).map(i => i.id));
    expect(weeklyPicks(pool, monday)).toHaveLength(6);
    const nextWeek = new Date(Date.UTC(2026, 11, 21, 1));
    expect(weeklyPicks(pool, nextWeek).map(i => i.id)).not.toEqual(weeklyPicks(pool, monday).map(i => i.id));
  });
});
