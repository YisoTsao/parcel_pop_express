import { useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../state/gameStore';
import { LEVELS, frontierLevelId, getLevel, isLevelUnlocked } from '../data/levels';
import { GoalIcon, goalName } from './ParcelIcon';
import { StarRow } from './Stars';
import { GameModal, Icon, PostalIconButton, ProgressBar } from './kit';
import { MapDecor, MapTerrain } from './MapDecor';
import { HOUSE_STAGES } from '../cat/houseProgression';
import { CHAPTERS, chapterFor, type Chapter, type ChapterTheme } from '../../shared/theme';
import type { LevelDefinition } from '../engine';
import { levelName, t, useT } from '../../shared/i18n';

const STEP = 104; // px between nodes along the road (room for the stars and the replay tag under a node)
/** D108: house-expansion milestones get a flag on the map; every 25th level is a chapter exam. */
const MILESTONES = new Set(HOUSE_STAGES.map((s) => s.milestone).filter((m) => m > 0));
const isExam = (id: number) => id % 25 === 0;

function mechanics(l: LevelDefinition): string[] {
  const m: string[] = [];
  if (l.conveyors?.length) m.push(t('輸送帶'));
  if (l.locks?.length) m.push(t('鎖鏈'));
  if (l.board.some((r) => r.includes('#'))) m.push(t('破洞'));
  return m;
}

/** One chapter as a winding delivery road; nodes zig-zag, the next level carries the truck. */
function ChapterMap({ chapter, levels, nextId, pick }: { chapter: Chapter; levels: LevelDefinition[]; nextId: number; pick: (l: LevelDefinition) => void }) {
  const done = useGame((s) => s.save.completedLevelIds);
  const stars = useGame((s) => s.save.stars);
  const pos = levels.map((_, i) => ({ x: 50 + Math.sin(i * 0.95) * 30, y: 40 + i * STEP }));
  const height = 40 + levels.length * STEP;
  const path = pos.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ');
  const doneCount = levels.filter((l) => done.includes(l.id)).length;
  // the stretch already travelled: up to the next level (or the whole road once the chapter is done)
  const reach = levels.findIndex((l) => l.id === nextId);
  const travelled = reach === 0 ? '' : pos.slice(0, reach < 0 ? (doneCount ? pos.length : 0) : reach + 1).map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ');
  useT();
  const title = t(chapter.title);
  return (
    <section className={`chapter chapter-${chapter.theme}`} aria-label={title}>
      <header className="chapter-head saga-head">
        <img className="saga-thumb" src={chapter.icon} alt="" aria-hidden />
        <div className="chapter-info">
          <span className="chapter-no">{title.split('・')[0]}</span>
          <h2 title={t(chapter.subtitle)}>{title.split('・')[1] ?? title}</h2>
        </div>
        <div className="chapter-progress">
          <span className="chapter-count">
            {doneCount}/{levels.length}
          </span>
          <ProgressBar value={doneCount} max={levels.length} tone="gold" label={t('{chapter} 進度', { chapter: title })} />
        </div>
      </header>
      <div className="road" style={{ height }}>
        <MapTerrain theme={chapter.theme} height={height} />
        <svg className="road-line" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden>
          <path d={path} className="road-edge" vectorEffect="non-scaling-stroke" />
          <path d={path} className="road-bed" vectorEffect="non-scaling-stroke" />
          <path d={path} className="road-dash" vectorEffect="non-scaling-stroke" />
          {travelled && <path d={travelled} className="road-trail" vectorEffect="non-scaling-stroke" />}
        </svg>
        <MapDecor theme={chapter.theme} pos={pos} />
        {levels.map((l, i) => {
          const isDone = done.includes(l.id);
          const isNext = l.id === nextId;
          const locked = !isLevelUnlocked(l.id, done);
          const exam = isExam(l.id);
          const milestone = MILESTONES.has(l.id);
          const best = stars[String(l.id)] ?? 0;
          return (
            <div key={l.id} className="node-wrap saga-node" data-exam={exam || undefined} data-side={pos[i]!.x > 50 ? 'left' : 'right'} style={{ left: `${pos[i]!.x}%`, top: pos[i]!.y }}>
              {milestone && (
                <span className="saga-landmark" title={t('住宅擴建里程碑')} aria-hidden>
                  <img src="art/ui/icons/cat-house.webp" alt="" width="40" height="40" />
                </span>
              )}
              {isNext && <span className="node-truck" aria-hidden>▾</span>}
              <button
                className={`node ${isDone ? 'done' : ''} ${isNext ? 'next' : ''} ${locked ? 'locked' : ''} ${exam ? 'exam' : ''}`}
                data-testid={`level-${l.id}`}
                data-next={isNext || undefined}
                data-locked={locked || undefined}
                disabled={locked}
                onClick={() => pick(l)}
                aria-label={t('第 {n} 關', { n: l.id }) + ' ' + levelName(l.name) + (isDone ? t('，已通關') : locked ? t('，尚未解鎖') : '')}
              >
                <span className="node-num">{l.id}</span>
                {locked && <span className="node-lock" aria-hidden />}
              </button>
              {isDone && (
                <span className="saga-stars">
                  <StarRow n={best || 1} size={15} />
                </span>
              )}
              {isDone && best < 3 && <span className="saga-replay">{t('再挑戰')}</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Tap a node → this card (goal, best stars, Play). Keeps names and goals off the map itself (UI_ART_GUIDELINES §1). */
function LevelCard({ level, close }: { level: LevelDefinition; close: () => void }) {
  const best = useGame((s) => s.save.stars[String(level.id)] ?? 0);
  const done = useGame((s) => s.save.completedLevelIds.includes(level.id));
  const startLevel = useGame((s) => s.startLevel);
  useT();
  const mech = mechanics(level);
  return (
    <div className="level-pop-layer" onClick={(e) => (e.target as HTMLElement).classList.contains('kit-backdrop') && close()}
      onKeyDown={(e) => e.key === 'Escape' && close()}>
      <GameModal title={t('第 {n} 關', { n: level.id })} tone={isExam(level.id) ? 'red' : 'forest'} labelledBy="level-pop-title" className="level-pop" testId="level-pop">
        <p className="level-pop-name">{levelName(level.name)}</p>
        <span className="level-pop-stars"><StarRow n={best} size={30} /></span>
        <ul className="level-pop-goals" aria-label={t('配送目標')}>
          {level.objectives.map((o) => (
            <li key={o.type === 'collectColor' ? o.color : o.type}>
              <GoalIcon type={o.type} color={o.type === 'collectColor' ? o.color : undefined} size={30} />
              <b>{o.count}</b>
              <span className="sr-only">{goalName(o.type, o.type === 'collectColor' ? o.color : undefined)}</span>
            </li>
          ))}
          <li className="level-pop-moves"><span className="level-pop-clock" aria-hidden>⏱</span><b>{level.moveLimit}</b><small>{t('步')}</small></li>
        </ul>
        {mech.length > 0 && <p className="level-pop-mech">{mech.join('・')}</p>}
        <div className="result-actions">
          <button className="kit-modal-btn primary result-next" data-testid="level-play" autoFocus onClick={() => startLevel(level.id)}>
            {done ? (best < 3 ? t('再挑戰') : t('再玩一次')) : t('開始')}
            <Icon name="play" size={20} />
          </button>
          <button className="kit-modal-btn secondary result-map" onClick={close} aria-label={t('關閉')}>✕</button>
        </div>
      </GameModal>
    </div>
  );
}

/** §6.3 wide screens: big scenery per chapter theme for the side postcard. */
const SCENE: Record<ChapterTheme, string> = { warehouse: 'art/ui/home-placeholder-wide.webp', dock: 'art/harbor.webp', freezer: 'art/cold-store.webp' };

/** A cached picture is complete before React attaches onLoad, so the ref checks too. */
const showWhenLoaded = (img: HTMLImageElement | null) => { if (img?.complete && img.naturalWidth) img.dataset.loaded = 'true'; };

/** Left column on wide screens: where you are — the current chapter as a postcard, its progress and stars. */
function ChapterPostcard({ nextId, totalStars }: { nextId: number; totalStars: number }) {
  const done = useGame((s) => s.save.completedLevelIds);
  useT();
  const chapter = chapterFor(nextId);
  const ids = LEVELS.filter((l) => l.id >= chapter.from && l.id <= chapter.to);
  const cleared = ids.filter((l) => done.includes(l.id)).length;
  const title = t(chapter.title);
  return (
    <aside className="map-side map-side-left" aria-label={title}>
      <div className="map-postcard">
        {/* the card is drawn paper with a postmark until its picture has decoded, never an empty hole */}
        <img src={SCENE[chapter.theme]} alt="" ref={showWhenLoaded} onLoad={(e) => showWhenLoaded(e.currentTarget)} />
        <span className="map-postcard-stamp"><img src={chapter.icon} alt="" /></span>
      </div>
      <span className="chapter-no">{title.split('・')[0]}</span>
      <h2>{title.split('・')[1] ?? title}</h2>
      <p>{t(chapter.subtitle)}</p>
      <ProgressBar value={cleared} max={ids.length} tone="gold" label={t('{chapter} 進度', { chapter: title })} />
      <dl className="map-side-stats">
        <div><dt>{t('本章')}</dt><dd>{cleared}/{ids.length}</dd></div>
        <div><dt>{t('全部')}</dt><dd>{done.length}/{LEVELS.length}</dd></div>
        <div><dt>★</dt><dd>{totalStars}</dd></div>
      </dl>
    </aside>
  );
}

/** Right column on wide screens: the next delivery, ready to start without hunting for the node. */
function NextDelivery({ level }: { level: LevelDefinition }) {
  const startLevel = useGame((s) => s.startLevel);
  const best = useGame((s) => s.save.stars[String(level.id)] ?? 0);
  const done = useGame((s) => s.save.completedLevelIds.includes(level.id));
  useT();
  const mech = mechanics(level);
  return (
    <aside className="map-side map-side-right" aria-label={t('下一站')}>
      <span className="map-side-tag">{t('下一站')}</span>
      <h2>{t('第 {n} 關', { n: level.id })}</h2>
      <p className="map-side-name">{levelName(level.name)}</p>
      {done && <StarRow n={best} size={22} />}
      <ul className="level-pop-goals" aria-label={t('配送目標')}>
        {level.objectives.map((o) => (
          <li key={o.type === 'collectColor' ? o.color : o.type}>
            <GoalIcon type={o.type} color={o.type === 'collectColor' ? o.color : undefined} size={30} />
            <b>{o.count}</b>
            <span className="sr-only">{goalName(o.type, o.type === 'collectColor' ? o.color : undefined)}</span>
          </li>
        ))}
        <li className="level-pop-moves"><span className="level-pop-clock" aria-hidden>⏱</span><b>{level.moveLimit}</b><small>{t('步')}</small></li>
      </ul>
      {mech.length > 0 && <p className="level-pop-mech">{mech.join('・')}</p>}
      <button className="kit-modal-btn primary result-next" data-testid="map-next-play" onClick={() => startLevel(level.id)}>
        {done ? t('再玩一次') : t('開始')}
        <Icon name="play" size={20} />
      </button>
    </aside>
  );
}

/** Map-style level select: chapters (warehouse → dock → freezer) as delivery roads. */
export function LevelSelect() {
  const done = useGame((s) => s.save.completedLevelIds);
  const goto = useGame((s) => s.goto);
  const totalStars = useGame((s) => Object.entries(s.save.stars).filter(([k]) => !k.startsWith('d')).reduce((n, [, v]) => n + v, 0));
  const nextId = frontierLevelId(done);
  const scroller = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<LevelDefinition | null>(null);
  useT();
  useLayoutEffect(() => {
    const sc = scroller.current;
    const el = sc?.querySelector<HTMLElement>('[data-next]');
    if (!sc || !el) return;
    const d = el.getBoundingClientRect().top - sc.getBoundingClientRect().top;
    sc.scrollTop = Math.max(0, sc.scrollTop + d - sc.clientHeight / 2);
  }, []);
  return (
    <div className="screen select">
      <header className="topbar">
        <PostalIconButton icon="back" label={t('返回首頁')} onClick={() => goto('home')} />
        <h1 className="page-title">{t('配送地圖')}</h1>
        <span className="star-total" aria-label={t('共 {n} 顆星', { n: totalStars })}>
          ★ {totalStars}
        </span>
      </header>
      <div className="map-layout">
        <ChapterPostcard nextId={nextId} totalStars={totalStars} />
        <div className="map-scroll" ref={scroller}>
          {CHAPTERS.map((ch) => {
            const levels = LEVELS.filter((l) => l.id >= ch.from && l.id <= ch.to);
            return levels.length ? <ChapterMap key={ch.title} chapter={ch} levels={levels} nextId={nextId} pick={setPicked} /> : null;
          })}
        </div>
        {getLevel(nextId) && <NextDelivery level={getLevel(nextId)!} />}
      </div>
      {picked && <LevelCard level={picked} close={() => setPicked(null)} />}
    </div>
  );
}
