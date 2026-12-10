import { lazy, Suspense, useEffect, useRef } from 'react';
import { useGame } from '../state/gameStore';
import { HOUSE_STAGES, ROOM_NAMES, stageOf, type RoomId } from '../cat/houseProgression';
import { houseThumbnail } from '../cat/houseCatalog';
import { expansionStatus } from '../cat/houseSave';
import { MATERIAL_INFO, MATERIALS } from '../cat/materials';
import { GoalIcon } from './ParcelIcon';
import { hasWebGL } from '../render3d/webgl';
import { playSfx } from '../../shared/audio';
import { Icon } from './kit/Icons';
import { localizeRecord, t } from '../../shared/i18n';

const HouseLotScene = lazy(() => import('../cat/HouseLotScene'));

/** What each stage adds, shown on the route stamps (GAME_LOOP_REDESIGN §5.3). */
const STAGE_NOTES: Record<string, string> = localizeRecord(Object.fromEntries(['客廳與小庭院', '客廳加寬・牆面吊掛', '新增臥室・閣樓窗', '新增遊戲室塔樓', '新增花園與池塘', '路燈步道連到郵局'].entries()));

export function HouseSilhouette({ level }: { level: number }) {
  return <img className="house-exterior" src={houseThumbnail("cottage-level-" + level)} alt="" />;
}

type StampState = 'done' | 'current' | 'building' | 'next' | 'locked';

export function HouseOverview({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const save = useGame(s => s.save);
  const { house, graphicsQuality } = save;
  const status = expansionStatus(save);
  const build = house.construction;
  const stage = stageOf(house.level);
  const next = HOUSE_STAGES[house.level];
  const show3d = graphicsQuality !== '2d' && hasWebGL();
  useEffect(() => { ref.current?.showModal(); }, []);
  const stampState = (index: number): StampState =>
    index + 1 < house.level ? 'done' : index + 1 === house.level ? 'current' : index === house.level && house.construction ? 'building'
      : index === house.level && HOUSE_STAGES[index]!.released ? 'next' : 'locked';

  return <dialog ref={ref} onClose={close} className="house-overview" aria-labelledby="house-title">
    <header className="house-overview-head">
      <div><small>{t('住宅總覽')} · Lv.{house.level}</small><h2 id="house-title">{stage.name}</h2></div>
      <button aria-label={t('關閉住宅總覽')} onClick={close}>×</button>
    </header>
    <div className="house-overview-body">
      <figure className="house-lot">
        {show3d ? <Suspense fallback={<div className="house-lot-view" role="status">{t('正在搭建住宅模型…')}</div>}>
          <HouseLotScene level={house.level} next={next?.released ? house.level + 1 : null} upcoming={next && !next.released ? house.level + 1 : null} />
        </Suspense> : <div className="house-transition"><HouseSilhouette level={house.level}/>{next?.released && <><span aria-hidden="true">→</span><HouseSilhouette level={house.level + 1}/></>}</div>}
        {next && <figcaption><i className="house-key solid" />{t('目前住宅')}{next.released
          ? <><i className="house-key ghost" />{t('下一階段藍圖')}<i className="house-key site" />{t('工地')}</>
          : <><i className="house-key stakes" />{t('預定建地・敬請期待')}</>}</figcaption>}
      </figure>

      <div className="house-plan">
        <ol className="house-route" aria-label={t('擴建路線')}>
          {HOUSE_STAGES.map((item, index) => {
            const state = stampState(index);
            return <li key={item.name} data-state={state}>
              <span className="house-stamp" aria-hidden="true">{state === 'done' ? <Icon name="check" size={16} /> : index + 1}</span>
              <span className="house-route-text">
                <strong>{`Lv.${index + 1}・${item.name}`}</strong>
                <small>{STAGE_NOTES[index]}</small>
              </span>
              <em>{state === 'done' ? t('已完成') : state === 'current' ? t('目前') : state === 'building' ? t('施工中') : state === 'next' ? t('第 {n} 關後', { n: item.milestone }) : t('第 {n} 關', { n: item.milestone })}</em>
            </li>;
          })}
        </ol>

        <div className="house-rooms" role="group" aria-label={t('房間')}>
          {(Object.keys(ROOM_NAMES) as RoomId[]).map(id => {
            const unlocked = stage.rooms.includes(id);
            const at = 1 + HOUSE_STAGES.findIndex(s => s.rooms.includes(id));
            return <button key={id} type="button" disabled={!unlocked} data-current={house.activeRoom === id}
              aria-label={unlocked ? t('進入{name}', { name: ROOM_NAMES[id] }) : t('{name}尚未解鎖', { name: ROOM_NAMES[id] })}
              onClick={() => { if (id !== house.activeRoom) useGame.getState().enterRoom(id); close(); }}>
              <strong>{ROOM_NAMES[id]}</strong>
              <small>{unlocked ? id === house.activeRoom ? t('所在房間') : t('進入') : 'Lv.' + at}</small>
            </button>;
          })}
        </div>

        {next?.released && build ? <section className="house-next house-building" aria-label={t('施工進度')}>
          <h3>{t(build.remaining > 0 ? '{name}施工中' : '{name}完工了！', { name: next.name })}</h3>
          <div className="kit-progress tone-gold house-build-progress" role="progressbar" aria-label={t('施工進度')}
            aria-valuemin={0} aria-valuemax={build.total} aria-valuenow={build.total - build.remaining}>
            <span className="kit-progress-fill" style={{ width: `${(build.total - build.remaining) / build.total * 100}%` }} />
          </div>
          <p>{build.remaining > 0
            ? t('工人正在施工：再完成 {n} 次配送（任何關卡、重玩或每日訂單都算）就能完工。', { n: build.remaining })
            : t('鷹架拆好了，為新住宅揭幕吧！')}</p>
          {build.remaining === 0 && <button className="cat-primary house-build" onClick={() => { if (useGame.getState().finishConstruction()) playSfx('win'); }}>
            <Icon name="sparkle" size={18} />{t('完工揭幕')}
          </button>}
        </section> : next?.released ? <section className="house-next">
          <h3>{t('擴建為{name}', { name: next.name })}</h3>
          <p>{STAGE_NOTES[house.level]}{t('。')}{next.rooms.length > stage.rooms.length ? t('新房間可自由布置與切換。') : t('新增的區域會出現在建地上。')}</p>
          <dl>
            <div data-met={status?.milestone.met}><dt>{t('里程碑')}</dt><dd>{t('完成第 {n} 關', { n: next.milestone })}</dd></div>
            <div><dt>{t('施工')}</dt><dd>{t('之後再配送 {n} 次', { n: next.buildDeliveries })}</dd></div>
            <div data-met={status?.stamps.met}><dt>{t('郵票')}</dt><dd>{status?.stamps.have ?? 0} / {next.stamps}</dd></div>
            <div data-met={status?.coins.met}><dt>{t('擴建費用')}</dt><dd>{t('{n} 金幣', { n: next.price })}</dd></div>
          </dl>
          {status && <ul className="house-materials" aria-label={t('擴建材料')}>
            {MATERIALS.map(id => {
              const { have, need } = status.materials[id];
              return <li key={id} data-met={have >= need}>
                <GoalIcon type="collectColor" color={MATERIAL_INFO[id].color} size={26} />
                <span>{MATERIAL_INFO[id].name}</span><b>{have} / {need}</b>
              </li>;
            })}
            <li data-met={status.rush.met} className="house-rush">
              <Icon name="sparkle" size={20} /><span>{t('加急章')}</span><b>{status.rush.have}{status.rush.need ? t(' / 需 {n}', { n: status.rush.need }) : ''}</b>
            </li>
          </ul>}
          <p className="house-hint">{t('同色貨箱每清 5 個得 1 份材料；單回合 3 連鎖得加急章，可抵任何材料。郵票來自每關星級、每日訂單與章節完成。')}</p>
          <button className="cat-primary house-build" disabled={!status?.ready}
            onClick={() => { if (useGame.getState().expandHouse(house.level)) playSfx('win'); }}><Icon name="home" size={18} />{t('確認擴建')}</button>
        </section> : <p className="house-next">{t('小屋已全部擴建完成，去布置新的房間吧！')}</p>}
      </div>
    </div>
  </dialog>;
}
