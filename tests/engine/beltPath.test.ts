import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { BELT_CORNER, LoopPath, beltHalfExtent, deliveryEntry } from '../../src/game/render3d/beltPath';

describe('delivery belt', () => {
  it.each([[5,5],[6,8],[8,8]])('returns to its loading junction after a full lap on a %i × %i board', (width, height) => {
    const hx = beltHalfExtent(width);
    const hz = beltHalfExtent(height);
    const path = new LoopPath(hx,hz,BELT_CORNER);
    for (const side of [true,false]) {
      const coordinate = side ? height / 2 - .6 : -.5;
      const entry = deliveryEntry(hx,hz,side,coordinate);
      const start = new Vector3();
      const midpoint = new Vector3();
      const finish = new Vector3();
      path.at(entry,start);
      path.at(entry + path.length / 2,midpoint);
      path.at(entry + path.length,finish);
      expect(start.x).toBeCloseTo(side ? hx : coordinate);
      expect(start.z).toBeCloseTo(side ? coordinate : hz);
      expect(finish.distanceTo(start)).toBeLessThan(1e-8);
      expect(midpoint.distanceTo(start)).toBeGreaterThan(2);
    }
  });
});
