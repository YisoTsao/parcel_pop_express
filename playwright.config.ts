import { defineConfig, devices } from '@playwright/test';

const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
// Default: software GL (portable CI). PW_ANGLE=metal (macOS) / gl uses the real GPU; the
// software path needs ~8 s per 3D load on an M1 Pro, close to the 5 s expect timeouts.
const angle = process.env.PW_ANGLE || 'swiftshader';
// PW_PORT: use another preview port when 4173 is taken by a different local project.
const port = Number(process.env.PW_PORT) || 4173;
const launchOptions = {
  executablePath,
  args: angle === 'swiftshader' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', `--use-angle=${angle}`],
};

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  // existing assertions are written against the zh-TW UI; English has its own spec (i18n.spec.ts)
  use: { baseURL: `http://localhost:${port}`, trace: 'off', locale: 'zh-TW' },
  webServer: {
    // a separate build with the test hooks (src/shared/testMode.ts); `dist/` stays the clean release build
    command: `bun run build:e2e && bunx vite preview --outDir dist-e2e --port ${port} --strictPort`,
    port,
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop-mouse', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 }, launchOptions } },
    { name: 'mobile-touch', use: { ...devices['Pixel 7'], launchOptions } },
  ],
});
