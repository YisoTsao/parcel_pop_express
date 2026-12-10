import type { Color } from '../engine';
import { PARCEL_HEX, PARCEL_INK, PARCEL_NAME, PARCEL_SYMBOL } from '../../shared/parcelStyle';
import { t } from '../../shared/i18n';

/** DOM version of a parcel: same colour + stamp symbol as the 3D texture. */
export function ParcelIcon({ color, size = 36 }: { color: Color; size?: number }) {
  const sym = PARCEL_SYMBOL[color];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={t(PARCEL_NAME[color])} className="parcel-icon">
      <rect x="6" y="14" width="88" height="80" rx="18" fill={PARCEL_INK[color]} />
      <rect x="6" y="6" width="88" height="80" rx="18" fill={PARCEL_HEX[color]} />
      <rect x="40" y="6" width="20" height="80" fill="#fff" opacity="0.35" />
      <g transform="translate(23 19) scale(0.54)">
        <path d={sym.fill} fill="#fff" stroke={PARCEL_INK[color]} strokeWidth="10" strokeLinejoin="round" paintOrder="stroke" />
        {sym.detail && <path d={sym.detail} fill="none" stroke={PARCEL_INK[color]} strokeWidth="7" strokeLinecap="round" />}
      </g>
    </svg>
  );
}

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
