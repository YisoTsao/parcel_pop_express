import type { Color, Special } from '../engine';
import { PARCEL_HEX, PARCEL_INK, PARCEL_NAME, PARCEL_SYMBOL } from '../../shared/parcelStyle';
import { t } from '../../shared/i18n';

/** DOM version of a parcel: same colour + stamp symbol as the 3D texture. */
export function ParcelIcon({ color, size = 36, plain = false }: { color: Color; size?: number; /** No symbol: a SpecialMark on top repeats it. */ plain?: boolean }) {
  const sym = PARCEL_SYMBOL[color];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={t(PARCEL_NAME[color])} className="parcel-icon">
      <rect x="6" y="14" width="88" height="80" rx="18" fill={PARCEL_INK[color]} />
      <rect x="6" y="6" width="88" height="80" rx="18" fill={PARCEL_HEX[color]} />
      <rect x="40" y="6" width="20" height="80" fill="#fff" opacity="0.35" />
      {!plain && <g transform="translate(23 19) scale(0.54)">
        <path d={sym.fill} fill="#fff" stroke={PARCEL_INK[color]} strokeWidth="10" strokeLinejoin="round" paintOrder="stroke" />
        {sym.detail && <path d={sym.detail} fill="none" stroke={PARCEL_INK[color]} strokeWidth="7" strokeLinecap="round" />}
      </g>}
    </svg>
  );
}

/**
 * Mark on a special parcel: a cream arrow plate (rocket) or a scalloped "handle with care" stamp (bomb). The
 * outlines differ and the middle repeats the parcel's own symbol, so kind and colour both read without seeing colour.
 */
export function SpecialMark({ special, color, size = 36 }: { special: Special; color: Color; size?: number }) {
  const badge = (r: number, cy: number) => (
    <>
      <circle cx="50" cy={cy} r={r} fill={PARCEL_INK[color]} stroke="#3A2A22" strokeWidth="5" />
      <g transform={`translate(${50 - r * 0.75} ${cy - r * 0.75}) scale(${(r * 1.5) / 100})`}>
        <path d={PARCEL_SYMBOL[color].fill} fill="#fff" />
        {PARCEL_SYMBOL[color].detail && <path d={PARCEL_SYMBOL[color].detail} fill="none" stroke={PARCEL_INK[color]} strokeWidth="9" strokeLinecap="round" />}
      </g>
    </>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="special-mark" data-special={special}>
      {special === 'bomb' ? (
        <>
          <path d={SCALLOP} fill="#FFF6DF" stroke="#3A2A22" strokeWidth="6" strokeLinejoin="round" />
          <path d="M60 37 Q66 24 77 28" fill="none" stroke="#3A2A22" strokeWidth="7" strokeLinecap="round" />
          <path d="M79 16 L82 25 L92 27 L83 32 L82 42 L76 34 L67 34 L73 27 L70 18 Z" fill="#E2654B" stroke="#3A2A22" strokeWidth="3" strokeLinejoin="round" />
          {badge(27, 54)}
        </>
      ) : (
        <>
          <g transform={special === 'rocketCol' ? 'rotate(90 50 50)' : undefined}>
            <path d="M0 50 L27 20 V35 H73 V20 L100 50 L73 80 V65 H27 V80 Z" fill="#FFF6DF" stroke="#3A2A22" strokeWidth="6" strokeLinejoin="round" />
            <path d="M12 50 L22 39 V61 Z M88 50 L78 39 V61 Z" fill="#E2654B" />
          </g>
          {badge(23, 50)}
        </>
      )}
    </svg>
  );
}
const SCALLOP = (() => {
  const n = 12;
  const at = (i: number, r: number) => `${(50 + r * Math.cos((i / n) * Math.PI)).toFixed(1)} ${(50 + r * Math.sin((i / n) * Math.PI)).toFixed(1)}`;
  return `M${at(0, 40)} ` + Array.from({ length: n }, (_, k) => `Q${at(k * 2 + 1, 54)} ${at(k * 2 + 2, 40)}`).join(' ') + ' Z';
})();

/** DOM icon for a taped crate obstacle (matches the 3D crate lid). */
export function CrateIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={t('木箱')} className="parcel-icon">
      <rect x="6" y="14" width="88" height="80" rx="14" fill="#7A5230" />
      <rect x="6" y="6" width="88" height="80" rx="14" fill="#C89A63" />
      <path d="M14 14 L86 78 M86 14 L14 78" stroke="#F5E1AA" strokeWidth="14" strokeLinecap="round" />
      <circle cx="50" cy="46" r="15" fill="#5B3B22" />
    </svg>
  );
}

/** DOM icon for a frozen parcel. */
export function IceIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={t('冰凍箱')} className="parcel-icon">
      <rect x="6" y="14" width="88" height="80" rx="18" fill="#6FB6D3" />
      <rect x="6" y="6" width="88" height="80" rx="18" fill="#CDEFFC" />
      <path d="M50 18 V74 M26 32 L74 60 M74 32 L26 60" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
      <rect x="10" y="10" width="80" height="72" rx="15" fill="none" stroke="#fff" strokeWidth="5" opacity="0.8" />
    </svg>
  );
}

/** DOM icon for a locked (chained) parcel. */
export function LockIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={t('鎖鏈箱')} className="parcel-icon">
      <rect x="6" y="14" width="88" height="80" rx="16" fill="#3A2A22" />
      <rect x="6" y="6" width="88" height="80" rx="16" fill="#CFA772" stroke="#3A2A22" strokeWidth="5" />
      <path d="M6 46 H94 M50 6 V86" stroke="#3A2A22" strokeWidth="12" />
      <path d="M6 46 H94 M50 6 V86" stroke="#B9BEC4" strokeWidth="6" strokeDasharray="10 5" />
      <path d="M38 52 V42 A12 12 0 0 1 62 42 V52" fill="none" stroke="#3A2A22" strokeWidth="9" />
      <rect x="31" y="50" width="38" height="30" rx="6" fill="#E0A93C" stroke="#3A2A22" strokeWidth="5" />
      <circle cx="50" cy="63" r="4.5" fill="#3A2A22" />
    </svg>
  );
}

type GoalType = 'collectColor' | 'clearCrates' | 'breakIce' | 'openLocks';

/** Icon for any objective type. */
export function GoalIcon({ type, color, size = 36 }: { type: GoalType; color?: Color; size?: number }) {
  if (type === 'openLocks') return <LockIcon size={size} />;
  if (type === 'clearCrates') return <CrateIcon size={size} />;
  if (type === 'breakIce') return <IceIcon size={size} />;
  return <ParcelIcon color={color ?? 'R'} size={size} />;
}

export function goalName(type: GoalType, color?: Color): string {
  if (type === 'openLocks') return t('打開鎖鏈箱');
  if (type === 'clearCrates') return t('拆除木箱');
  if (type === 'breakIce') return t('解凍冰凍箱');
  return color ? t(PARCEL_NAME_FOR_GOAL[color]) : '';
}
const PARCEL_NAME_FOR_GOAL = PARCEL_NAME;
