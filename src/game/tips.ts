/**
 * Mechanic cards (CRAZYGAMES_FIX_SPEC §4.2): one card per mechanic, shown once before the first level
 * that uses it, and kept in the How-to-Play guide afterwards. The first level of each mechanic is found
 * from the level data itself (except the specials, which every board can make and which the level
 * names introduce at 4 and 5), so re-tuned levels keep their cards in the right place.
 * Text is zh-TW source for t(); tests/engine/i18n.test.ts checks the English entries.
 */
import { LEVELS } from './data/levels';
import type { LevelDefinition } from './engine';

export type TipId = 'belt' | 'rocket' | 'bomb' | 'twoGoals' | 'crate' | 'conveyor' | 'ice' | 'lock' | 'hole' | 'bigBoard';

export interface Tip {
  id: TipId;
  title: string;
  body: string;
}

export const TIPS: readonly Tip[] = [
  { id: 'belt', title: '出貨輸送帶', body: '消掉的貨箱會搭上外圈輸送帶送進貨車。徽章上的「×N」是這一批同色貨箱的數量，不是分數倍率；每一箱都會算進目標。' },
  { id: 'rocket', title: '火箭箱', body: '一次連成 4 個同色，會留下一個帶箭頭的火箭箱。之後再把它湊進 3 連，就會沿箭頭方向清掉一整排或一整欄。' },
  { id: 'bomb', title: '炸彈箱', body: '一次連成 5 個，或排成 L／T 形，會做出炸彈箱。把它湊進 3 連就會引爆，清掉周圍 3×3 的貨箱。' },
  { id: 'twoGoals', title: '雙色訂單', body: '訂單上有兩種顏色時，兩個目標都要在步數用完前達成才算送達。' },
  { id: 'crate', title: '木箱', body: '木箱會跟著滑動，但不能湊成 3 連。在它旁邊（上下左右）湊出 3 連就能敲它一下；標「2」的厚木箱要敲兩下。' },
  { id: 'conveyor', title: '自動輸送帶', body: '有箭頭軌道的那一排（或欄），會在你每走一步之後自己往箭頭方向滑一格，可能幫你湊出新的連線。' },
  { id: 'ice', title: '冰凍貨箱', body: '結冰的貨箱可以跟著滑動，但不會被消除。在它旁邊湊出 3 連就能解凍，之後就跟一般貨箱一樣。' },
  { id: 'lock', title: '鎖鏈貨箱', body: '上鎖的貨箱固定在原地，整排滑動時它不會動。把它湊進 3 連或用特殊箱炸到，就能打開鎖。' },
  { id: 'hole', title: '貨架破洞', body: '棋盤上的破洞不放貨箱。滑動和掉落時，貨箱都會直接越過破洞。' },
  { id: 'bigBoard', title: '8×8 大倉', body: '棋盤變大了！一次滑動能影響更多貨箱，先觀察整排再出手。' },
];

const TIP_BY_ID = new Map(TIPS.map((tip) => [tip.id, tip]));
export const tipById = (id: TipId): Tip => TIP_BY_ID.get(id)!;

const has = (l: LevelDefinition, f: (cell: string) => boolean) => l.board.some((row) => [...row].some(f));
const DETECT: Record<TipId, (l: LevelDefinition) => boolean> = {
  belt: (l) => l.id >= 2,
  rocket: (l) => l.id >= 4,
  bomb: (l) => l.id >= 5,
  twoGoals: (l) => l.objectives.length >= 2,
  crate: (l) => has(l, (c) => c === '1' || c === '2'),
  conveyor: (l) => (l.conveyors?.length ?? 0) > 0,
  ice: (l) => has(l, (c) => c !== c.toUpperCase()),
  lock: (l) => (l.locks?.length ?? 0) > 0,
  hole: (l) => has(l, (c) => c === '#'),
  bigBoard: (l) => l.width >= 8 || l.height >= 8,
};

/** Level id where each mechanic first appears (shipped order). */
export const TIP_FIRST_LEVEL: Readonly<Record<TipId, number>> = Object.fromEntries(
  TIPS.map((tip) => [tip.id, LEVELS.find((l) => DETECT[tip.id](l))?.id ?? Infinity]),
) as Record<TipId, number>;

/** Cards to show before playing `levelId` (its first-appearance mechanics the player has not seen yet). */
export function tipsForLevel(levelId: number, seen: readonly string[]): TipId[] {
  return TIPS.filter((tip) => TIP_FIRST_LEVEL[tip.id] === levelId && !seen.includes(tip.id)).map((tip) => tip.id);
}

/** Mechanics the guide lists: seen ones plus everything up to the furthest level the player can open. */
export function unlockedTips(reach: number, seen: readonly string[]): Tip[] {
  return TIPS.filter((tip) => seen.includes(tip.id) || TIP_FIRST_LEVEL[tip.id] <= reach);
}

export const isTipId = (x: unknown): x is TipId => typeof x === 'string' && TIP_BY_ID.has(x as TipId);
