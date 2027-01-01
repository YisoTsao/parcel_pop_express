import { lazy, Suspense, useEffect, useState } from 'react';
import { CommissionBoard } from './CommissionBoard';
import { BUILDING_IDS } from '../town/townProgression';
import { buildingStatus, canClaimBakery, townUnlocked } from '../town/townSave';
import { expansionStatus } from '../cat/houseSave';
import { goThroughCabinDoor } from '../cat/cabinNavigation';
import { useGame } from '../state/gameStore';
import { LEVELS, allLevelsCleared, continueLevelId } from '../data/levels';
import { localDateKey } from '../levelgen';
import { dailyStreak } from '../../shared/storage';
import { Icon } from './kit/Icons';
import { getLocale, levelName, useT } from '../../shared/i18n';
import { isUnlocked, UNLOCK_LEVEL, type Feature } from '../cat/unlocks';
import { GameLogo, PostalIconButton, PrimaryGameButton, ProgressBar, SecondaryGameButton } from './kit';

const TownMap = lazy(() => import('./TownMap').then(m => ({ default: m.TownMap })));

/**
 * Main menu (ART_001): a hanging wooden signboard with the brand mark and postal-ticket
 * actions, over the live 3D post-office diorama (render3d/HomeDiorama).
 */
export function HomeScreen() {
  const houseReady = useGame(s => {
    const build = s.save.house.construction;
    return build ? build.remaining === 0 : !!expansionStatus(s.save)?.ready;
  });
  const town = useGame(s => townUnlocked(s.save.house.level));
  const townReady = useGame(s => {
    const build = s.save.town.construction;
    return canClaimBakery(s.save.town, localDateKey()) || (build ? build.remaining === 0 : BUILDING_IDS.some(id => buildingStatus(s.save, id)?.ready));
  });
  const [townOpen, setTownOpen] = useState(false);
  const townIntent = useGame(s => s.townIntent);
  useEffect(() => { if (townIntent && useGame.getState().takeTownIntent()) setTownOpen(true); }, [townIntent]);
  // §3.3: Continue always points at the highest unlocked level not yet cleared (never the last one played)
  const last = useGame((s) => continueLevelId(s.save.completedLevelIds));
  const allDone = useGame((s) => allLevelsCleared(s.save.completedLevelIds));
  const done = useGame((s) => s.save.completedLevelIds.length);
  const dailyDone = useGame((s) => s.save.dailyDone);
  const { startLevel, goto, toggleSettings } = useGame.getState();
  const today = localDateKey();
  const doneToday = dailyDone.includes(today);
  const streak = dailyStreak(dailyDone, today);
  const lastName = LEVELS.find((l) => l.id === last)?.name;
  const completed = useGame((s) => s.save.completedLevelIds);
  const coins = useGame(s => s.save.wardrobe.coins);
  const shopVisited = useGame((s) => s.save.wardrobe.shop.visited);
  const t = useT();
  const open = (f: Feature) => isUnlocked(f, completed);
  // D117: a locked place stays visible (so players know it exists) with the level that opens it.
  const lockedSub = (f: Feature) => t('第 {n} 關解鎖', { n: UNLOCK_LEVEL[f] });
  // keep the number styled on its own inside the translated "第 {n} 關"
  const [levelPre, levelPost] = t('第 {n} 關').split('{n}');
  return (
    <div className="screen menu">
      <PostalIconButton icon="gear" label={t('設定')} className="menu-settings" onClick={() => toggleSettings(true)} />
      <div className="home-side">
        <span className="home-coins" data-testid="home-coins" aria-label={t('{n} 金幣', { n: coins })}>
          <Icon name="cat" size={17} />{coins.toLocaleString(getLocale())}
        </span>
        <nav className="home-places" aria-label={t('森林小鎮')}>
          <button type="button" className="home-place" disabled={!open('house')} data-locked={!open('house') || undefined} onClick={() => goThroughCabinDoor('cat')}>
            <span className="home-place-icon" aria-hidden><img src="art/ui/icons/cat-house.webp" alt="" width="46" height="46" /></span>
            <span className="home-place-label">{t('貓咪小屋')}</span>
            {!open('house') && <span className="home-place-lock">{t('通關第 {n} 關解鎖', { n: UNLOCK_LEVEL.house })}</span>}
            {open('house') && houseReady && <span className="home-place-badge" aria-hidden>!</span>}
          </button>
          <button type="button" className="home-place" disabled={!open('shop')} data-locked={!open('shop') || undefined} onClick={() => goThroughCabinDoor('shop')}>
            <span className="home-place-icon" aria-hidden><img src="art/ui/icons/shop.webp" alt="" width="46" height="46" /></span>
            <span className="home-place-label">{t('森林百貨')}</span>
            {!open('shop') && <span className="home-place-lock">{lockedSub('shop')}</span>}
            {/* shop spec §5.1: a New mark until the store is first opened */}
            {open('shop') && !shopVisited && <span className="home-place-badge home-place-new" data-testid="shop-new" aria-hidden>New</span>}
          </button>
          {town && <button type="button" className="home-place" data-testid="open-town" onClick={() => setTownOpen(true)}>
            <span className="home-place-icon" aria-hidden><img src="art/ui/icons/postal-town.webp" alt="" width="46" height="46" /></span>
            <span className="home-place-label">{t('森林小鎮')}</span>
            {townReady && <span className="home-place-badge" aria-hidden>!</span>}
          </button>}
        </nav>
        <CommissionBoard today={today} />
      </div>
      {townOpen && <Suspense fallback={null}><TownMap close={() => setTownOpen(false)} /></Suspense>}
      <section className="signboard" aria-label={t('主選單')}>
        <span className="sign-rope l" aria-hidden />
        <span className="sign-rope r" aria-hidden />
        <div className="sign-board">
          <div className="sign-paper">
            <h1 className="menu-logo">
              <GameLogo width={340} />
            </h1>
            <p className="menu-tagline">{t('滑動貨箱・完成配送・讓小鎮的訂單準時抵達！')}</p>
            <PrimaryGameButton data-testid="continue" onClick={() => startLevel(last)}>
              {allDone ? t('再玩一次') : done > 0 ? t('繼續配送') : t('開始配送')}
            </PrimaryGameButton>
            <div className="menu-progress" aria-label={t('目前第 {n} 關，已完成 {done} / {total} 關', { n: last, done, total: LEVELS.length })}>
              <span className="menu-progress-flag" aria-hidden />
              <span className="menu-progress-text">
                <b>
                  {levelPre}<span className="num">{last}</span>{levelPost}
                </b>
                {lastName && <span className="menu-progress-name">{levelName(lastName)}</span>}
              </span>
              <span className="menu-progress-bar">
                <ProgressBar value={done} max={LEVELS.length} tone="gold" label={t('主線進度')} />
                <small>
                  {done}/{LEVELS.length}
                </small>
              </span>
            </div>
            <nav className="menu-list">
              {/* D117: one Daily entry; today's board and the make-up calendar live on the same screen. */}
              <SecondaryGameButton
                icon="calendar"
                tone="paper"
                badge={open('daily') && !doneToday}
                data-testid="daily"
                disabled={!open('daily')}
                data-locked={!open('daily') || undefined}
                onClick={() => goto('calendar')}
                sub={!open('daily') ? lockedSub('daily') : doneToday ? t('今日已送達 ✓') + (streak > 1 ? t('・連續 {n} 天', { n: streak }) : '') : t('{date} 新訂單，人人相同', { date: today.slice(5).replace('-', '/') })}
              >
                {t('每日挑戰')}
              </SecondaryGameButton>
              <SecondaryGameButton icon="map" tone="paper" data-testid="open-map" onClick={() => goto('select')} sub={t('已完成 {done}/{total} 站', { done, total: LEVELS.length })}>
                {t('配送地圖')}
              </SecondaryGameButton>
            </nav>
          </div>
        </div>
        <span className="sign-post" aria-hidden />
      </section>
    </div>
  );
}
