import { levelName as localLevelName, t } from '../../shared/i18n';
import { LEVELS, continueLevelId } from '../data/levels';
import type { Color } from '../engine/types';
import { HOUSE_STAGES } from './houseProgression';
import { expansionStatus, type HouseSave } from './houseSave';
import { MATERIAL_INFO, MATERIALS, type Progression } from './materials';
import { isUnlocked } from './unlocks';
import type { WardrobeSave } from './wardrobeSave';
import { currentWish, deliveriesLeft, suggestWish } from './wish';
import { TOWN_BUILDINGS } from '../town/townProgression';
import { buildingStatus, depotDoneToday, depotLevelFor, depotReward, nextTownGoal, townUnlocked, type TownSave } from '../town/townSave';

/**
 * Commission board (GAME_LOOP_REDESIGN §3): three tickets on the home screen — the main
 * route, what the house needs next, and today's order. Pure; it only reads the save.
 */
export type CommissionAction = { type: 'level'; id: number } | { type: 'house' } | { type: 'daily' } | { type: 'town' } | { type: 'shop' }
  /** Pin this product, then play on. */
  | { type: 'wish'; id: string; level: number };
export interface Commission {
  id: 'main' | 'house' | 'daily' | 'depot' | 'wish';
  tag: string;
  title: string;
  detail: string;
  action: CommissionAction;
  /** Savings goal of the wish ticket. */
  goal?: { thumbnail: string; have: number; need: number };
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

const levelName = (id: number) => { const name = LEVELS.find(level => level.id === id)?.name; return name ? localLevelName(name) : undefined; };
/** 「name」 after a level number, or nothing when the level has no name. */
const quoted = (id: number) => (levelName(id) ? t('「{name}」', { name: levelName(id)! }) : '');
const building = (remaining: number, total: number) => t('再完成 {n} 次配送就能完工（{done}/{total}）', { n: remaining, done: total - remaining, total });

/** Highest playable level (delivered or the current one) whose order asks for this parcel colour. */
export function levelForColor(color: Color, source: Pick<CommissionSource, 'completedLevelIds' | 'lastLevelId'>): number | null {
  const reach = Math.max(source.lastLevelId, ...source.completedLevelIds, 1);
  const candidates = LEVELS.filter(level => level.id <= reach &&
    level.objectives.some(objective => objective.type === 'collectColor' && objective.color === color));
  return candidates.length ? candidates[candidates.length - 1]!.id : null;
}

/** Main-line target: the Continue level (§3.3), not the last level played. */
const mainLevel = (source: Pick<CommissionSource, 'completedLevelIds'>) => continueLevelId(source.completedLevelIds);

function houseCommission(source: CommissionSource): Commission {
  const status = expansionStatus(source);
  const last = mainLevel(source);
  const play = { type: 'level', id: last } as const;
  if (!status && townUnlocked(source.house.level)) return townCommission(source);
  if (!status) return { id: 'house', tag: t('小屋'), title: t('小屋已全部完工'), detail: t('去布置新房間，或替橘貓換套衣服'), action: { type: 'house' }, ready: false };
  const build = status.construction;
  if (build && build.remaining > 0) {
    return { id: 'house', tag: t('施工中'), title: t('{name}施工中', { name: status.name }), detail: building(build.remaining, build.total), action: play, ready: false };
  }
  if (build) return { id: 'house', tag: t('完工'), title: t('{name}完工了！', { name: status.name }), detail: t('回小屋揭幕新住宅'), action: { type: 'house' }, ready: true };
  if (status.ready) return { id: 'house', tag: t('擴建'), title: t('可以擴建：{name}', { name: status.name }), detail: t('材料與郵票都齊了，回小屋訂購施工'), action: { type: 'house' }, ready: true };
  if (!status.milestone.met) {
    return { id: 'house', tag: t('里程碑'), title: t('擴建 Lv.{n} 等待里程碑', { n: status.level }), detail: t('完成第 {n} 關後才能訂購', { n: status.milestone.level }), action: play, ready: false };
  }
  const rushLeft = status.rush.need - status.rush.have;
  if (rushLeft > 0) {
    const [id, gap] = MATERIALS.map(m => [m, status.materials[m].need - status.materials[m].have] as const).sort((a, b) => b[1] - a[1])[0]!;
    const info = MATERIAL_INFO[id];
    const level = levelForColor(info.color, source) ?? last;
    return { id: 'house', tag: t('材料'), title: t('收集{name} ×{n}', { name: info.name, n: gap }), detail: t('推薦第 {n} 關{name}・同色箱每 5 個得 1 份', { n: level, name: quoted(level) }), action: { type: 'level', id: level }, ready: false };
  }
  if (!status.stamps.met) {
    const retry = [...source.completedLevelIds].sort((a, b) => a - b).find(id => (source.stars[String(id)] ?? 0) < 3);
    return { id: 'house', tag: t('郵票'), title: t('收集郵票 ×{n}', { n: status.stamps.need - status.stamps.have }),
      detail: retry ? t('把第 {n} 關打到 3★ 可得郵票', { n: retry }) : t('新關卡的每顆星都會換到郵票'), action: { type: 'level', id: retry ?? last }, ready: false };
  }
  return { id: 'house', tag: t('金幣'), title: t('金幣還差 {n}', { n: status.coins.need - status.coins.have }), detail: t('首次通關與剩餘步數都會換到金幣'), action: play, ready: false };
}

/** D97: after house Lv.6 the house ticket follows the town's next building. */
function townCommission(source: CommissionSource): Commission {
  const play = { type: 'level', id: mainLevel(source) } as const;
  const build = source.town.construction;
  if (build) {
    const name = TOWN_BUILDINGS[build.building].name;
    return build.remaining > 0
      ? { id: 'house', tag: t('施工中'), title: t('{name}施工中', { name }), detail: building(build.remaining, build.total), action: play, ready: false }
      : { id: 'house', tag: t('完工'), title: t('{name}完工了！', { name }), detail: t('回小鎮揭幕新建築'), action: { type: 'town' }, ready: true };
  }
  const goal = nextTownGoal(source.town);
  const status = goal && buildingStatus(source, goal);
  if (!status) return { id: 'house', tag: t('小鎮'), title: t('小鎮已全部完工'), detail: t('到燈塔看看收藏吧'), action: { type: 'town' }, ready: false };
  const label = status.level > 1 ? `${status.name} Lv.${status.level}` : status.name;
  if (status.ready) return { id: 'house', tag: t('小鎮'), title: t('可以興建：{name}', { name: label }), detail: t('條件都齊了，回小鎮發包施工'), action: { type: 'town' }, ready: true };
  if (!status.dailies.met) return { id: 'house', tag: t('小鎮'), title: t('每日訂單 {have}/{need}', { have: status.dailies.have, need: status.dailies.need }), detail: t('完成每日訂單才能興建{name}', { name: label }), action: { type: 'daily' }, ready: false };
  if (!status.stars.met) {
    const retry = [...source.completedLevelIds].sort((a, b) => a - b).find(id => (source.stars[String(id)] ?? 0) < 3);
    return { id: 'house', tag: t('小鎮'), title: t('星星 {have}/{need}', { have: status.stars.have, need: status.stars.need }), detail: retry ? t('把第 {n} 關打到 3★', { n: retry }) : t('重玩關卡補星星'), action: { type: 'level', id: retry ?? mainLevel(source) }, ready: false };
  }
  return { id: 'house', tag: t('小鎮'), title: t('準備興建{name}', { name: label }), detail: t('收集材料、郵票與金幣'), action: { type: 'town' }, ready: false };
}

/** The wishlist as a delivery: what the next levels are saving up for. */
function wishCommission(source: CommissionSource): Commission | null {
  if (!isUnlocked('shop', source.completedLevelIds)) return null;
  const level = mainLevel(source);
  const wish = currentWish(source);
  if (!wish) {
    const idea = suggestWish(source);
    return idea && { id: 'wish', tag: t('心願'), title: t('替橘貓存「{name}」', { name: idea.name }),
      detail: t('點一下設為心願，出發賺金幣'), action: { type: 'wish', id: idea.id, level }, ready: false,
      goal: { thumbnail: idea.thumbnail!, have: source.wardrobe.coins, need: idea.price } };
  }
  const goal = { thumbnail: wish.thumbnail, have: Math.min(wish.coins, wish.price), need: wish.price };
  if (!wish.gap) return { id: 'wish', tag: t('心願'), title: t('可以買{name}了！', { name: wish.name }), detail: t('金幣存夠了，去百貨帶回家'), action: { type: 'shop' }, ready: true, goal };
  return { id: 'wish', tag: t('心願'), title: t('{name}還差 {n} 金幣', { name: wish.name, n: wish.gap }),
    detail: t('大約再送 {n} 單就買得起', { n: deliveriesLeft(wish.gap) }), action: { type: 'level', id: level }, ready: false, goal };
}

export function commissions(source: CommissionSource, today: string): Commission[] {
  const last = mainLevel(source);
  const upcoming = HOUSE_STAGES.find(stage => stage.milestone > 0 && !source.completedLevelIds.includes(stage.milestone));
  const main: Commission = {
    id: 'main', tag: t('主線'), title: t('第 {n} 關', { n: last }) + (levelName(last) ? `・${levelName(last)}` : ''),
    detail: upcoming ? t('第 {n} 關是擴建里程碑：{name}', { n: upcoming.milestone, name: upcoming.name }) : t('所有擴建里程碑都已抵達'),
    action: { type: 'level', id: last }, ready: false,
  };
  const doneToday = source.dailyDone.includes(today);
  const daily: Commission = {
    id: 'daily', tag: t('每日'), title: doneToday ? t('今日訂單已送達') : t('今日訂單'),
    detail: doneToday ? t('明天會有新的訂單') : t('人人相同的每日挑戰・首次完成得 1 張郵票'),
    action: { type: 'daily' }, ready: !doneToday,
  };
  const wish = wishCommission(source);
  const board = [main, ...(wish ? [wish] : []), houseCommission(source), daily];
  const depotLevel = depotLevelFor(source.town, source.completedLevelIds, today);
  if (depotLevel !== null) {
    const done = depotDoneToday(source.town, today);
    const reward = depotReward(source.town);
    board.push({
      id: 'depot', tag: t('驛站'), title: done ? t('今日驛站委託已完成') : t('驛站委託・第 {n} 關{name}', { n: depotLevel, name: quoted(depotLevel) }),
      detail: done ? t('明天包裹驛站會再派一件') : t('重送一次可得加急章 ×{n}', { n: reward.rush }) + (reward.materials ? t('・各材料 ×{n}', { n: reward.materials }) : ''),
      action: { type: 'level', id: depotLevel }, ready: !done,
    });
  }
  return board;
}
