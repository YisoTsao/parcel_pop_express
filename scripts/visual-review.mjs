import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const server = await preview({preview:{host:'127.0.0.1',port:4186}});
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});

async function review(name, width, height) {
  const mobile = name === 'mobile';
  const page = await browser.newPage({viewport:{width,height},hasTouch:mobile});
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const shot = label => page.screenshot({
    path:`docs/screenshots/forest-${name}-${label}.jpg`, quality:87, timeout:180000
  });
  const ready = () => page.waitForFunction(() =>
    window.__ppeGl?.info.render.calls > 0 && window.__ppe.rows()?.length, null, {timeout:120000});
  const idle = () => page.waitForFunction(() => window.__ppe.state().phase === 'idle',null,{timeout:120000});
  const snapshot = () => page.evaluate(()=>JSON.stringify(window.__ppe.state().game));

  await page.goto(base+'visual-test?e2e');
  await ready();
  await shot('studio');
  console.log(name,'studio captured');
  const original = await snapshot();
  await page.getByRole('button',{name:/^提示/}).click();
  assert.equal(await snapshot(),original);
  await page.getByRole('button',{name:'貓咪代送'}).click();
  await idle();
  assert.equal(await page.getByTestId('moves').textContent(),'21');
  await page.getByRole('button',{name:/復原/}).click();
  assert.equal(await snapshot(),original);

  await page.goto(base+'?e2e');
  await shot('home');
  await page.getByTestId('continue').click();
  await ready();
  await shot('campaign');
  const {x,y} = await page.evaluate(()=>({x:window.__ppe.cols()[2].x,y:window.__ppe.rows()[2].y}));
  if (mobile) {
    const session = await page.context().newCDPSession(page);
    for (const [type, dx] of [['touchStart',0],['touchMove',16],['touchMove',52],['touchEnd',52]]) {
      await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y}]});
    }
  } else {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+52,y,{steps:4});
    await page.mouse.up();
  }
  await idle();
  assert.equal(await page.getByTestId('moves').textContent(),'7');
  assert.deepEqual(errors,[]);
  console.log(name,await page.evaluate(()=>({
    calls:window.__ppeGl.info.render.calls,triangles:window.__ppeGl.info.render.triangles,
    renderer:window.__ppeGl.getContext().getParameter(window.__ppeGl.getContext().RENDERER),
    steps:window.__ppe.state().game.remainingMoves
  })));
  await page.close();
}

async function reviewStations() {
  const page = await browser.newPage({viewport:{width:1280,height:820}});
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(base+'visual-test?e2e');
  const capture = label => page.screenshot({path:`docs/screenshots/forest-${label}.jpg`,quality:88,timeout:180000});
  const waitBoard = () => page.waitForFunction(()=>window.__ppeGl?.info.render.calls && window.__ppe.rows()?.length,null,{timeout:120000});
  await waitBoard();
  await capture('final-station');
  for (const [level,label] of [[51,'harbor'],[76,'cold-store'],[1,'dispatch']]) {
    await page.evaluate(id=>window.__ppe.state().startLevel(id),level);
    await waitBoard();
    await page.waitForTimeout(500);
    if (level !== 1) { await capture(label); continue; }

    const session = await page.context().newCDPSession(page);
    const frames = [];
    session.on('Page.screencastFrame', frame => {
      void session.send('Page.screencastFrameAck',{sessionId:frame.sessionId}).catch(()=>{});
      if (frames.length < 180) frames.push(frame.data);
    });
    await session.send('Page.startScreencast',{format:'jpeg',quality:82,maxWidth:1060,maxHeight:700,everyNthFrame:2});
    const witness = await page.evaluate(()=>window.__ppe.state().level.witnessMoves);
    for (const move of witness) {
      assert.equal(await page.evaluate(m=>window.__ppe.state().submitMove(m),move),true);
      await page.waitForFunction(()=>window.__ppe.state().phase !== 'resolving',null,{timeout:120000});
    }
    await session.send('Page.stopScreencast');
    assert.ok(frames.length);
    // Sequential frames of the actual turn are available for inspecting the handoff.
    for(const [index,data] of frames.entries()) await writeFile(`/tmp/parcel-review-frame-${String(index).padStart(3,'0')}.jpg`,Buffer.from(data,'base64'));
    await page.getByTestId('result-won').waitFor();
    await capture('order-complete');
    console.log('Winning witness replayed; captured frames',frames.length);
  }
  assert.deepEqual(errors,[]);
  await page.close();
}

try {
  if (process.argv.includes('--stations')) await reviewStations();
  else {
    await review('desktop',1440,900);
    await review('mobile',390,844);
  }
} finally {
  await browser.close();
  await server.close();
}
