import { useGame } from '../state/gameStore';
import { GoalIcon, goalName } from './ParcelIcon';

/** Decorative barcode from the level number (stable, purely visual). */
function Barcode({ seed }: { seed: number }) {
  const bars: number[] = [];
  let x = seed * 2654435761;
  for (let i = 0; i < 22; i++) {
    x = (x ^ (x << 13)) >>> 0;
    x = (x ^ (x >>> 17)) >>> 0;
    x = (x ^ (x << 5)) >>> 0;
    bars.push(1 + (x % 3));
  }
  let pos = 0;
  return (
    <svg className="barcode" viewBox="0 0 80 16" preserveAspectRatio="none" aria-hidden>
      {bars.map((w, i) => {
        const r = i % 2 === 0 ? <rect key={i} x={pos} y={0} width={w} height={16} /> : null;
        pos += w + 0.6;
        return r;
      })}
    </svg>
  );
}

/** The goals as the truck's shipping manifest (出貨單): one line per item, ticked when loaded. */
export function ObjectiveBar() {
  const hud = useGame((s) => s.hud);
  const levelId = useGame((s) => s.levelId);
  const daily = useGame((s) => s.dailyDate);
  if (!hud) return null;
  const allDone = hud.progress.every((p) => p.done);
  return (
    <section className="card goals manifest" aria-label="配送目標（出貨單）">
      <div className="goals-head">
        <span className="pill" data-testid="level-pill">{daily ? `每日 ${daily.slice(5).replace('-', '/')}` : `第 ${String(levelId).padStart(2, '0')} 關`}</span>
        <span className="goals-title">出貨單</span>
        <span className="manifest-no">No.{daily ? daily.replace(/-/g, '').slice(2) : String(levelId).padStart(4, '0')}</span>
        <Barcode seed={daily ? Number(daily.replace(/-/g, '')) : levelId} />
      </div>
      <ul className="goal-list">
        {hud.progress.map((p) => (
          <li key={p.color ?? p.type} className={`goal ${p.done ? 'done' : ''}`} data-testid={`goal-${p.color ?? p.type}`}>
            <span className={`tick ${p.done ? 'on' : ''}`} aria-hidden>{p.done ? '✓' : ''}</span>
            <GoalIcon type={p.type} color={p.color} size={30} />
            <span className="goal-count" aria-label={`${goalName(p.type, p.color)} ${p.current} / ${p.target}`}>
              {p.current}/{p.target}
            </span>
            <span className="goal-meter" aria-hidden>
              <span style={{ width: `${Math.min(100, (p.current / Math.max(1, p.target)) * 100)}%` }} />
            </span>
          </li>
        ))}
      </ul>
      {allDone && (
        <span className="manifest-stamp" aria-hidden>
          已裝車
        </span>
      )}
    </section>
  );
}

export function MoveCounter() {
  const hud = useGame((s) => s.hud);
  if (!hud) return null;
  const low = hud.remainingMoves <= 2;
  return (
    <section className={`card moves ${low ? 'low' : ''}`} aria-label="剩餘步數">
      <span className="moves-label">剩餘步數</span>
      <span className="moves-num" data-testid="moves" aria-live="polite">
        {hud.remainingMoves}
      </span>
    </section>
  );
}
