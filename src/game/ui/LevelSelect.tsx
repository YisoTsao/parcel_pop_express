import { useLayoutEffect, useRef } from 'react';
import { useGame } from '../state/gameStore';
import { LEVELS, frontierLevelId, isLevelUnlocked } from '../data/levels';
import { GoalIcon } from './ParcelIcon';
import { StarRow } from './Stars';
import { PostalIconButton, ProgressBar } from './kit';
import { MapDecor } from './MapDecor';
import { CHAPTERS, type Chapter } from '../../shared/theme';
import type { LevelDefinition } from '../engine';

const POSTCARD = { warehouse: '/art/post-office.webp', dock: '/art/harbor.webp', freezer: '/art/cold-store.webp' } as const;
const STEP = 86; // px between nodes along the road

function mechanics(l: LevelDefinition): string[] {
  const m: string[] = [];
  if (l.conveyors?.length) m.push('輸送帶');
  if (l.locks?.length) m.push('鎖鏈');
  if (l.board.some((r) => r.includes('#'))) m.push('破洞');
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
  return (
    <section className={`chapter chapter-${chapter.theme}`} aria-label={chapter.title}>
      <header className="chapter-head">
        <div className="chapter-art" aria-hidden>
          <img className="chapter-postcard" src={POSTCARD[chapter.theme]} alt="" />
        </div>
        <div className="chapter-info">
          <span className="chapter-no">{chapter.title.split('・')[0]}</span>
          <h2>{chapter.title.split('・')[1] ?? chapter.title}</h2>
          <p>{chapter.subtitle}</p>
        </div>
        <div className="chapter-progress">
          <span className="chapter-count">
            {doneCount}/{levels.length}
          </span>
          <ProgressBar value={doneCount} max={levels.length} tone="gold" label={`${chapter.title} 進度`} />
        </div>
      </header>
      <div className="road" style={{ height }}>
        <svg className="road-line" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden>
          <path d={path} className="road-bed" vectorEffect="non-scaling-stroke" />
          <path d={path} className="road-dash" vectorEffect="non-scaling-stroke" />
        </svg>
        <MapDecor theme={chapter.theme} pos={pos} />
        {levels.map((l, i) => {
          const isDone = done.includes(l.id);
          const isNext = l.id === nextId;
          const locked = !isLevelUnlocked(l.id, done);
          const mech = mechanics(l);
          return (
            <div key={l.id} className="node-wrap" style={{ left: `${pos[i]!.x}%`, top: pos[i]!.y }}>
              {isNext && (
                <span className="node-truck" aria-hidden>
                  ▾
                </span>
              )}
              <button
                className={`node ${isDone ? 'done' : ''} ${isNext ? 'next' : ''} ${locked ? 'locked' : ''}`}
                data-testid={`level-${l.id}`}
                data-next={isNext || undefined}
                data-locked={locked || undefined}
                disabled={locked}
                onClick={() => startLevel(l.id)}
                aria-label={`第 ${l.id} 關 ${l.name}${isDone ? '，已通關' : locked ? '，尚未解鎖' : ''}`}
              >
                <span className="node-num">{l.id}</span>
                {locked && <span className="node-lock" aria-hidden />}
              </button>
              <span className={`node-label ${pos[i]!.x > 50 ? 'left' : 'right'} ${locked ? 'locked' : ''}`}>
                <span className="node-name">{l.name}</span>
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
        <PostalIconButton icon="back" label="返回首頁" onClick={() => goto('home')} />
        <h1 className="page-title">配送地圖</h1>
        <span className="star-total" aria-label={`共 ${totalStars} 顆星`}>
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
