import type { Color, ColorCount } from '../engine/types';
import { LEVELS } from '../data/levels';
import { CHAPTERS } from '../../shared/theme';
import { localizeFields } from '../../shared/i18n';

/**
 * Phase B economy (GAME_LOOP_REDESIGN §2, DECISIONS D83): building materials from cleared
 * parcels, wildcard rush stamps from chains, and postage stamps from stars. Pure TypeScript —
 * the store calls it with the engine's final state; nothing here re-runs match rules.
 */
export const MATERIALS = ['brick', 'glass', 'wood', 'lamp'] as const;
export type Material = (typeof MATERIALS)[number];
export type MaterialCount = Record<Material, number>;

/** Parcel colour → material. Purple (5-colour levels) yields no material. */
export const MATERIAL_OF: Partial<Record<Color, Material>> = { R: 'brick', B: 'glass', G: 'wood', Y: 'lamp' };
export const MATERIAL_INFO: Record<Material, { name: string; color: Color; use: string }> = {
  brick: { name: '磚瓦', color: 'R', use: '牆、屋頂、壁爐' },
  glass: { name: '玻璃布料', color: 'B', use: '窗、窗簾、床鋪' },
  wood: { name: '木材植栽', color: 'G', use: '地板、櫃子、庭院' },
  lamp: { name: '燈飾五金', color: 'Y', use: '燈、門把、裝飾' },
};
for (const info of Object.values(MATERIAL_INFO)) localizeFields(info, ['name', 'use']);

export const BOXES_PER_MATERIAL = 5;
export const MAX_MATERIAL_PER_COLOR = 6;
/** A single turn with this many cascade rounds earns one rush stamp. */
export const RUSH_COMBO = 3;
export const CHAPTER_STAMPS = 3;
const MAX_STOCK = 9999;

export interface Progression {
  materials: MaterialCount;
  /** Rush stamps (加急章): each stands in for one material of any kind when building. */
  rush: number;
  /** Stamps from daily orders (dailyDone is capped, so they are counted here when earned). */
  dailyStamps: number;
  stampsSpent: number;
}

export const emptyMaterials = (): MaterialCount => ({ brick: 0, glass: 0, wood: 0, lamp: 0 });

export function defaultProgression(dailyDone = 0): Progression {
  return { materials: emptyMaterials(), rush: 0, dailyStamps: dailyDone, stampsSpent: 0 };
}

const count = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 ? Math.min(MAX_STOCK * 100, value as number) : 0;

/** Older saves have no progression: start empty and credit the daily orders already delivered. */
export function sanitizeProgression(raw: unknown, dailyDone: number): Progression {
  if (typeof raw !== 'object' || raw === null) return defaultProgression(dailyDone);
  const o = raw as Record<string, unknown>;
  const m = typeof o.materials === 'object' && o.materials !== null ? o.materials as Record<string, unknown> : {};
  const materials = emptyMaterials();
  for (const id of MATERIALS) materials[id] = Math.min(MAX_STOCK, count(m[id]));
  return { materials, rush: Math.min(MAX_STOCK, count(o.rush)), dailyStamps: count(o.dailyStamps), stampsSpent: count(o.stampsSpent) };
}

export interface Loot {
  materials: MaterialCount;
  rush: number;
}

/** What one delivered level adds: 1 material per 5 cleared parcels of its colour (max 6 each), +1 rush for a 3+ chain. */
export function lootFor(collected: ColorCount, maxCombo: number): Loot {
  const materials = emptyMaterials();
  for (const [color, material] of Object.entries(MATERIAL_OF) as [Color, Material][]) {
    materials[material] = Math.min(MAX_MATERIAL_PER_COLOR, Math.floor((collected[color] ?? 0) / BOXES_PER_MATERIAL));
  }
  return { materials, rush: maxCombo >= RUSH_COMBO ? 1 : 0 };
}

export function addLoot(progression: Progression, loot: Loot): Progression {
  const materials = { ...progression.materials };
  for (const id of MATERIALS) materials[id] = Math.min(MAX_STOCK, materials[id] + loot.materials[id]);
  return { ...progression, materials, rush: Math.min(MAX_STOCK, progression.rush + loot.rush) };
}

interface StampSource {
  stars: Record<string, number>;
  completedLevelIds: readonly number[];
  progression: Progression;
}

/** Level ids per map chapter (only shipped levels count). */
const CHAPTER_LEVELS = CHAPTERS.map(chapter => LEVELS.filter(level => level.id >= chapter.from && level.id <= chapter.to).map(level => level.id));

/**
 * Stamps earned so far, derived from the save: one per star on each campaign level (first
 * 1★, 2★ and 3★), the daily orders, and 3 per fully delivered chapter. Old saves are credited automatically.
 */
export function earnedStamps({ stars, completedLevelIds, progression }: StampSource): number {
  let total = progression.dailyStamps;
  for (const [key, value] of Object.entries(stars)) if (/^\d+$/.test(key)) total += value;
  const done = new Set(completedLevelIds);
  for (const ids of CHAPTER_LEVELS) if (ids.length && ids.every(id => done.has(id))) total += CHAPTER_STAMPS;
  return total;
}

export const stampBalance = (source: StampSource) => Math.max(0, earnedStamps(source) - source.progression.stampsSpent);

export interface BuildCost {
  coins: number;
  stamps: number;
  /** Required amount of each of the four materials. */
  materials: number;
}

/** Materials still missing after stock (before rush stamps), per kind. */
export function shortfall(progression: Progression, cost: BuildCost): MaterialCount {
  const missing = emptyMaterials();
  for (const id of MATERIALS) missing[id] = Math.max(0, cost.materials - progression.materials[id]);
  return missing;
}

export function rushNeeded(progression: Progression, cost: BuildCost) {
  return MATERIALS.reduce((sum, id) => sum + shortfall(progression, cost)[id], 0);
}

/** Spend materials (rush stamps cover any shortfall) and stamps. Coins are debited by the caller. Null when short. */
export function payBuild(progression: Progression, stampsAvailable: number, cost: BuildCost): Progression | null {
  const rush = rushNeeded(progression, cost);
  if (rush > progression.rush || stampsAvailable < cost.stamps) return null;
  const materials = { ...progression.materials };
  for (const id of MATERIALS) materials[id] = Math.max(0, materials[id] - cost.materials);
  return { ...progression, materials, rush: progression.rush - rush, stampsSpent: progression.stampsSpent + cost.stamps };
}
