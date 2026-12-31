import { useState } from 'react';
import { useGame } from '../state/gameStore';
import { commissions, type Commission } from '../cat/commissions';
import { Icon, type IconName } from './kit/Icons';
import { goThroughCabinDoor } from '../cat/cabinNavigation';
import { isUnlocked } from '../cat/unlocks';
import { useT } from '../../shared/i18n';

const ICONS: Record<Commission['id'], IconName> = { main: 'truck', house: 'home', daily: 'clipboard', depot: 'parcel', wish: 'bookmark' };

/** Home commission board (GAME_LOOP_REDESIGN §3): main route, house need, today's order. */
export function CommissionBoard({ today }: { today: string }) {
  const save = useGame(s => s.save);
  const t = useT();
  const { startLevel, startDaily, setWishlist, openHouseOverview, openTownMap } = useGame.getState();
  const [open, setOpen] = useState(() => {
    try { return matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)').matches; } catch { return true; }
  });
  // D117: tickets for places the player hasn't opened yet would point at locked buttons.
  const board = commissions(save, today).filter(item =>
    (item.id !== 'house' || isUnlocked('house', save.completedLevelIds)) && (item.id !== 'daily' || isUnlocked('daily', save.completedLevelIds)));
  const ready = board.filter(item => item.ready).length;
  const run = (item: Commission) => {
    if (item.action.type === 'level') startLevel(item.action.id);
    else if (item.action.type === 'daily') startDaily(today);
    else if (item.action.type === 'town') openTownMap();
    else if (item.action.type === 'shop') goThroughCabinDoor('shop');
    else if (item.action.type === 'wish') { setWishlist(item.action.id); startLevel(item.action.level); }
    else openHouseOverview();
  };
  return (
    <section className="commission-board" data-open={open} aria-label={t('委託板')}>
      <button type="button" className="commission-toggle" aria-expanded={open} aria-controls="commission-list" onClick={() => setOpen(value => !value)}>
        <h2>{t('委託板')}</h2>
        {ready > 0 && <span className="commission-count" aria-label={t('{n} 件可以處理', { n: ready })}>{ready}</span>}
        <Icon name="chevron" size={16} className="kit-icon commission-chevron" />
      </button>
      {open && <ul id="commission-list" className="commission-list">
        {board.map(item => (
          <li key={item.id}>
            <button type="button" className="commission-ticket" data-kind={item.id} data-ready={item.ready} data-testid={`commission-${item.id}`} onClick={() => run(item)}>
              <span className="commission-stamp" aria-hidden>{item.goal ? <img src={item.goal.thumbnail} alt="" width="30" height="30" /> : <Icon name={ICONS[item.id]} size={18} />}</span>
              <span className="commission-text">
                <span className="commission-tag">{item.tag}</span>
                <span className="commission-title">{item.title}</span>
                {item.goal && <span className="wish-track" aria-hidden><span style={{ width: `${item.goal.have / item.goal.need * 100}%` }} /></span>}
                <small>{item.detail}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>}
    </section>
  );
}
