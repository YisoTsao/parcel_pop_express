import { initPlatform, installEmbedGuards } from './shared/platform';
import './styles/tokens.css';
import './styles/game.css';
import './styles/kit.css';
import './styles/screens.css';

installEmbedGuards();
// Saves are read when the store module loads, so the portal SDK (if any) must be ready first.
void initPlatform().finally(() => import('./boot'));
