import { HouseSilhouette } from './HouseOverview';
import { goThroughCabinDoor } from '../cat/cabinNavigation';
import { Icon } from './kit/Icons';
import { useGame } from '../state/gameStore';
import { LEVELS } from '../data/levels';
import { localDateKey } from '../levelgen';
import { dailyStreak } from '../../shared/storage';
import { GameLogo, PostalIconButton, PrimaryGameButton, ProgressBar, SecondaryGameButton } from './kit';

/**
 * Main menu (ART_001): a hanging wooden signboard with the brand mark and postal-ticket
 * actions, over the live 3D post-office diorama (render3d/HomeDiorama).
 */
export function HomeScreen() {
  const houseLevel = useGame(s => s.save.house.level);
  const last = useGame((s) => s.save.lastLevelId);
  const done = useGame((s) => s.save.completedLevelIds.length);
  const dailyDone = useGame((s) => s.save.dailyDone);
  const { startLevel, startDaily, goto, toggleSettings } = useGame.getState();
  const today = localDateKey();
  const doneToday = dailyDone.includes(today);
  const streak = dailyStreak(dailyDone, today);
  const lastName = LEVELS.find((l) => l.id === last)?.name;
  return (
    <div className="screen menu">
      <PostalIconButton icon="gear" label="設定" className="menu-settings" onClick={() => toggleSettings(true)} />
      <nav className="menu-forest-links" aria-label="森林小鎮">
        <button type="button" onClick={() => goThroughCabinDoor('cat')}><HouseSilhouette level={houseLevel}/>貓咪小屋</button>
        <button type="button" onClick={() => goThroughCabinDoor('shop')}><Icon name="parcel" />森林百貨</button>
      </nav>
      <section className="signboard" aria-label="轉轉物流局 主選單">
        <span className="sign-rope l" aria-hidden />
        <span className="sign-rope r" aria-hidden />
        <div className="sign-board">
          <div className="sign-paper">
            <h1 className="menu-logo">
              <GameLogo width={340} />
            </h1>
            <p className="menu-tagline">滑動貨箱・完成配送・讓小鎮的訂單準時抵達！</p>
            <PrimaryGameButton data-testid="continue" onClick={() => startLevel(last)}>
              {done > 0 ? '繼續配送' : '開始配送'}
            </PrimaryGameButton>
            <div className="menu-progress" aria-label={`目前第 ${last} 關，已完成 ${done} / ${LEVELS.length} 關`}>
              <span className="menu-progress-flag" aria-hidden />
              <span className="menu-progress-text">
                <b>
                  第 <span className="num">{last}</span> 關
                </b>
                {lastName && <span className="menu-progress-name">{lastName}</span>}
              </span>
              <span className="menu-progress-bar">
                <ProgressBar value={done} max={LEVELS.length} tone="gold" label="主線進度" />
                <small>
                  {done}/{LEVELS.length}
                </small>
              </span>
            </div>
            <nav className="menu-list">
              <SecondaryGameButton
                icon="clipboard"
                tone="paper"
                badge={!doneToday}
                data-testid="daily"
                onClick={() => startDaily(today)}
                sub={doneToday ? `今日已送達 ✓${streak > 1 ? `・連續 ${streak} 天` : ''}` : `${today.slice(5).replace('-', '/')} 新訂單，人人相同`}
              >
                每日訂單
              </SecondaryGameButton>
              <SecondaryGameButton icon="calendar" tone="paper" data-testid="daily-calendar" onClick={() => goto('calendar')} sub={streak > 1 ? `連續 ${streak} 天` : '補送近三個月的訂單'}>
                每日挑戰日曆
              </SecondaryGameButton>
              <SecondaryGameButton icon="map" tone="paper" data-testid="open-map" onClick={() => goto('select')} sub={`已完成 ${done}/${LEVELS.length} 站`}>
                配送地圖
              </SecondaryGameButton>
            </nav>
          </div>
        </div>
        <span className="sign-post" aria-hidden />
      </section>
    </div>
  );
}
