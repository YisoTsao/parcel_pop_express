import { Suspense, useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { CHARACTER } from '../cat/catalog';
import { CatCharacter } from '../cat/CatCharacter';
import { useCatLook } from '../cat/useCatLook';
import { useGame, type GameStore } from '../state/gameStore';
import { useLayout } from './layoutStore';
import { viewAspect } from './coords';
import { FLOOR_Y } from './scenery';
import { CAST_SCALE, StationSet, stationAnchors } from './stationSet';
import { CAT_HEIGHT, CharacterController, GIRL_HEIGHT, GIRL_POSE, type GirlState } from './characters';
import { Kit, PAL, parcel } from './kitbash';
import type { ChapterTheme } from '../../shared/theme';

const loadedOf = (s: GameStore) => s.hud?.progress.reduce((n, p) => n + Math.min(p.current, p.target), 0) ?? 0;

/**
 * Event → reaction table (docs/CHARACTER_ANIMATION_SPEC.md §事件對照). Only reads store
 * snapshots; priorities/cooldowns live in CharacterController.
 */
function useCastReactions(girl: CharacterController<GirlState> | null, cat: CatCharacter) {
  useEffect(() => {
    let idleT = 0;
    let lastPointAt = 0;
    const timer = window.setInterval(() => {
      const s = useGame.getState();
      if (s.phase !== 'idle' || s.game?.status !== 'ready') return;
      idleT += 1;
      // nudge a stuck player: the station master points at the board, then thinks
      if (idleT >= 9 && idleT - lastPointAt >= 9) {
        lastPointAt = idleT;
        girl?.request(idleT % 18 === 0 ? 'thinking' : 'pointing');
      } else if (idleT % 13 === 0) girl?.request('readingOrder');
    }, 1000);

    const unsub = useGame.subscribe((s, prev) => {
      if (s.session !== prev.session) {
        idleT = lastPointAt = 0;
        girl?.setBase('idle');
        cat.setBase('idle');
        girl?.request('greeting');
        cat.request('happyJump');
        return;
      }
      if (s.turnSeq !== prev.turnSeq) idleT = 0;
      const loaded = loadedOf(s);
      if (loaded > loadedOf(prev)) cat.request('carryParcel');
      if (s.combo && s.combo !== prev.combo && s.combo.n >= 2) {
        cat.request('happyJump');
        girl?.request('greeting');
      }
      const status = s.game?.status;
      if (s.phase === 'result' && prev.phase !== 'result') {
        if (status === 'won') {
          girl?.setBase('celebrate');
          cat.setBase('celebrate');
        } else {
          girl?.request('worried');
          cat.setBase('sitting');
        }
      }
      const moves = s.hud?.remainingMoves ?? 99;
      if (status === 'ready' && moves <= 2 && moves < (prev.hud?.remainingMoves ?? 99)) girl?.request('worried');
    });
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [girl, cat]);
}

function StationCast({ W, H, aspect, reducedMotion }: { W: number; H: number; aspect: number; reducedMotion: boolean }) {
  const girlGltf = useGLTF('/art/cute-girl.glb', false, false);
  const catGltf = useGLTF(CHARACTER.model, false, false);
  const look = useGame(state => state.save.wardrobe.equipped);
  const anchors = stationAnchors(W, H, aspect);
  const cast = useMemo(() => {
    const root = new THREE.Group();
    root.name = 'StationCast';
    const scale = aspect < 1.05 ? CAST_SCALE.portrait : CAST_SCALE.landscape;
    const kit = new Kit();
    let girl: CharacterController<GirlState> | null = null;
    if (anchors.girl) {
      girl = new CharacterController<GirlState>(girlGltf.scene, { name: 'StationMaster', height: GIRL_HEIGHT * scale, pose: GIRL_POSE });
      girl.facing = anchors.girl.facing;
      girl.lookAt = anchors.girl.lookAt;
      girl.root.position.set(anchors.girl.x, FLOOR_Y, anchors.girl.z);
      root.add(girl.root);
    }
    const cat = new CatCharacter(catGltf, CAT_HEIGHT * scale);
    cat.facing = anchors.cat.facing;
    cat.lookAt = anchors.cat.lookAt;
    cat.root.position.set(anchors.cat.x, FLOOR_Y, anchors.cat.z);
    // the parcel the cat hugs (moves with the body layer)
    const box = parcel(kit, 0.5, PAL.kraft);
    box.position.set(0, -.19, .1);
    box.scale.setScalar(1 / CAT_HEIGHT);
    cat.attachParcel(box);
    root.add(cat.root);
    return { root, girl, cat, kit };
    // anchors are derived from W/H/aspect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [girlGltf.scene, catGltf, W, H, aspect]);

  useCatLook(cast.cat, look);
  useEffect(() => {
    cast.girl?.setReducedMotion(reducedMotion);
    cast.cat.setReducedMotion(reducedMotion);
  }, [cast, reducedMotion]);
  useEffect(
    () => () => {
      cast.girl?.dispose();
      cast.cat.dispose();
      cast.kit.dispose();
    },
    [cast],
  );
  useCastReactions(cast.girl, cast.cat);
  useFrame((_, dt) => {
    const d = Math.min(dt, 1 / 20);
    cast.girl?.update(d);
    cast.cat.update(d);
  });
  return <primitive object={cast.root} />;
}

/**
 * Sorting-station environment + the two GLB characters. Characters load in their own
 * Suspense boundary so the playable board never waits for them.
 */
export function StationLayer(props: { theme: ChapterTheme; shadows: boolean; reducedMotion: boolean }) {
  // Board first: the set and the 2.5 MB of character GLBs start only after the tray has
  // been laid out and drawn (PERFORMANCE_BUDGET §載入順序).
  const rows = useLayout((s) => s.rows);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!rows || ready) return;
    const id = window.setTimeout(() => setReady(true), 120);
    return () => window.clearTimeout(id);
  }, [rows, ready]);
  return ready ? <StationContent {...props} /> : null;
}

function StationContent({ theme, shadows, reducedMotion }: { theme: ChapterTheme; shadows: boolean; reducedMotion: boolean }) {
  const W = useGame((s) => s.game?.width ?? 6);
  const H = useGame((s) => s.game?.height ?? 6);
  const rect = useLayout((s) => s.boardRect);
  const portrait = (rect ? rect.w / Math.max(1, rect.h) : viewAspect()) < 1.05;
  const aspect = portrait ? 0.6 : 1.6;
  const set = useMemo(() => new StationSet(theme, W, H, aspect, shadows), [theme, W, H, aspect, shadows]);
  useEffect(() => () => set.dispose(), [set]);
  return (
    <>
      <primitive object={set.root} />
      <Suspense fallback={null}>
        <StationCast W={W} H={H} aspect={aspect} reducedMotion={reducedMotion} />
      </Suspense>
    </>
  );
}
