import * as THREE from 'three';
import { bootProgress } from '../../shared/bootLoader';

/** Feed glTF / texture downloads into the boot screen's bar (55 % → 95 %); the first screen then hides it. */
THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
  if (total > 0) bootProgress(0.55 + 0.4 * (loaded / total));
};
