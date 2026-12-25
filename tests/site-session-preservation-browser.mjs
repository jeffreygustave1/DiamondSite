import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

// Isolated, deterministic synthetic logins. No real accounts or external network requests.
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const site='https://diamondsite.pages.dev';
const foreign='https://session-fixture.example';
const lounge='https://diamond-lounge.pages.dev';
const browser=await chromium.launch({headless:true});
const hits=new Map();
const fixture=(url,cooperates=false)=>{
 const login=url.pathname.endsWith('/login');
 const base=url.pathname.replace(/\/(login|dashboard)$/,'');
 const listener=cooperates?`<script>window.addEventListener('message',event=>{if(event.origin===${JSON.stringify(site)}&&event.source===window.parent&&event.data?.type==='diamondsite:refresh-current-document'&&Object.keys(event.data).length===1)location.reload()})</script>`:'';
 return `<!doctype html><meta charset=utf-8><h1>${login?'Synthetic login':'Synthetic dashboard'}</h1>${login?`<a id="next" href="${base}/dashboard">Sign in fixture</a><script>document.getElementById('next').onclick=()=>sessionStorage.setItem('fixture-signin','present')</script>`:`<p id="session"></p><script>document.querySelector('#session').textContent=sessionStorage.getItem('fixture-signin')==='present'?'Signed in fixture':'Not signed in fixture'</script>`}${listener}`;
};
try{
 const context=await browser.newContext({viewport:{width:1366,height:850},serviceWorkers:'block'});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());const key=url.origin+url.pathname;
  if((url.origin===foreign||url.origin===site||url.origin===lounge)&&/\/fixture\/(login|dashboard)$/.test(url.pathname)){
   hits.set(key,(hits.get(key)||0)+1);return route.fulfill({contentType:'text/html',body:fixture(url,url.origin===lounge)});
  }
  if(url.origin!==site||route.request().resourceType()==='media')return route.abort();
  if(url.pathname.startsWith('/api/'))return route.fulfill({json:{results:[],items:[],sources:[]}});
  const relative=url.pathname==='/'?'index.html':url.pathname==='/private'?'private.html':url.pathname.slice(1);
  const candidate=path.resolve(root,relative);if(!candidate.startsWith(root+path.sep))return route.abort();
  try{const data=await fs.readFile(candidate);return route.fulfill({path:candidate,body:data})}catch{return route.fulfill({status:404,body:''})}
 });
 await page.goto(site,{waitUntil:'domcontentloaded'});
 const active=()=>page.locator('#browserTabs [data-browser-tab][aria-selected=true]').getAttribute('data-browser-tab');
 const select=id=>page.locator(`#browserTabs [data-browser-tab="${id}"]`);
 const frame=uri=>page.frames().find(f=>f.url()===uri);
 const navigate=async origin=>{await page.locator('#browserAddress').fill(origin+'/fixture/login');await page.locator('#browserAddress').press('Enter');await page.frameLocator('.browser-frame:not([hidden])').getByText('Sign in fixture').click();const dash=origin+'/fixture/dashboard';await page.frameLocator('.browser-frame:not([hidden])').getByText('Signed in fixture',{exact:true}).waitFor();assert(frame(dash));return dash;};
 const assertCurrent=async dash=>{const f=frame(dash);assert(f,`Lost actual current document ${dash}`);assert.equal(await f.locator('#session').innerText(),'Signed in fixture');};
 const original=await active();const cross=await navigate(foreign);
 const initialTime=await frame(cross).evaluate(()=>performance.timeOrigin);
 // Toolbar and Ctrl+R leave an uncooperative cross-origin document alone.
 for(const trigger of [()=>page.locator('#browserReload').click(),()=>page.locator('#browserAddress').press('Control+r')]){
  await trigger();await page.locator('[data-session-refresh="dismiss"]').waitFor();await assertCurrent(cross);assert.equal(await frame(cross).evaluate(()=>performance.timeOrigin),initialTime);assert.equal(hits.get(cross),1);assert.equal(hits.get(foreign+'/fixture/login'),1);
  assert.equal(await page.locator('[data-session-refresh="open"]').getAttribute('href'),foreign+'/fixture/login');await page.locator('[data-session-refresh="dismiss"]').click();
 }
 // A background website cannot be reset by another tab's context menu.
 await page.locator('#browserNewTab').click();const other=await active();assert.notEqual(other,original);
 await select(original).click({button:'right'});await page.locator('#browserSingleTabRefresh').click();assert.equal(await active(),other);await assertCurrent(cross);assert.equal(hits.get(cross),1);
 await select(original).click();await assertCurrent(cross);
 // Updating the application warns before replacing open embedded documents; cancellation retains them.
 const shellTime=await page.evaluate(()=>performance.timeOrigin);let confirmation=false;page.once('dialog',async d=>{confirmation=true;assert.match(d.message(),/may need to sign in again/);await d.dismiss()});
 await page.locator('#memberAvatar').click();await page.locator('#browserAppRefresh').click();assert(confirmation);assert.equal(await page.evaluate(()=>performance.timeOrigin),shellTime);await assertCurrent(cross);await page.locator('#memberAvatar').click();
 // On narrow screens the safe-choice controls remain operational.
 await page.setViewportSize({width:390,height:844});await page.locator('#browserReload').click();const actions=page.locator('.session-refresh-actions');await actions.waitFor();assert(await actions.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.getBoundingClientRect().left>=0));await page.locator('[data-session-refresh="restart"]').click();await page.frameLocator('.browser-frame:not([hidden])').getByText('Sign in fixture').waitFor();assert.equal(hits.get(foreign+'/fixture/login'),2);
 // Same-origin web documents can truly reload their actual signed-in route.
 await page.setViewportSize({width:1366,height:850});const same=await navigate(site);const sameBefore=hits.get(same);const sameNavigation=page.waitForEvent('framenavigated',{predicate:f=>f.url()===same});await page.locator('#browserReload').click();await sameNavigation;await frame(same).waitForLoadState('load');await assertCurrent(same);assert.equal(hits.get(same),sameBefore+1);assert.equal(hits.get(site+'/fixture/login'),1);
 // Existing exact-origin cooperative listener still works without copying storage.
 const cooperative=await navigate(lounge);const count=hits.get(cooperative);const nav=page.waitForEvent('framenavigated',{predicate:f=>f.url()===cooperative});await page.locator('#browserReload').click();await nav;await frame(cooperative).waitForLoadState('load');await assertCurrent(cooperative);assert.equal(hits.get(cooperative),count+1);assert.equal(hits.get(lounge+'/fixture/login'),1);
 console.log('PASS actual browser session fixture: current cross-origin page preserved; explicit restart only; background isolation, mobile controls, app-update cancel; same-origin and exact-origin cooperative true reload preserve signed-in session.');
 await context.close();
}finally{await browser.close()}
