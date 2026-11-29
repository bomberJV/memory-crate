const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { devices, webkit } = require('playwright-core');

const directory = 'https://brandonfhuang.com/projects/';
const profiler = new URL('play/memory/first-token/', directory);
const expected = {
  short: { tokens: 64, answer: '30' },
  long: { tokens: 434, answer: '30' },
  bundle: { tokens: 1481, answer: '49' },
};

async function checkRedHomepage(browser) {
  const page = await browser.newPage({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  try {
    await page.goto('https://brandonfhuang.com/?home=red#first-token', { waitUntil: 'commit', timeout: 90000 });
    const stillLink = '.red-stills figure:has([data-still=memory]) a';
    await page.waitForFunction(({ path, selector }) =>
      location.pathname === path || Boolean(document.querySelector(selector)?.getClientRects().length),
      { path: profiler.pathname, selector: stillLink },
      { timeout: 25000 });
    if (new URL(page.url()).pathname !== profiler.pathname) {
      const link = page.locator(stillLink);
      assert.equal(await link.evaluate(a => a.href), profiler.href);
      await link.tap();
    }
    await page.waitForURL(profiler.href);
    await page.locator('#ft-play').waitFor();
    console.log('The anonymous reduced-motion red homepage reaches ' + page.url());
  } finally {
    await page.context().close();
  }
}

async function check(browser) {
  const page = await browser.newPage({ ...devices['iPhone 13'] });
  try {
    const unwanted = [];
    page.context().on('request', request => {
      const url = new URL(request.url());
      if (/(^|\.)huggingface\.co$/.test(url.hostname) || /transformers|\.onnx(?:_data)?$|\.wasm$|device-worker\.js$/.test(url.pathname)) {
        unwanted.push(url.origin + url.pathname);
      }
    });

    const response = await page.goto(directory, { waitUntil: 'domcontentloaded', timeout: 90000 });
    assert.equal(response.status(), 200);
    const link = page.locator('a').filter({ visible: true });
    const index = await link.evaluateAll((links, target) => links.findIndex(link => link.href === target), profiler.href);
    assert.notEqual(index, -1, 'The published project directory needs a direct link to the profiler.');
    await link.nth(index).tap();
    await page.waitForURL(profiler.href);
    await page.locator('#ft-play').waitFor({ timeout: 15000 });
    const source = await page.locator('#first-token').getAttribute('data-record');
    const dataURL = new URL(source, page.url());
    assert.equal(dataURL.origin, profiler.origin);
    const result = await page.request.get(dataURL.href);
    assert.equal(result.status(), 200);
    const record = await result.json();
    for (const [key, { tokens, answer }] of Object.entries(expected)) {
      const run = record.cases[key];
      assert.equal(run.inputIds.length, tokens);
      assert.equal(run.runs[run.shown].steps.map(s => s.piece).join('').trim(), 'The value of num_hidden_layers is ' + answer);
    }

    await page.locator('#ft-speed').selectOption('1');
    await page.locator('#ft-play').tap();
    await page.waitForFunction(() => document.querySelector('[data-case=bundle] .ft-answer')?.textContent.includes('49'), null, { timeout: 25000 });
    for (const [key, { answer }] of Object.entries(expected)) {
      const text = await page.locator('[data-case=' + key + '] .ft-answer').innerText();
      assert.ok(text.includes('The value of num_hidden_layers is ' + answer));
    }
    await page.locator('#ft-bundle').tap();
    await page.locator('#ft-token-rail button').last().tap();
    assert.equal(await page.locator('#ft-inspect-run').inputValue(), 'bundle');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(unwanted, []);
    console.log('Anonymous iPhone WebKit reached ' + page.url() + ', replayed 30 / 30 / 49, and selected the last token.');
  } finally {
    await page.context().close();
  }
}

(async () => {
  const browser = await webkit.launch();
  try {
    const deadline = Date.now() + 12 * 60 * 1000;
    for (;;) {
      try {
        await check(browser);
        await checkRedHomepage(browser);
        return;
      } catch (error) {
        if (Date.now() + 30000 >= deadline) throw error;
        console.log('Waiting for the production release. ' + error.message);
        await delay(30000);
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
