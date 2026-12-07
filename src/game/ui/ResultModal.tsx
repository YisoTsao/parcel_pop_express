import { useEffect, useState } from 'react';
import { useGame } from '../state/gameStore';
import { LEVELS } from '../data/levels';
import { objectiveProgress } from '../engine';
import { GoalIcon, goalName } from './ParcelIcon';
import { StarRow } from './Stars';
import { GameModal, Icon, PostalStamp } from './kit';

import { COINS_PER_MOVE } from '../cat/wardrobeSave';

/** Victory payoff: leftover moves turn into delivery-bonus coins, counted up one move at a time. Credited when the winning turn is committed. */
function MoveBonus({ left, instant }: { left: number; instant: boolean }) {
  const [n, setN] = useState(instant ? left : 0);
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
  if (left <= 0) return null;
  return (
    <div className="move-bonus" data-testid="move-bonus" aria-label={`剩餘 ${left} 步，獎勵 ${left * COINS_PER_MOVE} 金幣`}>
      <span className="mb-moves">剩餘 {left - n} 步</span>
      <span className="mb-arrow" aria-hidden>
        →
      </span>
      <span className="mb-coins">
        <span key={n} className={`coin ${instant ? '' : 'pop'}`} aria-hidden>
          ✦
        </span>
        +{n * COINS_PER_MOVE}
      </span>
    </div>
  );
}

/** VictoryPanel / DefeatPanel (ART_003): kraft card, ribbon title, delivery sheet, stamp. */
export function ResultModal() {
  const phase = useGame((s) => s.phase);
  const game = useGame((s) => s.game);
  const daily = useGame((s) => s.dailyDate);
  const reduced = useGame((s) => s.save.reducedMotion);
  const stars = useGame((s) => s.lastStars);
  const { restart, nextLevel, goto } = useGame.getState();
  if (phase !== 'result' || !game) return null;
  const won = game.status === 'won';
  const progress = objectiveProgress(game.objectives, game.progress);
  const isLast = !daily && game.levelId === LEVELS[LEVELS.length - 1]!.id;
  const label = daily ? `每日訂單 ${daily.slice(5).replace('-', '/')}` : `關卡 ${String(game.levelId).padStart(3, '0')}`;

  return (
    <GameModal
      title={won ? '配送完成！' : '配送未完成…'}
      subtitle={won ? 'DELIVERY COMPLETE' : 'DELIVERY INCOMPLETE'}
      tone={won ? 'red' : 'cocoa'}
      labelledBy="result-title"
      className={`result-panel ${won ? 'won' : 'lost'}`}
      testId={won ? 'result-won' : 'result-lost'}
    >
      {won && <PostalStamp title="配送完成" sub="DELIVERED" className={`result-stamp ${reduced ? '' : 'anim'}`} />}
      <div className="result-sheet">
        <p className="result-level">{label}</p>
        <ul className="result-rows">
          {progress.map((p) => (
            <li key={p.color ?? p.type} className={p.done ? 'ok' : 'miss'}>
              <GoalIcon type={p.type} color={p.color} size={26} />
              <span className="result-row-label">{goalName(p.type, p.color) || '配送數量'}</span>
              <span className="result-row-value">
                {p.current} / {p.target}
              </span>
              {p.done ? <Icon name="check" size={20} className="kit-icon result-ok" /> : <span className="result-miss">差 {p.target - p.current}</span>}
            </li>
          ))}
          <li className={won ? 'ok' : 'miss'}>
            <span className="result-row-ico" aria-hidden>
              ⏱
            </span>
            <span className="result-row-label">剩餘步數</span>
            <span className="result-row-value">{game.remainingMoves}</span>
            {won ? <Icon name="check" size={20} className="kit-icon result-ok" /> : <span className="result-miss" />}
          </li>
          {won && stars && (
            <li className="ok">
              <Icon name="star" size={22} className="kit-icon result-star-ico" />
              <span className="result-row-label">評價</span>
              <span className="result-stars" data-testid="result-stars" data-stars={stars}>
                <StarRow n={stars} size={26} animate={!reduced} />
              </span>
            </li>
          )}
        </ul>
        {won && <MoveBonus left={game.remainingMoves} instant={reduced} />}
        {won ? (
          <p className="result-note">
            清除 {game.totalCleared} 箱・最高連鎖 ×{game.maxCombo}
            {game.specialsCreated ? `・特殊箱 ${game.specialsCreated}` : ''}
          </p>
        ) : (
          <p className="result-note">再試一次，一定可以完成的！</p>
        )}
      </div>
      <div className="result-actions">
        {won ? (
          <button className="kit-modal-btn primary" data-testid="next-level" onClick={() => nextLevel()} autoFocus>
            {daily ? '回到首頁' : isLast ? '回到地圖' : '下一關'}
            <Icon name="play" size={18} />
          </button>
        ) : (
          <button className="kit-modal-btn danger" data-testid="retry" onClick={() => restart()} autoFocus>
            再試一次
            <Icon name="retry" size={18} />
          </button>
        )}
        <button className="kit-modal-btn secondary" onClick={() => goto(daily ? 'calendar' : 'select')}>
          <Icon name="map" size={18} />
          {daily ? '返回日曆' : '返回地圖'}
        </button>
      </div>
    </GameModal>
  );
}
