import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const output = 'docs/screenshots';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});
const server = await preview({ preview: { host: '127.0.0.1', port: 4186 } });
const base = server.resolvedUrls.local[0];

async function review(name, viewport, hasTouch) {
  const page = await browser.newPage({ viewport, hasTouch });
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
  const screenshot = label => page.screenshot({
    path: `${output}/depot-${name}-${label}.jpg`, quality: 86, timeout: 180000,
  });
  try {
    await page.goto(base + '?e2e=1');
    await page.locator('.home-diorama canvas[data-scene-ready=true]').waitFor({ timeout: 120000 });
    await screenshot('home');
    if (process.argv.includes('--home-only')) return;
    await page.goto(base + 'visual-test?e2e=1');
    await page.waitForFunction(() => window.__ppeGl?.info.render.calls && window.__ppe.rows()?.length === 8, null, { timeout: 120000 });
    await screenshot('board');
    const original = await page.evaluate(() => JSON.stringify(window.__ppe.state().game));

    const cdp = await page.context().newCDPSession(page);
    const frames = [];
    cdp.on('Page.screencastFrame', ({sessionId,data}) => {
      void cdp.send('Page.screencastFrameAck',{sessionId}).catch(() => {});
      if (!hasTouch && frames.length < 260) frames.push(data);
    });
    if (!hasTouch) await cdp.send('Page.startScreencast',{format:'jpeg',quality:78,maxWidth:1000,maxHeight:640,everyNthFrame:2});

    await page.evaluate(() => {
      const boxes = new Map();
      window.__ppeLap = boxes;
      function sample() {
        window.__ppeScene.traverse(node => {
          if (node.name !== 'BeltParcel' || !node.visible) return;
          const {x,z} = node.position;
          const bounds = boxes.get(node.id) ?? {xmin:x,xmax:x,zmin:z,zmax:z};
          bounds.xmin = Math.min(bounds.xmin,x);
          bounds.xmax = Math.max(bounds.xmax,x);
          bounds.zmin = Math.min(bounds.zmin,z);
          bounds.zmax = Math.max(bounds.zmax,z);
          boxes.set(node.id,bounds);
        });
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    await page.getByRole('button',{name:'貓咪代送'}).click();
    await page.waitForFunction(() => window.__ppe.state().phase === 'idle' && window.__ppe.state().turnSeq === 1, null, { timeout: 120000 });
    assert.equal(await page.getByTestId('moves').textContent(), '21');
    if (!hasTouch) {
      await page.waitForFunction(() => {
        const lap = [...window.__ppeLap.values()].some(b => b.xmin < -4.9 && b.xmax > 4.9 && b.zmin < -4.9 && b.zmax > 4.9);
        let loaded = false;
        window.__ppeScene.traverse(node => { if (node.name === 'LoadedParcel' && node.visible) loaded = true; });
        return lap && loaded;
      }, null, { timeout: 120000 });
      await cdp.send('Page.stopScreencast');
      for (const [index,frame] of frames.entries()) {
        await writeFile(`/tmp/ppe-lap-${String(index).padStart(3,'0')}.jpg`,Buffer.from(frame,'base64'));
      }
      console.log('Full lap and truck arrival verified across', frames.length, 'frames');
    }
    await page.getByRole('button',{name:/復原/}).click();
    assert.equal(await page.evaluate(() => JSON.stringify(window.__ppe.state().game)), original);
    assert.deepEqual(errors,[]);
    console.log(name, 'ready, dispatch and undo passed', await page.evaluate(() => window.__ppeGl.info.render.calls));
  } finally {
    await page.close();
  }
}

try {
  if (process.argv.includes('--home-only')) {
    await review('desktop',{width:1400,height:850},false);
    await review('mobile',{width:390,height:844},true);
  } else if (process.argv.includes('--mobile')) await review('mobile',{width:390,height:844},true);
  else await review('desktop',{width:1400,height:850},false);
} finally {
  await browser.close();
  await server.close();
}
