const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage();
    const assets = [], blocked = [];
    page.on('console', msg => { if (msg.type() === 'error') console.log('browser error',msg.text().split('?')[0].slice(0,400)); });
    page.on('requestfailed', req => console.log('request failed',new URL(req.url()).hostname,req.failure()?.errorText));
    page.on('request', req => { if (/jsdelivr|huggingface|xethub/.test(new URL(req.url()).hostname)) assets.push(new URL(req.url()).hostname); });
    const url = 'https://brandonfhuang.com/projects/play/memory/first-token/';
    const response = await page.goto(url);
    assert.equal(response.status(),200);
    console.log('Public CSP:',await response.headerValue('content-security-policy'));
    await page.locator('#ft-play').waitFor();
    assert.deepEqual(assets,[]);
    await page.locator('#run').click();
    await page.waitForFunction(()=>/Measured on this device|could not finish/.test(document.querySelector('#status').textContent),null,{timeout:230000});
    const status = await page.locator('#status').innerText();
    console.log('Public result:',status, 'Requested model origins:',[...new Set(assets)]);
    assert.match(status,/Measured on this device/);
    const downloading = page.waitForEvent('download');
    await page.locator('#live-raw').click();
    const download = await downloading;
    const report = JSON.parse(await require('node:fs/promises').readFile(await download.path(),'utf8'));
    const record = await page.evaluate(()=>fetch('recorded-run.json').then(r=>r.json()));
    assert.deepEqual(report.inputIds,record.cases.short.inputIds);
    assert.deepEqual(report.runs.map(r=>r.phase),['first','warm','warm','warm']);
    for(const r of report.runs){
      assert.ok(r.outputIds.length && r.timestampsMs[0]>0);
      assert.equal(r.outputIds.length,r.timestampsMs.length);
      assert.ok(r.timestampsMs.every((v,i)=>!i||v>=r.timestampsMs[i-1]));
      console.log(r.phase,JSON.stringify(r.text),JSON.stringify(r.outputIds),Math.round(r.timestampsMs[0])+' ms');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e.message);process.exitCode=1;});