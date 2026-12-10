import { useGame } from '../state/gameStore';
import { HOUSE_STAGES } from '../cat/houseProgression';
import { stampBalance } from '../cat/materials';
import { finishedTownSite, instantNextBuilding, instantNextStage, resetHouseLevel, resetTown, resetTownDaily, setTestCoins, topUpMaterials, unlockGearPrerequisites } from './houseTest';
import { setTestUnlockAll } from '../data/levels';
import { BUILDING_IDS, TOWN_BUILDINGS } from '../town/townProgression';
import { nextTownGoal, townUnlocked } from '../town/townSave';

/** Floating DEV-only control panel for the house test page (`/house-test`). Pure DOM, never blocks the board. */
export default function HouseTestPanel() {
  const save = useGame(s => s.save);
  const screen = useGame(s => s.screen);
  const { house, wardrobe, progression } = save;
  const stage = HOUSE_STAGES[house.level - 1];
  const building = house.construction;
  const atTop = house.level >= HOUSE_STAGES.length && !building;
  const { goto, openHouseOverview, openTownMap } = useGame.getState();
  const { town } = save;
  const townBuilt = BUILDING_IDS.filter(id => town.levels[id]).map(id => `${TOWN_BUILDINGS[id].name} ${town.levels[id]}`).join('・') || '無';
  const townOpen = townUnlocked(house.level);
  const goal = nextTownGoal(town);

  return <aside className="dev-house-test" aria-label="小屋測試面板">
    <strong>小屋測試 · DEV</strong>
    <dl>
      <div><dt>目前</dt><dd>Lv.{house.level}・{stage?.name}</dd></div>
      <div><dt>金幣</dt><dd>{wardrobe.coins.toLocaleString('zh-Hant')}</dd></div>
      <div><dt>郵票</dt><dd>{stampBalance(save)}</dd></div>
      <div><dt>材料</dt><dd>磚 {progression.materials.brick}・玻 {progression.materials.glass}・木 {progression.materials.wood}・燈 {progression.materials.lamp}・加急 {progression.rush}</dd></div>
      <div><dt>施工</dt><dd>{building ? `Lv.${building.level}・剩 ${building.remaining}/${building.total}` : '無'}</dd></div>
      <div><dt>小鎮</dt><dd>{townOpen ? townBuilt : '小屋 Lv.6 後開放'}</dd></div>
      {town.construction && <div><dt>小鎮施工</dt><dd>{TOWN_BUILDINGS[town.construction.building].name} Lv.{town.construction.level}・剩 {town.construction.remaining}/{town.construction.total}</dd></div>}
    </dl>
    <button type="button" onClick={setTestCoins}>金幣設為 1,000,000</button>
    <button type="button" onClick={unlockGearPrerequisites}>解鎖前兩件條件服裝（第 1、2 關）</button>
    <button type="button" onClick={topUpMaterials}>補足材料與郵票</button>
    <button type="button" disabled={atTop} onClick={instantNextStage}>瞬間完成下一階段</button>
    <button type="button" onClick={resetHouseLevel}>重置小屋到 Lv.1</button>
    <button type="button" disabled={!townOpen || !goal} onClick={instantNextBuilding}>小鎮：瞬間完成下一棟</button>
    <button type="button" disabled={!townOpen || !goal || !!town.construction} onClick={finishedTownSite}>小鎮：下一棟完工待揭幕</button>
    <button type="button" onClick={resetTownDaily}>小鎮：重置今日領取</button>
    <button type="button" onClick={resetTown}>小鎮：全部重置</button>
    <button type="button" onClick={() => setTestUnlockAll(true)}>關卡：本次全部開放（不存檔）</button>
    <div className="dev-house-test-nav">
      <button type="button" onClick={() => goto('cat')} disabled={screen === 'cat'}>貓咪小屋</button>
      <button type="button" onClick={() => goto('shop')} disabled={screen === 'shop'}>森林百貨</button>
      <button type="button" onClick={() => openHouseOverview()}>住宅總覽</button>
      <button type="button" onClick={() => goto('home')}>首頁</button>
      <button type="button" disabled={!townOpen} onClick={() => openTownMap()}>森林小鎮</button>
    </div>
  </aside>;
}
