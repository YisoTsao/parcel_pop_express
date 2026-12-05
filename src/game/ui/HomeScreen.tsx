import { useGame } from '../state/gameStore';
import { ParcelIcon } from './ParcelIcon';
import { LEVELS } from '../data/levels';
import { localDateKey } from '../levelgen';
import { dailyStreak } from '../../shared/storage';

export function HomeScreen() {
  const last = useGame((s) => s.save.lastLevelId);
  const done = useGame((s) => s.save.completedLevelIds.length);
  const dailyDone = useGame((s) => s.save.dailyDone);
  const { startLevel, startDaily, goto, toggleSettings } = useGame.getState();
  const today = localDateKey();
  const doneToday = dailyDone.includes(today);
  const streak = dailyStreak(dailyDone, today);
  return (
    <div className="screen home">
      <div className="logo">
        <div className="logo-boxes" aria-hidden>
          <ParcelIcon color="R" size={44} />
          <ParcelIcon color="B" size={44} />
          <ParcelIcon color="G" size={44} />
          <ParcelIcon color="Y" size={44} />
          <ParcelIcon color="P" size={44} />
        </div>
        <h1>轉轉物流局</h1>
        <p className="en">Parcel Pop Express</p>
      </div>
      <div className="card howto">
        <p>
          <strong>滑動整排（或整欄）貨箱</strong>，一次移動一格（會從另一邊轉回來）。
        </p>
        <p>直排或橫排湊出 3 個同色就能出貨，在步數內完成配送訂單！</p>
      </div>
      <div className="home-actions">
        <button className="btn primary big" data-testid="continue" onClick={() => startLevel(last)}>
          {done > 0 ? `繼續第 ${last} 關` : '開始配送'}
        </button>
        <button className="btn secondary daily-btn" data-testid="daily" onClick={() => startDaily(today)}>
          📦 每日訂單 {today.slice(5).replace('-', '/')}
          <span className="daily-sub">{doneToday ? `今日已送達 ✓${streak > 1 ? `・連續 ${streak} 天` : ''}` : '每天一張新訂單，人人相同'}</span>
        </button>
        <button className="btn secondary" data-testid="daily-calendar" onClick={() => goto('calendar')}>
          📅 每日挑戰日曆{streak > 1 ? `（連續 ${streak} 天）` : ''}
        </button>
        <button className="btn secondary" data-testid="open-map" onClick={() => goto('select')}>
          🗺 配送地圖（已完成 {done}/{LEVELS.length}）
        </button>
        <button className="btn ghost" onClick={() => toggleSettings(true)}>
          設定
        </button>
      </div>
    </div>
  );
}
