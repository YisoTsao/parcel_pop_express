import { describe, expect, it } from 'vitest';
import { starsFor, starThresholds, starKey } from '../../src/shared/stars';
import { sanitize, defaultSave } from '../../src/shared/storage';
import { chainPitch, CHAIN_SCALE } from '../../src/shared/audio';
import { chapterFor, themeFor } from '../../src/shared/theme';
import { LEVELS } from '../../src/game/data/levels';

describe('stars (display only)', () => {
  it('any win is at least 1 star; thresholds at 15% / 30% of the move limit', () => {
    expect(starThresholds(20)).toEqual({ two: 3, three: 6 });
    expect(starsFor(20, 0)).toBe(1);
    expect(starsFor(20, 2)).toBe(1);
    expect(starsFor(20, 3)).toBe(2);
    expect(starsFor(20, 6)).toBe(3);
  });
  it('short levels still need spare moves for 2-3 stars', () => {
    expect(starThresholds(4)).toEqual({ two: 1, three: 2 });
    expect(starsFor(4, 1)).toBe(2);
  });
  it('keys levels by id and dailies by date', () => {
    expect(starKey(12, null)).toBe('12');
    expect(starKey(999, '2026-12-05')).toBe('d2026-12-05');
  });
});

describe('save sanitize v2.3 fields', () => {
  it('old saves (no stars / haptics / parallax) load with safe defaults', () => {
    const old = { schemaVersion: 1, completedLevelIds: [1, 2, 151], lastLevelId: 151, soundEnabled: false, reducedMotion: false, graphicsQuality: 'low', dailyDone: [] };
    const s = sanitize(old);
    expect(s.stars).toEqual({});
    expect(s.haptics).toBe(true);
    expect(s.parallax).toBe(true);
    // levels above 50 are kept; the old finale ids 151–155 migrate to 96–100 (v2.6)
    expect(s.completedLevelIds).toEqual([1, 2, 96]);
    expect(s.lastLevelId).toBe(96);
  });
  it('migrates stars of the moved finale levels (151–155 → 96–100)', () => {
    const s = sanitize({ ...defaultSave(), stars: { '155': 3, '20': 2 } });
    expect(s.stars).toEqual({ '100': 3, '20': 2 });
  });
  it('drops malformed star entries and accepts the 2d tier', () => {
    const s = sanitize({ ...defaultSave(), graphicsQuality: '2d', stars: { '3': 3, d2026_x: 2, '7': 5, 'd2026-12-05': 2 } });
    expect(s.graphicsQuality).toBe('2d');
    expect(s.stars).toEqual({ '3': 3, 'd2026-12-05': 2 });
  });
});

describe('chain pitch ladder', () => {
  it('climbs one scale degree per chain step and clamps at the top', () => {
    for (let n = 2; n <= CHAIN_SCALE.length; n++) expect(chainPitch(n)).toBeGreaterThan(chainPitch(n - 1));
    expect(chainPitch(99)).toBe(CHAIN_SCALE[CHAIN_SCALE.length - 1]);
    expect(chainPitch(0)).toBe(CHAIN_SCALE[0]);
  });
});

describe('chapters (presentation only)', () => {
  it('every shipped level maps to a chapter matching the difficulty bands', () => {
    for (const l of LEVELS) expect(['warehouse', 'dock', 'freezer']).toContain(chapterFor(l.id).theme);
    expect(chapterFor(1).theme).toBe('warehouse');
    expect(chapterFor(51).theme).toBe('dock');
    expect(chapterFor(76).theme).toBe('freezer');
    expect(chapterFor(151).theme).toBe('freezer');
  });
  it('daily theme is a pure function of the date', () => {
    expect(themeFor(999, '2026-12-05')).toBe(themeFor(999, '2026-12-05'));
  });
});
