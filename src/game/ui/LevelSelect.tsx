import { useLayoutEffect, useRef } from 'react';
import { useGame } from '../state/gameStore';
import { LEVELS, frontierLevelId, isLevelUnlocked } from '../data/levels';
import { GoalIcon } from './ParcelIcon';
import { StarRow } from './Stars';
import { PostalIconButton, ProgressBar } from './kit';
import { MapDecor, MapTerrain } from './MapDecor';
import { HOUSE_STAGES } from '../cat/houseProgression';
import { CHAPTERS, type Chapter } from '../../shared/theme';
import type { LevelDefinition } from '../engine';
import { levelName, t, useT } from '../../shared/i18n';

const POSTCARD = { warehouse: '/art/post-office.webp', dock: '/art/harbor.webp', freezer: '/art/cold-store.webp' } as const;
const STEP = 86; // px between nodes along the road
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
function ChapterMap({ chapter, levels, nextId }: { chapter: Chapter; levels: LevelDefinition[]; nextId: number }) {
  const done = useGame((s) => s.save.completedLevelIds);
  const stars = useGame((s) => s.save.stars);
  const startLevel = useGame((s) => s.startLevel);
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
      <header className="chapter-head">
        <div className="chapter-art" aria-hidden>
          <img className="chapter-postcard" src={POSTCARD[chapter.theme]} alt="" />
        </div>
        <div className="chapter-info">
          <span className="chapter-no">{title.split('・')[0]}</span>
          <h2>{title.split('・')[1] ?? title}</h2>
          <p>{t(chapter.subtitle)}</p>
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
          const mech = mechanics(l);
          const exam = isExam(l.id);
          const milestone = MILESTONES.has(l.id);
          return (
            <div key={l.id} className="node-wrap" data-exam={exam || undefined} style={{ left: `${pos[i]!.x}%`, top: pos[i]!.y }}>
              {milestone && (
                <span className="node-flag" title={t('住宅擴建里程碑')} aria-hidden>
                  <svg viewBox="0 0 24 28" width="22"><path d="M5 2 V27" stroke="#5E4636" strokeWidth="2.2" strokeLinecap="round" /><path d="M6 3 H21 L17 8.5 L21 14 H6 Z" fill="#C65D42" /><path d="M10 10.5 L12.5 7 L15 10.5 Z" fill="#FFF8EA" /></svg>
                </span>
              )}
              {isNext && (
                <span className="node-truck" aria-hidden>
                  ▾
                </span>
              )}
              <button
                className={`node ${isDone ? 'done' : ''} ${isNext ? 'next' : ''} ${locked ? 'locked' : ''} ${exam ? 'exam' : ''}`}
                data-testid={`level-${l.id}`}
                data-next={isNext || undefined}
                data-locked={locked || undefined}
                disabled={locked}
                onClick={() => startLevel(l.id)}
                aria-label={t('第 {n} 關', { n: l.id }) + ' ' + levelName(l.name) + (isDone ? t('，已通關') : locked ? t('，尚未解鎖') : '')}
              >
                <span className="node-num">{l.id}</span>
                {locked && <span className="node-lock" aria-hidden />}
                {isDone && <span className="node-postmark" aria-hidden />}
              </button>
              <span className={`node-label ${pos[i]!.x > 50 ? 'left' : 'right'} ${locked ? 'locked' : ''}`} style={{ ['--tilt' as string]: `${i % 2 ? 1.2 : -1.2}deg` }}>
                {exam && <span className="node-exam">{t('章節考試')}</span>}
                <span className="node-name">{levelName(l.name)}</span>
                <span className="node-meta">
                  {l.objectives.map((o) => (
                    <GoalIcon key={o.type === 'collectColor' ? o.color : o.type} type={o.type} color={o.type === 'collectColor' ? o.color : undefined} size={16} />
                  ))}
                  {mech.map((m) => (
                    <span key={m} className="lv-mech">
                      {m}
                    </span>
                  ))}
                </span>
                {isDone && <StarRow n={stars[String(l.id)] ?? 1} size={14} />}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Map-style level select: chapters (warehouse → dock → freezer) as delivery roads. */
export function LevelSelect() {
  const done = useGame((s) => s.save.completedLevelIds);
  const goto = useGame((s) => s.goto);
  const totalStars = useGame((s) => Object.entries(s.save.stars).filter(([k]) => !k.startsWith('d')).reduce((n, [, v]) => n + v, 0));
  const nextId = frontierLevelId(done);
  const scroller = useRef<HTMLDivElement>(null);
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
      <div className="map-scroll" ref={scroller}>
        {CHAPTERS.map((ch) => {
          const levels = LEVELS.filter((l) => l.id >= ch.from && l.id <= ch.to);
          return levels.length ? <ChapterMap key={ch.title} chapter={ch} levels={levels} nextId={nextId} /> : null;
        })}
      </div>
    </div>
  );
}
