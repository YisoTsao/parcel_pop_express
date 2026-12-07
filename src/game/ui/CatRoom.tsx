import { Component, lazy, Suspense, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { hasWebGL } from '../render3d/webgl';
import { useGame } from '../state/gameStore';
import { CHARACTER, cleanLook, DEFAULT_LOOK, ITEMS, ITEMS_BY_ID, SLOT_LABELS, type Item, type Slot, type Loadout } from '../cat/catalog';
import { MAX_COLLECTION, MAX_LOOK_NAME } from '../cat/wardrobeSave';
import type { CatActivity } from '../cat/catAnimation';
import type { HouseRequest } from '../cat/CatPreview';
import { FURNITURE_SLOTS, HOUSE_PRODUCTS, ROOMS, SHOP_CATEGORIES, houseCategory, houseThumbnail, type FurnitureSlot, type HouseProduct, type ShopCategory } from '../cat/houseCatalog';
import { isHouseOwned } from '../cat/houseSave';
import { goThroughCabinDoor } from '../cat/cabinNavigation';
import { PostalIconButton } from './kit';
import { Icon, type IconName } from './kit/Icons';
import '../../styles/cat.css';

const CatPreview = lazy(() => import('../cat/CatPreview'));
type Mode = 'life' | 'decorate' | 'wardrobe' | 'shop';
const MODES: { id: Mode; name: string; icon: IconName }[] = [
  { id: 'life', name: '生活模式', icon: 'paw' },
  { id: 'decorate', name: '布置模式', icon: 'home' },
  { id: 'wardrobe', name: '換裝模式', icon: 'bookmark' },
  { id: 'shop', name: '森林百貨', icon: 'parcel' },
];
const ACTIVITIES: [CatActivity, string][] = [['walking', '走路'], ['sitting', '坐下'], ['sleeping', '睡覺'], ['idle', '起身'], ['eating', '吃飯'], ['happy', '開心']];
const ZONE_ACTIONS: Record<FurnitureSlot, [IconName, string, string]> = {
  bed: ['star', '睡窩', '橘貓在睡窩前打盹。'],
  meal: ['paw', '餐碗', '橘貓抵達餐碗。'],
  play: ['sparkle', '玩具', '橘貓向毛線球撲跳。'],
  climb: ['home', '跳台', '橘貓在跳台前玩耍。'],
  wardrobe: ['bookmark', '衣櫃', '橘貓在衣櫃前坐下。'],
  post: ['parcel', '收藏櫃', '橘貓在郵務收藏櫃前坐下。'],
};

function Portrait({ label }: { label: string }) {
  return <div className="cat-portrait">
    <img src={CHARACTER.portrait} alt="橘貓的預設造型" />
    <span role="status">{label}</span>
  </div>;
}

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Portrait label="3D 場景載入失敗" /> : this.props.children; }
}

function Price({ value }: { value: number }) {
  return <span className="cat-price"><Icon name="paw" size={15} />{value.toLocaleString('zh-TW')}</span>;
}

function Product({ thumbnail, name, description, selected, owned, tag, actionLabel, actionText, onAction, buy }: {
  thumbnail: string; name: string; description: string; selected: boolean; owned: boolean;
  tag?: string; actionLabel: string; actionText: string; onAction: () => void;
  buy?: { price: number; disabled: boolean; run: () => void };
}) {
  return <li className="cat-product" data-selected={selected}>
    <button type="button" className="cat-product-preview" title={description} aria-label={actionLabel} aria-pressed={selected} onClick={onAction}>
      <img src={thumbnail} alt="" width="120" height="92" loading="lazy" />
      <strong>{name}</strong>
      {selected && <span className="cat-check"><Icon name="check" size={15} /></span>}
    </button>
    <div className="cat-product-actions">
      {buy && <button type="button" className="cat-buy" aria-label={`購買${name}，${buy.price} 金幣`} disabled={buy.disabled} onClick={buy.run}><Price value={buy.price} />購買</button>}
      {tag ? <small>{tag}</small> : !buy && <small>{selected ? '已選用' : owned ? actionText : '預覽'}</small>}
    </div>
  </li>;
}

const itemCategory = (item: Item): ShopCategory => item.slot === 'outfit' || item.slot === 'head' ? 'clothes' : 'accessories';
const debugEnabled = import.meta.env.DEV && new URLSearchParams(window.location.search).has('catDebug');

export default function CatRoom({ initialMode = 'life' }: { initialMode?: Mode }) {
  const { wardrobe, house, graphicsQuality, completedLevelIds } = useGame(state => state.save);
  const { buyCatItem, buyHouseItem, placeHouseItem, saveCatLook, deleteCatLook, feedBiscuit } = useGame.getState();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [draft, setDraft] = useState<Loadout>(wardrobe.equipped);
  const [category, setCategory] = useState<ShopCategory | 'all'>('all');
  const [filter, setFilter] = useState<Slot | 'all'>('all');
  const [selected, setSelected] = useState<FurnitureSlot | null>(null);
  const [request, setRequest] = useState<HouseRequest | null>(null);
  const [furnishing, setFurnishing] = useState<HouseProduct | null>(null);
  const [detail, setDetail] = useState('');
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [previewError, setPreviewError] = useState(false);
  const [sheet, setSheet] = useState(true);
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [mode, category, filter, selected]);
  const onAssetError = useCallback(() => setPreviewError(true), []);
  const show3d = graphicsQuality !== '2d' && hasWebGL();
  const unowned = Object.values(draft).some(id => !wardrobe.owned.includes(id));
  const merchandise = furnishing?.kind === 'supply' ? furnishing.id : undefined;
  const fitting = mode === 'wardrobe' || (mode === 'shop' && (!furnishing || !!merchandise));
  const shown = furnishing && 'slot' in furnishing ? { ...house.placed, [furnishing.slot]: furnishing.id } : house.placed;
  const changeMode = (next: Mode) => {
    if (next === 'wardrobe') setDraft(cleanLook(draft, new Set(wardrobe.owned)));
    if (next === 'life') setDraft(wardrobe.equipped);
    setSelected(null);
    setRequest(null);
    setFurnishing(null);
    setDetail('');
    setNotice('');
    setPreviewError(false);
    setSheet(true);
    setMode(next);
  };
  const interact = (slot: FurnitureSlot, biscuit = false) => {
    setSelected(slot);
    if (mode === 'decorate') return;
    if (mode !== 'life' || !show3d) return;
    setNotice(`橘貓正走向${ZONE_ACTIONS[slot][1]}…`);
    setRequest({ slot, biscuit });
  };
  const arrive = (result: HouseRequest) => {
    if (!result.slot) return;
    setNotice(result.biscuit && feedBiscuit() ? '橘貓正在享用貓掌餅乾。' : ZONE_ACTIONS[result.slot][2]);
  };
  const preview = (item: Item, remove = false) => {
    setFurnishing(null);
    setPreviewError(false);
    setDetail(item.description);
    setDraft(before => {
      const next = { ...before };
      if (remove) delete next[item.slot];
      else next[item.slot] = item.id;
      return next;
    });
    setNotice(remove ? `已卸下${item.name}` : `正在試穿${item.name}`);
  };
  const previewHouse = (product: HouseProduct) => {
    setDetail(product.description);
    setFurnishing(product.kind === 'bundle' ? null : product);
    if (product.kind === 'bundle') setDraft(before => {
      const next = { ...before };
      for (const id of product.contains) {
        const item = ITEMS_BY_ID.get(id);
        if (item) next[item.slot] = id;
      }
      return next;
    });
  };
  const catalogItems = ITEMS.filter(item => mode === 'wardrobe'
    ? wardrobe.owned.includes(item.id) && (filter === 'all' || filter === item.slot)
    : mode === 'shop' && (category === 'all' || category === itemCategory(item)));
  const houseItems = HOUSE_PRODUCTS.filter(product => mode === 'decorate'
    ? 'slot' in product && house.owned.includes(product.id) && (!selected || selected === product.slot)
    : mode === 'shop' && (category === 'all' || category === houseCategory(product)));
  const locked = (level?: number) => !!level && !completedLevelIds.includes(level);

  return <main className="screen cat-room" data-mode={mode} data-sheet={sheet}>
    <header className="cat-top">
      <PostalIconButton icon="back" label="返回首頁" onClick={() => goThroughCabinDoor('home')} />
      <div className="cat-heading">
        <span>{mode === 'shop' ? 'MEOW EXPRESS' : 'MEOW EXPRESS 轉轉物流局'}</span>
        <h1>{mode === 'shop' ? '森林百貨商店' : '貓咪小屋'}</h1>
      </div>
      <nav className="cat-tabs" aria-label="小屋模式">
        {MODES.map(tab => <button type="button" key={tab.id} aria-pressed={mode === tab.id} onClick={() => changeMode(tab.id)}>
          <Icon name={tab.icon} size={19} />{tab.name}
        </button>)}
      </nav>
      <div className="cat-wallet" aria-label={`${wardrobe.coins} 金幣`}><Price value={wardrobe.coins} /></div>
    </header>

    <div className="cat-room-layout">
      <div className="cat-showcase">
        <div className="cat-window">
          {show3d ? <PreviewBoundary>
            <Suspense fallback={<Portrait label="正在載入 3D 場景…" />}>
              <CatPreview look={mode === 'life' || mode === 'decorate' ? wardrobe.equipped : draft} studio={fitting}
                furniture={shown} merchandise={merchandise} selected={selected} request={request} onFurniture={interact} onCat={() => {
                  setSelected(null);
                  setRequest({ debug: 'happy' });
                  setNotice('橘貓向你打招呼。');
                }} onArrival={arrive} onAssetError={onAssetError} />
            </Suspense>
          </PreviewBoundary> : <Portrait label="目前使用靜態角色預覽" />}
          <div className="cat-scene-label"><Icon name={fitting ? 'bookmark' : 'home'} size={19} />
            {furnishing ? furnishing.name : fitting ? '試衣間' : '郵差的森林小屋'}
          </div>
          {notice && mode === 'life' && <p className="cat-scene-notice" role="status">{notice}</p>}
        </div>
        {mode === 'life' && <div className="cat-life-sheet">
          <div className="cat-life-title"><Icon name="paw" size={18} /><strong>與貓咪互動</strong><span>點選貓咪或家具</span></div>
          <div className="cat-zones" aria-label="互動家具">
            {FURNITURE_SLOTS.map(slot => <button type="button" key={slot} disabled={!show3d}
              aria-pressed={selected === slot} aria-label={`前往${ZONE_ACTIONS[slot][1]}`} onClick={() => interact(slot)}>
              <img src={houseThumbnail(house.placed[slot])} alt="" width="54" height="42" />
              {ZONE_ACTIONS[slot][1]}
            </button>)}
          </div>
          {house.supplies > 0 && <button type="button" className="cat-biscuit" disabled={!show3d} onClick={() => interact('meal', true)}>餵食餅乾 · {house.supplies}</button>}
        </div>}
        {debugEnabled && mode === 'life' && <details className="cat-debug"><summary>Developer Debug Panel</summary>
          {ACTIVITIES.map(([kind, title]) => <button type="button" key={kind} onClick={() => setRequest({ debug: kind })}>{title}</button>)}
        </details>}
      </div>

      {mode !== 'life' && <section className="cat-panel" aria-label={MODES.find(tab => tab.id === mode)?.name}>
        <button type="button" className="cat-sheet-handle" aria-expanded={sheet} aria-controls="cat-panel-inner" onClick={() => setSheet(value => !value)}>
          {mode === 'shop' ? '商品目錄' : mode === 'wardrobe' ? '我的衣櫃' : '家具與裝潢'}
        </button>
        <div className="cat-panel-inner" id="cat-panel-inner">
          <h2><Icon name={mode === 'shop' ? 'parcel' : mode === 'decorate' ? 'home' : 'bookmark'} />{mode === 'shop' ? '商品目錄' : mode === 'wardrobe' ? '我的衣櫃' : '家具與裝潢'}</h2>
          {mode === 'shop' && <nav className="cat-filters" aria-label="商品分類">
            <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>全部</button>
            {(Object.entries(SHOP_CATEGORIES) as [ShopCategory, string][]).map(([id, label]) =>
              <button type="button" key={id} aria-pressed={category === id} onClick={() => setCategory(id)}>{label}</button>)}
          </nav>}
          {mode === 'wardrobe' && <select aria-label="依裝備部位篩選" value={filter} onChange={event => setFilter(event.target.value as Slot | 'all')}>
            <option value="all">所有部位</option>
            {(Object.entries(SLOT_LABELS) as [Slot, string][]).filter(([slot]) => ITEMS.some(item => item.slot === slot))
              .map(([slot, label]) => <option key={slot} value={slot}>{label}</option>)}
          </select>}
          {mode === 'decorate' && <nav className="cat-filters" aria-label="家具插槽">
            <button type="button" aria-pressed={!selected} onClick={() => setSelected(null)}>全部</button>
            {FURNITURE_SLOTS.map(slot => <button type="button" key={slot} aria-pressed={selected === slot}
              onClick={() => setSelected(slot)}>{ROOMS[slot].label}</button>)}
          </nav>}
          <div className="cat-catalog-scroll" ref={list}>
            {mode === 'wardrobe' && <ul className="cat-worn" aria-label="試穿中的裝備">
              {Object.values(draft).flatMap(id => {
                const item = ITEMS_BY_ID.get(id);
                return item ? [<li key={item.id}>{SLOT_LABELS[item.slot]} · {item.name}</li>] : [];
              })}
            </ul>}
            <ul className="cat-products">
              {catalogItems.map(item => {
                const owned = wardrobe.owned.includes(item.id);
                const active = !furnishing && draft[item.slot] === item.id;
                return <Product key={item.id} name={item.name} description={item.description} thumbnail={item.thumbnail!}
                  selected={active} owned={owned} tag={owned ? '已擁有' : locked(item.unlock) ? `第 ${item.unlock} 關解鎖` : undefined}
                  actionLabel={`${active ? '卸下' : '試穿'}${item.name}`} actionText="試穿" onAction={() => preview(item, active)}
                  buy={owned ? undefined : { price: item.price, disabled: locked(item.unlock) || wardrobe.coins < item.price, run: () => {
                    if (buyCatItem(item.id)) { preview(item); setNotice(`已購買${item.name}`); }
                  } }} />;
              })}
              {houseItems.map(product => {
                const owned = isHouseOwned(product, house, wardrobe);
                const active = mode === 'decorate' && 'slot' in product ? house.placed[product.slot] === product.id : furnishing?.id === product.id;
                const stock = product.kind === 'supply' ? product.stock - house.biscuitsSold : undefined;
                return <Product key={product.id} name={product.name} description={product.description} thumbnail={houseThumbnail(product.id)}
                  selected={active} owned={owned} tag={locked(product.unlock) ? `第 ${product.unlock} 關解鎖` : stock !== undefined ?
                    stock > 0 ? `庫存 ${stock}` : '已售完' : owned && mode === 'shop' ? '已擁有' : undefined}
                  actionLabel={`${mode === 'decorate' ? '布置' : '預覽'}${product.name}`} actionText="布置"
                  onAction={() => {
                    if (mode === 'decorate' && placeHouseItem(product.id)) {
                      setDetail(product.description);
                      setNotice(`已布置${product.name}`);
                    } else previewHouse(product);
                  }}
                  buy={mode !== 'shop' || owned ? undefined : { price: product.price, disabled: locked(product.unlock) || stock === 0 || wardrobe.coins < product.price, run: () => {
                    if (buyHouseItem(product.id)) { previewHouse(product); setNotice(`已購買${product.name}`); }
                  } }} />;
              })}
            </ul>
            {catalogItems.length + houseItems.length === 0 && <p>目前沒有可用商品。</p>}
            {mode === 'wardrobe' && <details className="cat-collection">
              <summary>套裝收藏 <small>{wardrobe.collection.length} / {MAX_COLLECTION}</small></summary>
              <ul className="cat-equipped">{wardrobe.collection.map(look => <li key={look.name}>
                <button type="button" onClick={() => { setDraft(look.slots); setPreviewError(false); setNotice(`已套用${look.name}`); }}>{look.name}</button>
                <button type="button" aria-label={`刪除套裝 ${look.name}`} onClick={() => { deleteCatLook(look.name); setNotice('已刪除套裝'); }}>×</button>
              </li>)}</ul>
              <form className="cat-collection-form" onSubmit={event => {
                event.preventDefault();
                if (saveCatLook(draft, name)) { setNotice('套裝已收藏'); setName(''); }
                else setNotice(`最多收藏 ${MAX_COLLECTION} 套造型，可以覆寫同名套裝。`);
              }}>
                <input aria-label="套裝名稱" placeholder="套裝名稱" value={name} maxLength={MAX_LOOK_NAME} onChange={event => setName(event.target.value)} />
                <button type="submit" disabled={!name.trim() || unowned}>收藏目前造型</button>
              </form>
            </details>}
          </div>
          {(fitting || detail || notice) && <footer className="cat-panel-footer">
            {(previewError || notice || detail || (fitting && unowned)) && <p className="cat-notice" role="status">
              {previewError ? '裝備預覽載入失敗，請重新試穿。' : notice || detail || '購入試穿中的商品後即可儲存。'}
            </p>}
            {fitting && !merchandise && <div className="cat-actions">
              <button type="button" onClick={() => { setDraft(DEFAULT_LOOK); setPreviewError(false); setNotice('已還原預設預覽'); }}>還原預設</button>
              <button type="button" className="cat-primary" disabled={unowned || previewError} onClick={() => {
                if (saveCatLook(draft)) setNotice('裝備已儲存');
              }}><Icon name="check" size={17} />儲存裝備</button>
            </div>}
            {mode === 'shop' && furnishing && 'slot' in furnishing && house.owned.includes(furnishing.id) &&
              <button type="button" className="cat-primary" onClick={() => {
                if (placeHouseItem(furnishing.id)) setNotice(`已布置${furnishing.name}`);
              }}>布置{furnishing.name}</button>}
          </footer>}
        </div>
      </section>}
    </div>
  </main>;
}
