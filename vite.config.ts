/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { BRAND_NAME, BRAND_NAME_ZH } from './src/shared/brand.ts';

export default defineConfig({
  // Relative asset URLs: portals (CrazyGames) serve the build from a sub-path.
  base: './',
  plugins: [
    react(),
    // index.html (boot screen, <title>) reads the brand from the same constant as the game (§3.2)
    { name: 'brand-html', transformIndexHtml: (html) => html.replaceAll('%BRAND_NAME_ZH%', BRAND_NAME_ZH).replaceAll('%BRAND_NAME%', BRAND_NAME) },
  ],
  server: { host: true },
  build: { chunkSizeWarningLimit: 1600 },
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
  },
});
