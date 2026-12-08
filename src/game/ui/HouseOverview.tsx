import { useEffect, useRef } from 'react';
import { useGame } from '../state/gameStore';
import { HOUSE_STAGES, ROOM_NAMES, roomWidth, stageOf, type RoomId } from '../cat/houseProgression';
import { houseThumbnail } from '../cat/houseCatalog';
import { playSfx } from '../../shared/audio';

export function HouseSilhouette({ level }: { level: number }) {
  return <img className="house-exterior" src={houseThumbnail("cottage-level-" + level)} alt="" />;
}

export function HouseOverview({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { house, wardrobe, completedLevelIds } = useGame(s => s.save);
  const stage = stageOf(house.level);
  const next = HOUSE_STAGES[house.level];
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onClose={close} className="house-overview" aria-labelledby="house-title">
    <header><div><small>住宅總覽 · Lv.{house.level}</small><h2 id="house-title">{stage.name}</h2></div><button aria-label="關閉住宅總覽" onClick={close}>×</button></header>
    <div className="house-roof" aria-hidden="true"><i/></div>
    <div className="house-cutaway" key={house.level}>
      {(Object.keys(ROOM_NAMES) as RoomId[]).map(id => {
        const unlocked = stage.rooms.includes(id);
        const room = house.activeRoom === id ? house : house.otherRooms[id];
        const furniture = room?.layout.filter(item => !item.mount).slice(0, 3) ?? [];
        return <button key={id} disabled={!unlocked} aria-label={unlocked ? '進入' + ROOM_NAMES[id] : ROOM_NAMES[id] + '尚未解鎖'}
          onClick={() => { if (id !== house.activeRoom) useGame.getState().enterRoom(id); close(); }}>
          <div className="room-miniature" aria-hidden="true"><i/>{furniture.map(item => <img key={item.id} src={houseThumbnail(item.productId)} alt=""/>)}</div>
          <span>{ROOM_NAMES[id]} · {unlocked ? id === house.activeRoom ? '所在房間' : '進入' : 'Lv.' + (1 + HOUSE_STAGES.findIndex(s => s.rooms.includes(id)))}</span>
        </button>;
      })}
    </div>
    {next?.released ? <section>
      <div className="house-transition"><HouseSilhouette level={house.level}/><span aria-hidden="true">→</span><HouseSilhouette level={house.level + 1}/><h3>擴建為{next.name}</h3></div>
      <p>{next.rooms.length > stage.rooms.length ? '新增獨立臥室，可自由布置與切換房間。' : '客廳向東延伸，可添購森林閱讀沙發。'}</p>
      <dl><div><dt>新增面積</dt><dd>{next.rooms.reduce((sum,id) => sum + roomWidth(house.level + 1,id)*7,0) - stage.rooms.reduce((sum,id) => sum + roomWidth(house.level,id)*7,0)} 平方單位</dd></div><div><dt>配送站</dt><dd>{completedLevelIds.length} / {next.deliveries}</dd></div><div><dt>每房容量</dt><dd>{next.capacity} 件</dd></div><div><dt>擴建費用</dt><dd>{next.price} 金幣</dd></div></dl>
      <button className="cat-primary" disabled={completedLevelIds.length < next.deliveries || wardrobe.coins < next.price}
        onClick={() => { if (useGame.getState().expandHouse(house.level)) playSfx('win'); }}>確認擴建</button>
    </section> : <p>目前已完成所有開放的住宅擴建。</p>}
  </dialog>;
}
