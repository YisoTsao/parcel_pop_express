import { lazy, Suspense, useEffect } from 'react';
import { music } from '../shared/music';
import { hasWebGL } from '../game/render3d/webgl';
import { useGame } from '../game/state/gameStore';
import { GameShell } from './GameShell';
import { HomeScreen } from '../game/ui/HomeScreen';
import { LevelSelect } from '../game/ui/LevelSelect';
import { SettingsPanel } from '../game/ui/SettingsPanel';
import { DailyCalendar } from '../game/ui/DailyCalendar';
import { t, useLocale } from '../shared/i18n';

const CatRoom = lazy(() => import('../game/ui/CatRoom'));
const HomeDiorama = lazy(() => import('../game/render3d/HomeDiorama'));

export function App() {
  const screen = useGame((s) => s.screen);
  const quality = useGame(s => s.save.graphicsQuality);
  // re-render the whole DOM tree on a language change (components read t() during render)
  const locale = useLocale();
  useEffect(() => music.setScene(screen === 'playing' ? 'play' : 'menu'), [screen]);
  return (
    <div className="app" data-screen={screen} data-locale={locale}>
      <div className="bg" aria-hidden>
        <span className="cloud c1" />
        <span className="cloud c2" />
        <span className="hill" />
      </div>
      {screen === 'home' && quality !== '2d' && hasWebGL() && (
        <Suspense fallback={null}><HomeDiorama /></Suspense>
      )}
      <div className="frame">
        {screen === 'home' && <HomeScreen />}
        {screen === 'select' && <LevelSelect />}
        {screen === 'calendar' && <DailyCalendar />}
        {screen === 'playing' && <GameShell />}
        {(screen === 'cat' || screen === 'shop') && <Suspense fallback={<p role="status">{t('正在打開貓咪小屋…')}</p>}><CatRoom key={screen} initialMode={screen === 'shop' ? 'shop' : 'life'} /></Suspense>}
      </div>
      <SettingsPanel />
    </div>
  );
}
