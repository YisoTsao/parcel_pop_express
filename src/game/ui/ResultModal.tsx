import { useEffect, useState } from 'react';
import { TOWN_BUILDINGS } from '../town/townProgression';
import { useGame } from '../state/gameStore';
import { LEVELS } from '../data/levels';
import { objectiveProgress } from '../engine';
import { GoalIcon, goalName } from './ParcelIcon';
import { StarRow } from './Stars';
import { GameModal, Icon, PostalStamp } from './kit';

import type { WinReward } from '../cat/wardrobeSave';
import { MATERIAL_INFO, MATERIALS, type Loot } from '../cat/materials';
import { expansionStatus, type ExpansionStatus } from '../cat/houseSave';
import { t, useT } from '../../shared/i18n';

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
      <span className="mb-moves">
        {firstClear ? t('首次 +{base}・', { base }) : t('重複配送・')}{t('剩餘 {n} 步', { n: left - n })}
      </span>
      <span className="mb-arrow" aria-hidden>
        →
      </span>
      <span className="mb-coins">
        <span key={n} className={`coin ${instant ? '' : 'pop'}`} aria-hidden>
          ✦
        </span>
        +{base + n * perMove}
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

/** 包裹開箱 (GAME_LOOP_REDESIGN §3, §7.4): the delivered parcel opens and its contents are stamped in. */
function ParcelLoot({ loot, stamps, reward, instant, depot }: { loot: Loot; stamps: number; reward: WinReward | null; instant: boolean; depot?: { rush: number; materials: number } }) {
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
  const progress = status ? Math.round((status.materialProgress.have / Math.max(1, status.materialProgress.need)) * 100) : 0;
  return (
    <section className="parcel-loot" data-anim={!instant} aria-label={t('包裹開箱')} data-testid="parcel-loot">
      <div className="loot-head">
        <span className="loot-box" aria-hidden><i className="loot-lid" /><i className="loot-body" /></span>
        <strong>{t('包裹開箱')}</strong>
      </div>
      <ul className="loot-items" aria-label={t('包裹內容')}>
        {items.map((item, i) => (
          <li key={item.key} style={{ ['--i' as string]: i }} data-loot={item.key}>
            {item.icon}<span>{item.label}</span><b>×{item.n}</b>
          </li>
        ))}
        {items.length === 0 && <li className="loot-empty">{t('這次沒有材料：同色貨箱每清 5 個換 1 份')}</li>}
      </ul>
      {depot && <p className="loot-depot" data-testid="depot-bonus"><Icon name="parcel" size={16} />{t('驛站委託完成：已含加急章 ×{n}', { n: depot.rush })}{depot.materials ? t('、各材料 ×{n}', { n: depot.materials }) : ''}</p>}
      {reward && <MoveBonus reward={reward} instant={instant} />}
      {status?.construction && (
        <div className="loot-goal" data-ready={status.construction.remaining === 0}>
          <div className="loot-goal-head">
            <Icon name="home" size={18} />
            <span>{t(status.construction.remaining > 0 ? '{name}施工中' : '{name}完工了！', { name: status.name })}</span>
            <small>{t('施工 {done}/{total}', { done: status.construction.total - status.construction.remaining, total: status.construction.total })}</small>
          </div>
          <div className="kit-progress loot-progress" role="progressbar" aria-label={t('施工進度')} aria-valuemin={0}
            aria-valuemax={status.construction.total} aria-valuenow={status.construction.total - status.construction.remaining}>
            <span className="kit-progress-fill" style={{ width: `${(status.construction.total - status.construction.remaining) / status.construction.total * 100}%` }} />
          </div>
          {status.construction.remaining === 0 ? (
            <button className="kit-modal-btn primary loot-build" onClick={() => useGame.getState().openHouseOverview()}>
              <Icon name="sparkle" size={18} />{t('回小屋揭幕')}
            </button>
          ) : <p className="loot-missing">{t('這次配送讓工地前進了一步，再配送 {n} 次就完工。', { n: status.construction.remaining })}</p>}
        </div>
      )}
      {townBuild && (
        <div className="loot-goal" data-ready={townBuild.remaining === 0} data-testid="town-construction">
          <div className="loot-goal-head">
            <Icon name="home" size={18} />
            <span>{t(townBuild.remaining > 0 ? '{name}施工中' : '{name}完工了！', { name: TOWN_BUILDINGS[townBuild.building].name })}</span>
            <small>{t('施工 {done}/{total}', { done: townBuild.total - townBuild.remaining, total: townBuild.total })}</small>
          </div>
          <div className="kit-progress loot-progress" role="progressbar" aria-label={t('小鎮施工進度')} aria-valuemin={0}
            aria-valuemax={townBuild.total} aria-valuenow={townBuild.total - townBuild.remaining}>
            <span className="kit-progress-fill" style={{ width: `${(townBuild.total - townBuild.remaining) / townBuild.total * 100}%` }} />
          </div>
          {townBuild.remaining === 0 ? (
            <button className="kit-modal-btn primary loot-build" onClick={() => useGame.getState().openTownMap()}>
              <Icon name="sparkle" size={18} />{t('回小鎮揭幕')}
            </button>
          ) : <p className="loot-missing">{t('這次配送讓小鎮工地前進了一步，再配送 {n} 次就完工。', { n: townBuild.remaining })}</p>}
        </div>
      )}
      {status && !status.construction && (
        <div className="loot-goal" data-ready={status.ready}>
          <div className="loot-goal-head">
            <Icon name="home" size={18} />
            <span>{t('下一個擴建・{name}', { name: status.name })}</span>
            <small>{t('材料 {m}/{mn}・郵票 {s}/{sn}', { m: status.materialProgress.have, mn: status.materialProgress.need, s: Math.min(status.stamps.have, status.stamps.need), sn: status.stamps.need })}</small>
          </div>
          <div className="kit-progress loot-progress" role="progressbar" aria-label={t('擴建材料進度')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <span className="kit-progress-fill" style={{ width: `${progress}%` }} />
          </div>
          {status.ready ? (
            <button className="kit-modal-btn primary loot-build" onClick={() => useGame.getState().openHouseOverview()}>
              <Icon name="home" size={18} />{t('回小屋擴建')}
            </button>
          ) : <p className="loot-missing">{t('還差：{list}', { list: missingText(status) })}</p>}
        </div>
      )}
    </section>
  );
}

/** VictoryPanel / DefeatPanel (ART_003): kraft card, ribbon title, delivery sheet, stamp. */
export function ResultModal() {
  const phase = useGame((s) => s.phase);
  const game = useGame((s) => s.game);
  const daily = useGame((s) => s.dailyDate);
  const reduced = useGame((s) => s.save.reducedMotion);
  const stars = useGame((s) => s.lastStars);
  const reward = useGame((s) => s.lastReward);
  const loot = useGame((s) => s.lastLoot);
  const { restart, nextLevel, goto } = useGame.getState();
  useT();
  if (phase !== 'result' || !game) return null;
  const won = game.status === 'won';
  const progress = objectiveProgress(game.objectives, game.progress);
  const isLast = !daily && game.levelId === LEVELS[LEVELS.length - 1]!.id;
  const label = daily ? t('每日訂單 {date}', { date: daily.slice(5).replace('-', '/') }) : t('關卡 {n}', { n: String(game.levelId).padStart(3, '0') });

  return (
    <GameModal
      title={won ? t('配送完成！') : t('配送未完成…')}
      subtitle={won ? 'DELIVERY COMPLETE' : 'DELIVERY INCOMPLETE'}
      tone={won ? 'red' : 'cocoa'}
      labelledBy="result-title"
      className={`result-panel ${won ? 'won' : 'lost'}`}
      testId={won ? 'result-won' : 'result-lost'}
    >
      {won && <PostalStamp title={t('配送完成')} sub="DELIVERED" className={`result-stamp ${reduced ? '' : 'anim'}`} />}
      <div className="result-sheet">
        <p className="result-level">{label}</p>
        <ul className="result-rows">
          {progress.map((p) => (
            <li key={p.color ?? p.type} className={p.done ? 'ok' : 'miss'}>
              <GoalIcon type={p.type} color={p.color} size={26} />
              <span className="result-row-label">{goalName(p.type, p.color) || t('配送數量')}</span>
              <span className="result-row-value">
                {p.current} / {p.target}
              </span>
              {p.done ? <Icon name="check" size={20} className="kit-icon result-ok" /> : <span className="result-miss">{t('差 {n}', { n: p.target - p.current })}</span>}
            </li>
          ))}
          <li className={won ? 'ok' : 'miss'}>
            <span className="result-row-ico" aria-hidden>
              ⏱
            </span>
            <span className="result-row-label">{t('剩餘步數')}</span>
            <span className="result-row-value">{game.remainingMoves}</span>
            {won ? <Icon name="check" size={20} className="kit-icon result-ok" /> : <span className="result-miss" />}
          </li>
          {won && stars && (
            <li className="ok">
              <Icon name="star" size={22} className="kit-icon result-star-ico" />
              <span className="result-row-label">{t('評價')}</span>
              <span className="result-stars" data-testid="result-stars" data-stars={stars}>
                <StarRow n={stars} size={26} animate={!reduced} />
              </span>
            </li>
          )}
        </ul>
        {won && loot && <ParcelLoot loot={loot.loot} stamps={loot.stamps} reward={reward} instant={reduced} depot={loot.depot} />}
        {won && !loot && reward && <MoveBonus reward={reward} instant={reduced} />}
        {won ? (
          <p className="result-note">
            {t('清除 {n} 箱・最高連鎖 ×{combo}', { n: game.totalCleared, combo: game.maxCombo })}
            {game.specialsCreated ? t('・特殊箱 {n}', { n: game.specialsCreated }) : ''}
          </p>
        ) : (
          <p className="result-note">{t('再試一次，一定可以完成的！')}</p>
        )}
      </div>
      <div className="result-actions">
        {won ? (
          <button className="kit-modal-btn primary" data-testid="next-level" onClick={() => nextLevel()} autoFocus>
            {daily ? t('回到首頁') : isLast ? t('回到地圖') : t('下一關')}
            <Icon name="play" size={18} />
          </button>
        ) : (
          <button className="kit-modal-btn danger" data-testid="retry" onClick={() => restart()} autoFocus>
            {t('再試一次')}
            <Icon name="retry" size={18} />
          </button>
        )}
        <button className="kit-modal-btn secondary" onClick={() => goto(daily ? 'calendar' : 'select')}>
          <Icon name="map" size={18} />
          {daily ? t('返回日曆') : t('返回地圖')}
        </button>
      </div>
    </GameModal>
  );
}
