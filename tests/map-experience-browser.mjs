import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
const publicAddress='4600 Silver Hill Rd, Washington, DC 20233';
const match={label:'4600 SILVER HILL RD, WASHINGTON, DC, 20233',lat:38.846016,lon:-76.927487};
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO8CZ2QAAAAASUVORK5CYII=','base64');
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const context=await browser.newContext({viewport,serviceWorkers:'block'}),page=await context.newPage();const matches=[],tiles=[];
  await page.addInitScript(()=>{window.__geo={watch:0,clear:0,deny:false};Object.defineProperty(navigator,'geolocation',{value:{watchPosition(ok,fail){window.__geo.watch++;setTimeout(()=>window.__geo.deny?fail({code:1}):ok({coords:{latitude:39.1234567,longitude:-77.1234567,accuracy:37}}),10);return 42},clearWatch(){window.__geo.clear++}}})});
  await page.route('**/*',r=>r.request().resourceType()==='media'||/tiktok\.com/.test(r.request().url())?r.abort():r.continue());
  await page.route('**/api/search?**',r=>{const u=new URL(r.request().url());if(u.searchParams.get('kind')==='maps')return r.fulfill({json:{results:[{title:'Eiffel Tower',lat:48.8584,lon:2.2945,source:'Wikipedia public coordinates',url:'https://en.wikipedia.org/wiki/Eiffel_Tower'}],sources:['Wikipedia']}});return r.fulfill({json:{results:[{title:'Public source for testing',url:'https://example.com/',snippet:'Synthetic web result'}],sources:['Test']}})});
  await page.route('**/api/address-map',r=>{const b=r.request().postDataJSON();matches.push(b);assert.equal(r.request().method(),'POST');assert.equal(b.query,publicAddress);assert.equal(b.publicAddress,true);return r.fulfill({json:{status:'resolved',provider:'us-census',matches:[match],answer:b.ai?'The US Census geocoder returned an **approximate street-range match**.':null}})});
  await page.route('https://www.openstreetmap.org/export/embed.html?**',r=>r.fulfill({contentType:'text/html',body:'<p>Public map area fixture</p>'}));
  await page.route('https://tile.openstreetmap.org/**',r=>{tiles.push(r.request().url());return r.fulfill({contentType:'image/png',body:pixel})});
  await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>Boolean(window.DiamondMapExperience));
  assert.equal(await page.evaluate(()=>window.__geo.watch),0);
  await page.locator('#query').fill(publicAddress);await page.locator('#query').press('Enter');
  await page.getByText('Public source for testing',{exact:true}).waitFor();
  const preview=page.locator('.diamond-map-compact');await preview.waitFor();assert.equal(matches.length,1);assert.equal(matches[0].ai,false);
  assert.match(await preview.locator('iframe').getAttribute('src'),/marker=38\.846016%2C-76\.927487/);await page.locator('.tab[data-kind=web]').click();await page.getByText('Public source for testing',{exact:true}).waitFor();assert.equal(await page.locator('.diamond-map-compact').count(),0);assert.equal(matches.length,1);
  await page.locator('.tab[data-kind="maps"]').click();const panel=page.locator('.diamond-map-panel:not(.diamond-map-compact)');await panel.waitFor();assert.equal(matches.length,2);
  assert.equal(await panel.locator('input[type=search]').inputValue(),publicAddress);const button=panel.locator('[data-diamond-map-full]');await button.click();assert(await panel.evaluate(el=>el.classList.contains('diamond-map-fullscreen')));const box=await panel.boundingBox();assert(box.width>=viewport.width*.94);await button.click();
  await panel.locator('[data-diamond-map-track]').click();const dialog=page.locator('.diamond-map-locate-dialog');await dialog.waitFor();await dialog.getByText(/Location active · reported accuracy/).waitFor();assert.equal(await page.evaluate(()=>window.__geo.watch),1);assert.equal(tiles.length,1);assert.match(tiles[0],/\/11\/\d+\/\d+\.png$/);assert(!tiles[0].includes('39.1234567')&&!tiles[0].includes('-77.1234567'));assert(await dialog.locator('.diamond-map-local-marker').isVisible());assert(!((await page.evaluate(()=>JSON.stringify(Object.entries(sessionStorage))))||'').includes('39.1234567'));await dialog.getByText('Stop and close',{exact:true}).click();assert.equal(await page.evaluate(()=>window.__geo.clear),1);assert.equal(await dialog.count(),0);
  await page.evaluate(()=>window.__geo.deny=true);await panel.locator('[data-diamond-map-track]').click();await dialog.getByText(/Location permission denied/).waitFor();await dialog.getByText('Stop and close',{exact:true}).click();assert.equal(tiles.length,1);
  await page.locator('.tab[data-kind="ai"]').click();await page.locator('.diamond-map-answer strong').waitFor();assert.equal(await page.locator('.diamond-map-answer strong').textContent(),'approximate street-range match');assert(!((await page.locator('.diamond-map-answer').textContent())||'').includes('**'));assert(matches.some(x=>x.ai===true));
  await page.locator('[data-diamond-map-search] input').fill('Eiffel Tower');await page.locator('[data-diamond-map-search] input').press('Enter');await page.getByRole('button',{name:'Eiffel Tower',exact:true}).waitFor();assert.equal(await page.getByText('Geographic source: Wikipedia',{exact:true}).getAttribute('href'),'https://en.wikipedia.org/wiki/Eiffel_Tower');
  await page.goto(base+'/private',{waitUntil:'domcontentloaded'});assert.equal(await page.evaluate(()=>Boolean(window.DiamondMapExperience)),false);assert.equal(await page.locator('[data-diamond-map-track]').count(),0);
  await context.close();
 }
 console.log('Web address preview, Maps search and full screen, deterministic AI response, foreground location and denial, private exclusion verified desktop/mobile.');
}finally{await browser.close()}
