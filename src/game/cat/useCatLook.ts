import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { CatCharacter } from './CatCharacter';
import type { Loadout } from './catalog';

export function useCatLook(cat: CatCharacter, look: Loadout, onError?: () => void) {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    let current = true;
    void cat.applyLook(look, invalidate).catch(error => {
      if (!current) return;
      if (onError) onError();
      else console.error(error);
    });
    return () => { current = false; };
  }, [cat, look, invalidate, onError]);
}
