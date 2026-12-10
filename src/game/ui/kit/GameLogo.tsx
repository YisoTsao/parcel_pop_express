import { useLocale } from '../../../shared/i18n';

/**
 * Brand mark (ART_003 左上): arched tagline, paw dome, forest-green arched banner, airmail
 * envelope. One language at a time (D105): MEOW EXPRESS in English, 轉轉物流局 in zh-TW.
 * Pure SVG so it stays sharp at any size; text is real text (no baked bitmap).
 * `compact` drops the arc text and envelope for the in-game corner badge.
 */
const LATIN = "'Arial Rounded MT Bold', 'Nunito', 'Varela Round', 'Trebuchet MS', system-ui, sans-serif";
const HAN = "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif";

export function GameLogo({ compact = false, width = 320, className = '' }: { compact?: boolean; width?: number; className?: string }) {
  // D105: one language only — English shows MEOW EXPRESS, zh-TW shows 轉轉物流局
  const en = useLocale() === 'en';
  return (
    <svg
      className={`game-logo ${compact ? 'compact' : ''} ${className}`}
      width={width}
      viewBox={compact ? '8 54 344 126' : '0 0 360 188'}
      role="img"
      aria-label={en ? 'MEOW EXPRESS' : '轉轉物流局'}
    >
      <defs>
        <path id="logo-arc" d="M54 88 Q180 0 306 88" />
        <filter id="logo-soft" x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="0" floodColor="#513F33" floodOpacity="0.55" />
        </filter>
      </defs>
      {!compact && (
        <text fontFamily={en ? LATIN : HAN} fontSize={en ? 13.5 : 15} fontWeight="700" letterSpacing={en ? 1.6 : 8} fill="#513F33">
          <textPath href="#logo-arc" startOffset="50%" textAnchor="middle">
            {en ? 'LITTLE TOWN POSTAL SERVICE' : '森林小鎮郵務'}
          </textPath>
        </text>
      )}
      {/* paw dome */}
      <g filter="url(#logo-soft)">
        <path d="M146 92 A34 34 0 0 1 214 92 Z" fill="#244D43" stroke="#FAEED8" strokeWidth="3" />
      </g>
      <g transform="translate(167 64) scale(1.1)" fill="#E4AD48">
        <ellipse cx="12" cy="16" rx="5" ry="4.2" />
        <ellipse cx="5.6" cy="10.8" rx="2" ry="2.5" />
        <ellipse cx="9.4" cy="6.6" rx="2.1" ry="2.7" />
        <ellipse cx="14.6" cy="6.6" rx="2.1" ry="2.7" />
        <ellipse cx="18.4" cy="10.8" rx="2" ry="2.5" />
      </g>
      {/* main arched banner */}
      <g filter="url(#logo-soft)">
        <path d="M22 98 Q180 70 338 98 L330 170 Q180 146 30 170 Z" fill="#244D43" stroke="#513F33" strokeWidth="3" strokeLinejoin="round" />
        <path d="M32 104 Q180 78 328 104 L322 163 Q180 140 38 163 Z" fill="none" stroke="#FAEED8" strokeWidth="2" strokeDasharray="6 5" opacity="0.75" />
      </g>
      <text
        x="180"
        // optical centre of the banner (between its curved edges) sits at y ≈ 121
        y={en ? 135 : 136}
        textAnchor="middle"
        fontFamily={en ? LATIN : HAN}
        fontSize={en ? 38 : 40}
        fontWeight="900"
        fill="#FAEED8"
        stroke="#183A31"
        strokeWidth="1.2"
        paintOrder="stroke"
        textLength={en ? 232 : 196}
        lengthAdjust="spacingAndGlyphs"
      >
        {en ? 'MEOW EXPRESS' : '轉轉物流局'}
      </text>
      {!compact && (
        <g transform="translate(300 28) rotate(14) scale(0.8)">
          <rect x="0" y="0" width="44" height="30" rx="3" fill="#FAEED8" stroke="#513F33" strokeWidth="2.5" />
          <path d="M1 2 L22 17 L43 2" fill="none" stroke="#513F33" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M-14 10 h9 M-18 17 h12 M-14 24 h9" stroke="#C65D42" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
