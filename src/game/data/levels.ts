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

/**
 * Continue target (CRAZYGAMES_FIX_SPEC §3.3): the highest level that is unlocked and not yet cleared.
 * It is derived from the cleared list only — never from the last level played — so replaying an old
 * level cannot pull it back, and saves written before this fix (Continue stuck on a cleared level) are
 * corrected on load. Once everything is cleared it is the last level (shown as Replay).
 */
export function continueLevelId(completed: readonly number[]): number {
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    const id = LEVELS[i]!.id;
    if (!completed.includes(id) && isLevelUnlocked(id, completed)) return id;
  }
  return LEVELS[LEVELS.length - 1]!.id;
}

/** Every shipped level is cleared (Continue becomes Replay). */
export function allLevelsCleared(completed: readonly number[]): boolean {
  return LEVELS.every((l) => completed.includes(l.id));
}

/** The map's "you are here" node: the same level as Continue, so the map and the home screen agree. */
export const frontierLevelId = continueLevelId;
