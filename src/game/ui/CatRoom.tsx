import { chapterFor } from '../../shared/theme';
import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { hasWebGL } from '../render3d/webgl';
import { useGame } from '../state/gameStore';
import { cleanLook, DEFAULT_LOOK, ITEMS, ITEMS_BY_ID, SLOT_LABELS, type Item, type Slot, type Loadout } from '../cat/catalog';
import { claimSetRewards, purchase, MAX_COLLECTION, MAX_LOOK_NAME, nextLookName } from '../cat/wardrobeSave';
import { COLLECTIBLES, BUNDLES, collectionProgress, priceFor, recommendFirstBuy, setOffer, SET_REWARD } from '../cat/shopEconomy';
import { stampBalance, MATERIALS, MATERIAL_INFO } from '../cat/materials';
import { townUnlocked } from '../town/townSave';
import { continueLevelId } from '../data/levels';
import { isUnlocked, UNLOCK_LEVEL } from '../cat/unlocks';
import type { SaveData } from '../../shared/storage';
import { track } from '../../shared/analytics';
import { music } from '../../shared/music';
import { playSfx } from '../../shared/audio';
import type { CatActivity } from '../cat/catAnimation';
import type { HouseRequest, HouseStatus } from '../cat/CatPreview';
import { HOUSE_BY_ID, HOUSE_PRODUCTS, SHOP_CATEGORIES, houseCategory, houseThumbnail, type FurnitureSlot, type HouseProduct, type ShopCategory } from '../cat/houseCatalog';
import { availablePosition, countPlaced, furnitureDefinition, GRID, MAX_STOCK, preferredPosition, type FurnitureInstance } from '../cat/furniturePlacement';
import { useFurnitureEditor } from '../cat/useFurnitureEditor';
import { LookPortrait } from './LookPortrait';
import { HouseOverview } from './HouseOverview';
import { ROOM_NAMES, roomWidth } from '../cat/houseProgression';
import { availableRoomInventory, isHouseOwned, purchaseHouse } from '../cat/houseSave';
import { goThroughCabinDoor } from '../cat/cabinNavigation';
import { PostalIconButton } from './kit';
import { Icon, type IconName } from './kit/Icons';
import { productLock } from '../cat/productLock';
import { itemLock, newArrivals, nextSeries, seriesOpen, SERIES_BY_ID, weeklyPicks, type Series } from '../cat/series';
import '../../styles/cat.css';
import { getLocale, localizeFields, localizeRecord, t } from '../../shared/i18n';
import { BRAND_NAME, BRAND_NAME_ZH } from '../../shared/brand';

const CatPreview = lazy(() => import('../cat/CatPreview'));
type Snap = 'peek' | 'shop' | 'browse';
const SNAPS: Snap[] = ['peek', 'shop', 'browse'];
/** Matches the CSS that floats the life nav over the scene (desktop / large landscape). */
const WIDE = '(min-width: 820px) and (min-height: 581px) and (min-aspect-ratio: 1/1)';
const PHONE_PORTRAIT = '(max-aspect-ratio: 1/1) and (max-width: 640px)';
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

/** The still cat (2D mode, no WebGL, 3D still loading) wearing exactly this look. */
function Portrait({ label, look }: { label: string; look: Loadout }) {
  return <div className="cat-portrait">
    <LookPortrait look={look} />
    <span role="status">{label}</span>
  </div>;
}

class PreviewBoundary extends Component<{ children: ReactNode; look: Loadout }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Portrait label={t('3D 場景載入失敗')} look={this.props.look} /> : this.props.children; }
}

function Price({ value }: { value: number }) {
  return <span className="cat-price"><Icon name="cat" size={15} />{value.toLocaleString(getLocale())}</span>;
}

function RoomArt({ name, size = 28 }: { name: string; size?: number }) {
  return <img className="cat-ui-icon" src={`art/ui/icons/${name}.webp`} alt="" width={size} height={size} />;
}

/**
 * V7 product card: thumbnail, name and one status line (price, owned / equipped, or what unlocks it).
 * The card itself selects (try on / preview); buying happens once, in the action bar under the grid.
 */
function Product({ thumbnail, name, description, selected, highlight = selected, owned, tag, locked = false, actionLabel, onAction, price, short = false,
  note, wished, onWish, guide = false }: {
  thumbnail: string; name: string; description: string; selected: boolean; owned: boolean;
  highlight?: boolean; tag?: string; locked?: boolean; actionLabel: string; onAction: () => void;
  price?: number; short?: boolean;
  /** A second status line (set credit). */
  note?: string;
  /** Wishlist heart (shop spec §6.2); omitted where a goal makes no sense (owned, wardrobe). */
  wished?: boolean; onWish?: () => void;
  /** The first-visit guide points at this card. */
  guide?: boolean;
}) {
  const priced = price !== undefined && !owned;
  return <li className="cat-product" data-selected={highlight} data-locked={locked} data-short={short && !owned && !locked} data-guide={guide || undefined}>
    <button type="button" className="cat-product-preview" title={description} aria-label={actionLabel} aria-pressed={selected} onClick={onAction}>
      {/* Thumbnails fade in over a paper placeholder instead of popping in after a blank card (§5.6). */}
      <img src={thumbnail} alt="" width="120" height="92" loading="lazy" onLoad={event => { event.currentTarget.dataset.loaded = 'true'; }} />
      <strong>{name}</strong>
      {selected && highlight && <span className="cat-check"><Icon name="check" size={15} /></span>}
      <span className="cat-product-status">
        {/* §5.2: a locked card shows what unlocks it and what it will cost, so players can plan. */}
        {tag && <small>{locked && <Icon name="lock" size={12} />}{tag}</small>}
        {priced && (!tag || locked) ? price > 0 ? <Price value={price} /> : <small>{t('免費')}</small> : null}
      </span>
      {note && <span className="cat-product-note">{note}</span>}
    </button>
    {onWish && <button type="button" className="cat-wish" aria-pressed={!!wished} aria-label={t(wished ? '取消心願：{name}' : '加入心願：{name}', { name })}
      title={t(wished ? '取消心願' : '設為心願商品')} onClick={onWish}>{wished ? '♥' : '♡'}</button>}
  </li>;
}

/** §4.1 方案 A: every purchase is confirmed with the item, its price and the balance after. */
type PurchaseQuote = BuyOffer & { bonus: number };

function ConfirmPurchase({ offer, coins, onConfirm, onCancel }: { offer: PurchaseQuote; coins: number; onConfirm: () => void; onCancel: () => void }) {
  const confirm = useRef<HTMLButtonElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    confirm.current?.focus();
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel.current(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  return <div className="cat-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) onCancel(); }}>
    <div className="cat-modal cat-confirm" role="dialog" aria-modal="true" aria-label={t('確認購買')}>
      <h2>{t('確認購買')}</h2>
      <img src={offer.thumbnail} alt="" width="120" height="96" />
      <strong className="cat-confirm-name">{offer.name}</strong>
      {offer.credit > 0 && <p className="cat-confirm-credit">{t('已擁有部件折抵 {n} 金幣', { n: offer.credit })}</p>}
      <dl className="cat-confirm-sum">
        <div><dt>{t('價格')}</dt><dd><Price value={offer.price} /></dd></div>
        {offer.bonus > 0 && <div><dt>{t('套裝獎勵')}</dt><dd>+<Price value={offer.bonus} /></dd></div>}
        <div><dt>{t('購買後餘額')}</dt><dd><Price value={coins - offer.price + offer.bonus} /></dd></div>
      </dl>
      <div className="cat-confirm-actions">
        <button type="button" onClick={onCancel}>{t('取消')}</button>
        <button type="button" ref={confirm} className="cat-primary" onClick={onConfirm}>{t('確認購買')}</button>
      </div>
    </div>
  </div>;
}

/** §5.3: every currency the player holds, what it is for, and where it is spent. */
function Wallet({ save, close, openOverview }: { save: SaveData; close: () => void; openOverview: () => void }) {
  const houseOpen = isUnlocked('house', save.completedLevelIds);
  const materials = MATERIALS.map(id => `${MATERIAL_INFO[id].name} ${save.progression.materials[id]}`).join('・');
  return <div className="cat-wallet-pop" role="dialog" aria-label={t('貨幣用途')}>
    <button type="button" className="cat-wallet-close" aria-label={t('關閉')} onClick={close}>×</button>
    <h2>{t('貨幣用途')}</h2>
    <dl>
      <div><dt><Price value={save.wardrobe.coins} /> {t('金幣')}</dt><dd>{t('過關獲得。在百貨購買服裝、家具，也用於小屋擴建。')}</dd></div>
      <div><dt>{t('郵票 {n}', { n: stampBalance(save) })}</dt><dd>{t('依關卡星數累積，用於小屋擴建與小鎮建設。')}</dd></div>
      <div><dt>{t('急件郵票 {n}', { n: save.progression.rush })}</dt><dd>{t('一步連鎖 3 次以上獲得，擴建時可抵任一種材料。')}</dd></div>
      <div><dt>{t('建材')}</dt><dd>{materials}<br />{t('消除包裹時收集，用於小屋擴建與小鎮建設。')}</dd></div>
    </dl>
    {houseOpen ? <button type="button" className="cat-primary" onClick={openOverview}>{t('查看小屋擴建')}</button>
      : <p className="cat-wallet-note">{t('郵票與建材在第 {n} 關開放貓咪小屋後使用。', { n: UNLOCK_LEVEL.house })}</p>}
  </div>;
}

/** §5.4: owned / total per category and overall, live from the save. */
function CollectionProgressCard({ owned }: { owned: readonly string[] }) {
  const progress = collectionProgress(owned);
  const completed = useGame(s => s.save.completedLevelIds);
  const arrivals = new Map<number, string[]>();
  const now = new Date();
  for (const entry of [...COLLECTIBLES, ...BUNDLES.filter(b => b.price > 0)]) {
    const ownedEntry = 'contains' in entry ? entry.contains.every(id => owned.includes(id)) : owned.includes(entry.id);
    if (ownedEntry) continue;
    const series = entry.series && SERIES_BY_ID.get(entry.series);
    const seriesLevel = series && !seriesOpen(series, completed, now) ? series.unlock : 0;
    const itemLevel = entry.unlock && !completed.includes(entry.unlock) ? entry.unlock : 0;
    const level = Math.max(seriesLevel, itemLevel);
    if (!level) continue;
    const names = arrivals.get(level) ?? [];
    names.push(entry.name);
    arrivals.set(level, names);
  }
  const schedule = [...arrivals].sort(([a], [b]) => a - b);
  const labels: [keyof typeof progress.groups, string][] = [['clothes', SHOP_CATEGORIES.clothes], ['headwear', SHOP_CATEGORIES.headwear],
    ['accessories', SHOP_CATEGORIES.accessories], ['sets', SHOP_CATEGORIES.sets]];
  return <section className="cat-progress" aria-label={t('收藏進度')}>
    <div className="cat-progress-head"><strong>{t('收藏進度')}</strong><span data-testid="collection-percent">{progress.percent}%</span></div>
    <div className="cat-progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.owned}
      aria-label={t('已收藏 {owned} / {total} 件', { owned: progress.owned, total: progress.total })}><span style={{ width: `${progress.percent}%` }} /></div>
    <ul>{labels.map(([id, label]) => <li key={id} data-testid={`collection-${id}`}>{label} <b>{progress.groups[id].owned}/{progress.groups[id].total}</b></li>)}</ul>
    {schedule[0] && <details className="cat-arrivals">
      <summary>{t('後續到貨')} · {t('第 {n} 關到貨', { n: schedule[0][0] })}</summary>
      {schedule.map(([n, names]) => <p key={n}><b>{t(chapterFor(n).title)} · {t('第 {n} 關到貨', { n })}</b> · {names.join(' / ')}</p>)}
    </details>}
    <small>{t('集齊任一套裝的帽子與服裝，可獲得 {n} 金幣獎勵（每套一次）。', { n: SET_REWARD })}</small>
  </section>;
}

/** §5.1 first visit: try on → buy → wear, in one small bubble above the action bar. Skippable, shown once. */
function ShopGuide({ step, item, coins, onSkip, onShow }: { step: 'try' | 'buy' | 'wear' | 'broke'; item: Item | null; coins: number; onSkip: () => void; onShow: () => void }) {
  const text = step === 'broke' || !item ? t('金幣還不夠買新衣服，先去送幾單包裹吧！')
    : step === 'try' ? t('歡迎光臨！先試穿看看「{name}」（{n} 金幣）。', { name: item.name, n: item.price })
    : step === 'buy' ? t('很適合！你有 {coins} 金幣，按下方按鈕買下它吧。', { coins })
    : t('買到了！按「立即裝備」幫橘貓換上。');
  return <div className="cat-guide" role="status" data-step={step}>
    <span className="cat-guide-step" aria-hidden>{step === 'broke' ? '!' : step === 'try' ? '1' : step === 'buy' ? '2' : '3'}</span>
    <p>{text}</p>
    {step === 'try' && item && <button type="button" onClick={onShow}>{t('幫我試穿')}</button>}
    {step === 'broke' && <button type="button" onClick={() => { onSkip(); useGame.getState().goto('select'); }}>{t('去配送')}</button>}
    <button type="button" className="cat-guide-skip" onClick={onSkip}>{t('跳過')}</button>
  </div>;
}

function SetRewardModal({ sets, close }: { sets: string[]; close: () => void }) {
  const names = sets.map(id => BUNDLES.find(bundle => bundle.id === id)?.name ?? id);
  return <div className="cat-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="cat-modal cat-set-reward" role="dialog" aria-modal="true" aria-label={t('套裝集齊！')}>
      <span className="cat-set-reward-burst" aria-hidden>✦</span>
      <h2>{t('套裝集齊！')}</h2>
      <p>{names.join('、')}</p>
      <img src={houseThumbnail(sets[0]!)} alt="" width="120" height="120" />
      <p className="cat-set-reward-coins">+<Price value={sets.length * SET_REWARD} /></p>
      <button type="button" className="cat-primary" autoFocus onClick={close}>{t('太棒了')}</button>
    </div>
  </div>;
}

/** After the first look change that follows a purchase: before → after, and where to go next. */
function LookChange({ before, after, houseOpen, close }: { before: Loadout; after: Loadout; houseOpen: boolean; close: () => void }) {
  const cancel = useRef(close);
  cancel.current = close;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const deliver = () => {
    const { startLevel, save } = useGame.getState();
    close();
    startLevel(continueLevelId(save.completedLevelIds));
  };
  return <div className="cat-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="cat-modal cat-look-change" role="dialog" aria-modal="true" aria-label={t('換上新造型了！')} data-testid="look-change">
      <button type="button" className="cat-wallet-close" aria-label={t('關閉')} onClick={close}>×</button>
      <h2>{t('換上新造型了！')}</h2>
      <div className="cat-before-after">
        <figure><LookPortrait look={before} /><figcaption>{t('之前')}</figcaption></figure>
        <span aria-hidden>→</span>
        <figure data-new><LookPortrait look={after} /><figcaption>{t('現在')}</figcaption></figure>
      </div>
      <div className="cat-confirm-actions">
        {houseOpen && <button type="button" onClick={() => goThroughCabinDoor('cat')}>{t('看看小屋')}</button>}
        <button type="button" className="cat-primary" data-testid="look-deliver" autoFocus onClick={deliver}>{t('回去配送')}</button>
      </div>
    </div>
  </div>;
}

type BuyOffer = { id: string; name: string; thumbnail: string; price: number; credit: number; blocked: string | null; jump?: 'town' | 'house'; run: () => boolean };

/** FOREST_STORE_PLAN §6.2 即將到貨: the next series as a silhouette with its level. Not selectable. */
function ComingSoon({ series, thumbnail }: { series: Series; thumbnail: string }) {
  return <li className="cat-product cat-coming" data-testid="coming-soon" aria-label={t('即將到貨：{name}，第 {n} 關到貨', { name: series.name, n: series.unlock })}>
    <div className="cat-product-preview">
      <img src={thumbnail} alt="" width="120" height="92" loading="lazy" />
      <strong>{series.name}</strong>
      <span className="cat-product-status"><small><Icon name="parcel" size={12} />{t('第 {n} 關到貨', { n: series.unlock })}</small></span>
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
  const save = useGame(state => state.save);
  const { wardrobe, house, graphicsQuality, completedLevelIds, town: { levels: townLevels } } = save;
  const { buyCatItem, buyHouseItem, placeHouseItem, saveHouseLayout, saveCatLook, deleteCatLook, feedBiscuit, setWishlist, updateShop } = useGame.getState();
  const setReward = useGame(state => state.setReward);
  /** Bought something since the last look change: the next change shows the before/after card. */
  const beforePurchase = useRef<Loadout | null>(null);
  const houseOpen = isUnlocked('house', completedLevelIds);
  const [change, setChange] = useState<{ before: Loadout; after: Loadout } | null>(null);
  /** Purchase waiting for the confirmation dialog (§4.1). */
  const [confirming, setConfirming] = useState<PurchaseQuote | null>(null);
  /** Bumped to make the fitting cat do its happy hop (§5.1 step 3, §6.1). */
  const [cheer, setCheer] = useState(0);
  const [sort, setSort] = useState<'default' | 'low' | 'high' | 'new'>('default');
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [hideOwned, setHideOwned] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  /** Phones fold the catalogue tools behind one button so the grid keeps two full rows. */
  const [toolsOpen, setToolsOpen] = useState(false);
  /** §5.1 first-visit guide: try → buy → wear. Null once finished or skipped. */
  const [guideItem] = useState(() => recommendFirstBuy(wardrobe.owned, wardrobe.coins, completedLevelIds));
  const guideStart = () => wardrobe.shop.guideDone ? null : guideItem ? 'try' as const : 'broke' as const;
  const [guide, setGuide] = useState<'try' | 'buy' | 'wear' | 'broke' | null>(() => initialMode === 'shop' ? guideStart() : null);
  const [mode, setMode] = useState<Mode>(initialMode);
  useEffect(() => music.setScene(mode === 'shop' ? 'menu' : 'cottage'), [mode]);
  const [draft, setDraft] = useState<Loadout>(wardrobe.equipped);
  const [category, setCategory] = useState<ShopCategory | 'featured'>('featured');
  const [now] = useState(() => new Date());
  const [filter, setFilter] = useState<Slot | 'all'>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [furnitureFilter, setFurnitureFilter] = useState('all');
  const [mood, setMood] = useState<HouseStatus>('idle');
  const [photo, setPhoto] = useState(false);
  const [request, setRequest] = useState<HouseRequest | null>(null);
  const [furnishing, setFurnishing] = useState<HouseProduct | null>(null);
  const [focusedProduct, setFocusedProduct] = useState<Item | HouseProduct | null>(null);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [previewError, setPreviewError] = useState(false);
  /** V7 bottom sheet: peek (scene first), shop (default), browse (catalogue first). */
  const [snap, setSnap] = useState<Snap>('shop');
  const [interactOpen, setInteractOpen] = useState(() => window.matchMedia(WIDE).matches);
  const layoutRef = useRef<HTMLDivElement>(null);
  const dragSheet = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  // The result screen's 回小屋擴建 lands here with the overview already open (read, then cleared once mounted).
  const [overview, setOverview] = useState(() => useGame.getState().houseIntent === 'overview');
  useEffect(() => { useGame.getState().takeHouseIntent(); }, []);
  const toolbar = useRef<HTMLDivElement>(null);
  const width = roomWidth(house.level, house.activeRoom);
  const inventory = availableRoomInventory(house);
  const list = useRef<HTMLDivElement>(null);
  const editor = useFurnitureEditor(house, saveHouseLayout, setNotice);
  const place0 = placeOf(mode);
  useEffect(() => {
    if (place0 !== 'shop') return;
    track('shop_enter', { mode, coins: useGame.getState().save.wardrobe.coins });
    const shop = useGame.getState().save.wardrobe.shop;
    // First visit: today's stock is the baseline, so later arrivals (new series) light the category tabs.
    if (!shop.visited) updateShop({ visited: true, seen: stockCounts() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place0]);
  useEffect(() => {
    if (!setReward) return;
    setCheer(value => value + 1);
    playSfx('set');
    track('shop_set_reward', { sets: setReward.sets.join(','), coins: setReward.sets.length * SET_REWARD });
  }, [setReward]);
  const finishGuide = (skipped: boolean) => {
    track('shop_guide_step', { step: skipped ? 'skip' : 'done' });
    setGuide(null);
    updateShop({ guideDone: true });
  };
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
    if (placeOf(next) === 'house' && !houseOpen) return;
    if (next === mode || !leaveAllowed()) return;
    if (next === 'wardrobe') setDraft(cleanLook(draft, new Set(wardrobe.owned)));
    if (next === 'life') setDraft(wardrobe.equipped);
    if (next === 'decorate') editor.reset();
    setSelected(null);
    setPhoto(false);
    setRequest(null);
    setFurnishing(null);
    setFocusedProduct(null);
    setNotice('');
    setPreviewError(false);
    setSnap(next !== 'decorate' || !window.matchMedia('(orientation:landscape) and (max-height:500px)').matches ? 'shop' : 'peek');
    playSfx('paper');
    setMode(next);
    // The guide's pick is a new arrival, so it is already on the Featured shelf the shop opens on.
    if (next === 'shop' && !guide) setGuide(guideStart());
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
    if (!remove && mode === 'shop' && !wardrobe.owned.includes(item.id)) {
      track('shop_try_on', { id: item.id, price: item.price });
      if (item.price > wardrobe.coins) track('shop_buy_fail_insufficient', { id: item.id, short: item.price - wardrobe.coins });
    }
    if (!remove && guide === 'try' && item.id === guideItem?.id) {
      setGuide('buy');
      track('shop_guide_step', { step: 'try' });
    }
    setFurnishing(null);
    setPreviewError(false);
    playSfx('fabric');
    setFocusedProduct(remove ? null : item);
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
  const bundleActive = (product: HouseProduct) => fitting && !draft.shoes && product.kind === 'bundle' &&
    product.contains.every(id => Object.values(draft).includes(id));
  const previewHouse = (product: HouseProduct, remove = false) => {
    playSfx(product.kind === 'bundle' ? 'fabric' : 'tap');
    const cost = priceFor(product, wardrobe.owned);
    if (!remove && mode === 'shop' && cost > wardrobe.coins && !isHouseOwned(product, house, wardrobe)) track('shop_buy_fail_insufficient', { id: product.id, short: cost - wardrobe.coins });
    setFocusedProduct(remove ? null : product);
    setFurnishing(remove || product.kind === 'bundle' ? null : product);
    setPreviewError(false);
    setNotice(remove ? t('已取消預覽{name}', { name: product.name }) : '');
    if (product.kind === 'bundle') setDraft(before => {
      const next = { ...before };
      if (!remove) delete next.shoes;
      for (const id of product.contains) {
        const item = ITEMS_BY_ID.get(id);
        if (!item) continue;
        if (!remove) next[item.slot] = id;
        else if (next[item.slot] === id) delete next[item.slot];
      }
      return next;
    });
  };
  /** Clothing waits for its series (FOREST_STORE_PLAN §6.3); whatever the player owns stays listed. */
  const inStock = (entry: { id: string; series?: string }) => {
    const series = entry.series ? SERIES_BY_ID.get(entry.series) : undefined;
    return !series || seriesOpen(series, completedLevelIds, now) || wardrobe.owned.includes(entry.id) ||
      (HOUSE_BY_ID.get(entry.id)?.kind === 'bundle' && isHouseOwned(HOUSE_BY_ID.get(entry.id)!, house, wardrobe));
  };
  const catalogItems = ITEMS.filter(item => {
    if (item.id === 'delivery-parcel') return false;
    if (mode === 'wardrobe') return wardrobe.owned.includes(item.id) && (filter === 'all' || filter === item.slot);
    const group = itemCategory(item);
    return mode === 'shop' && group !== undefined && category !== 'featured' && category === group && inStock(item);
  });
  const houseItems = HOUSE_PRODUCTS.filter(product => {
    if (mode === 'shop') {
      const group = houseCategory(product);
      return group !== undefined && category !== 'featured' && category === group && inStock(product);
    }
    if (mode !== 'decorate' || !isHouseOwned(product, house, wardrobe)) return false;
    if (product.kind === 'surface') return furnitureFilter === 'all' || furnitureFilter === 'surface';
    return product.kind === 'furniture' && (furnitureFilter === 'all' || furnitureFilter === furnitureDefinition(product.id)?.type);
  });
  const products: (Item | HouseProduct)[] = [...catalogItems, ...houseItems];
  const featured = category === 'clothes' ? CLOTHING_FEATURED : category === 'headwear' ? HEADWEAR_FEATURED : undefined;
  if (mode === 'shop' && featured) products.sort((a, b) =>
    (featured.get(a.id) ?? featured.size) - (featured.get(b.id) ?? featured.size));
  if (mode === 'shop' && category === 'featured') {
    // 精選 (FOREST_STORE_PLAN §6.1): the new arrivals, then six weekly picks from everything else on sale.
    const shelf = [...ITEMS.filter(item => itemCategory(item) && item.id !== 'delivery-parcel'), ...HOUSE_PRODUCTS.filter(p => houseCategory(p))];
    const arrivals = new Set(newArrivals(completedLevelIds, now).map(series => series.id));
    const fresh = shelf.filter(entry => entry.price > 0 && entry.series && arrivals.has(entry.series) && inStock(entry));
    const onSale = (entry: Item | HouseProduct) => entry.price > 0 && !fresh.includes(entry) && !('kind' in entry
      ? isHouseOwned(entry, house, wardrobe) || productLock(entry, house.level, completedLevelIds, townLevels, now)
      : wardrobe.owned.includes(entry.id) || itemLock(entry, completedLevelIds, now));
    products.push(...fresh, ...weeklyPicks(shelf.filter(onSale), now));
  }
  /** §5.3: plants need the town's florist (house Lv.6 first), so the tab waits until the town exists. */
  const showPlants = townUnlocked(house.level) || HOUSE_PRODUCTS.some(p => houseCategory(p) === 'plants' && isHouseOwned(p, house, wardrobe));
  const categories = (Object.entries(SHOP_CATEGORIES) as [ShopCategory, string][]).filter(([id]) => id !== 'plants' || showPlants);
  const ownedEntry = (entry: Item | HouseProduct) => 'kind' in entry
    ? entry.kind !== 'furniture' && isHouseOwned(entry, house, wardrobe) : wardrobe.owned.includes(entry.id);
  const priceOf = (entry: Item | HouseProduct) => 'kind' in entry ? priceFor(entry, wardrobe.owned) : entry.price;
  const lockOf = (entry: Item | HouseProduct) => 'kind' in entry
    ? productLock(entry, house.level, completedLevelIds, townLevels, now) : itemLock(entry, completedLevelIds, now);
  const stockOf = (id: ShopCategory) => ITEMS.filter(item => item.id !== 'delivery-parcel' && itemCategory(item) === id && inStock(item)).length +
    HOUSE_PRODUCTS.filter(product => houseCategory(product) === id && inStock(product)).length;
  function stockCounts() { return Object.fromEntries(categories.map(([id]) => [id, stockOf(id)])); }
  /** §5.4 New mark: a category holds more in-stock products than when the player last opened it. */
  const freshCategory = (id: ShopCategory) => wardrobe.shop.seen[id] !== undefined && stockOf(id) > wardrobe.shop.seen[id]!;
  const openCategory = (id: ShopCategory | 'featured') => {
    playSfx('paper');
    setCategory(id);
    if (id !== 'featured' && freshCategory(id)) updateShop({ seen: { [id]: stockOf(id) } });
  };
  /** §6.2 catalogue tools: affordable only, hide owned, sort. */
  let visible = products;
  if (mode === 'shop') {
    if (affordableOnly) visible = visible.filter(entry => !ownedEntry(entry) && !lockOf(entry) && priceOf(entry) <= wardrobe.coins);
    if (hideOwned) visible = visible.filter(entry => !ownedEntry(entry));
    const unlockOf = (entry: Item | HouseProduct) => (entry.series && SERIES_BY_ID.get(entry.series)?.unlock) || entry.unlock || 0;
    if (sort !== 'default') visible = [...visible].sort((a, b) => sort === 'low' ? priceOf(a) - priceOf(b)
      : sort === 'high' ? priceOf(b) - priceOf(a) : unlockOf(b) - unlockOf(a));
  }
  const wish = wardrobe.wishlist ? ITEMS_BY_ID.get(wardrobe.wishlist) ?? HOUSE_BY_ID.get(wardrobe.wishlist) : undefined;
  const wishActive = wish && !ownedEntry(wish) ? wish : undefined;
  const upcoming = mode === 'shop' ? nextSeries(completedLevelIds, now) : null;
  const teaser = upcoming && [...ITEMS, ...HOUSE_PRODUCTS].find(entry => entry.series === upcoming.id &&
    (category === 'featured' || ('kind' in entry ? houseCategory(entry) : itemCategory(entry)) === category));
  const previewLook = Object.values(draft).flatMap(id => {
    const item = ITEMS_BY_ID.get(id);
    return item ? [item] : [];
  });
  const detail = focusedProduct?.description;
  const showProductDetail = mode === 'shop' && (focusedProduct ?? ITEMS_BY_ID.get(wardrobe.equipped.outfit ?? ''));
  const panelStatus = previewError ? t('裝備預覽載入失敗，請重新試穿。') :
    notice || (showProductDetail ? '' : detail) || (fitting && unowned ? t('購入試穿中的商品後即可儲存。') : '');

  const place = placeOf(mode);
  const sameLook = Object.keys(SLOT_LABELS).every(slot => draft[slot as Slot] === wardrobe.equipped[slot as Slot]);
  const bought = (id: string, price: number) => {
    track('shop_buy', { id, price, balance: useGame.getState().save.wardrobe.coins });
    if (!useGame.getState().setReward) playSfx('purchase');
    if (guide === 'buy') { setGuide('wear'); track('shop_guide_step', { step: 'buy' }); }
  };
  /** The one purchase the action bar offers: the selected product, when it can still be bought. */
  const buyOffer = ((): BuyOffer | null => {
    if (mode !== 'shop' || !focusedProduct) return null;
    if (!('kind' in focusedProduct)) {
      const item = focusedProduct;
      if (wardrobe.owned.includes(item.id)) return null;
      const lock = itemLock(item, completedLevelIds, now);
      return { id: item.id, name: item.name, thumbnail: item.thumbnail!, price: item.price, credit: 0,
        blocked: lock ?? (wardrobe.coins < item.price ? 'coins' : null), run: () => {
          if (!buyCatItem(item.id)) return false;
          bought(item.id, item.price);
          preview(item);
          setNotice(t('已購買{name}，按「立即裝備」換上。', { name: item.name }));
          return true;
        } };
    }
    const product = focusedProduct;
    const furniture = product.kind === 'furniture';
    if (!furniture && isHouseOwned(product, house, wardrobe)) return null;
    const lock = productLock(product, house.level, completedLevelIds, townLevels, now);
    const full = furniture && (house.inventory[product.id] ?? 0) >= MAX_STOCK ? t('倉庫已滿') : null;
    const price = priceFor(product, wardrobe.owned);
    const jump = lock && product.town ? 'town' as const : lock && house.level < (product.houseLevel ?? 1) ? 'house' as const : undefined;
    return { id: product.id, name: product.name, thumbnail: houseThumbnail(product.id), price, credit: product.price - price,
      blocked: lock ?? full ?? (wardrobe.coins < price ? 'coins' : null), jump, run: () => {
        if (!buyHouseItem(product.id)) return false;
        bought(product.id, price);
        previewHouse(product);
        setNotice(t(furniture ? '已購買{name}，可從倉庫布置。' : product.kind === 'bundle' ? '已購買{name}，按「立即裝備」換上。' : '已購買{name}',
          { name: product.name }));
        return true;
      } };
  })();
  const confirmOffer = (offer: BuyOffer) => {
    // Run the same pure purchase and one-time rewards as the store, without writing the save.
    const product = HOUSE_BY_ID.get(offer.id);
    const pending = product
      ? purchaseHouse(house, wardrobe, product, completedLevelIds, townLevels)?.wardrobe
      : purchase(wardrobe, offer.id, completedLevelIds);
    if (!pending) return;
    const bonus = claimSetRewards(pending).wardrobe.coins - pending.coins;
    setConfirming({ ...offer, bonus });
  };
  const focusedSet = mode === 'shop' && focusedProduct && 'kind' in focusedProduct && focusedProduct.kind === 'bundle'
    ? setOffer(focusedProduct, wardrobe.owned) : null;
  const equip = () => {
    const before = beforePurchase.current;
    if (!saveCatLook(draft)) return;
    if (before) setChange({ before, after: { ...useGame.getState().save.wardrobe.equipped } });
    beforePurchase.current = null;
    playSfx('wear');
    track('wardrobe_wear', { look: Object.values(draft).join(',') });
    setNotice(t('已換上新造型'));
    setCheer(value => value + 1);
    if (guide === 'wear') {
      finishGuide(false);
      setNotice(t('第一件新衣服到手！之後過關賺金幣，就能收集更多造型。'));
    }
  };
  const quickSave = () => {
    if (wardrobe.collection.length >= MAX_COLLECTION) {
      setNotice(t('套裝收藏已滿 {n} 套，請先刪除一套再收藏。', { n: MAX_COLLECTION }));
      return;
    }
    const lookName = name.trim() || nextLookName(wardrobe.collection, t('造型'));
    if (saveCatLook(draft, lookName)) {
      playSfx('stamp');
      track('wardrobe_save_look', { count: wardrobe.collection.length + 1 });
      setNotice(t('已收藏「{name}」', { name: lookName }));
      setName('');
    }
  };
  /** §6.1 Surprise Me: a random head + outfit + one accessory from what can be tried here. */
  const surprise = () => {
    const pool = ITEMS.filter(item => item.slot !== 'shoes' && item.id !== 'delivery-parcel' &&
      (mode === 'wardrobe' ? wardrobe.owned.includes(item.id) : inStock(item)));
    const pick = (match: (item: Item) => boolean) => {
      const options = pool.filter(match);
      return options[Math.floor(Math.random() * options.length)];
    };
    const look: Loadout = {};
    for (const item of [pick(item => item.slot === 'head'), pick(item => item.slot === 'outfit'), Math.random() < .6 ? pick(item => item.slot !== 'head' && item.slot !== 'outfit') : undefined]) {
      if (item) look[item.slot] = item.id;
    }
    setFurnishing(null);
    setFocusedProduct(null);
    setDraft(look);
    setPreviewError(false);
    setCheer(value => value + 1);
    setNotice(t('隨機搭配：{names}', { names: Object.values(look).map(id => ITEMS_BY_ID.get(id)!.name).join('、') }));
  };
  const resizeSheet = (event: PointerEvent<HTMLButtonElement>, phase: 'down' | 'move' | 'up') => {
    const grid = layoutRef.current;
    const panel = grid?.querySelector<HTMLElement>('.cat-panel');
    if (!grid || !panel || !window.matchMedia(PHONE_PORTRAIT).matches) return;
    if (phase === 'down') {
      dragSheet.current = { y: event.clientY, h: panel.offsetHeight, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    const drag = dragSheet.current;
    if (!drag) return;
    const height = Math.max(64, Math.min(grid.clientHeight - 90, drag.h + drag.y - event.clientY));
    if (Math.abs(event.clientY - drag.y) > 6) drag.moved = true;
    if (phase === 'move') {
      if (drag.moved) grid.style.gridTemplateRows = `minmax(0, 1fr) ${height}px`;
      return;
    }
    grid.style.gridTemplateRows = '';
    if (!drag.moved) { dragSheet.current = null; return; }
    // Snap to the nearest stop: under a third of the screen peeks, over ~75% browses.
    const share = height / grid.clientHeight;
    setSnap(share < .36 ? 'peek' : share > .75 ? 'browse' : 'shop');
  };

  return <main className="screen cat-room" data-mode={mode} data-place={place} data-sheet={snap !== 'peek'} data-snap={snap} data-photo={photo}>
    <header className="cat-top">
      <PostalIconButton icon="back" label={t('返回首頁')} onClick={() => { if (leaveAllowed()) goThroughCabinDoor('home'); }} />
      <div className="cat-heading">
        <RoomArt name={place === 'shop' ? 'shop' : mode === 'decorate' ? 'decorate' : 'cat-house'} size={44} />
        <div>
          <span>{getLocale() === 'en' ? BRAND_NAME : BRAND_NAME_ZH}</span>
          <h1>{TITLES[mode]}</h1>
        </div>
      </div>
      <nav className="cat-tabs" aria-label={t('地點')}>
        {PLACES.map(tab => <button type="button" key={tab.id} data-place={tab.id}
          disabled={tab.id === 'house' && !houseOpen}
          title={tab.id === 'house' && !houseOpen ? t('通關第 {n} 關解鎖', { n: UNLOCK_LEVEL.house }) : undefined}
          aria-pressed={place === tab.id} onClick={() => changeMode(tab.mode)}>
          <RoomArt name={tab.art} />{tab.name}
        </button>)}
      </nav>
      <button type="button" className="cat-wallet" aria-label={t('{n} 金幣', { n: wardrobe.coins })} aria-expanded={walletOpen}
        title={t('查看貨幣用途')} onClick={() => setWalletOpen(value => !value)}><Price value={wardrobe.coins} /></button>
      {walletOpen && <Wallet save={save} close={() => setWalletOpen(false)} openOverview={() => { setWalletOpen(false); if (leaveAllowed()) { changeMode('life'); setOverview(true); } }} />}
    </header>

    <div className="cat-room-layout" ref={layoutRef}>
      <div className="cat-showcase">
        <div className="cat-window" data-fitting={fitting}>
          {show3d ? <PreviewBoundary look={fitting ? draft : wardrobe.equipped}>
            <Suspense fallback={<Portrait label={t('正在載入 3D 場景…')} look={fitting ? draft : wardrobe.equipped} />}>
              <CatPreview key={house.activeRoom} width={width} look={fitting ? draft : wardrobe.equipped} studio={fitting} life={mode === 'life'}
                furniture={shown} selected={selected} request={request} layout={layout} cheer={cheer}
                edit={mode === 'decorate' ? { ...editor, project } : undefined} showGrid={showGrid} photo={photo} onPhoto={() => setPhoto(value => !value)}
                onStatus={reportStatus} onFurniture={interact} onCat={() => {
                  setSelected(null);
                  setRequest({ debug: 'happy' });
                  setNotice(t('橘貓向你打招呼。'));
                }} onArrival={arrive} onAssetError={onAssetError} />
            </Suspense>
          </PreviewBoundary> : <Portrait label={t('目前使用靜態角色預覽')} look={fitting ? draft : wardrobe.equipped} />}
          <div className="cat-scene-label"><Icon name={fitting ? 'bookmark' : 'home'} size={19} />
            {furnishing ? furnishing.name : fitting ? t('試衣間') : ROOM_NAMES[house.activeRoom]}
          </div>
          {mode === 'life' && <>
            <div className="cat-mood"><Icon name="paw" size={16} />{MOODS[mood]}</div>
            {notice && <p className="cat-scene-notice" role="status">{notice}</p>}
          </>}
          {/* §5.1 guide floats over the fitting room so it never takes catalogue rows on phones */}
          {guide && mode === 'shop' && <ShopGuide step={guide} item={guideItem} coins={wardrobe.coins}
            onSkip={() => finishGuide(true)} onShow={() => { if (guideItem) { openCategory(itemCategory(guideItem) ?? 'featured'); preview(guideItem); } }} />}
          {mode === 'shop' && fitting && previewLook.length > 0 && <div className="cat-current-look" data-guide-open={!!guide || undefined}>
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
              <button onClick={editor.rotate} aria-label={t('旋轉 90°')}><Icon name="retry"/><small>{t('旋轉')}</small></button>
              {editor.existing && <button onClick={editor.putAway} aria-label={t('收回倉庫')}><Icon name="parcel"/><small>{t('收納')}</small></button>}
              <button onClick={editor.confirm} disabled={!!editor.invalid} aria-label={t('確認擺放')} className="cat-primary"><Icon name="check"/><small>{t('確認')}</small></button>
              <button onClick={editor.cancel} aria-label={t('取消擺放')}><span aria-hidden className="house-float-x">×</span><small>{t('取消')}</small></button>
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
        {mode === 'life' && <div className="cat-life-sheet" data-open={interactOpen}>
          {interactOpen && <div className="cat-interact" id="cat-interact">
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
          </div>}
          {/* V7 §4: four places to go from the house; the furniture shortcuts live in the 互動 drawer or on the scene itself */}
          <nav className="cat-life-nav" aria-label={t('小屋功能')}>
            <button type="button" aria-expanded={interactOpen} aria-controls="cat-interact" onClick={() => setInteractOpen(value => !value)}>
              <span className="cat-nav-art" aria-hidden><Icon name="paw" size={26} /></span>{t('互動')}
            </button>
            <button type="button" onClick={() => changeMode('decorate')}><RoomArt name="decorate" size={34} />{t('布置')}</button>
            <button type="button" onClick={() => changeMode('wardrobe')}><RoomArt name="wardrobe" size={34} />{t('換裝')}</button>
            <button type="button" data-testid="house-overview" onClick={() => setOverview(true)}><RoomArt name="cat-house" size={34} />{t('擴建')}</button>
          </nav>
        </div>}
        {debugEnabled && mode === 'life' && <details className="cat-debug"><summary>Developer Debug Panel</summary>
          {ACTIVITIES.map(([kind, title]) => <button type="button" key={kind} onClick={() => setRequest({ debug: kind })}>{t(title)}</button>)}
        </details>}
      </div>

      {mode !== 'life' && <section className="cat-panel" aria-label={PANEL_NAMES[mode]}>
        <button type="button" className="cat-sheet-handle" aria-expanded={snap !== 'peek'} aria-controls="cat-panel-inner"
          aria-keyshortcuts="ArrowUp ArrowDown"
          onPointerDown={event => resizeSheet(event, 'down')} onPointerMove={event => resizeSheet(event, 'move')}
          onPointerUp={event => resizeSheet(event, 'up')} onPointerCancel={event => resizeSheet(event, 'up')}
          onKeyDown={event => {
            const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
            if (!step) return;
            event.preventDefault();
            setSnap(value => SNAPS[Math.max(0, Math.min(2, SNAPS.indexOf(value) + step))]!);
          }}
          onClick={() => {
            // A drag already snapped the sheet; only a plain tap toggles it.
            if (dragSheet.current?.moved) { dragSheet.current = null; return; }
            dragSheet.current = null;
            setSnap(value => value === 'peek' ? 'shop' : 'peek');
          }}>
          {PANEL_NAMES[mode]}
        </button>
        <div className="cat-panel-inner" id="cat-panel-inner">
          <div className="cat-catalog-heading">
            <div className="cat-catalog-title">
              <h2><Icon name={mode === 'shop' ? 'parcel' : mode === 'decorate' ? 'home' : 'bookmark'} />{PANEL_NAMES[mode]}</h2>
              {place === 'shop' && <>
                <span className="cat-airmail" aria-hidden />
                {mode === 'shop' && <button type="button" className="cat-tools-open" aria-expanded={toolsOpen}
                  data-active={affordableOnly || hideOwned || sort !== 'default' || (!!wishActive && wardrobe.coins >= priceOf(wishActive)) || undefined}
                  onClick={() => setToolsOpen(value => !value)}>{t('篩選')}</button>}
                <nav className="cat-shop-tabs" aria-label={t('百貨分頁')}>
                  {SHOP_TABS.map(tab => <button type="button" key={tab.mode} aria-pressed={mode === tab.mode} onClick={() => changeMode(tab.mode)}>
                    <Icon name={tab.icon} size={17} />{tab.name}
                  </button>)}
                </nav>
              </>}
            </div>
            {mode === 'shop' && <nav className="cat-filters" aria-label={t('商品分類')}>
              <button type="button" aria-pressed={category === 'featured'} onClick={() => openCategory('featured')}><Icon name="star" size={22} />{t('精選')}</button>
              {categories.map(([id, label]) =>
                <button type="button" key={id} aria-pressed={category === id} onClick={() => openCategory(id)}>
                  {CATEGORY_ART[id] ? <img className="cat-ui-icon" src={CATEGORY_ART[id]} alt="" width="28" height="28" /> : <Icon name="bookmark" size={22} />}
                  {label}
                  {freshCategory(id) && <span className="cat-new" aria-label={t('新品')}>New</span>}
                </button>)}
            </nav>}
            {mode === 'shop' && <div className="cat-tools" role="toolbar" aria-label={t('目錄工具')} data-open={toolsOpen}>
              <button type="button" aria-pressed={affordableOnly} onClick={() => setAffordableOnly(value => !value)}>{t('買得起')}</button>
              <button type="button" aria-pressed={hideOwned} onClick={() => setHideOwned(value => !value)}>{t('隱藏已擁有')}</button>
              <label><span className="sr-only">{t('排序')}</span>
                <select aria-label={t('排序')} value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
                  <option value="default">{t('推薦排序')}</option>
                  <option value="low">{t('價格低→高')}</option>
                  <option value="high">{t('價格高→低')}</option>
                  <option value="new">{t('最新到貨')}</option>
                </select>
              </label>
              {wishActive && <button type="button" className="cat-wish-goal" data-ready={wardrobe.coins >= priceOf(wishActive)}
                onClick={() => 'kind' in wishActive ? previewHouse(wishActive) : preview(wishActive)}>
                ♥ {wardrobe.coins >= priceOf(wishActive) ? t('可以買{name}了！', { name: wishActive.name })
                  : t('{name}還差 {n} 金幣', { name: wishActive.name, n: priceOf(wishActive) - wardrobe.coins })}
              </button>}
            </div>}
            {mode === 'wardrobe' && <nav className="cat-filters cat-slot-filters" aria-label={t('依裝備部位篩選')}>
              <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('所有部位')}</button>
              {(Object.entries(SLOT_LABELS) as [Slot, string][]).filter(([slot]) =>
                ITEMS.some(item => item.slot === slot && wardrobe.owned.includes(item.id)))
                .map(([slot, label]) => <button type="button" key={slot} aria-pressed={filter === slot} onClick={() => setFilter(slot)}>{label}</button>)}
            </nav>}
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
            {mode === 'wardrobe' && <CollectionProgressCard owned={wardrobe.owned} />}
            {/* D120: saved outfits first, not at the end of the grid. §4.3: the count follows every save. */}
            {mode === 'wardrobe' && <details className="cat-collection" open>
              <summary>{t('套裝收藏')} <small data-testid="saved-looks-count">{wardrobe.collection.length} / {MAX_COLLECTION}</small></summary>
              <ul className="cat-equipped">{wardrobe.collection.map(look => <li key={look.name}>
                <button type="button" className="cat-look" aria-label={t('套用{name}', { name: look.name })} onClick={() => {
                  setDraft(look.slots); setPreviewError(false); setNotice(t('已套用{name}，按「換上造型」穿上。', { name: look.name }));
                  track('wardrobe_apply_look', { name: look.name });
                }}>
                  <span className="cat-look-parts" aria-hidden>{Object.values(look.slots).map(id => ITEMS_BY_ID.get(id)).filter(Boolean)
                    .map(item => <img key={item!.id} src={item!.thumbnail} alt="" width="26" height="26" />)}</span>
                  <span>{look.name}</span>
                </button>
                <button type="button" aria-label={t('刪除套裝 {name}', { name: look.name })} onClick={() => {
                  deleteCatLook(look.name); setNotice(t('已刪除「{name}」', { name: look.name }));
                  track('wardrobe_delete_look', { name: look.name });
                }}>×</button>
              </li>)}</ul>
              {wardrobe.collection.length >= MAX_COLLECTION && <p className="cat-collection-full" role="status">{t('套裝收藏已滿 {n} 套，請先刪除一套再收藏。', { n: MAX_COLLECTION })}</p>}
              <form className="cat-collection-form" onSubmit={event => { event.preventDefault(); quickSave(); }}>
                <input aria-label={t('套裝名稱')} placeholder={t('套裝名稱（可留空）')} value={name} maxLength={MAX_LOOK_NAME} onChange={event => setName(event.target.value)} />
                <button type="submit" disabled={unowned || wardrobe.collection.length >= MAX_COLLECTION}>{t('收藏目前造型')}</button>
              </form>
            </details>}
            <ul className="cat-products">
              {visible.map(product => {
                if (!('kind' in product)) {
                  const owned = wardrobe.owned.includes(product.id);
                  const active = !furnishing && draft[product.slot] === product.id;
                  const lockText = owned ? null : itemLock(product, completedLevelIds, now);
                  const lockedItem = !!lockText;
                  return <Product key={product.id} name={product.name} description={product.description} thumbnail={product.thumbnail!}
                    price={mode === 'shop' ? product.price : undefined} short={wardrobe.coins < product.price}
                    guide={guide === 'try' && guideItem?.id === product.id}
                    wished={wardrobe.wishlist === product.id} onWish={mode === 'shop' && !owned ? () => setWishlist(wardrobe.wishlist === product.id ? null : product.id) : undefined}
                    selected={active} owned={owned} locked={lockedItem}
                    tag={owned ? active ? t('試穿中') : mode === 'wardrobe' ? undefined : t('已擁有') : lockText ?? undefined}
                    actionLabel={t(active ? '卸下{name}' : '試穿{name}', { name: product.name })} onAction={() => preview(product, active)} />;
                }
                const owned = isHouseOwned(product, house, wardrobe);
                const furniture = product.kind === 'furniture';
                const localStock = furniture ? inventory[product.id] ?? 0 : 0;
                const inRoom = furniture ? countPlaced(layout, product.id) : 0;
                const active = mode === 'decorate' ? furniture ? inRoom > 0 :
                  product.kind === 'surface' && house.placed[product.slot] === product.id : furnishing?.id === product.id || bundleActive(product);
                const lock = productLock(product, house.level, completedLevelIds, townLevels, now);
                const set = product.kind === 'bundle' && mode === 'shop' && !owned ? setOffer(product, wardrobe.owned) : null;
                const price = priceFor(product, wardrobe.owned);
                return <Product key={product.id} name={product.name} description={product.description} thumbnail={houseThumbnail(product.id)}
                  price={mode === 'shop' ? price : undefined} short={wardrobe.coins < price}
                  note={set ? set.owned > 0 ? t('已擁有 {owned}/{total} 件，折抵 {n}', { owned: set.owned, total: set.total, n: set.credit })
                    : t('比單買省 {n}', { n: set.parts.reduce((sum, part) => sum + part.item.price, 0) - set.list }) : undefined}
                  wished={wardrobe.wishlist === product.id} onWish={mode === 'shop' && !owned && product.kind !== 'supply' ? () => setWishlist(wardrobe.wishlist === product.id ? null : product.id) : undefined}
                  selected={active} highlight={mode === 'decorate' ? editor.candidate?.productId === product.id : active}
                  owned={owned && !furniture} locked={!!lock && mode === 'shop'} tag={mode === 'shop' ? lock ?? (owned && !furniture ? t('已擁有') : undefined)
                    : furniture ? t('倉庫 {n} · 房內 {room}', { n: localStock - inRoom, room: inRoom }) : undefined}
                  actionLabel={t(mode === 'decorate' ? '布置{name}' : active ? '取消預覽{name}' : '預覽{name}', { name: product.name })}
                  onAction={() => {
                    if (mode !== 'decorate') previewHouse(product, active);
                    else if (furniture) {
                      const roomItem = editor.layout.find(item => item.productId === product.id);
                      if (localStock === inRoom && roomItem) editor.select(roomItem);
                      else editor.start(product.id);
                    } else if (placeHouseItem(product.id)) {
                      setFocusedProduct(product);
                      setNotice(t('已套用{name}', { name: product.name }));
                    }
                  }} />;
              })}
              {teaser && <ComingSoon series={upcoming!} thumbnail={'kind' in teaser ? houseThumbnail(teaser.id) : teaser.thumbnail!} />}
            </ul>
            {visible.length === 0 && !teaser && <p>{products.length && mode === 'shop' ? t('沒有符合篩選條件的商品。') : t('目前沒有可用商品。')}</p>}
          </div>
          {(place === 'shop' || detail || notice) && <footer className="cat-panel-footer">
            {focusedSet && <ul className="cat-set-parts" aria-label={t('套裝內容')}>
              {focusedSet.parts.map(({ item, owned }) => <li key={item.id} data-owned={owned}>
                <img src={item.thumbnail} alt="" width="30" height="30" />{item.name}
                <span>{owned ? t('已擁有') : <Price value={item.price} />}</span>
              </li>)}
              <li className="cat-set-sum">{t('單買合計 {total}，套裝價 {list}', { total: focusedSet.parts.reduce((sum, part) => sum + part.item.price, 0), list: focusedSet.list })}
                {focusedSet.credit > 0 && focusedSet.owned < focusedSet.total && <> · {t('折抵 {n}', { n: focusedSet.credit })}</>}</li>
            </ul>}
            {panelStatus && <p className="cat-notice" role="status">{panelStatus}</p>}
            {place === 'shop' && <div className="cat-actions cat-action-bar">
              {fitting && <button type="button" className="cat-reset" onClick={() => { setDraft(DEFAULT_LOOK); setPreviewError(false); setNotice(t('已還原預設預覽')); }}>
                <Icon name="retry" size={16} /><span>{t('還原預設')}</span>
              </button>}
              {fitting && <button type="button" className="cat-reset" onClick={surprise}><Icon name="sparkle" size={16} /><span>{t('隨機搭配')}</span></button>}
              {buyOffer?.jump && (buyOffer.jump !== 'house' || houseOpen) && <button type="button" className="cat-reset" onClick={() => {
                if (buyOffer.jump === 'town') useGame.getState().openTownMap();
                else if (leaveAllowed()) { changeMode('life'); setOverview(true); }
              }}><Icon name="map" size={16} /><span>{buyOffer.jump === 'town' ? t('前往小鎮') : t('前往擴建')}</span></button>}
              {buyOffer ? <button type="button" className="cat-primary cat-buy" aria-label={t('購買{name}，{n} 金幣', { name: buyOffer.name, n: buyOffer.price })}
                data-guide={guide === 'buy' || undefined}
                disabled={!!buyOffer.blocked} onClick={() => confirmOffer(buyOffer)}>
                {buyOffer.blocked === 'coins' ? <><Price value={buyOffer.price} /><span>{t('還差 {n} 金幣', { n: buyOffer.price - wardrobe.coins })}</span></> :
                  buyOffer.blocked ? <><Icon name="lock" size={16} />{buyOffer.blocked}</> :
                  <>{buyOffer.price > 0 ? <Price value={buyOffer.price} /> : t('免費')}<span>{buyOffer.price > 0 ? t('購買') : t('領取')}</span></>}
              </button> : fitting && <button type="button" className="cat-primary" data-guide={guide === 'wear' || undefined}
                disabled={unowned || previewError || sameLook} onClick={equip}>
                <Icon name="check" size={17} />{mode === 'shop' ? t('立即裝備') : sameLook ? t('已裝備') : t('換上造型')}</button>}
              {mode === 'shop' && furnishing && 'slot' in furnishing && isHouseOwned(furnishing, house, wardrobe) && <button type="button" className={buyOffer ? undefined : 'cat-primary'}
                disabled={furnishing.kind === 'furniture' && countPlaced(house.layout, furnishing.id) >= (inventory[furnishing.id] ?? 0)}
                onClick={() => {
                  if (placeHouseItem(furnishing.id)) setNotice(t('已布置{name}', { name: furnishing.name }));
                  else setNotice(t('目前沒有合適位置，可到小屋的編輯中調整。'));
                }}>{t('布置{name}', { name: furnishing.name })}</button>}
            </div>}
          </footer>}
        </div>
      </section>}
    </div>
    {houseOpen && overview && <HouseOverview close={() => { setOverview(false); setSelected(null); setRequest(null); setNotice(''); }}/>}
    {confirming && <ConfirmPurchase offer={confirming} coins={wardrobe.coins} onCancel={() => setConfirming(null)} onConfirm={() => {
      // Cleared before running, so a double click cannot charge twice.
      const offer = confirming;
      setConfirming(null);
      const before = { ...useGame.getState().save.wardrobe.equipped };
      if (offer.run()) beforePurchase.current = before;
    }} />}
    {change && !setReward && <LookChange {...change} houseOpen={houseOpen} close={() => setChange(null)} />}
    {setReward && <SetRewardModal sets={setReward.sets} close={() => useGame.getState().clearSetReward()} />}
  </main>;
}
