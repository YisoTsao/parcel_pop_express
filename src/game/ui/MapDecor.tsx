import type { ReactElement } from 'react';
import type { ChapterTheme } from '../../shared/theme';

/**
 * Hand-drawn map scenery for the delivery map (fills the empty sides of each chapter road).
 * Deterministic placement from the node layout; decorative only (aria-hidden).
 */
type Sprite = (k: number) => ReactElement;

const tree: Sprite = (k) => (
  <svg viewBox="0 0 40 48" width={34 + (k % 3) * 6}>
    <ellipse cx="20" cy="45" rx="12" ry="3" fill="rgba(60,80,40,.22)" />
    <rect x="17" y="30" width="6" height="15" rx="2" fill="#8A5C37" />
    <circle cx="20" cy="20" r="14" fill={['#6E9A5C', '#5F8C55', '#7DA466'][k % 3]} />
    <circle cx="13" cy="25" r="8" fill={['#5F8C55', '#557F4C', '#6E9A5C'][k % 3]} />
    <circle cx="27" cy="24" r="9" fill={['#7DA466', '#6E9A5C', '#5F8C55'][k % 3]} />
    <circle cx="16" cy="14" r="4" fill="rgba(255,255,255,.18)" />
  </svg>
);
const flowers: Sprite = (k) => (
  <svg viewBox="0 0 40 24" width={34}>
    <ellipse cx="20" cy="18" rx="16" ry="6" fill="#6E9A5C" />
    {[6, 14, 22, 30].map((x, i) => (
      <g key={x}>
        <circle cx={x + 2} cy={12 + (i % 2) * 3} r="3.2" fill={(i + k) % 3 ? '#FFF8EA' : '#F4D9A6'} />
        <circle cx={x + 2} cy={12 + (i % 2) * 3} r="1.2" fill="#E4AD48" />
      </g>
    ))}
  </svg>
);
const house: Sprite = (k) => (
  <svg viewBox="0 0 44 40" width={40}>
    <ellipse cx="22" cy="37" rx="18" ry="3" fill="rgba(60,80,40,.22)" />
    <rect x="8" y="18" width="28" height="18" rx="2" fill="#F6E7C8" />
    <path d="M4 20 L22 6 L40 20 Z" fill={k % 2 ? '#C65D42' : '#2F5E50'} />
    <rect x="19" y="25" width="7" height="11" rx="1" fill="#2F5E50" />
    <rect x="11" y="23" width="5" height="5" fill="#BFE3F0" />
    <rect x="29" y="23" width="5" height="5" fill="#BFE3F0" />
  </svg>
);
const pond: Sprite = () => (
  <svg viewBox="0 0 48 24" width={46}>
    <ellipse cx="24" cy="12" rx="22" ry="10" fill="#9CC4CF" stroke="#7FA9B5" strokeWidth="2" />
    <path d="M12 11 q4 -3 8 0 M26 14 q4 -3 8 0" stroke="#E4F2F5" strokeWidth="2" fill="none" strokeLinecap="round" />
  </svg>
);
const waves: Sprite = () => (
  <svg viewBox="0 0 48 20" width={44}>
    {[4, 12].map((y) => (
      <path key={y} d={`M2 ${y + 4} q5 -6 10 0 t10 0 t10 0 t10 0`} stroke="#FFFFFF" strokeOpacity=".75" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    ))}
  </svg>
);
const boat: Sprite = (k) => (
  <svg viewBox="0 0 48 40" width={44}>
    <path d="M6 26 H42 L36 36 H12 Z" fill={k % 2 ? '#C65D42' : '#2F5E50'} />
    <rect x="23" y="6" width="2.5" height="20" fill="#5E4636" />
    <path d="M25.5 8 L38 22 H25.5 Z" fill="#FFF8EA" />
    <path d="M23 10 L13 22 H23 Z" fill="#F4D9A6" />
  </svg>
);
const buoy: Sprite = () => (
  <svg viewBox="0 0 30 34" width={26}>
    <ellipse cx="15" cy="30" rx="12" ry="3" fill="rgba(255,255,255,.5)" />
    <path d="M8 28 L11 10 H19 L22 28 Z" fill="#C65D42" />
    <rect x="10" y="16" width="10" height="4" fill="#FFF8EA" />
    <circle cx="15" cy="8" r="3" fill="#E4AD48" />
  </svg>
);
const crate: Sprite = (k) => (
  <svg viewBox="0 0 36 32" width={30}>
    <rect x="4" y="8" width="28" height="22" rx="3" fill={k % 2 ? '#C9A06A' : '#A77C4A'} />
    <rect x="15" y="8" width="6" height="22" fill="#E2C48D" />
  </svg>
);
const pine: Sprite = (k) => (
  <svg viewBox="0 0 36 48" width={30 + (k % 3) * 5}>
    <ellipse cx="18" cy="45" rx="11" ry="3" fill="rgba(60,90,110,.2)" />
    <rect x="15.5" y="36" width="5" height="9" fill="#8A5C37" />
    <path d="M18 4 L32 38 H4 Z" fill="#4F7F6E" />
    <path d="M18 4 L26 22 H10 Z" fill="#FFFFFF" />
    <path d="M10 22 q8 4 16 0 L29 30 q-11 5 -22 0 Z" fill="#FFFFFF" opacity=".9" />
  </svg>
);
const snowflake: Sprite = () => (
  <svg viewBox="0 0 24 24" width={20}>
    <path d="M12 2 V22 M3.3 7 L20.7 17 M20.7 7 L3.3 17" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);
const iceBlock: Sprite = () => (
  <svg viewBox="0 0 36 30" width={30}>
    <rect x="4" y="6" width="28" height="22" rx="4" fill="#CDEFFC" stroke="#8FC6DA" strokeWidth="2" />
    <path d="M9 11 L15 11 M9 15 L12 15" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const fence: Sprite = (k) => (
  <svg viewBox="0 0 54 26" width={48}>
    <ellipse cx="27" cy="23" rx="24" ry="3" fill="rgba(60,80,40,.2)" />
    {[6, 20, 34, 48].map((x) => <rect key={x} x={x - 2} y="4" width="4" height="19" rx="1.5" fill={k % 2 ? '#B57E4C' : '#A06C3E'} />)}
    <rect x="3" y="9" width="48" height="3.5" rx="1.5" fill="#C99463" />
    <rect x="3" y="16" width="48" height="3.5" rx="1.5" fill="#C99463" />
  </svg>
);
const mailbox: Sprite = () => (
  <svg viewBox="0 0 28 44" width={24}>
    <ellipse cx="14" cy="41" rx="9" ry="2.5" fill="rgba(60,80,40,.22)" />
    <rect x="12" y="22" width="4" height="19" fill="#5E4636" />
    <rect x="4" y="6" width="20" height="18" rx="9" fill="#C65D42" />
    <rect x="8" y="12" width="12" height="3" rx="1.5" fill="#5E4636" />
    <rect x="20" y="4" width="2.5" height="9" fill="#E4AD48" />
  </svg>
);
const signpost: Sprite = (k) => (
  <svg viewBox="0 0 40 46" width={34}>
    <ellipse cx="20" cy="43" rx="10" ry="2.5" fill="rgba(60,80,40,.22)" />
    <rect x="18" y="8" width="4" height="35" fill="#8A5C37" />
    <path d={k % 2 ? 'M6 10 H30 L35 15 L30 20 H6 Z' : 'M34 10 H10 L5 15 L10 20 H34 Z'} fill="#F6E7C8" stroke="#A77C4A" strokeWidth="1.5" />
    <path d={k % 2 ? 'M10 24 H32 L36 28 L32 32 H10 Z' : 'M30 24 H8 L4 28 L8 32 H30 Z'} fill="#2F5E50" />
    <circle cx="20" cy="15" r="2" fill="#C65D42" />
  </svg>
);
const bench: Sprite = () => (
  <svg viewBox="0 0 44 28" width={38}>
    <ellipse cx="22" cy="25" rx="18" ry="2.5" fill="rgba(60,80,40,.2)" />
    <rect x="6" y="4" width="32" height="5" rx="2" fill="#B57E4C" />
    <rect x="4" y="12" width="36" height="5" rx="2" fill="#C99463" />
    <rect x="8" y="17" width="3" height="8" fill="#5E4636" /><rect x="33" y="17" width="3" height="8" fill="#5E4636" />
  </svg>
);
const lighthouse: Sprite = () => (
  <svg viewBox="0 0 34 60" width={30}>
    <ellipse cx="17" cy="57" rx="13" ry="3" fill="rgba(255,255,255,.45)" />
    <path d="M10 56 L12 16 H22 L24 56 Z" fill="#FFF8EA" />
    <path d="M11 26 H23 L23.5 34 H10.5 Z M10 44 H24 L24.3 51 H9.7 Z" fill="#C65D42" />
    <rect x="11" y="10" width="12" height="7" rx="1.5" fill="#F4D9A6" />
    <path d="M9 10 L17 3 L25 10 Z" fill="#2F5E50" />
  </svg>
);
const crane: Sprite = () => (
  <svg viewBox="0 0 52 56" width={44}>
    <rect x="12" y="10" width="5" height="44" fill="#E4AD48" />
    <path d="M12 12 H48 V16 H12 Z" fill="#E4AD48" />
    <path d="M17 16 L12 22 M22 16 L17 22 M27 16 L22 22" stroke="#B5862F" strokeWidth="1.5" />
    <path d="M44 16 V34" stroke="#5E4636" strokeWidth="1.5" />
    <rect x="38" y="34" width="12" height="9" rx="1" fill="#C9A06A" /><rect x="42.5" y="34" width="3" height="9" fill="#E2C48D" />
    <rect x="6" y="52" width="18" height="4" rx="1" fill="#5E4636" />
  </svg>
);
const gull: Sprite = (k) => (
  <svg viewBox="0 0 30 14" width={22 + (k % 2) * 6}>
    <path d="M2 10 Q8 2 15 9 Q22 2 28 10" stroke="#FFFFFF" strokeWidth="2.6" fill="none" strokeLinecap="round" />
  </svg>
);
const snowman: Sprite = () => (
  <svg viewBox="0 0 32 46" width={28}>
    <ellipse cx="16" cy="43" rx="11" ry="2.5" fill="rgba(60,90,110,.2)" />
    <circle cx="16" cy="32" r="10" fill="#FFFFFF" stroke="#CFE3EC" strokeWidth="1.5" />
    <circle cx="16" cy="15" r="7" fill="#FFFFFF" stroke="#CFE3EC" strokeWidth="1.5" />
    <path d="M10 19.5 H22 V22 H10 Z" fill="#C65D42" /><path d="M16 15.5 L22 17 L16 17.5 Z" fill="#F2A541" />
    <circle cx="13.5" cy="13" r="1" fill="#3A2A22" /><circle cx="18.5" cy="13" r="1" fill="#3A2A22" />
    <rect x="11" y="3" width="10" height="5" rx="1" fill="#2F5E50" /><rect x="9" y="7.5" width="14" height="2" rx="1" fill="#2F5E50" />
  </svg>
);
const igloo: Sprite = () => (
  <svg viewBox="0 0 48 30" width={42}>
    <ellipse cx="24" cy="27" rx="22" ry="3" fill="rgba(60,90,110,.2)" />
    <path d="M4 27 A20 20 0 0 1 44 27 Z" fill="#F6FBFD" stroke="#BCD8E4" strokeWidth="1.5" />
    <path d="M10 18 H38 M7 23 H41 M16 12 H32 M18 18 V23 M30 18 V23 M24 12 V18" stroke="#CFE3EC" strokeWidth="1.3" />
    <path d="M19 27 A5 5 0 0 1 29 27 Z" fill="#7FA9B5" />
  </svg>
);

/**
 * D108: painted terrain under the road — a meandering stream (warehouse), a shoreline (dock) or a
 * frozen creek (freezer). Plain SVG strokes in a stretched viewBox, widths kept in px.
 */
export function MapTerrain({ theme, height }: { theme: ChapterTheme; height: number }) {
  const pts: string[] = [];
  for (let y = -40; y <= height + 40; y += 40) {
    const x = theme === 'dock' ? 3 + Math.sin(y / 150) * 3 : 9 + Math.sin(y / 170) * 4.5 + Math.sin(y / 61) * 1.2;
    pts.push(`${pts.length ? 'L' : 'M'} ${x.toFixed(2)} ${y}`);
  }
  const d = pts.join(' ');
  const water = { warehouse: ['#8FBCC8', '#B7D8E0'], dock: ['#7FB0C2', '#A9CFDB'], freezer: ['#C3E0EC', '#EAF6FB'] }[theme];
  return (
    <svg className={`map-terrain terrain-${theme}`} viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden>
      <path d={d} className="terrain-bank" vectorEffect="non-scaling-stroke" />
      <path d={d} stroke={water[0]} vectorEffect="non-scaling-stroke" className="terrain-water" />
      <path d={d} stroke={water[1]} vectorEffect="non-scaling-stroke" className="terrain-shine" />
    </svg>
  );
}

const SETS: Record<ChapterTheme, Sprite[]> = {
  warehouse: [tree, fence, flowers, house, tree, mailbox, signpost, bench, tree, crate, flowers, pond],
  dock: [waves, boat, lighthouse, gull, crane, buoy, waves, crate, gull, boat, signpost],
  freezer: [pine, snowman, iceBlock, pine, igloo, snowflake, pine, signpost, snowflake, iceBlock],
};

const hash = (n: number) => {
  let x = (n * 0x9e3779b1) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
};

/** Sprites on the side of each node that has no label card, plus a few in the outer margins. */
export function MapDecor({ theme, pos }: { theme: ChapterTheme; pos: { x: number; y: number }[] }) {
  const set = SETS[theme];
  const items: { x: number; y: number; k: number }[] = [];
  pos.forEach((p, i) => {
    // label card sits right of the node when x <= 50, left otherwise → decorate the other side
    const free = p.x > 50 ? [p.x + 14, 96] : [4, p.x - 14];
    const span = free[1]! - free[0]!;
    if (span > 8) {
      items.push({ x: free[0]! + hash(i * 3 + 1) * span, y: p.y - 18 + hash(i * 5 + 2) * 20, k: i });
      if (span > 18) items.push({ x: free[0]! + hash(i * 11 + 4) * span, y: p.y + 22 + hash(i * 13 + 5) * 18, k: i + 5 });
    }
    items.push({ x: hash(i * 7 + 3) > 0.5 ? 3 + hash(i) * 5 : 92 + hash(i) * 5, y: p.y + 40, k: i + 11 });
  });
  return (
    <div className="map-decor" aria-hidden>
      {items.map((d, j) => {
        const S = set[(d.k + j) % set.length]!;
        return (
          <span key={j} className="map-sprite" style={{ left: `${d.x}%`, top: d.y }}>
            {S(d.k + j)}
          </span>
        );
      })}
    </div>
  );
}
