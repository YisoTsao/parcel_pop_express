import { initPlatform, installEmbedGuards } from './shared/platform';
import { bootProgress, hideBootLoader } from './shared/bootLoader';
import './styles/tokens.css';
import './styles/game.css';
import './styles/kit.css';
import './styles/screens.css';

installEmbedGuards();
bootProgress(0.35);
// Saves are read when the store module loads, so the portal SDK (if any) must be ready first.
void initPlatform()
  .finally(() => bootProgress(0.45))
  .then(() => import('./boot'))
  // never leave the boot screen up if the game itself failed to load
  .catch((e: unknown) => {
    console.error(e);
    hideBootLoader();
  });
