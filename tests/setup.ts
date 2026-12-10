import { vi } from 'vitest';

// The store picks the first-run language from the browser; unit tests assert the zh-TW copy.
vi.stubGlobal('navigator', { ...globalThis.navigator, language: 'zh-TW', languages: ['zh-TW'] });
