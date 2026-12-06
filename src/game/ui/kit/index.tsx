/**
 * Shared game UI kit (docs/UI_DESIGN_SYSTEM.md). Retro postal language from ART_003:
 * stitched wood signs, perforated stamp tickets, cream paper, Postal Red stamps.
 * Styles live in src/styles/kit.css; every value and label is rendered by code.
 */
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from './Icons';

export { Icon, type IconName } from './Icons';
export { GameLogo } from './GameLogo';

type Btn = ButtonHTMLAttributes<HTMLButtonElement>;
const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ');

/** Highest-priority action: forest-green tag with stitched inset and gold rivets. */
export function PrimaryGameButton({ icon = 'play', children, className, ...rest }: Btn & { icon?: IconName }) {
  return (
    <button {...rest} className={cx('kit-primary', className)}>
      <span className="kit-primary-face">
        <span className="kit-rivet l" aria-hidden />
        {icon && (
          <span className="kit-primary-icon" aria-hidden>
            <Icon name={icon} size={26} />
          </span>
        )}
        <span className="kit-primary-label">{children}</span>
        <span className="kit-rivet r" aria-hidden />
      </span>
    </button>
  );
}

/** Wooden signboard row: icon plate, label, optional sub-line / badge, chevron. */
export function SecondaryGameButton({
  icon,
  children,
  sub,
  badge,
  tone = 'wood',
  className,
  ...rest
}: Btn & { icon: IconName; sub?: ReactNode; badge?: boolean; tone?: 'wood' | 'paper' }) {
  return (
    <button {...rest} className={cx('kit-secondary', `tone-${tone}`, className)}>
      <span className="kit-secondary-icon" aria-hidden>
        <Icon name={icon} size={24} />
        {badge && <span className="kit-badge-dot">!</span>}
      </span>
      <span className="kit-secondary-text">
        <span className="kit-secondary-label">{children}</span>
        {sub && <span className="kit-secondary-sub">{sub}</span>}
      </span>
      <Icon name="chevron" size={18} className="kit-icon kit-chev" />
    </button>
  );
}

/** Perforated stamp ticket (每日挑戰 / 繼續關卡). */
export function TicketButton({ icon, children, tone = 'blue', className, ...rest }: Btn & { icon?: IconName; tone?: 'blue' | 'gold' | 'cream' }) {
  return (
    <button {...rest} className={cx('kit-ticket', `tone-${tone}`, className)}>
      {icon && (
        <span className="kit-ticket-icon" aria-hidden>
          <Icon name={icon} size={22} />
        </span>
      )}
      <span className="kit-ticket-label">{children}</span>
    </button>
  );
}

/** Square cream icon button with a wooden bevel (back / settings). */
export function PostalIconButton({ icon, label, className, ...rest }: Btn & { icon: IconName; label: string }) {
  return (
    <button {...rest} aria-label={label} title={label} className={cx('kit-iconbtn', className)}>
      <Icon name={icon} size={24} />
    </button>
  );
}

/** Tool bar button: big icon over a short label. `accent` = Postal Red (貓咪代送). */
export function ToolButton({ icon, children, accent, active, className, ...rest }: Btn & { icon: IconName; accent?: boolean; active?: boolean }) {
  return (
    <button {...rest} className={cx('kit-tool', accent && 'accent', active && 'active', className)}>
      <Icon name={icon} size={22} />
      <span className="kit-tool-label">{children}</span>
    </button>
  );
}

/** Small printed label / tag (主線配送, 每日挑戰, 特別訂單…). */
export function PostalLabel({ children, tone = 'forest', className }: { children: ReactNode; tone?: 'forest' | 'red' | 'blue' | 'kraft' | 'gold'; className?: string }) {
  return <span className={cx('kit-label', `tone-${tone}`, className)}>{children}</span>;
}

/** Thin progress rail with a honey-gold or sage fill. */
export function ProgressBar({ value, max, label, tone = 'sage' }: { value: number; max: number; label?: string; tone?: 'sage' | 'gold' }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <span className={`kit-progress tone-${tone}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <span className="kit-progress-fill" style={{ width: `${pct}%` }} />
    </span>
  );
}

/** Round postal cancellation stamp ("配送完成 / DELIVERED"). */
export function PostalStamp({ title, sub, tone = 'red', className, style }: { title: string; sub?: string; tone?: 'red' | 'forest'; className?: string; style?: CSSProperties }) {
  return (
    <span className={cx('kit-stamp', `tone-${tone}`, className)} style={style} aria-hidden>
      <span className="kit-stamp-title">{title}</span>
      {sub && <span className="kit-stamp-sub">{sub}</span>}
    </span>
  );
}

/** Speech panel with a name ribbon, used for the station master's tips. */
export function CharacterDialogue({ name, children, portrait, className, live = true }: { name: string; children: ReactNode; portrait?: ReactNode; className?: string; live?: boolean }) {
  return (
    <div className={cx('kit-dialogue', className)}>
      {portrait && <span className="kit-dialogue-portrait">{portrait}</span>}
      <span className="kit-dialogue-name">{name}</span>
      <p className="kit-dialogue-text" aria-live={live ? 'polite' : undefined}>
        {children}
      </p>
    </div>
  );
}

/** Kraft-paper modal panel with a ribbon title. */
export function GameModal({
  title,
  subtitle,
  tone = 'red',
  children,
  className,
  labelledBy = 'kit-modal-title',
  testId,
}: {
  title: ReactNode;
  subtitle?: string;
  tone?: 'red' | 'forest' | 'cocoa';
  children: ReactNode;
  className?: string;
  labelledBy?: string;
  testId?: string;
}) {
  return (
    <div className="modal-backdrop kit-backdrop" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
      <div className={cx('kit-modal', className)} data-testid={testId}>
        <div className={`kit-ribbon tone-${tone}`}>
          <h2 id={labelledBy}>{title}</h2>
          {subtitle && <span className="kit-ribbon-sub">{subtitle}</span>}
        </div>
        {children}
      </div>
    </div>
  );
}
