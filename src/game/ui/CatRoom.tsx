import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hasWebGL } from '../render3d/webgl';
import { useGame } from '../state/gameStore';
import { CHARACTER, cleanLook, DEFAULT_LOOK, ITEMS, ITEMS_BY_ID, SLOT_LABELS, type Item, type Slot, type Loadout } from '../cat/catalog';
import { MAX_COLLECTION, MAX_LOOK_NAME } from '../cat/wardrobeSave';
import type { CatActivity } from '../cat/catAnimation';
import type { HouseRequest, HouseStatus } from '../cat/CatPreview';
import { HOUSE_BY_ID, HOUSE_PRODUCTS, SHOP_CATEGORIES, houseCategory, houseThumbnail, type FurnitureSlot, type HouseProduct, type ShopCategory } from '../cat/houseCatalog';
import { availablePosition, countPlaced, furnitureDefinition, GRID, MAX_STOCK, preferredPosition, type FurnitureInstance } from '../cat/furniturePlacement';
import { useFurnitureEditor } from '../cat/useFurnitureEditor';
import { HouseOverview } from './HouseOverview';
import { ROOM_NAMES, roomWidth } from '../cat/houseProgression';
import { availableRoomInventory, isHouseOwned } from '../cat/houseSave';
import { goThroughCabinDoor } from '../cat/cabinNavigation';
import { PostalIconButton } from './kit';
import { Icon, type IconName } from './kit/Icons';
import { productLock } from '../cat/productLock';
import '../../styles/cat.css';
import { getLocale, localizeFields, localizeRecord, t } from '../../shared/i18n';

const CatPreview = lazy(() => import('../cat/CatPreview'));
type Mode = 'life' | 'decorate' | 'wardrobe' | 'shop';
/** GAME_LOOP_REDESIGN §6: two places instead of four sibling modes. Editing and the wardrobe live inside them. */
type Place = 'house' | 'shop';
const placeOf = (mode: Mode): Place => mode === 'life' || mode === 'decorate' ? 'house' : 'shop';
const PLACES: { id: Place; mode: Mode; name: string; art: string }[] = [
  { id: 'house', mode: 'life', name: '貓咪小屋', art: 'cat-house' },
  { id: 'shop', mode: 'shop', name: '森林百貨', art: 'shop' },
];
const SHOP_TABS: { mode: Mode; name: string; icon: IconName }[] = [
  { mode: 'shop', name: '購買', icon: 'parcel' },
  { mode: 'wardrobe', name: '衣櫃', icon: 'bookmark' },
];
const TITLES: Record<Mode, string> = localizeRecord({ life: '貓咪小屋', decorate: '編輯小屋', shop: '森林百貨商店', wardrobe: '我的衣櫃' });
const PANEL_NAMES: Record<Mode, string> = localizeRecord({ life: '', decorate: '家具倉庫', shop: '商品目錄', wardrobe: '我的衣櫃' });
for (const entry of [...PLACES, ...SHOP_TABS]) localizeFields(entry, ['name']);
const CATEGORY_ART: Partial<Record<ShopCategory, string>> = {
  clothes: 'art/cat/collection/navy-sailor.png',
  headwear: 'art/cat/courier-cap.png',
  accessories: 'art/cat/collection/cream-backpack.png',
  furniture: 'art/ui/icons/furniture.webp',
  plants: 'art/cat/house/flower-stand.png',
  surfaces: 'art/ui/icons/wallpaper.webp',
  sets: houseThumbnail('sunny-delivery'),
};
const FURNITURE_FILTERS = [
  ['all', '全部', 'furniture'], ['Floor', '地面', 'home'], ['Rug', '地毯', 'wallpaper'],
  ['Wall', '牆面', 'cat-house'], ['Surface', '櫃頂', 'wardrobe'], ['Hanging', '吊掛', 'decorate'],
  ['surface', '壁紙地板', 'wallpaper'],
] as const;
const SHOP_FEATURED = new Map([
  'navy-sailor', 'post-office-apron', 'honey-raincoat', 'courier-cap',
  'cream-backpack', 'climbing-tree', 'sage-wall',
].map((id, order) => [id, order]));
const CLOTHING_FEATURED = new Map([
  'pleated-sailor', 'academy-blazer', 'sakura-kimono',
  'firework-yukata', 'crimson-shrine', 'charcoal-dojo',
  'reindeer-knit', 'alpine-puffer', 'vanilla-sherpa',
  'daisy-knit', 'scarlet-duffle', 'honey-snowflake-coat',
].map((id, order) => [id, order]));
const HEADWEAR_FEATURED = new Map([
  'postal-officer-cap', 'aviator-goggles-cap', 'pastry-chef-toque', 'lantern-miner-helmet',
  'starlight-witch-hat', 'feather-musketeer-hat', 'plumed-knight-helm', 'forest-explorer-hat',
  'clockwork-top-hat', 'woodland-gem-tiara', 'winged-star-circlet', 'sherpa-cat-ear-hood',
].map((id, order) => [id, order]));
const ACTIVITIES: [CatActivity, string][] = [['walking', '走路'], ['sitting', '坐下'], ['sleeping', '睡覺'], ['idle', '起身'], ['eating', '吃飯'], ['happy', '開心']];
const ZONE_ACTIONS: Record<FurnitureSlot, [IconName, string, string]> = {
  bed: ['star', '睡窩', '橘貓在睡窩前打盹。'],
  meal: ['paw', '餐碗', '橘貓抵達餐碗。'],
  play: ['sparkle', '玩具', '橘貓向毛線球撲跳。'],
  climb: ['home', '跳台', '橘貓在跳台前玩耍。'],
  wardrobe: ['bookmark', '衣櫃', '橘貓在衣櫃前坐下。'],
  post: ['parcel', '收藏櫃', '橘貓在郵務收藏櫃前坐下。'],
};

/** Zone label and arrival line; plant-series furniture (D99) uses its own name instead of the slot's. */
const zoneText = (productId: string, slot: FurnitureSlot): [string, string] => {
  const product = HOUSE_BY_ID.get(productId);
  return product?.town ? [product.name, t('橘貓在{name}旁聞花香。', { name: product.name })] : [t(ZONE_ACTIONS[slot][1]), t(ZONE_ACTIONS[slot][2])];
};

function Portrait({ label }: { label: string }) {
  return <div className="cat-portrait">
    <img src={CHARACTER.portrait} alt={t('橘貓的預設造型')} />
    <span role="status">{label}</span>
  </div>;
}

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Portrait label={t('3D 場景載入失敗')} /> : this.props.children; }
}

function Price({ value }: { value: number }) {
  return <span className="cat-price"><Icon name="paw" size={15} />{value.toLocaleString(getLocale())}</span>;
}

function RoomArt({ name, size = 28 }: { name: string; size?: number }) {
  return <img className="cat-ui-icon" src={`art/ui/icons/${name}.webp`} alt="" width={size} height={size} />;
}

function Product({ thumbnail, name, description, selected, highlight = selected, owned, tag, actionLabel, actionText, onAction, buy, price, quiet = false }: {
  thumbnail: string; name: string; description: string; selected: boolean; owned: boolean;
  highlight?: boolean; tag?: string; actionLabel: string; actionText: string; onAction: () => void;
  buy?: { price: number; disabled: boolean; run: () => void };
  price?: number;
  /** D120: no status line unless there is a tag (the wardrobe only labels what is equipped) */
  quiet?: boolean;
}) {
  return <li className="cat-product" data-selected={highlight}>
    <button type="button" className="cat-product-preview" title={description} aria-label={actionLabel} aria-pressed={selected} onClick={onAction}>
      <img src={thumbnail} alt="" width="120" height="92" loading="lazy" />
      <strong>{name}</strong>
      {highlight && <span className="cat-check"><Icon name="check" size={15} /></span>}
    </button>
    <div className="cat-product-actions">
      {/* D119: a free item says so instead of "0 Buy"; owned items show their state, not a price */}
      {buy && <button type="button" className="cat-buy" aria-label={t('購買{name}，{n} 金幣', { name, n: buy.price })} disabled={buy.disabled} onClick={buy.run}>
        {buy.price > 0 ? <><Price value={buy.price} />{t('購買')}</> : t('免費')}
      </button>}
      {!buy && !owned && price !== undefined && <Price value={price} />}
      {tag ? <small>{tag}</small> : !buy && !quiet && <small>{selected ? t('已選用') : owned ? actionText : t('預覽')}</small>}
    </div>
  </li>;
}

const itemCategory = (item: Item): ShopCategory | undefined =>
  item.slot === 'head' ? 'headwear' : item.slot === 'outfit' ? 'clothes' : item.slot === 'shoes' ? undefined : 'accessories';
const debugEnabled = import.meta.env.DEV && new URLSearchParams(window.location.search).has('catDebug');

const MOODS: Record<HouseStatus, string> = localizeRecord({
  idle: '悠閒中', walking: '在小屋散步', eating: '正在用餐', sleeping: '正在打盹',
  playing: '正在玩耍', sitting: '坐著休息', happy: '向你打招呼', blocked: '這裡走不過去',
});
const slotOf = (id: string): FurnitureSlot | undefined => {
  const product = HOUSE_BY_ID.get(id);
  return product?.kind === 'furniture' && !product.placement ? product.slot : undefined;
};

export default function CatRoom({ initialMode = 'life' }: { initialMode?: Mode }) {
  const { wardrobe, house, graphicsQuality, completedLevelIds, town: { levels: townLevels } } = useGame(state => state.save);
  const { buyCatItem, buyHouseItem, placeHouseItem, saveHouseLayout, saveCatLook, deleteCatLook, feedBiscuit } = useGame.getState();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [draft, setDraft] = useState<Loadout>(wardrobe.equipped);
  const [category, setCategory] = useState<ShopCategory | 'all'>('all');
  const [filter, setFilter] = useState<Slot | 'all'>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [furnitureFilter, setFurnitureFilter] = useState('all');
  const [mood, setMood] = useState<HouseStatus>('idle');
  const [photo, setPhoto] = useState(false);
  const [purchased, setPurchased] = useState<Item | null>(null);
  const [request, setRequest] = useState<HouseRequest | null>(null);
  const [furnishing, setFurnishing] = useState<HouseProduct | null>(null);
  const [focusedProduct, setFocusedProduct] = useState<Item | HouseProduct | null>(null);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [previewError, setPreviewError] = useState(false);
  const [sheet, setSheet] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  // The result screen's 回小屋擴建 lands here with the overview already open (read, then cleared once mounted).
  const [overview, setOverview] = useState(() => useGame.getState().houseIntent === 'overview');
  useEffect(() => { useGame.getState().takeHouseIntent(); }, []);
  const toolbar = useRef<HTMLDivElement>(null);
  const width = roomWidth(house.level, house.activeRoom);
  const inventory = availableRoomInventory(house);
  const list = useRef<HTMLDivElement>(null);
  const editor = useFurnitureEditor(house, saveHouseLayout, setNotice);
  useLayoutEffect(() => {
    list.current?.scrollTo({ top: 0, left: 0 });
  }, [mode, category, filter, furnitureFilter]);
  const onAssetError = useCallback(() => setPreviewError(true), []);
  const show3d = graphicsQuality !== '2d' && hasWebGL();
  const unowned = Object.values(draft).some(id => !wardrobe.owned.includes(id));
  const fitting = mode === 'wardrobe' || (mode === 'shop' && !furnishing);
  const shown = furnishing?.kind === 'surface' ? { ...house.placed, [furnishing.slot]: furnishing.id } : house.placed;
  const shopLayout = useMemo(() => {
    if (mode !== 'shop' || furnishing?.kind !== 'furniture') return house.layout;
    const initial: FurnitureInstance = { id: 'shop-preview', productId: furnishing.id, turn: 0, position: preferredPosition(furnishing.id) };
    const placement = availablePosition(initial, house.layout, width);
    if (placement) return [...house.layout, placement];
    const matching = house.layout.find(item => slotOf(item.productId) === slotOf(furnishing.id));
    return matching ? house.layout.map(item => item === matching ? { ...item, productId: furnishing.id } : item) : [initial];
  }, [furnishing, house.layout, mode, width]);
  const layout = mode === 'decorate' ? editor.layout : shopLayout;
  const project = (x: number, y: number) => {
    const el = toolbar.current;
    const scene = el?.parentElement;
    if (!el || !scene) return;
    el.style.left = Math.max(4, Math.min(scene.clientWidth - el.offsetWidth - 4, x - el.offsetWidth / 2)) + 'px';
    el.style.top = Math.max(4, Math.min(scene.clientHeight - el.offsetHeight - 6, y + 16)) + 'px';
  };
  const leaveAllowed = () => {
    if (mode === 'decorate' && (editor.dirty || editor.candidate)) {
      setNotice(t('離開前請先確認擺放，並儲存或捨棄未儲存的配置。'));
      return false;
    }
    return true;
  };
  const changeMode = (next: Mode) => {
    if (next === mode || !leaveAllowed()) return;
    if (next === 'wardrobe') setDraft(cleanLook(draft, new Set(wardrobe.owned)));
    if (next === 'life') setDraft(wardrobe.equipped);
    if (next === 'decorate') editor.reset();
    setSelected(null);
    setPhoto(false);
    setPurchased(null);
    setRequest(null);
    setFurnishing(null);
    setFocusedProduct(null);
    setNotice('');
    setPreviewError(false);
    setSheet(next !== 'decorate' || !window.matchMedia('(orientation:landscape) and (max-height:500px)').matches);
    setMode(next);
  };
  const interact = (item: FurnitureInstance, biscuit = false) => {
    const slot = slotOf(item.productId);
    if (mode !== 'life' || !show3d || !slot) return;
    setSelected(item.id);
    setNotice(t('橘貓正走向{name}…', { name: HOUSE_BY_ID.get(item.productId)!.name }));
    setRequest({ instanceId: item.id, biscuit });
  };
  const arrive = (result: HouseRequest, item: FurnitureInstance) => {
    const slot = slotOf(item.productId);
    if (!slot) return;
    setNotice(result.biscuit && feedBiscuit() ? t('橘貓正在享用貓掌餅乾。') : zoneText(item.productId, slot)[1]);
  };
  const reportStatus = useCallback((status: HouseStatus) => {
    setMood(status);
    if (status === 'blocked') setNotice(t('橘貓走不到這件家具，請檢查通道。'));
    if (status === 'idle') setNotice('');
  }, []);
  const dining = house.layout.find(item => slotOf(item.productId) === 'meal');
  const preview = (item: Item, remove = false) => {
    setFurnishing(null);
    setPurchased(null);
    setPreviewError(false);
    setFocusedProduct(item);
    setDraft(before => {
      const next = { ...before };
      if (remove) delete next[item.slot];
      else next[item.slot] = item.id;
      return next;
    });
    const outfit = draft.outfit && ITEMS_BY_ID.get(draft.outfit);
    const hoodCoversHat = item.slot === 'head' && outfit && outfit.slot === 'outfit' && outfit.coversHead;
    setNotice(remove ? t('已卸下{name}', { name: item.name }) : hoodCoversHat
      ? t('目前外套的帽兜蓋住了帽子，卸下外套後即可看見試戴效果。')
      : t('正在試穿{name}', { name: item.name }));
  };
  const previewHouse = (product: HouseProduct) => {
    setFocusedProduct(product);
    setPurchased(null);
    setFurnishing(product.kind === 'bundle' ? null : product);
    if (product.kind === 'bundle') setDraft(before => {
      const next = { ...before };
      delete next.shoes;
      for (const id of product.contains) {
        const item = ITEMS_BY_ID.get(id);
        if (item) next[item.slot] = id;
      }
      return next;
    });
  };
  const catalogItems = ITEMS.filter(item => {
    if (item.id === 'delivery-parcel') return false;
    if (mode === 'wardrobe') return wardrobe.owned.includes(item.id) && (filter === 'all' || filter === item.slot);
    const group = itemCategory(item);
    return mode === 'shop' && group !== undefined && (category === 'all' || category === group);
  });
  const houseItems = HOUSE_PRODUCTS.filter(product => {
    if (mode === 'shop') {
      const group = houseCategory(product);
      return group !== undefined && (category === 'all' || category === group);
    }
    if (mode !== 'decorate' || !isHouseOwned(product, house, wardrobe)) return false;
    if (product.kind === 'surface') return furnitureFilter === 'all' || furnitureFilter === 'surface';
    return product.kind === 'furniture' && (furnitureFilter === 'all' || furnitureFilter === furnitureDefinition(product.id)?.type);
  });
  const locked = (level?: number) => !!level && !completedLevelIds.includes(level);
  const products = [...catalogItems, ...houseItems];
  const featured = category === 'all' ? SHOP_FEATURED :
    category === 'clothes' ? CLOTHING_FEATURED : category === 'headwear' ? HEADWEAR_FEATURED : undefined;
  if (mode === 'shop' && featured) products.sort((a, b) =>
    (featured.get(a.id) ?? featured.size) - (featured.get(b.id) ?? featured.size));
  const previewLook = Object.values(draft).flatMap(id => {
    const item = ITEMS_BY_ID.get(id);
    return item ? [item] : [];
  });
  const detail = focusedProduct?.description;
  const showProductDetail = mode === 'shop' && (focusedProduct ?? ITEMS_BY_ID.get(wardrobe.equipped.outfit ?? ''));
  const panelStatus = previewError ? t('裝備預覽載入失敗，請重新試穿。') :
    notice || (showProductDetail ? '' : detail) || (fitting && unowned ? t('購入試穿中的商品後即可儲存。') : '');

  const place = placeOf(mode);

  return <main className="screen cat-room" data-mode={mode} data-place={place} data-sheet={sheet} data-photo={photo}>
    <header className="cat-top">
      <PostalIconButton icon="back" label={t('返回首頁')} onClick={() => { if (leaveAllowed()) goThroughCabinDoor('home'); }} />
      <div className="cat-heading">
        <RoomArt name={place === 'shop' ? 'shop' : mode === 'decorate' ? 'decorate' : 'cat-house'} size={44} />
        <div>
          <span>{getLocale() === 'en' ? 'MEOW EXPRESS' : '轉轉物流局'}</span>
          <h1>{TITLES[mode]}</h1>
        </div>
      </div>
      <nav className="cat-tabs" aria-label={t('地點')}>
        {PLACES.map(tab => <button type="button" key={tab.id} data-place={tab.id} aria-pressed={place === tab.id} onClick={() => changeMode(tab.mode)}>
          <RoomArt name={tab.art} />{tab.name}
        </button>)}
      </nav>
      <div className="cat-wallet" aria-label={t('{n} 金幣', { n: wardrobe.coins })}><Price value={wardrobe.coins} /></div>
    </header>

    <div className="cat-room-layout">
      <div className="cat-showcase">
        <div className="cat-window" data-fitting={fitting}>
          {show3d ? <PreviewBoundary>
            <Suspense fallback={<Portrait label={t('正在載入 3D 場景…')} />}>
              <CatPreview key={house.activeRoom} width={width} look={mode === 'life' || mode === 'decorate' ? wardrobe.equipped : draft} studio={fitting} life={mode === 'life'}
                furniture={shown} selected={selected} request={request} layout={layout}
                edit={mode === 'decorate' ? { ...editor, project } : undefined} showGrid={showGrid} photo={photo} onPhoto={() => setPhoto(value => !value)}
                onStatus={reportStatus} onFurniture={interact} onCat={() => {
                  setSelected(null);
                  setRequest({ debug: 'happy' });
                  setNotice(t('橘貓向你打招呼。'));
                }} onArrival={arrive} onAssetError={onAssetError} />
            </Suspense>
          </PreviewBoundary> : <Portrait label={t('目前使用靜態角色預覽')} />}
          <div className="cat-scene-label"><Icon name={fitting ? 'bookmark' : 'home'} size={19} />
            {furnishing ? furnishing.name : fitting ? t('試衣間') : mode === 'life' ? <>
              <span className="cat-room-name">{ROOM_NAMES[house.activeRoom]}</span>
              <button type="button" className="cat-overview-btn" data-testid="house-overview" onClick={() => setOverview(true)}>
                <Icon name="map" size={16} />{t('住宅總覽')}<Icon name="chevron" size={14} className="kit-icon cat-overview-go" />
              </button>
            </> : ROOM_NAMES[house.activeRoom]}
          </div>
          {mode === 'life' && <>
            <div className="cat-mood"><Icon name="paw" size={16} />{MOODS[mood]}</div>
            {notice && <p className="cat-scene-notice" role="status">{notice}</p>}
          </>}
          {mode === 'shop' && fitting && previewLook.length > 0 && <div className="cat-current-look">
            <h2><Icon name="paw" size={17} />{t('目前試穿')}</h2>
            <ul aria-label={t('目前試穿')}>{previewLook.map(item => <li key={item.id} title={item.name}>
              <img src={item.thumbnail} alt={item.name} width="46" height="46" />
            </li>)}</ul>
          </div>}
          {mode === 'decorate' && <>
            <nav className="house-key-select" aria-label={t('以鍵盤選取家具')}>{editor.layout.map((item,index) =>
              <button key={item.id} onClick={() => { editor.select(item); requestAnimationFrame(() => toolbar.current?.querySelector('button')?.focus()); }}>
                {index + 1} · {HOUSE_BY_ID.get(item.productId)?.name}
              </button>)}</nav>
            {editor.candidate && <div ref={toolbar} className="house-float" role="toolbar" aria-label={t('家具操作')} onKeyDown={e => {
              const delta: Record<string, [number, number]> = { ArrowUp: [0,-GRID], ArrowDown: [0,GRID], ArrowLeft: [-GRID,0], ArrowRight: [GRID,0] };
              if (delta[e.key]) { e.preventDefault(); editor.nudge(delta[e.key]!); }
              if (e.key === 'Escape') editor.cancel();
            }}>
              <span role="status">{editor.invalid ?? HOUSE_BY_ID.get(editor.candidate.productId)?.name}</span>
              <button onClick={editor.rotate} aria-label={t('旋轉 90°')}><Icon name="retry"/></button>
              {editor.existing && <button onClick={editor.putAway} aria-label={t('收回倉庫')}><Icon name="parcel"/></button>}
              <button onClick={editor.cancel} aria-label={t('取消擺放')}>×</button>
              <button onClick={editor.confirm} disabled={!!editor.invalid} aria-label={t('確認擺放')} className="cat-primary"><Icon name="check"/></button>
            </div>}
            <div className="house-history" role="toolbar" aria-label={t('編輯工具')}>
              <button aria-pressed={showGrid} onClick={() => setShowGrid(!showGrid)}><Icon name="map" size={18} /><span>{t('格線')}</span></button>
              <button disabled={!editor.canUndo} onClick={editor.undo}><Icon name="undo" size={18} /><span>{t('復原')}</span></button>
              <button disabled={!editor.canRedo} onClick={editor.redo}><Icon name="undo" size={18} className="kit-icon cat-redo" /><span>{t('重做')}</span></button>
              {editor.dirty && <button onClick={editor.reset}><Icon name="retry" size={18} /><span>{t('捨棄變更')}</span></button>}
              <button disabled={!editor.dirty || !!editor.candidate} className="cat-primary" onClick={editor.save}><Icon name="bookmark" size={18} /><span>{t('儲存配置')}</span></button>
              <button className="house-done" onClick={() => changeMode('life')}><Icon name="check" size={18} /><span>{t('完成編輯')}</span></button>
            </div>
          </>}
        </div>
        {mode === 'life' && <div className="cat-life-sheet">
          <div className="cat-life-title"><Icon name="paw" size={18} /><strong>{t('與貓咪互動')}</strong><span>{t('點選貓咪或家具')}</span></div>
          <div className="cat-zones" aria-label={t('互動家具')}>
            {house.layout.flatMap(item => {
              const slot = slotOf(item.productId);
              const product = HOUSE_BY_ID.get(item.productId);
              if (!slot || !product) return [];
              return [<button type="button" key={item.id} disabled={!show3d} title={product.name}
                aria-pressed={selected === item.id} aria-label={t('前往{name}', { name: zoneText(item.productId, slot)[0] })} onClick={() => interact(item)}>
                <img src={houseThumbnail(item.productId)} alt="" width="54" height="42" />
                {zoneText(item.productId, slot)[0]}
              </button>];
            })}
          </div>
          {dining && house.supplies > 0 && <button type="button" className="cat-biscuit" disabled={!show3d} onClick={() => interact(dining, true)}>{t('餵食餅乾')} · {house.supplies}</button>}
          <div className="cat-life-actions">
            <button type="button" onClick={() => changeMode('decorate')}><RoomArt name="decorate" size={24} />{t('編輯小屋')}</button>
            <button type="button" onClick={() => changeMode('wardrobe')}><RoomArt name="wardrobe" size={24} />{t('換裝')}</button>
          </div>
        </div>}
        {debugEnabled && mode === 'life' && <details className="cat-debug"><summary>Developer Debug Panel</summary>
          {ACTIVITIES.map(([kind, title]) => <button type="button" key={kind} onClick={() => setRequest({ debug: kind })}>{t(title)}</button>)}
        </details>}
      </div>

      {mode !== 'life' && <section className="cat-panel" aria-label={PANEL_NAMES[mode]}>
        <button type="button" className="cat-sheet-handle" aria-expanded={sheet} aria-controls="cat-panel-inner" onClick={() => setSheet(value => !value)}>
          {PANEL_NAMES[mode]}
        </button>
        <div className="cat-panel-inner" id="cat-panel-inner">
          <div className="cat-catalog-heading">
            <div className="cat-catalog-title">
              <h2><Icon name={mode === 'shop' ? 'parcel' : mode === 'decorate' ? 'home' : 'bookmark'} />{PANEL_NAMES[mode]}</h2>
              {place === 'shop' && <>
                <span className="cat-airmail" aria-hidden />
                <nav className="cat-shop-tabs" aria-label={t('百貨分頁')}>
                  {SHOP_TABS.map(tab => <button type="button" key={tab.mode} aria-pressed={mode === tab.mode} onClick={() => changeMode(tab.mode)}>
                    <Icon name={tab.icon} size={17} />{tab.name}
                  </button>)}
                </nav>
              </>}
            </div>
            {mode === 'shop' && <nav className="cat-filters" aria-label={t('商品分類')}>
              <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')}><Icon name="paw" size={22} />{t('全部')}</button>
              {(Object.entries(SHOP_CATEGORIES) as [ShopCategory, string][]).map(([id, label]) =>
                <button type="button" key={id} aria-pressed={category === id} onClick={() => setCategory(id)}>
                  {CATEGORY_ART[id] ? <img className="cat-ui-icon" src={CATEGORY_ART[id]} alt="" width="28" height="28" /> : <Icon name="bookmark" size={22} />}
                  {label}
                </button>)}
            </nav>}
            {mode === 'wardrobe' && <select aria-label={t('依裝備部位篩選')} value={filter} onChange={event => setFilter(event.target.value as Slot | 'all')}>
              <option value="all">{t('所有部位')}</option>
              {(Object.entries(SLOT_LABELS) as [Slot, string][]).filter(([slot]) =>
                ITEMS.some(item => item.slot === slot && (slot !== 'shoes' || wardrobe.owned.includes(item.id))))
                .map(([slot, label]) => <option key={slot} value={slot}>{label}</option>)}
            </select>}
            {mode === 'decorate' && <nav className="cat-filters" aria-label={t('倉庫分類')}>
              {FURNITURE_FILTERS.map(([id, label, art]) =>
                <button type="button" key={id} aria-pressed={furnitureFilter === id} onClick={() => setFurnitureFilter(id)}><RoomArt name={art} size={23} />{t(label)}</button>)}
            </nav>}
          </div>
          <div className="cat-catalog-scroll" ref={list}>
            {mode === 'wardrobe' && <ul className="cat-worn" aria-label={t('試穿中的裝備')}>
              {Object.values(draft).flatMap(id => {
                const item = ITEMS_BY_ID.get(id);
                return item ? [<li key={item.id}>{SLOT_LABELS[item.slot]} · {item.name}</li>] : [];
              })}
            </ul>}
            {/* D120: saved outfits first, not at the end of the grid */}
            {mode === 'wardrobe' && <details className="cat-collection" open={wardrobe.collection.length > 0}>
              <summary>{t('套裝收藏')} <small>{wardrobe.collection.length} / {MAX_COLLECTION}</small></summary>
              <ul className="cat-equipped">{wardrobe.collection.map(look => <li key={look.name}>
                <button type="button" onClick={() => { setDraft(look.slots); setPreviewError(false); setNotice(t('已套用{name}', { name: look.name })); }}>{look.name}</button>
                <button type="button" aria-label={t('刪除套裝 {name}', { name: look.name })} onClick={() => { deleteCatLook(look.name); setNotice(t('已刪除套裝')); }}>×</button>
              </li>)}</ul>
              <form className="cat-collection-form" onSubmit={event => {
                event.preventDefault();
                if (saveCatLook(draft, name)) { setNotice(t('套裝已收藏')); setName(''); }
                else setNotice(t('最多收藏 {n} 套造型，可以覆寫同名套裝。', { n: MAX_COLLECTION }));
              }}>
                <input aria-label={t('套裝名稱')} placeholder={t('套裝名稱')} value={name} maxLength={MAX_LOOK_NAME} onChange={event => setName(event.target.value)} />
                <button type="submit" disabled={!name.trim() || unowned}>{t('收藏目前造型')}</button>
              </form>
            </details>}
            <ul className="cat-products">
              {products.map(product => {
                if (!('kind' in product)) {
                  const owned = wardrobe.owned.includes(product.id);
                  const active = !furnishing && draft[product.slot] === product.id;
                  return <Product key={product.id} name={product.name} description={product.description} thumbnail={product.thumbnail!}
                    price={mode === 'shop' ? product.price : undefined}
                    selected={active} owned={owned}
                    tag={owned ? wardrobe.equipped[product.slot] === product.id ? t('已裝備') : mode === 'wardrobe' ? undefined : t('已擁有') : locked(product.unlock) ? t('第 {n} 關解鎖', { n: product.unlock! }) : undefined}
                    quiet={mode === 'wardrobe'}
                    actionLabel={t(active ? '卸下{name}' : '試穿{name}', { name: product.name })} actionText={t('試穿')} onAction={() => preview(product, active)}
                    buy={owned ? undefined : { price: product.price, disabled: locked(product.unlock) || wardrobe.coins < product.price, run: () => {
                      if (buyCatItem(product.id)) { preview(product); setPurchased(product); setNotice(t('已購買{name}', { name: product.name })); }
                    } }} />;
                }
                const owned = isHouseOwned(product, house, wardrobe);
                const furniture = product.kind === 'furniture';
                const total = furniture ? house.inventory[product.id] ?? 0 : 0;
                const localStock = furniture ? inventory[product.id] ?? 0 : 0;
                const inRoom = furniture ? countPlaced(layout, product.id) : 0;
                const active = mode === 'decorate' ? furniture ? inRoom > 0 :
                  product.kind === 'surface' && house.placed[product.slot] === product.id : furnishing?.id === product.id;
                const buyable = mode === 'shop' && (furniture || !owned);
                return <Product key={product.id} name={product.name} description={product.description} thumbnail={houseThumbnail(product.id)}
                  price={mode === 'shop' ? product.price : undefined}
                  selected={active} highlight={mode === 'decorate' ? editor.candidate?.productId === product.id : active}
                  owned={owned} tag={productLock(product, house.level, completedLevelIds, townLevels) ??
                    furniture ? t('倉庫 {n} · 房內 {room}', { n: localStock - inRoom, room: inRoom }) : owned && mode === 'shop' ? t('已擁有') : undefined}
                  actionLabel={t(mode === 'decorate' ? '布置{name}' : '預覽{name}', { name: product.name })} actionText={t('布置')}
                  onAction={() => {
                    if (mode !== 'decorate') previewHouse(product);
                    else if (furniture) {
                      const roomItem = editor.layout.find(item => item.productId === product.id);
                      if (localStock === inRoom && roomItem) editor.select(roomItem);
                      else editor.start(product.id);
                    } else if (placeHouseItem(product.id)) {
                      setFocusedProduct(product);
                      setNotice(t('已套用{name}', { name: product.name }));
                    }
                  }}
                  buy={!buyable ? undefined : { price: product.price, disabled: !!productLock(product, house.level, completedLevelIds, townLevels) ||
                    (furniture && total >= MAX_STOCK) || wardrobe.coins < product.price, run: () => {
                      if (buyHouseItem(product.id)) {
                        previewHouse(product);
                        setNotice(t(furniture ? '已購買{name}，可從倉庫布置。' : '已購買{name}', { name: product.name }));
                      }
                    } }} />;
              })}
            </ul>
            {products.length === 0 && <p>{t('目前沒有可用商品。')}</p>}
          </div>
          {((mode !== 'decorate' && fitting) || detail || notice) && <footer className="cat-panel-footer">
            {mode !== 'shop' && showProductDetail && <div className="cat-product-detail">
              <img src={'kind' in showProductDetail ? houseThumbnail(showProductDetail.id) : showProductDetail.thumbnail} alt="" width="56" height="56" />
              <div><strong>{showProductDetail.name}</strong><p>{showProductDetail.description}</p></div>
            </div>}
            {panelStatus && <p className="cat-notice" role="status">{panelStatus}</p>}
            {fitting && <div className="cat-actions">
              <button type="button" onClick={() => { setDraft(DEFAULT_LOOK); setPreviewError(false); setNotice(t('已還原預設預覽')); }}>{t('還原預設')}</button>
              <button type="button" className="cat-primary" disabled={unowned || previewError} onClick={() => {
                if (saveCatLook(draft)) setNotice(t('裝備已儲存'));
              }}><Icon name="check" size={17} />{t('儲存裝備')}</button>
            </div>}
            {mode === 'shop' && purchased && <button type="button" onClick={() => {
              if (saveCatLook({ ...wardrobe.equipped, [purchased.slot]: purchased.id })) {
                setNotice(t('已裝備{name}', { name: purchased.name }));
                setPurchased(null);
              }
            }}>{t('立即裝備{name}', { name: purchased.name })}</button>}
            {mode === 'shop' && furnishing && 'slot' in furnishing && isHouseOwned(furnishing, house, wardrobe) && <div className="cat-actions">
              {furnishing.kind === 'furniture' && <button type="button" onClick={() => {
                setNotice(t('家具已在倉庫，可在小屋的編輯中取出。'));
              }}>{t('收進倉庫')}</button>}
              <button type="button" className="cat-primary"
                disabled={furnishing.kind === 'furniture' && countPlaced(house.layout, furnishing.id) >= (inventory[furnishing.id] ?? 0)}
                onClick={() => {
                  if (placeHouseItem(furnishing.id)) setNotice(t('已布置{name}', { name: furnishing.name }));
                  else setNotice(t('目前沒有合適位置，可到小屋的編輯中調整。'));
                }}>{t('布置{name}', { name: furnishing.name })}</button>
            </div>}
          </footer>}
        </div>
      </section>}
    </div>
    {overview && <HouseOverview close={() => { setOverview(false); setSelected(null); setRequest(null); setNotice(''); }}/>}
  </main>;
}
