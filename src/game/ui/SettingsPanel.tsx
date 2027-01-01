import { useGame } from '../state/gameStore';
import { playSfx, previewSound } from '../../shared/audio';
import { HAS_MUSIC } from '../../shared/music';
import type { Quality } from '../../shared/storage';
import { LOCALES, useT } from '../../shared/i18n';
import { useState } from 'react';
import { GuideModal } from './Coach';

const Q: { id: Quality; label: string; title: string }[] = [
  { id: '2d', label: '2D', title: '2D 省電版（不使用 WebGL）' },
  { id: 'low', label: '低', title: '低：無陰影、少量粒子' },
  { id: 'medium', label: '中', title: '中：手機預設，DPR ≤ 1.5' },
  { id: 'high', label: '高', title: '高：柔和即時陰影、細緻圓角模型' },
];

/** iOS asks for motion-sensor permission; it must come from this tap. */
async function askTiltPermission(): Promise<void> {
  const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  try {
    if (DOE?.requestPermission) await DOE.requestPermission();
  } catch {
    /* denied: pointer/no parallax */
  }
}

export function SettingsPanel() {
  const open = useGame((s) => s.showSettings);
  const save = useGame((s) => s.save);
  const { setSettings, toggleSettings } = useGame.getState();
  const playing = useGame((s) => s.screen === 'playing');
  const [guide, setGuide] = useState(false);
  const t = useT();
  if (!open) return null;
  if (guide) return <GuideModal close={() => setGuide(false)} />;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={() => toggleSettings(false)}>
      <div className="modal settings" onClick={(e) => e.stopPropagation()}>
        {/* §6.4: opening settings during a level pauses it — say so */}
        <h2 id="settings-title">{playing ? t('遊戲暫停') : t('設定')}</h2>
        {playing && <p className="settings-paused" data-testid="paused">{t('關卡已暫停，按「繼續」回到遊戲。')}</p>}
        <div className="row-setting">
          <span>{t('遊戲說明')}</span>
          <button className="btn secondary small" data-testid="open-guide" onClick={() => setGuide(true)}>{t('查看')}</button>
        </div>
        <div className="row-setting">
          <span>{t('語言')}</span>
          <div className="seg" role="radiogroup" aria-label={t('語言')} data-testid="language">
            {LOCALES.map((l) => (
              <button key={l.id} role="radio" lang={l.id} aria-checked={save.locale === l.id} className={save.locale === l.id ? 'on' : ''} onClick={() => setSettings({ locale: l.id })}>
                {l.label}
              </button>
            ))}
          </div>
        </div>
        {HAS_MUSIC && <div className="row-setting">
          <label htmlFor="music-volume">{t('背景音樂')}</label>
          <span className="volume-value">{Math.round(save.musicVolume * 100)}%</span>
          <input id="music-volume" type="range" min={0} max={100} value={Math.round(save.musicVolume * 100)}
            disabled={!save.musicEnabled} onChange={e => setSettings({ musicVolume: e.target.valueAsNumber / 100 })} />
          <input type="checkbox" data-testid="music" aria-label={t('開啟背景音樂')} checked={save.musicEnabled}
            onChange={e => setSettings({ musicEnabled: e.target.checked })} />
        </div>}
        <div className="row-setting">
          <label htmlFor="sound-volume">{t('音效')}</label>
          <span className="volume-value">{Math.round(save.soundVolume * 100)}%</span>
          <input id="sound-volume" type="range" min={0} max={100} value={Math.round(save.soundVolume * 100)}
            disabled={!save.soundEnabled} onChange={e => { setSettings({ soundVolume: e.target.valueAsNumber / 100 }); previewSound(); }} />
          <input type="checkbox" aria-label={t('開啟音效')} checked={save.soundEnabled}
            onChange={e => setSettings({ soundEnabled: e.target.checked })} />
        </div>
        <label className="row-setting">
          <span>{t('手機震動')}</span>
          <input type="checkbox" data-testid="haptics" checked={save.haptics} onChange={(e) => setSettings({ haptics: e.target.checked })} />
        </label>
        <label className="row-setting">
          <span>{t('背景視差（傾斜手機）')}</span>
          <input
            type="checkbox"
            checked={save.parallax}
            onChange={(e) => {
              if (e.target.checked) void askTiltPermission();
              setSettings({ parallax: e.target.checked });
            }}
          />
        </label>
        <label className="row-setting">
          <span>{t('減少動態效果')}</span>
          <input type="checkbox" checked={save.reducedMotion} onChange={(e) => setSettings({ reducedMotion: e.target.checked })} />
        </label>
        <div className="row-setting">
          <span>{t('畫質')}</span>
          <div className="seg" role="radiogroup" aria-label={t('畫質')}>
            {Q.map((q) => (
              <button
                key={q.id}
                role="radio"
                title={t(q.title)}
                aria-checked={save.graphicsQuality === q.id}
                className={save.graphicsQuality === q.id ? 'on' : ''}
                onClick={() => setSettings({ graphicsQuality: q.id })}
              >
                {t(q.label)}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="btn" disabled={!save.soundEnabled || !save.soundVolume}
          onClick={() => playSfx('motif')}>{t('試聽')} ♪</button>
        {HAS_MUSIC && <details className="version credits">
          <summary>{t('背景音樂來源')}</summary>
          {t('背景音樂：')}<span className="credits-url">Forest Postcard · Cottage Letters · Morning Route</span>
        </details>}
        <div className="modal-actions">
          <button className="btn primary" onClick={() => toggleSettings(false)} autoFocus>
            {playing ? t('繼續') : t('完成')}
          </button>
        </div>
      </div>
    </div>
  );
}
