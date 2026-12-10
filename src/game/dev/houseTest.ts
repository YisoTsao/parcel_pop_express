import { useGame } from '../state/gameStore';
import { writeSave, type SaveData } from '../../shared/storage';
import { HOUSE_STAGES, type RoomId } from '../cat/houseProgression';
import { DEFAULT_FURNITURE } from '../cat/houseCatalog';
import { sanitizeHouse } from '../cat/houseSave';
import { MATERIALS } from '../cat/materials';
import { buildingLevel, defaultTown, nextTownGoal } from '../town/townSave';
import { stageAfter } from '../town/townProgression';

/**
 * House test page helpers (DEV only, `/house-test` on localhost). These write the save directly
 * and bypass build costs, milestones, materials, stamps and construction deliveries. They never
 * run in production: HouseTestPanel is only imported when import.meta.env.DEV is true.
 */
export const TEST_COINS = 1_000_000;
const TEST_STOCK = 99;
/** Campaign levels that gate the first two shop items (bell-collar: 1, round-glasses: 2). */
const GEAR_UNLOCK_LEVELS = [1, 2];

const commit = (patch: Partial<SaveData>) => {
  const save = { ...useGame.getState().save, ...patch };
  writeSave(save);
  useGame.setState({ save });
};

/** 金幣設為 1,000,000 */
export function setTestCoins() {
  const { save } = useGame.getState();
  commit({ wardrobe: { ...save.wardrobe, coins: TEST_COINS } });
}

/** 補足材料、加急章與郵票（只用於測試正常擴建流程） */
export function topUpMaterials() {
  const { save } = useGame.getState();
  const materials = { ...save.progression.materials };
  for (const id of MATERIALS) materials[id] = Math.max(materials[id], TEST_STOCK);
  commit({ progression: { ...save.progression, materials, rush: Math.max(save.progression.rush, TEST_STOCK), dailyStamps: save.progression.dailyStamps + TEST_STOCK } });
}

/** 讓前兩件條件服裝（鈴鐺項圈、圓框眼鏡）可直接買：把第 1、2 關記為完成。 */
export function unlockGearPrerequisites() {
  const { save } = useGame.getState();
  const completedLevelIds = [...new Set([...save.completedLevelIds, ...GEAR_UNLOCK_LEVELS])].sort((a, b) => a - b);
  commit({ completedLevelIds });
}

/** 瞬間完成下一階段（跳過里程碑、費用、材料與施工次數）。若正在施工則直接完工。 */
export function instantNextStage(): boolean {
  const { save } = useGame.getState();
  const { house } = save;
  const level = house.construction?.level ?? house.level + 1;
  const stage = HOUSE_STAGES[level - 1];
  if (!stage) return false;
  const otherRooms = { ...house.otherRooms };
  for (const room of stage.rooms) {
    if (room !== house.activeRoom && !otherRooms[room]) otherRooms[room] = { layout: [], placed: { ...DEFAULT_FURNITURE } };
  }
  commit({ house: { ...house, level, construction: null, otherRooms } });
  return true;
}

/** 重置建築回到 Lv.1（保留金幣、衣櫃、已買的家具庫存與材料）。 */
export function resetHouseLevel() {
  const { save } = useGame.getState();
  const house = sanitizeHouse({ ...save.house, version: 5, level: 1, activeRoom: 'living' as RoomId, otherRooms: {}, construction: null });
  commit({ house });
}

/** 小鎮：瞬間完成下一棟（施工中則直接完工；否則依序把第一個還能升級的建築 +1）。跳過門檻與費用。 */
export function instantNextBuilding(): boolean {
  const { save } = useGame.getState();
  const goal = nextTownGoal(save.town);
  if (!goal) return false;
  const level = save.town.construction?.level ?? buildingLevel(save.town, goal) + 1;
  commit({ town: { ...save.town, levels: { ...save.town.levels, [goal]: level }, construction: null } });
  return true;
}

/** 小鎮：讓下一棟進入「施工完成、等待揭幕」狀態（測試揭幕按鈕與結算畫面）。 */
export function finishedTownSite(): boolean {
  const { save } = useGame.getState();
  const goal = nextTownGoal(save.town);
  if (!goal || save.town.construction) return false;
  const level = buildingLevel(save.town, goal) + 1;
  const total = stageAfter(goal, level - 1)!.buildDeliveries;
  commit({ town: { ...save.town, construction: { building: goal, level, remaining: 0, total } } });
  return true;
}

/** 小鎮：清空所有建築與施工。 */
export function resetTown() {
  commit({ town: defaultTown() });
}

/** 小鎮：清除今日的麵包坊領取與驛站委託紀錄（測試每日功能）。 */
export function resetTownDaily() {
  const { save } = useGame.getState();
  commit({ town: { ...save.town, lastClaim: {} } });
}
