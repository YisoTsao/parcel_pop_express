import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { CatCharacter } from './CatCharacter';
import type { Loadout } from './catalog';
import { testFlag } from '../../shared/testMode';

export function useCatLook(cat: CatCharacter, look: Loadout, onError?: () => void) {
  const canvas = useThree(state => state.gl.domElement);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    let current = true;
    const testLook = testFlag();
    if (testLook) delete canvas.dataset.catLook;
    void cat.applyLook(look, invalidate).then(() => {
      if (current && testLook) canvas.dataset.catLook = JSON.stringify(look);
    }).catch(error => {
      if (!current) return;
      if (onError) onError();
      else console.error(error);
    });
    return () => { current = false; };
  }, [cat, look, canvas, invalidate, onError]);
}
