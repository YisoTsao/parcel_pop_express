import { describe, expect, it } from 'vitest';
import { UNLOCK_LEVEL, featureUnlockedBy, isUnlocked } from '../../src/game/cat/unlocks';

describe('D117 feature unlocks', () => {
  it('opens one feature at a time, in level order', () => {
    expect(UNLOCK_LEVEL.shop).toBeLessThan(UNLOCK_LEVEL.house);
    expect(UNLOCK_LEVEL.house).toBeLessThan(UNLOCK_LEVEL.daily);
  });

  it('a fresh save has nothing open; delivering the unlock level opens the feature', () => {
    expect(isUnlocked('shop', [])).toBe(false);
    expect(isUnlocked('shop', [1])).toBe(false);
    expect(isUnlocked('shop', [1, 2])).toBe(true);
    expect(isUnlocked('house', [1, 2, 3])).toBe(false);
    expect(isUnlocked('daily', [1, 2, 3, 4, 5, 6])).toBe(true);
  });

  it('older saves past every unlock level see everything open', () => {
    const veteran = Array.from({ length: 40 }, (_, i) => i + 1);
    expect(['shop', 'house', 'daily'].every((f) => isUnlocked(f as 'shop', veteran))).toBe(true);
  });

  it('names the feature introduced by a level, and nothing for other levels', () => {
    expect(featureUnlockedBy(UNLOCK_LEVEL.shop)).toBe('shop');
    expect(featureUnlockedBy(UNLOCK_LEVEL.house)).toBe('house');
    expect(featureUnlockedBy(UNLOCK_LEVEL.daily)).toBe('daily');
    expect(featureUnlockedBy(1)).toBeNull();
    expect(featureUnlockedBy(7)).toBeNull();
  });
});

describe('item level locks under D117', () => {
  it('a level-locked item cannot be bought before its level, and can after', async () => {
    const { purchase, defaultWardrobe } = await import('../../src/game/cat/wardrobeSave');
    const rich = { ...defaultWardrobe(), coins: 999 };
    expect(purchase(rich, 'round-glasses', [1])).toBeNull();
    expect(purchase(rich, 'round-glasses', [1, 2])?.owned).toContain('round-glasses');
  });
});
