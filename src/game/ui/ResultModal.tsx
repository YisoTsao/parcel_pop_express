import { useEffect, useState, type CSSProperties } from 'react';
import { TOWN_BUILDINGS } from '../town/townProgression';
import { townUnlocked } from '../town/townSave';
import { useGame } from '../state/gameStore';
import { LEVELS } from '../data/levels';
import { objectiveProgress } from '../engine';
import { GoalIcon, goalName } from './ParcelIcon';
import { StarRow } from './Stars';
import { GameModal, Icon, PostalStamp } from './kit';

import type { WinReward } from '../cat/wardrobeSave';
import { MATERIAL_INFO, MATERIALS, type Loot } from '../cat/materials';
import { expansionStatus, type ExpansionStatus } from '../cat/houseSave';
import { t, useLocale, useT } from '../../shared/i18n';
import { featureUnlockedBy, isUnlocked, unlockCopy, type Feature } from '../cat/unlocks';
import { goThroughCabinDoor } from '../cat/cabinNavigation';
import { seriesLaunchedBy, type Series } from '../cat/series';
import { currentWish, deliveriesLeft, type Wish } from '../cat/wish';
import { ITEMS } from '../cat/catalog';

const FEATURE_ICON = { shop: 'art/ui/icons/shop.webp', house: 'art/ui/icons/cat-house.webp', daily: null } as const;

/** D117: shown once — on the first clear of the level that opens a feature. */
function UnlockCard({ feature }: { feature: Feature }) {
  useT();
  const copy = unlockCopy(feature);
  const icon = FEATURE_ICON[feature];
  const go = () => (feature === 'daily' ? useGame.getState().goto('calendar') : goThroughCabinDoor(feature === 'shop' ? 'shop' : 'cat'));
  return (
    <section className="unlock-card" data-testid={`unlock-${feature}`} aria-label={copy.title}>
      <span className="unlock-new" aria-hidden>NEW</span>
      <span className="unlock-icon" aria-hidden>{icon ? <img src={icon} alt="" width="48" height="48" /> : <Icon name="calendar" size={32} />}</span>
      <span className="unlock-text">
        <strong>{copy.title}</strong>
        <small>{copy.body}</small>
      </span>
      <button className="kit-modal-btn unlock-go" onClick={go}>{copy.cta}</button>
    </section>
  );
}

/** FOREST_STORE_PLAN §6.4: a clothing series goes on sale — same NEW card, once, on that level's first clear. */
function SeriesCard({ series }: { series: Series }) {
  useT();
  const icon = ITEMS.find(item => item.series === series.id && item.price > 0)?.thumbnail;
  return (
    <section className="unlock-card" data-testid={`series-${series.id}`} aria-label={t('{name}系列到貨了！', { name: series.name })}>
      <span className="unlock-new" aria-hidden>NEW</span>
      <span className="unlock-icon" aria-hidden>{icon ? <img src={icon} alt="" width="48" height="48" /> : <Icon name="parcel" size={32} />}</span>
      <span className="unlock-text">
        <strong>{t('{name}系列到貨了！', { name: series.name })}</strong>
        <small>{t('森林百貨上架了新衣服，到「精選」看看。')}</small>
      </span>
      <button className="kit-modal-btn unlock-go" onClick={() => goThroughCabinDoor('shop')}>{t('去逛逛')}</button>
    </section>
  );
}

/**
 * Shop spec §6.2: this win's coins made the pinned wishlist item affordable. Shown only on the win that crosses
 * the price, so it never nags on later results.
 */
function wishReady(wish: Wish, earned: number) {
  return wish.gap === 0 && wish.coins - earned < wish.price;
}

function WishCard({ wish }: { wish: Wish }) {
  useT();
  return (
    <section className="unlock-card" data-testid="wish-ready" aria-label={t('可以買心願商品了！')}>
      <span className="unlock-new" aria-hidden>♥</span>
      <span className="unlock-icon" aria-hidden><img src={wish.thumbnail} alt="" width="48" height="48" /></span>
      <span className="unlock-text">
        <strong>{t('可以買心願商品了！')}</strong>
        <small>{t('金幣已足夠購買{name}。', { name: wish.name })}</small>
      </span>
      <button className="kit-modal-btn unlock-go" onClick={() => goThroughCabinDoor('shop')}>{t('去購買')}</button>
    </section>
  );
}

/** This delivery's coins move the truck towards the store. Shown while the pinned product is still out of reach. */
function WishDelivery({ wish, earned, instant }: { wish: Wish; earned: number; instant: boolean }) {
  useT();
  const at = (coins: number) => Math.max(0, Math.min(1, coins / wish.price)) * 100;
  const [pos, setPos] = useState(() => at(instant ? wish.coins : wish.coins - earned));
  useEffect(() => {
    const id = window.setTimeout(() => setPos(at(wish.coins)), instant ? 0 : 500);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wish.coins, instant]);
  return (
    <section className="wish-delivery" data-testid="wish-delivery" data-instant={instant || undefined} aria-label={t('心願進度')}>
      <span className="wish-road" role="progressbar" aria-label={wish.name} aria-valuemin={0} aria-valuemax={wish.price} aria-valuenow={wish.coins} style={{ '--at': `${pos}%` } as CSSProperties}>
        <span className="wish-road-done" />
        <span className="wish-truck" aria-hidden><Icon name="truck" size={22} /></span>
      </span>
      <img src={wish.thumbnail} alt="" width="40" height="40" />
      <small>{t('{name}還差 {n} 金幣', { name: wish.name, n: wish.gap })}{t('・約 {n} 單', { n: deliveriesLeft(wish.gap) })}</small>
    </section>
  );
}

/**
 * Result panel layout (docs/UI_ART_GUIDELINES.md §結算): stars → one coin number → reward tiles → one progress
 * strip → big Next button. Breakdown, objectives, shopping list and stats live behind "Details".
 */

/** Victory payoff (D84): leftover moves turn into coins, counted up one move at a time; first clears add a bonus. Credited when the winning turn is committed. */
function MoveBonus({ reward, instant }: { reward: WinReward; instant: boolean }) {
  const { moves: left, perMove, base, firstClear, total } = reward;
  const [n, setN] = useState(instant ? left : 0);
  useT();
  useEffect(() => {
    if (instant || left === 0) return setN(left);
    setN(0);
    let k = 0;
    const id = window.setInterval(() => {
      k++;
      setN(k);
      if (k >= left) window.clearInterval(id);
    }, 140);
    return () => window.clearInterval(id);
  }, [left, instant]);
  if (total <= 0) return null;
  const label = firstClear
    ? t('首次配送獎勵 {base} 金幣，剩餘 {left} 步，每步 {per} 金幣，共 {total} 金幣', { base, left, per: perMove, total })
    : t('重複配送，剩餘 {left} 步，每步 {per} 金幣，共 {total} 金幣', { left, per: perMove, total });
  return (
    <div className="move-bonus" data-testid="move-bonus" data-first-clear={firstClear} aria-label={label}>
      <span className="mb-coins">
        <span key={n} className={`coin ${instant ? '' : 'pop'}`} aria-hidden>
          <Icon name="cat" size={21} />
        </span>
        +{base + n * perMove}
      </span>
      <span className="mb-moves">
        {firstClear ? t('首次 +{base}', { base }) : t('重複配送')}
        {left > 0 ? t('・剩 {n} 步 ×{per}', { n: left, per: perMove }) : ''}
      </span>
    </div>
  );
}

/** What is still missing for the next expansion, in plain words. */
function missingText(status: ExpansionStatus) {
  const parts: string[] = [];
  const rushLeft = Math.max(0, status.rush.need - status.rush.have);
  if (rushLeft) {
    for (const id of MATERIALS) {
      const gap = status.materials[id].need - status.materials[id].have;
      if (gap > 0) parts.push(`${MATERIAL_INFO[id].name} ${gap}`);
    }
  }
  if (!status.stamps.met) parts.push(t('郵票 {n}', { n: status.stamps.need - status.stamps.have }));
  if (!status.coins.met) parts.push(t('金幣 {n}', { n: status.coins.need - status.coins.have }));
  if (!status.milestone.met) parts.push(t('完成第 {n} 關', { n: status.milestone.level }));
  return parts.join('・');
}

/** One progress strip: name, bar, count — and a call to action once it is ready. */
function GoalStrip({ name, done, total, ready, action, testId, barLabel }: {
  name: string; done: number; total: number; ready: boolean; action?: { label: string; icon: 'home' | 'sparkle'; onClick: () => void; primary?: boolean }; testId?: string; barLabel: string;
}) {
  return (
    <div className="loot-goal" data-ready={ready} data-testid={testId}>
      <div className="loot-goal-head">
        <Icon name="home" size={16} />
        <span className="loot-goal-name">{name}</span>
        <small>{done}/{total}</small>
      </div>
      <div className="kit-progress loot-progress" role="progressbar" aria-label={barLabel} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span className="kit-progress-fill" style={{ width: `${(done / Math.max(1, total)) * 100}%` }} />
      </div>
      {action && (
        <button className={`kit-modal-btn ${action.primary === false ? 'secondary' : 'primary'} loot-build`} onClick={action.onClick}>
          <Icon name={action.icon} size={18} />{action.label}
        </button>
      )}
    </div>
  );
}

/** 包裹開箱 (GAME_LOOP_REDESIGN §3, §7.4): the delivered parcel's contents as reward tiles, then the next goal. */
function ParcelLoot({ loot, stamps, instant }: { loot: Loot; stamps: number; instant: boolean }) {
  const save = useGame((s) => s.save);
  useT();
  const status = expansionStatus(save);
  const townBuild = save.town.construction;
  const items = [
    ...MATERIALS.filter((id) => loot.materials[id] > 0).map((id) => ({
      key: id, icon: <GoalIcon type="collectColor" color={MATERIAL_INFO[id].color} size={30} />, label: MATERIAL_INFO[id].name, n: loot.materials[id],
    })),
    ...(loot.rush ? [{ key: 'rush', icon: <Icon name="sparkle" size={26} className="kit-icon loot-rush" />, label: t('加急章'), n: loot.rush }] : []),
    ...(stamps > 0 ? [{ key: 'stamps', icon: <Icon name="star" size={26} className="kit-icon loot-stamp" />, label: t('郵票'), n: stamps }] : []),
  ];
  const { openHouseOverview, openTownMap } = useGame.getState();
  const houseOpen = isUnlocked('house', save.completedLevelIds);
  return (
    <section className="parcel-loot" data-anim={!instant} aria-label={t('包裹開箱')} data-testid="parcel-loot">
      <ul className="loot-items" aria-label={t('包裹內容')}>
        {items.map((item, i) => (
          <li key={item.key} style={{ ['--i' as string]: i }} data-loot={item.key} title={item.label}>
            {item.icon}
            <b>×{item.n}</b>
            <span className="loot-label">{item.label}</span>
          </li>
        ))}
        {items.length === 0 && <li className="loot-empty">{t('這次沒有材料：同色貨箱每清 5 個換 1 份')}</li>}
      </ul>
      {items.length > 0 && <p className="loot-purpose">{t('材料、加急章和郵票可用於小屋擴建與小鎮建設。')}</p>}
      {houseOpen && status?.construction && (
        <GoalStrip name={t(status.construction.remaining > 0 ? '{name}施工中' : '{name}完工了！', { name: status.name })}
          done={status.construction.total - status.construction.remaining} total={status.construction.total}
          ready={status.construction.remaining === 0} barLabel={t('施工進度')}
          action={status.construction.remaining === 0
            ? { label: t('回小屋揭幕'), icon: 'sparkle', onClick: openHouseOverview }
            : { label: t('查看擴建需求'), icon: 'home', onClick: openHouseOverview, primary: false }} />
      )}
      {townBuild && (
        <GoalStrip name={t(townBuild.remaining > 0 ? '{name}施工中' : '{name}完工了！', { name: TOWN_BUILDINGS[townBuild.building].name })}
          done={townBuild.total - townBuild.remaining} total={townBuild.total} ready={townBuild.remaining === 0}
          barLabel={t('小鎮施工進度')} testId="town-construction"
          action={townBuild.remaining === 0 ? { label: t('回小鎮揭幕'), icon: 'sparkle', onClick: openTownMap } : undefined} />
      )}
      {!townBuild && townUnlocked(save.house.level) && (
        <button className="kit-modal-btn secondary loot-build" onClick={openTownMap}>
          <Icon name="map" size={18} />{t('查看小鎮建設')}
        </button>
      )}
      {houseOpen && status && !status.construction && (
        <GoalStrip name={t('下一個擴建・{name}', { name: status.name })}
          done={status.materialProgress.have} total={status.materialProgress.need} ready={status.ready} barLabel={t('擴建材料進度')}
          action={{ label: t(status.ready ? '回小屋擴建' : '查看擴建需求'), icon: 'home', onClick: openHouseOverview, primary: status.ready }} />
      )}
    </section>
  );
}

/** VictoryPanel / DefeatPanel (ART_003): kraft card, ribbon title, stamp. */
export function ResultModal() {
  const phase = useGame((s) => s.phase);
  const game = useGame((s) => s.game);
  const daily = useGame((s) => s.dailyDate);
  const reduced = useGame((s) => s.save.reducedMotion);
  const save = useGame((s) => s.save);
  const stars = useGame((s) => s.lastStars);
  const reward = useGame((s) => s.lastReward);
  const loot = useGame((s) => s.lastLoot);
  const streak = useGame((s) => s.failStreak);
  const locale = useLocale();
  const { restart, nextLevel, goto } = useGame.getState();
  useT();
  if (phase !== 'result' || !game) return null;
  const won = game.status === 'won';
  const progress = objectiveProgress(game.objectives, game.progress);
  const isLast = !daily && game.levelId === LEVELS[LEVELS.length - 1]!.id;
  const label = daily ? t('每日訂單 {date}', { date: daily.slice(5).replace('-', '/') }) : t('第 {n} 關', { n: game.levelId });
  const status = won && loot ? expansionStatus(save) : null;
  const construction = status?.construction ?? save.town.construction;
  const missing = status && !status.construction && !status.ready && isUnlocked('house', save.completedLevelIds) ? missingText(status) : '';
  const unlocked = won && !daily && reward?.firstClear ? featureUnlockedBy(game.levelId) : null;
  const launched = won && !daily && reward?.firstClear && !unlocked ? seriesLaunchedBy(game.levelId) : null;
  const wish = won && reward && !unlocked && !launched ? currentWish(save) : null;

  const rows = (
    <ul className="result-rows">
      {progress.map((p) => (
        <li key={p.color ?? p.type} className={p.done ? 'ok' : 'miss'}>
          <GoalIcon type={p.type} color={p.color} size={24} />
          <span className="result-row-label">{goalName(p.type, p.color) || t('配送數量')}</span>
          <span className="result-row-value">
            {p.current} / {p.target}
          </span>
          {p.done ? <Icon name="check" size={18} className="kit-icon result-ok" /> : <span className="result-miss">{t('差 {n}', { n: p.target - p.current })}</span>}
        </li>
      ))}
      <li className={won ? 'ok' : 'miss'}>
        <span className="result-row-ico" aria-hidden>
          ⏱
        </span>
        <span className="result-row-label">{t('剩餘步數')}</span>
        <span className="result-row-value">{game.remainingMoves}</span>
        {won ? <Icon name="check" size={18} className="kit-icon result-ok" /> : <span className="result-miss" />}
      </li>
    </ul>
  );

  return (
    <GameModal
      title={won ? t('配送完成！') : t('配送未完成…')}
      // The English subtitle only decorates the Chinese title; in English it would repeat it.
      subtitle={locale === 'en' ? undefined : won ? 'DELIVERY COMPLETE' : 'DELIVERY INCOMPLETE'}
      tone={won ? 'red' : 'cocoa'}
      labelledBy="result-title"
      className={`result-panel ${won ? 'won' : 'lost'}`}
      testId={won ? 'result-won' : 'result-lost'}
    >
      {won && <PostalStamp title={t('配送完成')} sub="DELIVERED" className={`result-stamp ${reduced ? '' : 'anim'}`} />}
      <div className="result-hero">
        {won && stars && (
          <span className="result-stars" data-testid="result-stars" data-stars={stars}>
            <StarRow n={stars} size={46} animate={!reduced} />
          </span>
        )}
        <p className="result-level">{label}</p>
      </div>
      {won ? (
        <>
          {reward && <MoveBonus reward={reward} instant={reduced} />}
          {unlocked && <UnlockCard feature={unlocked} />}
          {launched && <SeriesCard series={launched} />}
          {wish && reward && (wishReady(wish, reward.total) ? <WishCard wish={wish} />
            : wish.gap > 0 && <WishDelivery wish={wish} earned={reward.total} instant={reduced} />)}
          {loot && <ParcelLoot loot={loot.loot} stamps={loot.stamps} instant={reduced} />}
          <details className="result-more">
            <summary>{t('詳細資料')}</summary>
            {rows}
            {loot?.depot && (
              <p className="loot-depot" data-testid="depot-bonus">
                <Icon name="parcel" size={16} />
                {t('驛站委託完成：已含加急章 ×{n}', { n: loot.depot.rush })}
                {loot.depot.materials ? t('、各材料 ×{n}', { n: loot.depot.materials }) : ''}
              </p>
            )}
            {construction && construction.remaining > 0 && (
              <p className="loot-missing">{t('這次配送讓工地前進了一步，再配送 {n} 次就完工。', { n: construction.remaining })}</p>
            )}
            {missing && <p className="loot-missing">{t('還差：{list}', { list: missing })}</p>}
            <p className="result-note">
              {t('清除 {n} 箱・最高連鎖 ×{combo}', { n: game.totalCleared, combo: game.maxCombo })}
              {game.specialsCreated ? t('・特殊箱 {n}', { n: game.specialsCreated }) : ''}
            </p>
          </details>
        </>
      ) : (
        <div className="result-sheet">
          {rows}
          {/* §5.5: after two losses in a row the next attempt starts with an extra free hint */}
          {!daily && streak.levelId === game.levelId && streak.n >= 2 ? (
            <p className="result-note result-assist" data-testid="assist">{t('這關有點難！下一次挑戰多送你 1 次免費提示。')}</p>
          ) : (
            <p className="result-note">{t('再試一次，一定可以完成的！')}</p>
          )}
        </div>
      )}
      <div className="result-actions">
        {won ? (
          <button className="kit-modal-btn primary result-next" data-testid="next-level" onClick={() => nextLevel()} autoFocus>
            {daily ? t('回到首頁') : isLast ? t('回到地圖') : t('下一關')}
            <Icon name="play" size={20} />
          </button>
        ) : (
          <button className="kit-modal-btn danger result-next" data-testid="retry" onClick={() => restart()} autoFocus>
            {t('再試一次')}
            <Icon name="retry" size={20} />
          </button>
        )}
        <button className="kit-modal-btn secondary result-map" onClick={() => goto(daily ? 'calendar' : 'select')}>
          <Icon name="map" size={18} />
          {daily ? t('返回日曆') : t('返回地圖')}
        </button>
      </div>
    </GameModal>
  );
}
