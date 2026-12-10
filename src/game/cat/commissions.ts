import { LEVELS } from '../data/levels';
import type { Color } from '../engine/types';
import { HOUSE_STAGES } from './houseProgression';
import { expansionStatus, type HouseSave } from './houseSave';
import { MATERIAL_INFO, MATERIALS, type Progression } from './materials';
import type { WardrobeSave } from './wardrobeSave';
import { TOWN_BUILDINGS } from '../town/townProgression';
import { buildingStatus, depotDoneToday, depotLevelFor, depotReward, nextTownGoal, townUnlocked, type TownSave } from '../town/townSave';

/**
 * Commission board (GAME_LOOP_REDESIGN §3): three tickets on the home screen — the main
 * route, what the house needs next, and today's order. Pure; it only reads the save.
 */
export type CommissionAction = { type: 'level'; id: number } | { type: 'house' } | { type: 'daily' } | { type: 'town' };
export interface Commission {
  id: 'main' | 'house' | 'daily' | 'depot';
  tag: string;
  title: string;
  detail: string;
  action: CommissionAction;
  /** Something is ready to collect (house can be ordered/unveiled, daily not yet done). */
  ready: boolean;
}

interface CommissionSource {
  house: HouseSave;
  wardrobe: WardrobeSave;
  progression: Progression;
  town: TownSave;
  stars: Record<string, number>;
  completedLevelIds: readonly number[];
  lastLevelId: number;
  dailyDone: readonly string[];
}

const levelName = (id: number) => LEVELS.find(level => level.id === id)?.name;

/** Highest playable level (delivered or the current one) whose order asks for this parcel colour. */
export function levelForColor(color: Color, source: Pick<CommissionSource, 'completedLevelIds' | 'lastLevelId'>): number | null {
  const reach = Math.max(source.lastLevelId, ...source.completedLevelIds, 1);
  const candidates = LEVELS.filter(level => level.id <= reach &&
    level.objectives.some(objective => objective.type === 'collectColor' && objective.color === color));
  return candidates.length ? candidates[candidates.length - 1]!.id : null;
}

function houseCommission(source: CommissionSource): Commission {
  const status = expansionStatus(source);
  const last = source.lastLevelId;
  const play = { type: 'level', id: last } as const;
  if (!status && townUnlocked(source.house.level)) return townCommission(source);
  if (!status) return { id: 'house', tag: '小屋', title: '小屋已全部完工', detail: '去布置新房間，或替橘貓換套衣服', action: { type: 'house' }, ready: false };
  const build = status.construction;
  if (build && build.remaining > 0) {
    return { id: 'house', tag: '施工中', title: `${status.name}施工中`, detail: `再完成 ${build.remaining} 次配送就能完工（${build.total - build.remaining}/${build.total}）`, action: play, ready: false };
  }
  if (build) return { id: 'house', tag: '完工', title: `${status.name}完工了！`, detail: '回小屋揭幕新住宅', action: { type: 'house' }, ready: true };
  if (status.ready) return { id: 'house', tag: '擴建', title: `可以擴建：${status.name}`, detail: '材料與郵票都齊了，回小屋訂購施工', action: { type: 'house' }, ready: true };
  if (!status.milestone.met) {
    return { id: 'house', tag: '里程碑', title: `擴建 Lv.${status.level} 等待里程碑`, detail: `完成第 ${status.milestone.level} 關後才能訂購`, action: play, ready: false };
  }
  const rushLeft = status.rush.need - status.rush.have;
  if (rushLeft > 0) {
    const [id, gap] = MATERIALS.map(m => [m, status.materials[m].need - status.materials[m].have] as const).sort((a, b) => b[1] - a[1])[0]!;
    const info = MATERIAL_INFO[id];
    const level = levelForColor(info.color, source) ?? last;
    return { id: 'house', tag: '材料', title: `收集${info.name} ×${gap}`, detail: `推薦第 ${level} 關${levelName(level) ? `「${levelName(level)}」` : ''}・同色箱每 5 個得 1 份`, action: { type: 'level', id: level }, ready: false };
  }
  if (!status.stamps.met) {
    const retry = [...source.completedLevelIds].sort((a, b) => a - b).find(id => (source.stars[String(id)] ?? 0) < 3);
    return { id: 'house', tag: '郵票', title: `收集郵票 ×${status.stamps.need - status.stamps.have}`,
      detail: retry ? `把第 ${retry} 關打到 3★ 可得郵票` : '新關卡的每顆星都會換到郵票', action: { type: 'level', id: retry ?? last }, ready: false };
  }
  return { id: 'house', tag: '金幣', title: `金幣還差 ${status.coins.need - status.coins.have}`, detail: '首次通關與剩餘步數都會換到金幣', action: play, ready: false };
}

/** D97: after house Lv.6 the house ticket follows the town's next building. */
function townCommission(source: CommissionSource): Commission {
  const play = { type: 'level', id: source.lastLevelId } as const;
  const build = source.town.construction;
  if (build) {
    const name = TOWN_BUILDINGS[build.building].name;
    return build.remaining > 0
      ? { id: 'house', tag: '施工中', title: `${name}施工中`, detail: `再完成 ${build.remaining} 次配送就能完工（${build.total - build.remaining}/${build.total}）`, action: play, ready: false }
      : { id: 'house', tag: '完工', title: `${name}完工了！`, detail: '回小鎮揭幕新建築', action: { type: 'town' }, ready: true };
  }
  const goal = nextTownGoal(source.town);
  const status = goal && buildingStatus(source, goal);
  if (!status) return { id: 'house', tag: '小鎮', title: '小鎮已全部完工', detail: '到燈塔看看收藏吧', action: { type: 'town' }, ready: false };
  const label = status.level > 1 ? `${status.name} Lv.${status.level}` : status.name;
  if (status.ready) return { id: 'house', tag: '小鎮', title: `可以興建：${label}`, detail: '條件都齊了，回小鎮發包施工', action: { type: 'town' }, ready: true };
  if (!status.dailies.met) return { id: 'house', tag: '小鎮', title: `每日訂單 ${status.dailies.have}/${status.dailies.need}`, detail: `完成每日訂單才能興建${label}`, action: { type: 'daily' }, ready: false };
  if (!status.stars.met) {
    const retry = [...source.completedLevelIds].sort((a, b) => a - b).find(id => (source.stars[String(id)] ?? 0) < 3);
    return { id: 'house', tag: '小鎮', title: `星星 ${status.stars.have}/${status.stars.need}`, detail: retry ? `把第 ${retry} 關打到 3★` : '重玩關卡補星星', action: { type: 'level', id: retry ?? source.lastLevelId }, ready: false };
  }
  return { id: 'house', tag: '小鎮', title: `準備興建${label}`, detail: '收集材料、郵票與金幣', action: { type: 'town' }, ready: false };
}

export function commissions(source: CommissionSource, today: string): Commission[] {
  const last = source.lastLevelId;
  const upcoming = HOUSE_STAGES.find(stage => stage.milestone > 0 && !source.completedLevelIds.includes(stage.milestone));
  const main: Commission = {
    id: 'main', tag: '主線', title: `第 ${last} 關${levelName(last) ? `・${levelName(last)}` : ''}`,
    detail: upcoming ? `第 ${upcoming.milestone} 關是擴建里程碑：${upcoming.name}` : '所有擴建里程碑都已抵達',
    action: { type: 'level', id: last }, ready: false,
  };
  const doneToday = source.dailyDone.includes(today);
  const daily: Commission = {
    id: 'daily', tag: '每日', title: doneToday ? '今日訂單已送達' : '今日訂單',
    detail: doneToday ? '明天會有新的訂單' : '人人相同的每日挑戰・首次完成得 1 張郵票',
    action: { type: 'daily' }, ready: !doneToday,
  };
  const board = [main, houseCommission(source), daily];
  const depotLevel = depotLevelFor(source.town, source.completedLevelIds, today);
  if (depotLevel !== null) {
    const done = depotDoneToday(source.town, today);
    const reward = depotReward(source.town);
    board.push({
      id: 'depot', tag: '驛站', title: done ? '今日驛站委託已完成' : `驛站委託・第 ${depotLevel} 關${levelName(depotLevel) ? `「${levelName(depotLevel)}」` : ''}`,
      detail: done ? '明天包裹驛站會再派一件' : `重送一次可得加急章 ×${reward.rush}${reward.materials ? `・各材料 ×${reward.materials}` : ''}`,
      action: { type: 'level', id: depotLevel }, ready: !done,
    });
  }
  return board;
}
