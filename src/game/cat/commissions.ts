import { LEVELS } from '../data/levels';
import type { Color } from '../engine/types';
import { HOUSE_STAGES } from './houseProgression';
import { expansionStatus, type HouseSave } from './houseSave';
import { MATERIAL_INFO, MATERIALS, type Progression } from './materials';
import type { WardrobeSave } from './wardrobeSave';

/**
 * Commission board (GAME_LOOP_REDESIGN §3): three tickets on the home screen — the main
 * route, what the house needs next, and today's order. Pure; it only reads the save.
 */
export type CommissionAction = { type: 'level'; id: number } | { type: 'house' } | { type: 'daily' };
export interface Commission {
  id: 'main' | 'house' | 'daily';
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
  return [main, houseCommission(source), daily];
}
