/**
 * MEOW EXPRESS brand mark (ART_003 左上): arched "LITTLE TOWN POSTAL SERVICE", paw dome,
 * forest-green arched banner, cream sub-ribbon with Postal Red tails, airmail envelope.
 * Pure SVG so it stays sharp at any size; text is real text (no baked bitmap).
 * `compact` drops the arc text and envelope for the in-game corner badge.
 */
const LATIN = "'Arial Rounded MT Bold', 'Nunito', 'Varela Round', 'Trebuchet MS', system-ui, sans-serif";
const HAN = "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif";

export function GameLogo({ compact = false, width = 320, className = '' }: { compact?: boolean; width?: number; className?: string }) {
  return (
    <svg
      className={`game-logo ${compact ? 'compact' : ''} ${className}`}
      width={width}
      viewBox={compact ? '8 54 344 144' : '0 0 360 206'}
      role="img"
      aria-label="MEOW EXPRESS 轉轉物流局"
    >
      <defs>
        <path id="logo-arc" d="M54 88 Q180 0 306 88" />
        <filter id="logo-soft" x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="0" floodColor="#513F33" floodOpacity="0.55" />
        </filter>
      </defs>
      {!compact && (
        <text fontFamily={LATIN} fontSize="13.5" fontWeight="700" letterSpacing="1.6" fill="#513F33">
          <textPath href="#logo-arc" startOffset="50%" textAnchor="middle">
            LITTLE TOWN POSTAL SERVICE
          </textPath>
        </text>
      )}
      {/* red ribbon tails behind the cream sub-ribbon */}
      <g filter="url(#logo-soft)">
        <path d="M44 150 L84 142 L84 182 L44 190 L58 170 Z" fill="#C65D42" stroke="#8F3C28" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M316 150 L276 142 L276 182 L316 190 L302 170 Z" fill="#C65D42" stroke="#8F3C28" strokeWidth="2.5" strokeLinejoin="round" />
        {/* cream sub-ribbon */}
        <path d="M76 140 Q180 160 284 140 L284 180 Q180 200 76 180 Z" fill="#FAEED8" stroke="#513F33" strokeWidth="3" strokeLinejoin="round" />
      </g>
      <text x="180" y="177" textAnchor="middle" fontFamily={HAN} fontSize="27" fontWeight="900" letterSpacing="7" fill="#244D43">
        轉轉物流局
      </text>
      <circle cx="100" cy="165" r="3" fill="#C7A574" />
      <circle cx="260" cy="165" r="3" fill="#C7A574" />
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
        <path d="M22 98 Q180 70 338 98 L330 148 Q180 124 30 148 Z" fill="#244D43" stroke="#513F33" strokeWidth="3" strokeLinejoin="round" />
        <path d="M32 104 Q180 78 328 104 L322 141 Q180 118 38 141 Z" fill="none" stroke="#FAEED8" strokeWidth="2" strokeDasharray="6 5" opacity="0.75" />
      </g>
      <text
        x="180"
        y="128"
        textAnchor="middle"
        fontFamily={LATIN}
        fontSize="38"
        fontWeight="900"
        fill="#FAEED8"
        stroke="#183A31"
        strokeWidth="1.2"
        paintOrder="stroke"
        textLength="262"
        lengthAdjust="spacingAndGlyphs"
      >
        MEOW EXPRESS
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
