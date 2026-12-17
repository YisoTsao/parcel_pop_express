/**
 * Postal icon set (docs/UI_DESIGN_SYSTEM.md §圖示). Hand-drawn 24×24 SVG paths with round
 * caps; colour comes from `currentColor`, so every icon follows the button it sits in.
 */
import type { SVGProps } from 'react';

export type IconName =
  | 'back'
  | 'gear'
  | 'cat'
  | 'undo'
  | 'sparkle'
  | 'paw'
  | 'retry'
  | 'calendar'
  | 'clipboard'
  | 'map'
  | 'play'
  | 'chevron'
  | 'star'
  | 'truck'
  | 'parcel'
  | 'bookmark'
  | 'home'
  | 'lock'
  | 'check';

const STROKE: Partial<Record<IconName, string>> = {
  back: 'M15 5 8 12l7 7M8.5 12H20',
  undo: 'M8 5 4 9l4 4M4.5 9H14a6 6 0 0 1 0 12h-3',
  retry: 'M19 5v5h-5M19 10a7.5 7.5 0 1 0 1.2 5',
  chevron: 'M9 5l7 7-7 7',
  calendar: 'M4 7h16v13H4zM4 11h16M8 4v5M16 4v5M8 14.5h2M12 14.5h2M16 14.5h.5M8 17.5h2M12 17.5h2',
  clipboard: 'M6 5h12v16H6zM9 3h6v4H9zM9 11h6M9 14.5h6M9 18h4',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  truck: 'M2 7h11v9H2zM13 10h4l3 3v3h-7zM6 19.5a1.6 1.6 0 1 0 0-.1M16.5 19.5a1.6 1.6 0 1 0 0-.1',
  parcel: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9M8 6l8 4',
  bookmark: 'M7 3h10v18l-5-4-5 4z',
  home: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  check: 'M5 12.5l4.5 4.5L19 7',
};

function Paw() {
  return (
    <g fill="currentColor" stroke="none">
      <ellipse cx="12" cy="16" rx="5" ry="4.2" />
      <ellipse cx="5.6" cy="10.8" rx="2" ry="2.5" transform="rotate(-18 5.6 10.8)" />
      <ellipse cx="9.4" cy="6.6" rx="2.1" ry="2.7" transform="rotate(-6 9.4 6.6)" />
      <ellipse cx="14.6" cy="6.6" rx="2.1" ry="2.7" transform="rotate(6 14.6 6.6)" />
      <ellipse cx="18.4" cy="10.8" rx="2" ry="2.5" transform="rotate(18 18.4 10.8)" />
    </g>
  );
}

export function Icon({ name, size = 22, ...rest }: { name: IconName; size?: number } & Omit<SVGProps<SVGSVGElement>, 'name'>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className="kit-icon"
      {...rest}
    >
      {name === 'paw' && <Paw />}
      {name === 'cat' && <>
        <path d="M4 12V4l5 3a12 12 0 0 1 6 0l5-3v8c0 4-3 7-8 7s-8-3-8-7Z" fill="currentColor" stroke="none" />
        <path d="M8 12h.1m7.8 0h.1m-5 3h2" stroke="var(--kit-icon-hole, #FAEED8)" strokeWidth="1.8" />
      </>}
      {name === 'gear' && (
        <>
          <path d="M9.5 2h5l.6 3 1.6.9 2.9-1 2.5 4.3-2.3 2v1.7l2.3 2-2.5 4.3-2.9-1-1.6.9-.6 3h-5l-.6-3-1.6-.9-2.9 1-2.5-4.3 2.3-2v-1.7l-2.3-2 2.5-4.3 2.9 1 1.6-.9z" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="3.4" fill="var(--kit-icon-hole, #FAEED8)" stroke="none" />
        </>
      )}
      {name === 'sparkle' && (
        <g fill="currentColor" stroke="none">
          <path d="M10 3c.6 3.8 2.2 5.4 6 6-3.8.6-5.4 2.2-6 6-.6-3.8-2.2-5.4-6-6 3.8-.6 5.4-2.2 6-6z" />
          <path d="M18 13c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3z" />
          <circle cx="18.5" cy="5" r="1.4" />
        </g>
      )}
      {name === 'play' && <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />}
      {name === 'star' && <path d="M12 2.8l2.8 5.8 6.3.8-4.6 4.3 1.2 6.3L12 16.9 6.3 20l1.2-6.3-4.6-4.3 6.3-.8z" fill="currentColor" />}
      {STROKE[name] && <path d={STROKE[name]} />}
    </svg>
  );
}
