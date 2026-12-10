import raw from './levels.v2.json';
import { loadLevelFile, type LevelDefinition } from '../engine';

/** Validated at import time; an invalid file fails loudly instead of silently playing. */
export const LEVEL_FILE = loadLevelFile(raw);
export const LEVELS: LevelDefinition[] = [...LEVEL_FILE.levels].sort((a, b) => a.id - b.id);

export function getLevel(id: number): LevelDefinition | undefined {
  return LEVELS.find((l) => l.id === id);
}

/** DEV / E2E only (house-test panel, window.__ppe): open every level for this page session. Never saved. */
let testUnlockAll = false;
export function setTestUnlockAll(on: boolean) {
  testUnlockAll = on;
}

/**
 * D100 sequential progression: level 1 is always open; any other level opens once the level before it
 * (in shipped order) is cleared. Replaying a cleared level is always allowed, and so is any level
 * before the furthest one cleared (older saves let players jump ahead).
 */
export function isLevelUnlocked(id: number, completed: readonly number[]): boolean {
  const idx = LEVELS.findIndex((l) => l.id === id);
  if (idx < 0) return false;
  if (testUnlockAll || idx === 0 || completed.includes(id) || completed.includes(LEVELS[idx - 1]!.id)) return true;
  // saves from before D100 may have skipped ahead: anything up to their furthest clear stays open
  return completed.some((c) => LEVELS.findIndex((l) => l.id === c) > idx);
}

/** The furthest level the player may start: the first one not yet cleared (or the last level). */
export function frontierLevelId(completed: readonly number[]): number {
  return (LEVELS.find((l) => !completed.includes(l.id)) ?? LEVELS[LEVELS.length - 1]!).id;
}
