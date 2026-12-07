import { Component, lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { hasWebGL } from '../render3d/webgl';
import { useGame } from '../state/gameStore';
import { CHARACTER, cleanLook, DEFAULT_LOOK, ITEMS, SLOT_LABELS, type Item, type Slot, type Loadout } from '../cat/catalog';
import { MAX_COLLECTION, MAX_LOOK_NAME } from '../cat/wardrobeSave';
import type { CatActivity } from '../cat/catAnimation';
import { PostalIconButton } from './kit';
import '../../styles/cat.css';

const CatPreview = lazy(() => import('../cat/CatPreview'));
type Room = 'cabin' | 'shop' | 'wardrobe';

const ROOMS = { cabin: '貓咪小屋', shop: '商店', wardrobe: '衣櫃' } as const;
const ACTIVITIES: [CatActivity, string][] = [['walking', '走路'], ['sitting', '坐下'], ['sleeping', '睡覺'], ['idle', '起身'], ['eating', '吃飯'], ['happy', '開心']];

function Portrait({ label }: { label: string }) {
  return <div className="cat-portrait">
    <img src={CHARACTER.portrait} alt="橘貓的預設造型" />
    <span role="status">{label}</span>
  </div>;
}

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <Portrait label="3D 預覽載入失敗" /> : this.props.children;
  }
}

export default function CatRoom() {
  const wardrobe = useGame(state => state.save.wardrobe);
  const graphics = useGame(state => state.save.graphicsQuality);
  const { goto, buyCatItem, saveCatLook, deleteCatLook } = useGame.getState();
  const [room, setRoom] = useState<Room>('cabin');
  const [draft, setDraft] = useState<Loadout>(wardrobe.equipped);
  const [filter, setFilter] = useState<Slot | 'all'>('all');
  const [activity, setActivity] = useState<{ kind: CatActivity }>({ kind: 'idle' });
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [previewError, setPreviewError] = useState(false);
  const onAssetError = useCallback(() => setPreviewError(true), []);
  const show3d = graphics !== '2d' && hasWebGL();
  const displayed = room === 'cabin' ? wardrobe.equipped : draft;
  const unowned = Object.values(draft).some(id => !wardrobe.owned.includes(id));
  const products = ITEMS.filter(item => (room === 'shop' || wardrobe.owned.includes(item.id)) && (filter === 'all' || filter === item.slot));
  const slots = [...new Set(ITEMS.filter(item => room === 'shop' || wardrobe.owned.includes(item.id)).map(item => item.slot))];

  const preview = (item: Item) => {
    setPreviewError(false);
    setDraft(before => ({ ...before, [item.slot]: item.id }));
    setNotice(wardrobe.owned.includes(item.id) ? `已試穿「${item.name}」` : `正在試穿「${item.name}」`);
  };

  const remove = (slot: Slot) => {
    setPreviewError(false);
    setDraft(before => {
      const next = { ...before };
      delete next[slot];
      return next;
    });
    setNotice('');
  };

  return (
    <main className="screen cat-room">
      <header className="cat-top">
        <PostalIconButton icon="back" label="返回首頁" onClick={() => goto('home')} />
        <h1>貓咪小屋</h1>
        <div className="cat-wallet" aria-label={`${wardrobe.coins} 金幣`}><span aria-hidden>✦</span> {wardrobe.coins}</div>
      </header>
      <div className="cat-room-layout">
        <div className="cat-showcase">
          <div className="cat-window">
            {show3d ? (
              <PreviewBoundary>
                <Suspense fallback={<Portrait label="正在載入 3D 預覽…" />}>
                  <CatPreview look={displayed} cabin={room === 'cabin'} activity={activity} onAssetError={onAssetError} />
                </Suspense>
              </PreviewBoundary>
            ) : <Portrait label="目前使用靜態角色預覽" />}
          </div>
          {room === 'cabin' && show3d && (
            <div className="cat-actions" role="group" aria-label="和橘貓互動">
              {ACTIVITIES.map(([kind, title]) => (
                <button type="button" key={kind} onClick={() => setActivity({ kind })}>{title}</button>
              ))}
            </div>
          )}
        </div>
        <section className="cat-panel" aria-label={ROOMS[room]}>
          <nav className="cat-tabs" aria-label="橘貓選單">
            {(Object.keys(ROOMS) as Room[]).map(tab => (
              <button type="button" key={tab} aria-pressed={room === tab} onClick={() => {
                if (tab === 'wardrobe' && unowned) setDraft(cleanLook(draft, new Set(wardrobe.owned)));
                setFilter('all');
                setNotice('');
                setPreviewError(false);
                setRoom(tab);
              }}>{tab === 'cabin' ? '小屋' : ROOMS[tab]}</button>
            ))}
          </nav>
          {room === 'cabin' ? (
            <section className="cat-panel-body">
              <h2>身上的裝備</h2>
              <ul className="cat-equipped">
                {Object.entries(wardrobe.equipped).map(([slot, id]) => (
                  <li key={slot}><span>{SLOT_LABELS[slot as Slot]}</span> {ITEMS.find(item => item.id === id)?.name}</li>
                ))}
                {!Object.keys(wardrobe.equipped).length && <li>目前未穿戴裝備</li>}
              </ul>
            </section>
          ) : (
            <section className="cat-panel-body">
              <div className="cat-panel-title">
                <h2>{room === 'shop' ? '商品' : '已擁有'}</h2>
                <select aria-label="依裝備部位篩選" value={filter} onChange={event => setFilter(event.target.value as Slot | 'all')}>
                  <option value="all">所有部位</option>
                  {slots.map(slot => <option key={slot} value={slot}>{SLOT_LABELS[slot]}</option>)}
                </select>
              </div>
              {products.length === 0 && <p>衣櫃目前沒有裝備。</p>}
              <ul className="cat-products">
                {products.map(item => {
                  const owned = wardrobe.owned.includes(item.id);
                  const selected = draft[item.slot] === item.id;
                  return <li key={item.id} className="cat-product" data-selected={selected}>
                    <div className="cat-product-info">
                      {item.thumbnail && <img src={item.thumbnail} alt="" width="62" height="62" loading="lazy" />}
                      <div><small>{SLOT_LABELS[item.slot]}</small><h3>{item.name}</h3><p>{item.description}</p></div>
                    </div>
                    <div className="cat-product-actions">
                      <button type="button" aria-label={`${selected ? '卸下' : '試穿'}${item.name}`} onClick={() => selected ? remove(item.slot) : preview(item)}>{selected ? '卸下' : '試穿'}</button>
                      {owned ? <span>已擁有</span> : (
                        <button type="button" aria-label={`購買${item.name}，${item.price} 金幣`} disabled={wardrobe.coins < item.price} onClick={() => {
                          if (buyCatItem(item.id)) {
                            preview(item);
                            setNotice(`已購買「${item.name}」`);
                          }
                        }}>購買 · {item.price}</button>
                      )}
                    </div>
                  </li>;
                })}
              </ul>
              <div className="cat-actions cat-save">
                <button type="button" onClick={() => { setDraft(DEFAULT_LOOK); setPreviewError(false); setNotice('已還原預設預覽'); }}>還原預設</button>
                <button type="button" className="cat-primary" disabled={unowned} onClick={() => {
                  if (saveCatLook(draft)) setNotice('裝備已儲存');
                }}>儲存裝備</button>
              </div>
              {unowned && <p className="cat-hint">購買試穿中的商品後即可儲存。</p>}
              {room === 'wardrobe' && (
                <div className="cat-collection">
                  <h2>套裝收藏</h2>
                  <ul className="cat-equipped">
                    {wardrobe.collection.map(look => <li key={look.name}>
                      <button type="button" onClick={() => { setDraft(look.slots); setPreviewError(false); setNotice(`已套用「${look.name}」的預覽`); }}>{look.name}</button>
                      <button type="button" aria-label={`刪除套裝 ${look.name}`} onClick={() => { deleteCatLook(look.name); setNotice('已刪除套裝'); }}>×</button>
                    </li>)}
                  </ul>
                  <form className="cat-collection-form" onSubmit={event => {
                    event.preventDefault();
                    if (saveCatLook(draft, name)) { setNotice('套裝已收藏'); setName(''); }
                    else setNotice(`最多收藏 ${MAX_COLLECTION} 套造型，可覆寫同名套裝。`);
                  }}>
                    <input aria-label="套裝名稱" placeholder="套裝名稱" value={name} maxLength={MAX_LOOK_NAME} onChange={event => setName(event.target.value)} />
                    <button type="submit" disabled={!name.trim() || unowned}>收藏目前造型</button>
                  </form>
                </div>
              )}
            </section>
          )}
          <p className="cat-notice" role="status">{previewError ? '裝備預覽載入失敗，請重新試穿。' : notice}</p>
        </section>
      </div>
    </main>
  );
}
