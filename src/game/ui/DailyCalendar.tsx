import { useState } from 'react';
import { useGame } from '../state/gameStore';
import { localDateKey } from '../levelgen';
import { dailyStreak } from '../../shared/storage';
import { StarRow } from './Stars';
import { Icon, PostalIconButton } from './kit';
import { getLocale, useT } from '../../shared/i18n';

const WD = ['日', '一', '二', '三', '四', '五', '六'];
const MONTHS_BACK = 2;

function key(y: number, m: number, d: number) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${y}-${p(m + 1)}-${p(d)}`;
}

/**
 * Daily challenge calendar: every past day of the last few months stays playable (the board
 * is a pure function of the date), delivered days carry a postmark and their stars.
 */
export function DailyCalendar() {
  const goto = useGame((s) => s.goto);
  const startDaily = useGame((s) => s.startDaily);
  const doneList = useGame((s) => s.save.dailyDone);
  const stars = useGame((s) => s.save.stars);
  const t = useT();
  const today = localDateKey();
  const [ty, tm] = today.split('-').map(Number) as [number, number];
  const [view, setView] = useState({ y: ty, m: tm - 1 });
  const done = new Set(doneList);
  const first = new Date(view.y, view.m, 1);
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const lead = first.getDay();
  const monthIdx = view.y * 12 + view.m;
  const nowIdx = ty * 12 + (tm - 1);
  const canPrev = monthIdx > nowIdx - MONTHS_BACK;
  const canNext = monthIdx < nowIdx;
  const shift = (d: number) => {
    const i = monthIdx + d;
    setView({ y: Math.floor(i / 12), m: i % 12 });
  };
  // a streak is still alive today if yesterday was delivered
  const y = new Date(`${today}T12:00:00`);
  y.setDate(y.getDate() - 1);
  const streak = Math.max(dailyStreak(doneList, today), dailyStreak(doneList, localDateKey(y)));
  const monthDone = Array.from({ length: days }, (_, i) => key(view.y, view.m, i + 1)).filter((k) => done.has(k)).length;
  return (
    <div className="screen calendar">
      <header className="topbar">
        <PostalIconButton icon="back" label={t('返回首頁')} onClick={() => goto('home')} />
        <h1 className="page-title">{t('每日挑戰')}</h1>
        <span className="spacer" style={{ width: 52 }} />
      </header>
      <div className="card cal-card">
        {/* D117: today first — streak and one big button; the calendar below is for make-up days. */}
        <section className="cal-hero" aria-label={t('今天的訂單')}>
          {/* no "0 day streak": a zero is discouraging, so the badge shows a calendar until there is a streak */}
          <span className="cal-streak" aria-label={t('連續 {n} 天', { n: streak })}>
            {streak > 0 ? <><b>{streak}</b><small>{t('天連續')}</small></> : <Icon name="calendar" size={28} />}
          </span>
          <span className="cal-hero-text">
            <strong>{done.has(today) ? t('今天的訂單已送達！') : t('今天的訂單')}</strong>
            <small>{done.has(today) ? t('明天會有新的盤面') : t('人人相同的盤面・首次完成得 1 張郵票')}</small>
          </span>
          <button className={`kit-modal-btn ${done.has(today) ? 'secondary' : 'primary'} cal-go`} data-testid="cal-play-today" onClick={() => startDaily(today)}>
            {done.has(today) ? t('再玩一次') : t('開始')}
            <Icon name="play" size={18} />
          </button>
        </section>
        <div className="cal-head">
          <button className="icon-btn small" aria-label={t('上個月')} disabled={!canPrev} onClick={() => shift(-1)}>
            ‹
          </button>
          <h2>
            {getLocale() === 'en' ? new Intl.DateTimeFormat('en', { year: 'numeric', month: 'long' }).format(new Date(view.y, view.m, 1)) : `${view.y} 年 ${view.m + 1} 月`}
          </h2>
          <button className="icon-btn small" aria-label={t('下個月')} disabled={!canNext} onClick={() => shift(1)}>
            ›
          </button>
        </div>
        <p className="cal-sub">
          {t('本月送達 {n} 天・連續 {streak} 天', { n: monthDone, streak })}
        </p>
        <div className="cal-grid" role="grid" aria-label={t('每日挑戰日曆')}>
          {WD.map((w) => (
            <span key={w} className="cal-wd" role="columnheader">
              {t(w)}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const k = key(view.y, view.m, i + 1);
            const future = k > today;
            const isToday = k === today;
            const ok = done.has(k);
            return (
              <button
                key={k}
                className={`cal-day ${ok ? 'done' : ''} ${isToday ? 'today' : ''}`}
                disabled={future}
                data-testid={isToday ? 'cal-today' : undefined}
                aria-label={k + (ok ? t(' 已送達') : future ? t(' 尚未開放') : t(' 可挑戰'))}
                onClick={() => startDaily(k)}
              >
                <span className="cal-num">{i + 1}</span>
                {ok && <span className="cal-mark" aria-hidden>✓</span>}
                {ok && stars[`d${k}`] ? <StarRow n={stars[`d${k}`]!} size={9} label={false} /> : null}
              </button>
            );
          })}
        </div>
        <p className="cal-note">{t('錯過的日子也能補送（近 {n} 個月）。', { n: MONTHS_BACK + 1 })}</p>
      </div>
    </div>
  );
}
