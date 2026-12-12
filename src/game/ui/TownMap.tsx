import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../state/gameStore';
import { BUILDING_IDS, TOWN_BUILDINGS, maxBuildingLevel, type BuildingId } from '../town/townProgression';
import {
  bakeryGift, buildingLevel, buildingStatus, canClaimBakery, depotDoneToday, depotLevelFor, depotReward, nextTownGoal, nightUnlocked,
  parkBackdrops, totalStars,
} from '../town/townSave';
import { localDateKey } from '../levelgen';
import { LEVELS } from '../data/levels';
import { ITEMS } from '../cat/catalog';
import { HOUSE_PRODUCTS } from '../cat/houseCatalog';
import { Album } from '../town/AlbumGrid';
import { loadAlbum } from '../town/album';
import { MATERIAL_INFO, MATERIALS } from '../cat/materials';
import { GoalIcon } from './ParcelIcon';
import { hasWebGL } from '../render3d/webgl';
import { playSfx } from '../../shared/audio';
import { Icon } from './kit/Icons';
import { levelName, t } from '../../shared/i18n';

const TownScene = lazy(() => import('../town/TownScene'));
const ParkPhoto = lazy(() => import('../town/ParkPhoto'));

const requireName = (id: BuildingId | 'house', level: number) => id === 'house' ? t('小屋 Lv.{n}', { n: level }) : `${TOWN_BUILDINGS[id].name} Lv.${level}`;

/** One building's stage card: what it adds, its gates and cost, construction and unveiling (spec §3, §5). */
interface PanelActions { onUnveil(id: BuildingId): void; openPhoto(): void; night: boolean; setNight(on: boolean): void; close(): void }

/** What an opened building does today (spec §4): bakery biscuits, depot order, park photos, plants, collection. */
function BuildingFeature({ id, actions }: { id: BuildingId; actions: PanelActions }) {
  const save = useGame(s => s.save);
  const today = localDateKey();
  const level = buildingLevel(save.town, id);
  const [notice, setNotice] = useState('');
  if (level === 0) return null;
  if (id === 'bakery') {
    const ready = canClaimBakery(save.town, today);
    return <div className="town-feature">
      <h4>{t('今日餅乾')}</h4>
      <p>{ready ? t('出爐了！可以領 {n} 份貓掌餅乾。', { n: bakeryGift(save.town) }) : t('今天的餅乾已經領過了，明天再來。')}{t('（目前存糧 {n} 份，在小屋餐區餵食）', { n: save.house.supplies })}</p>
      <button type="button" className="kit-modal-btn primary town-action" disabled={!ready} data-testid="claim-bakery"
        onClick={() => { const n = useGame.getState().claimBakery(today); if (n) { playSfx('win'); setNotice(t('領到 {n} 份貓掌餅乾！', { n })); } }}>
        <Icon name="sparkle" size={18} />{ready ? t('領取餅乾') : t('明天再來')}
      </button>
      {notice && <p className="town-note" role="status">{notice}</p>}
    </div>;
  }
  if (id === 'depot') {
    const pick = depotLevelFor(save.town, save.completedLevelIds, today);
    const done = depotDoneToday(save.town, today);
    const reward = depotReward(save.town);
    const name = pick ? LEVELS.find(l => l.id === pick)?.name : undefined;
    return <div className="town-feature">
      <h4>{t('驛站委託')}</h4>
      {pick === null ? <p>{t('還沒有送過的關卡，先完成一關吧。')}</p> : <>
        <p>{done ? t('今天的驛站委託已完成，明天會再派一件。') : t('今天請重送第 {n} 關{name}，完成可得加急章 ×{rush}{extra}。', { n: pick, name: name ? t('「{name}」', { name: levelName(name) }) : '', rush: reward.rush, extra: reward.materials ? t('、各材料 ×{n}', { n: reward.materials }) : '' })}</p>
        {!done && <button type="button" className="kit-modal-btn primary town-action" onClick={() => { actions.close(); useGame.getState().startLevel(pick); }}>
          <Icon name="truck" size={18} />{t('出發配送')}
        </button>}
      </>}
    </div>;
  }
  if (id === 'park') {
    return <div className="town-feature">
      <h4>{t('帶橘貓出門')}</h4>
      <p>{t('在公園擺姿勢拍照，照片會存進相簿')}{parkBackdrops(save.town).length > 1 ? t('，還可以換季節布景') : ''}{t('。')}</p>
      <button type="button" className="kit-modal-btn primary town-action" data-testid="open-photo" onClick={actions.openPhoto}><Icon name="sparkle" size={18} />{t('拍照去')}</button>
    </div>;
  }
  if (id === 'florist') {
    const plants = HOUSE_PRODUCTS.filter(p => p.town?.building === 'florist');
    return <div className="town-feature">
      <h4>{t('植栽系列')}</h4>
      <ul className="town-plants">{plants.map(p => <li key={p.id} data-open={level >= p.town!.level}>{p.name}<small>{level >= p.town!.level ? t('{n} 金幣', { n: p.price }) : t('Lv.{n} 開放', { n: p.town!.level })}</small></li>)}</ul>
      <button type="button" className="kit-modal-btn primary town-action" onClick={() => { actions.close(); useGame.getState().goto('shop'); }}>
        <Icon name="parcel" size={18} />{t('到森林百貨看植栽')}
      </button>
    </div>;
  }
  const outfits = ITEMS.filter(item => item.id !== 'delivery-parcel');
  const furniture = HOUSE_PRODUCTS.filter(p => p.kind === 'furniture');
  const built = BUILDING_IDS.filter(b => buildingLevel(save.town, b) > 0).length;
  const album = loadAlbum();
  return <div className="town-feature">
    <h4>{t('收藏展示')}</h4>
    <dl className="town-collection">
      <div><dt>{t('配送關卡')}</dt><dd>{save.completedLevelIds.filter(n => n <= LEVELS.length).length} / {LEVELS.length}</dd></div>
      <div><dt>{t('星星')}</dt><dd>{totalStars(save.stars)} / {LEVELS.length * 3}</dd></div>
      <div><dt>{t('每日訂單')}</dt><dd>{save.progression.dailyStamps}</dd></div>
      <div><dt>{t('小鎮建築')}</dt><dd>{built} / {BUILDING_IDS.length}</dd></div>
      <div><dt>{t('服裝配件')}</dt><dd>{save.wardrobe.owned.filter(o => outfits.some(i => i.id === o)).length} / {outfits.length}</dd></div>
      <div><dt>{t('家具種類')}</dt><dd>{furniture.filter(p => (save.house.inventory[p.id] ?? 0) > 0).length} / {furniture.length}</dd></div>
    </dl>
    {nightUnlocked(save.town) ? <label className="town-night"><input type="checkbox" checked={actions.night} onChange={e => actions.setNight(e.target.checked)} />{t('夜晚的小鎮（燈塔點燈）')}</label>
      : <p className="town-note">{t('燈塔擴建到 Lv.2 後可以看夜晚的小鎮。')}</p>}
    <h4>{t('相簿')}</h4>
    <Album album={album} />
  </div>;
}

function BuildingPanel({ id, actions }: { id: BuildingId; actions: PanelActions }) {
  const save = useGame(s => s.save);
  const def = TOWN_BUILDINGS[id];
  const level = buildingLevel(save.town, id);
  const status = buildingStatus(save, id);
  const build = save.town.construction?.building === id ? save.town.construction : null;
  const other = save.town.construction && !build ? TOWN_BUILDINGS[save.town.construction.building].name : null;
  return <section className="town-panel" aria-labelledby="town-building-title">
    <header>
      <small>{level > 0 ? t('目前 Lv.{n}／{max}', { n: level, max: maxBuildingLevel(id) }) : t('尚未興建')}</small>
      <h3 id="town-building-title">{def.name}</h3>
    </header>
    <ol className="town-stages" aria-label={t('建築階段')}>
      {def.stages.map((stage, i) => <li key={i} data-done={level > i}>
        <b>Lv.{i + 1}</b><span>{stage.note}</span>{level > i && <Icon name="check" size={14} />}
      </li>)}
    </ol>
    {build ? <div className="town-build">
      <h4>{t(build.remaining > 0 ? 'Lv.{n} 施工中' : 'Lv.{n} 完工了！', { n: build.level })}</h4>
      <div className="kit-progress tone-gold" role="progressbar" aria-label={t('施工進度')}
        aria-valuemin={0} aria-valuemax={build.total} aria-valuenow={build.total - build.remaining}>
        <span className="kit-progress-fill" style={{ width: `${(build.total - build.remaining) / build.total * 100}%` }} />
      </div>
      <p>{build.remaining > 0 ? t('再完成 {n} 次配送（任何關卡、重玩或每日訂單都算）就能完工。', { n: build.remaining }) : t('鷹架拆好了，為新建築揭幕吧！')}</p>
      {build.remaining === 0 && <button type="button" className="kit-modal-btn primary town-action town-unveil"
        onClick={() => { if (useGame.getState().finishTownConstruction()) { playSfx('win'); actions.onUnveil(id); } }}>
        <Icon name="sparkle" size={18} />{t('完工揭幕')}
      </button>}
    </div> : !status ? <p className="town-done">{t('{name}已全部擴建完成。', { name: def.name })}</p> : <div className="town-build">
      <h4>{level > 0 ? t('擴建到 Lv.{n}', { n: status.level }) : t('開幕施工')}</h4>
      <dl className="town-gates">
        <div data-met={status.requires.met}><dt>{t('前置')}</dt><dd>{requireName(status.requires.building, status.requires.level)}</dd></div>
        {status.stars.need > 0 && <div data-met={status.stars.met}><dt>{t('星星')}</dt><dd>{status.stars.have} / {status.stars.need}</dd></div>}
        {status.dailies.need > 0 && <div data-met={status.dailies.met}><dt>{t('每日訂單')}</dt><dd>{status.dailies.have} / {status.dailies.need}</dd></div>}
        <div data-met={status.stampsNeed.met}><dt>{t('郵票')}</dt><dd>{status.stampsNeed.have} / {status.stampsNeed.need}</dd></div>
        <div data-met={status.coins.met}><dt>{t('金幣')}</dt><dd>{status.coins.need}</dd></div>
        <div><dt>{t('施工')}</dt><dd>{t('之後配送 {n} 次', { n: def.stages[level]!.buildDeliveries })}</dd></div>
      </dl>
      <ul className="town-materials" aria-label={t('建築材料')}>
        {MATERIALS.map(m => {
          const { have, need } = status.materials[m];
          // D119: icon + count; the name is the tooltip and the screen-reader text, so "9 / 20" never wraps
          return <li key={m} data-met={have >= need} title={MATERIAL_INFO[m].name}>
            <GoalIcon type="collectColor" color={MATERIAL_INFO[m].color} size={22} />
            <span className="sr-only">{MATERIAL_INFO[m].name}</span><b>{have}/{need}</b>
          </li>;
        })}
        <li data-met={status.rush.met} title={t('加急章')}><Icon name="sparkle" size={18} /><span className="sr-only">{t('加急章')}</span>
          <b>{status.rush.have}{status.rush.need ? `/${status.rush.need}` : ''}</b></li>
      </ul>
      {status.slotBusy && <p className="town-note">{other ? t('{name}正在施工', { name: other }) : t('小屋正在施工')}{t('，一次只能蓋一處。')}</p>}
      <button type="button" className="kit-modal-btn primary town-action" disabled={!status.ready}
        onClick={() => { if (useGame.getState().orderBuilding(id, status.level)) playSfx('win'); }}>
        <Icon name="home" size={18} />{level > 0 ? t('確認擴建') : t('發包施工')}
      </button>
    </div>}
    <BuildingFeature id={id} actions={actions} />
  </section>;
}

/** 森林小鎮 dialog from the home screen (shown after house Lv.6, DECISIONS D97). */
export function TownMap({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const save = useGame(s => s.save);
  const show3d = save.graphicsQuality !== '2d' && hasWebGL();
  const [selected, setSelected] = useState<BuildingId>(() => nextTownGoal(save.town) ?? 'bakery');
  const [focus, setFocus] = useState(false);
  const [night, setNight] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [revealing, setRevealing] = useState<BuildingId | null>(null);
  const actions: PanelActions = {
    onUnveil: id => { if (!save.reducedMotion && show3d) setRevealing(id); },
    openPhoto: () => setPhoto(true),
    night, setNight, close,
  };
  useEffect(() => { ref.current?.showModal(); }, []);
  const open = useMemo(() => new Set(BUILDING_IDS.filter(id => buildingLevel(save.town, id) === 0 && buildingStatus(save, id)?.requires.met)), [save]);
  const built = BUILDING_IDS.filter(id => buildingLevel(save.town, id) > 0).length;
  return <dialog ref={ref} onClose={close} className="town-map" aria-labelledby="town-title" data-testid="town-map">
    <header className="town-head">
      <div><small>{t('森林小鎮・已開幕 {n}/{total}', { n: built, total: BUILDING_IDS.length })}</small><h2 id="town-title">{t('森林郵務小鎮')}</h2></div>
      <button type="button" aria-label={t('關閉森林小鎮')} onClick={close}>×</button>
    </header>
    {photo ? <div className="town-body town-body-photo">
      <Suspense fallback={<div className="town-scene" role="status">{t('正在前往森林公園…')}</div>}>
        {show3d ? <ParkPhoto close={() => setPhoto(false)} /> : <p>{t('拍照需要 3D 畫面（目前是 2D 畫質）。')}</p>}
      </Suspense>
    </div> : <div className="town-body">
      {show3d ? <div className="town-stage">
        <Suspense fallback={<div className="town-scene" role="status">{t('正在搭建小鎮…')}</div>}>
          <TownScene houseLevel={save.house.level} town={save.town} open={open} selected={selected} onSelect={setSelected}
            focus={focus ? selected : null} night={night && nightUnlocked(save.town)} revealing={revealing} onRevealDone={() => setRevealing(null)} />
        </Suspense>
        <button type="button" className="town-zoom" aria-pressed={focus} onClick={() => setFocus(f => !f)}>
          {focus ? t('看全鎮') : t('放大{name}', { name: TOWN_BUILDINGS[selected].name })}
        </button>
      </div> : <nav className="town-scene town-list" aria-label={t('小鎮建地')}>
        {BUILDING_IDS.map(id => <button key={id} type="button" aria-pressed={selected === id} onClick={() => setSelected(id)}>
          {TOWN_BUILDINGS[id].name}<small>{buildingLevel(save.town, id) ? `Lv.${buildingLevel(save.town, id)}` : t('預定建地')}</small>
        </button>)}
      </nav>}
      <BuildingPanel id={selected} actions={actions} />
    </div>}
  </dialog>;
}
