// Perf probe (v2.3): `bun run build && bunx vite preview --port 4173` then `node scripts/perf-probe.mjs`.
// Emulated devices on whatever GPU the browser has; in the cloud container that is SwiftShader (software).
import { chromium, devices } from 'playwright';
const B = 'http://localhost:4173/?e2e=1';
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function run(label, kind, quality, cpu, level) {
  const ctx = await browser.newContext(kind === 'mobile' ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto(B);
  await page.evaluate((q) => localStorage.setItem('parcel-pop-express.save', JSON.stringify({ schemaVersion: 1, completedLevelIds: [], lastLevelId: 1, soundEnabled: false, reducedMotion: false, graphicsQuality: q, dailyDone: [] })), quality);
  await page.goto(B);
  const t0 = Date.now();
  await page.evaluate((id) => window.__ppe.state().startLevel(id), level);
  await page.waitForFunction(() => !!window.__ppeGl, null, { timeout: 60000 });
  const loadMs = Date.now() - t0;
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.waitForTimeout(2500);
  const measure = () => page.evaluate(() => new Promise((res) => {
    let n = 0; const ts = []; let last = performance.now(); const start = last;
    const f = (t) => { n++; ts.push(t - last); last = t; if (t - start < 4000) requestAnimationFrame(f); else { ts.sort((a,b)=>a-b); const gl = window.__ppeGl; res({ fps: +(n / ((t - start) / 1000)).toFixed(1), p95ms: +ts[Math.floor(ts.length*0.95)].toFixed(0), calls: gl?.info.render.calls, tris: gl?.info.render.triangles, dpr: gl?.getPixelRatio() }); } };
    requestAnimationFrame(f);
  }));
  const idle = await measure();
  // during a turn
  const w = await page.evaluate((id) => window.__ppe.levels().find((l) => l.id === id).witnessMoves, level);
  await page.evaluate((m) => window.__ppe.state().submitMove(m), w[0]);
  const turn = await measure();
  console.log(JSON.stringify({ label, cpu, loadMs, idle, turn }));
  await ctx.close();
}
await run('Pixel7 medium 6x6', 'mobile', 'medium', 4, 12);
await run('Pixel7 low 6x6', 'mobile', 'low', 4, 12);
await run('Pixel7 high 6x6', 'mobile', 'high', 4, 12);
await run('Pixel7 medium 8x8', 'mobile', 'medium', 4, 151);
await run('Desktop high 6x6', 'desktop', 'high', 1, 12);




await browser.close();
