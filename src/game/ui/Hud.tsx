import { useGame } from '../state/gameStore';
import { GoalIcon, goalName } from './ParcelIcon';
import { ProgressBar } from './kit';
import { levelName, useT } from '../../shared/i18n';

/** LevelBadge (ART_003 HUD): forest number tab + kraft wooden name plate. */
export function LevelTitle() {
  const levelId = useGame((s) => s.levelId);
  const daily = useGame((s) => s.dailyDate);
  const name = useGame((s) => s.level?.name);
  const t = useT();
  return (
    <div className="level-badge">
      <span className="level-badge-num" data-testid="level-pill">
        {levelId === 0 ? t('試營運') : daily ? t('每日 {date}', { date: daily.slice(5).replace('-', '/') }) : t('第 {n} 關', { n: levelId })}
      </span>
      {name && <span className="level-badge-name">{levelName(name)}</span>}
    </div>
  );
}

/** ObjectiveCounter: order ticket with one row per goal (icon, count, progress rail). */
export function ObjectiveBar() {
  const hud = useGame((s) => s.hud);
  const t = useT();
  if (!hud) return null;
  return (
    <section className="order-ticket" aria-label={t('配送目標')}>
      <span className="order-ticket-head">{t('目標')}</span>
      <ul className="order-goals">
        {hud.progress.map((p) => (
          <li key={p.color ?? p.type} className={`order-goal ${p.done ? 'done' : ''}`} data-testid={`goal-${p.color ?? p.type}`}>
            <GoalIcon type={p.type} color={p.color} size={34} />
            <span className="order-goal-body">
              <span className="order-goal-count" aria-label={`${goalName(p.type, p.color)} ${p.current} / ${p.target}`}>
                {p.current}
                <small>/{p.target}</small>
              </span>
              <ProgressBar value={p.current} max={p.target} />
            </span>
            {p.done && (
              <span className="order-check" aria-hidden>
                ✓
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** MoveCounter: forest-green perforated stamp with the remaining moves. */
export function MoveCounter() {
  const hud = useGame((s) => s.hud);
  const t = useT();
  if (!hud) return null;
  const low = hud.remainingMoves <= 2;
  return (
    <section className={`move-stamp ${low ? 'low' : ''}`} aria-label={t('剩餘步數')}>
      <span className="move-stamp-label">{t('剩餘步數')}</span>
      <span className="move-stamp-num" data-testid="moves" aria-live="polite">
        {hud.remainingMoves}
      </span>
    </section>
  );
}
