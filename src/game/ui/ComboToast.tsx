import { useGame } from '../state/gameStore';
import { useLayout } from '../render3d/layoutStore';

const WORDS = ['', '', '好連鎖', '超順手', '物流之神'];

/** Combo banner over the board; grows with the chain (x2 / x3 / x4+). */
export function ComboToast() {
  const combo = useGame((s) => s.combo);
  const phase = useGame((s) => s.phase);
  const rect = useLayout((s) => s.boardRect);
  if (!combo || phase !== 'resolving') return null;
  const tier = Math.min(combo.n, 4);
  const style = rect ? { left: rect.x + rect.w / 2, top: rect.y + Math.max(8, rect.h * 0.06) } : undefined;
  return (
    <div key={combo.key} className={`combo-toast c${tier}`} style={style} aria-live="polite">
      <span className="combo-n">連鎖 ×{combo.n}!</span>
      {tier >= 2 && <span className="combo-word">{WORDS[tier]}</span>}
    </div>
  );
}
