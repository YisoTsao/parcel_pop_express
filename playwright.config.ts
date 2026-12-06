import { defineConfig, devices } from '@playwright/test';

const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
// Default: software GL (portable CI). PW_ANGLE=metal (macOS) / gl uses the real GPU; the
// software path needs ~8 s per 3D load on an M1 Pro, close to the 5 s expect timeouts.
const angle = process.env.PW_ANGLE || 'swiftshader';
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
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: {
    command: 'bun run build && bunx vite preview --port 4173 --strictPort',
    port: 4173,
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop-mouse', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 }, launchOptions } },
    { name: 'mobile-touch', use: { ...devices['Pixel 7'], launchOptions } },
  ],
});
