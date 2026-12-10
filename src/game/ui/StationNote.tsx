import type { CSSProperties } from 'react';
import { useGame } from '../state/gameStore';
import { useLayout } from '../render3d/layoutStore';
import { levelHint, useT } from '../../shared/i18n';

const COMBO_LINES = ['', '', '連鎖出貨，做得好！', '好順手，繼續保持！', '物流之神就是你！'];

/**
 * 站長指示 (ART_002 left wall note): the station master's pinned tip. Shows the level hint,
 * then reacts to chains, low moves and the result. DOM only; reads store state.
 * Wide screens pin it on the wall left of the tray; phones show it as a strip under the HUD.
 */
export function StationNote() {
  const combo = useGame((s) => s.combo);
  const hud = useGame((s) => s.hud);
  const status = useGame((s) => s.game?.status);
  const phase = useGame((s) => s.phase);
  const cols = useGame((s) => s.game?.allowColumnMoves ?? false);
  const hint = useGame((s) => s.level?.hint);
  const rows = useLayout((s) => s.rows);
  const t = useT();

  const settled = phase !== 'resolving';
  const moves = hud?.remainingMoves ?? 99;
  let mood = 'tip';
  let line = hint ? levelHint(hint) : t(cols ? '左右滑動整排、上下滑動整欄，湊出 3 個同色貨箱！' : '左右滑動整排貨箱，湊出 3 個同色就能出貨！');
  if (settled && status === 'won') [mood, line] = ['won', t('全部準時送達，辛苦了！')];
  else if (settled && status === 'lost') [mood, line] = ['lost', t('別灰心，再試一次一定可以！')];
  else if (combo && phase === 'resolving' && combo.n >= 2) [mood, line] = ['cheer', t(COMBO_LINES[Math.min(combo.n, 4)]!)];
  else if (moves <= 2) [mood, line] = ['worried', t('只剩 {n} 步，仔細看看喔！', { n: moves })];

  const top = rows?.[0];
  const style = top ? ({ '--tray-left': `${top.left}px`, '--tray-top': `${top.y - top.height / 2}px`, '--cell': `${top.height}px` } as CSSProperties) : undefined;

  return (
    <aside className={`station-note mood-${mood}`} style={style} aria-label={t('站長指示')} data-testid="level-hint">
      <span className="station-note-pin" aria-hidden />
      <span className="station-note-title">{t('站長指示')}</span>
      <p className="station-note-text" aria-live="polite">
        {line}
      </p>
      <span className="station-note-paw" aria-hidden />
    </aside>
  );
}
