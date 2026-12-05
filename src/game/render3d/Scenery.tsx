import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGame } from '../state/gameStore';
import { SceneryView } from './scenery';
import { cameraFx } from './cameraFx';
import { viewAspect } from './coords';
import { useLayout } from './layoutStore';
import type { QualityProfile } from './quality';
import type { ChapterTheme } from '../../shared/theme';

/** Shared handle so the board presenter can nudge the scenery (belt boost on delivery). */
export const sceneryHandle: { current: SceneryView | null } = { current: null };

/**
 * Mounts the chapter scenery and feeds it parallax input: device tilt where the browser
 * gives it without a prompt (Android) or after the player enables it (iOS), pointer
 * position on desktop. Off with reduced motion or the setting.
 */
export function Scenery({ theme, profile, reducedMotion, parallax }: { theme: ChapterTheme; profile: QualityProfile; reducedMotion: boolean; parallax: boolean }) {
  const W = useGame((s) => s.game?.width ?? 6);
  const H = useGame((s) => s.game?.height ?? 6);
  const rect = useLayout((s) => s.boardRect);
  const portrait = (rect ? rect.w / Math.max(1, rect.h) : viewAspect()) < 1.05;
  const view = useMemo(
    () =>
      new SceneryView({
        theme,
        width: W,
        height: H,
        aspect: portrait ? 0.6 : 1.6,
        motes: profile.motes,
        beltParcels: profile.beltParcels,
        shelfDetail: profile.shelfDetail,
        shadows: profile.shadowMap > 0,
      }),
    [theme, W, H, portrait, profile],
  );
  useEffect(() => {
    sceneryHandle.current = view;
    return () => {
      if (sceneryHandle.current === view) sceneryHandle.current = null;
      view.dispose();
    };
  }, [view]);
  useEffect(() => view.setReducedMotion(reducedMotion), [view, reducedMotion]);

  useEffect(() => {
    cameraFx.tiltX = cameraFx.tiltY = 0;
    if (!parallax || reducedMotion) return;
    let base: number | null = null;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      if (base === null) base = e.beta;
      cameraFx.tiltX = clamp(e.gamma / 25);
      cameraFx.tiltY = clamp((e.beta - base) / 25);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      cameraFx.tiltX = clamp((e.clientX / window.innerWidth - 0.5) * 2);
      cameraFx.tiltY = clamp((e.clientY / window.innerHeight - 0.5) * 2);
    };
    window.addEventListener('deviceorientation', onTilt);
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('deviceorientation', onTilt);
      window.removeEventListener('pointermove', onMove);
      cameraFx.tiltX = cameraFx.tiltY = 0;
    };
  }, [parallax, reducedMotion]);

  useFrame((_, dt) => view.update(Math.min(dt, 1 / 20), cameraFx.tiltX, cameraFx.tiltY));
  return <primitive object={view.root} />;
}
