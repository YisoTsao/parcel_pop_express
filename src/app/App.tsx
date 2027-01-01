import { lazy, Suspense, useEffect, useState } from 'react';
import { music } from '../shared/music';
import { hasWebGL } from '../game/render3d/webgl';
import { useGame } from '../game/state/gameStore';
import { GameShell } from './GameShell';
import { HomeScreen } from '../game/ui/HomeScreen';
import { LevelSelect } from '../game/ui/LevelSelect';
import { SettingsPanel } from '../game/ui/SettingsPanel';
import { DailyCalendar } from '../game/ui/DailyCalendar';
import { t, useLocale } from '../shared/i18n';
import { useLayout } from '../game/render3d/layoutStore';
import { hideBootLoader } from '../shared/bootLoader';
import { platformLoadingDone } from '../shared/platform';

const CatRoom = lazy(() => import('../game/ui/CatRoom'));
const HomeDiorama = lazy(() => import('../game/render3d/HomeDiorama'));

/**
 * §6.1: a still of the home diorama (blurred, with a spinner) holds its place until the 3D scene draws its
 * first frame, then fades out, so the town never pops in over an empty green field.
 */
function HomePlaceholder() {
  const ready = useLayout((s) => s.homeSceneReady);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!ready) return setGone(false);
    const id = window.setTimeout(() => setGone(true), 600);
    return () => window.clearTimeout(id);
  }, [ready]);
  if (gone) return null;
  return (
    <div className="home-placeholder" data-ready={ready || undefined} aria-hidden>
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet="art/ui/home-placeholder-tall.webp" />
        <img src="art/ui/home-placeholder-wide.webp" alt="" onLoad={hideBootLoader} onError={hideBootLoader} />
      </picture>
    </div>
  );
}

/** 2D mode and devices without WebGL: a sharp, pre-rendered still of the same forest post office (scripts/bake-home-still.mjs). */
function HomeStill() {
  return (
    <div className="home-still" data-testid="home-still" aria-hidden>
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet="art/ui/home-still-tall.webp" />
        <img src="art/ui/home-still-wide.webp" alt="" onLoad={hideBootLoader} onError={hideBootLoader} />
      </picture>
    </div>
  );
}

export function App() {
  const result = useGame(s => s.phase === 'result');
  const screen = useGame((s) => s.screen);
  const quality = useGame(s => s.save.graphicsQuality);
  // re-render the whole DOM tree on a language change (components read t() during render)
  const locale = useLocale();
  useEffect(() => {
    if (screen === 'shop' || screen === 'cat') return; // CatRoom owns its internal tabs.
    if (screen === 'playing' && result) {
      const timer = window.setTimeout(() => music.setScene('menu'), 1100);
      return () => window.clearTimeout(timer);
    }
    music.setScene(screen === 'playing' ? 'play' : 'menu');
  }, [screen, result]);
  const home3d = screen === 'home' && quality !== '2d' && hasWebGL();
  // Boot screen: menus without a scene have nothing left to load once mounted (the playing screen waits
  // for its board in boot.tsx; the home screen for its still).
  useEffect(() => {
    if (screen !== 'playing' && screen !== 'home') hideBootLoader();
  }, [screen]);
  const homeStill = screen === 'home' && !home3d;
  useEffect(() => {
    if (homeStill) platformLoadingDone();
  }, [homeStill]);
  return (
    <div className="app" data-screen={screen} data-locale={locale}>
      <div className="bg" aria-hidden>
        <span className="cloud c1" />
        <span className="cloud c2" />
        <span className="hill" />
      </div>
      {home3d && (
        <>
          <Suspense fallback={null}><HomeDiorama /></Suspense>
          <HomePlaceholder />
        </>
      )}
      {homeStill && <HomeStill />}
      <div className="frame">
        {screen === 'home' && <HomeScreen />}
        {screen === 'select' && <LevelSelect />}
        {screen === 'calendar' && <DailyCalendar />}
        {screen === 'playing' && <GameShell />}
        {(screen === 'cat' || screen === 'shop') && <Suspense fallback={<div className="place-loading">
          <HomeStill />
          <p role="status">{screen === 'shop' ? t('正在打開森林百貨…') : t('正在打開貓咪小屋…')}</p>
        </div>}><CatRoom key={screen} initialMode={screen === 'shop' ? 'shop' : 'life'} /></Suspense>}
      </div>
      <SettingsPanel />
    </div>
  );
}
