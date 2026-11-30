const assert = require('node:assert/strict');
const fs = require('node:fs');
const { devices, webkit } = require('playwright-core');

async function verify() {
  const html = fs.readFileSync(process.argv[2], 'utf8');
  const browser = await webkit.launch();
  try {
    for (const javaScriptEnabled of [false, true]) {
      const page = await browser.newPage({ ...devices['iPhone 13'], javaScriptEnabled });
      await page.route('https://preview.test/profiler/', route => route.fulfill({ contentType:'text/html', body:html }));
      await page.goto('https://preview.test/profiler/');
      assert.equal(await page.locator('main > section').first().getAttribute('id'), 'first-token');
      assert.ok((await page.locator('#ft-title').boundingBox()).y < page.viewportSize().height);
      if (javaScriptEnabled) {
        const replay = page.locator('#ft-play');
        const state = page.locator('#ft-state');
        assert.equal(await state.innerText(),'Recording paused');
        const controls = await replay.boundingBox();
        const lanes = await page.locator('#ft-lanes').boundingBox();
        assert.ok(controls.y + controls.height <= lanes.y && controls.y < page.viewportSize().height);
        await replay.tap();
        assert.equal(await state.innerText(),'Recording playing');
        await replay.tap();
        assert.equal(await state.innerText(),'Recording paused');
        await page.locator('#ft-time').fill('250');
        assert.equal(await state.innerText(),'Recording paused');
        assert.equal(await replay.innerText(),'Resume replay');
        await page.locator('#ft-bundle').tap();
        await page.locator('#ft-token-rail button').last().tap();
        assert.equal(await state.innerText(),'Recording complete');
        assert.equal(await replay.innerText(),'Replay all runs');
        assert.match(await page.locator('[data-case=bundle] .ft-answer').innerText(), /49/);
      } else {
        assert.match(await page.locator('.ft-record-summary').innerText(), /5,416 ms/);
        const publicLink = page.getByRole('link',{name:/Open the interactive token profiler/});
        assert.ok(await publicLink.isVisible());
        assert.equal(await publicLink.getAttribute('href'),'https://brandonfhuang.com/projects/play/memory/first-token/');
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
