import { useT } from '../../shared/i18n';

/** Inked star row (filled = earned). `animate` pops them in one by one. */
export function StarRow({ n, size = 16, animate = false, label = true }: { n: number; size?: number; animate?: boolean; label?: boolean }) {
  const t = useT();
  return (
    <span className={`stars ${animate ? 'anim' : ''}`} role={label ? 'img' : undefined} aria-label={label ? t('{n} 顆星', { n }) : undefined} aria-hidden={label ? undefined : true}>
      {[1, 2, 3].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" className={i <= n ? 'on' : 'off'} style={animate ? { animationDelay: `${0.25 + i * 0.18}s` } : undefined}>
          <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}
