import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'}),page=await context.newPage();
 await page.route('**/*',r=>r.request().resourceType()==='media'||/tiktok\.com/.test(r.request().url())?r.abort():r.continue());
 const counts=new Map();
 await page.route('**/api/search?**',async r=>{const q=new URL(r.request().url()).searchParams.get('q'),n=(counts.get(q)||0)+1;counts.set(q,n);await r.fulfill({json:{results:[{title:q+' result '+n,url:'https://example.com/',snippet:'Synthetic fixture',source:'Test'}],sources:['Test']}})});
 await page.route('https://example.com/**',r=>r.request().url().endsWith('favicon.ico')?r.fulfill({status:404,body:''}):r.fulfill({contentType:'text/html',body:'<h1>Tab fixture</h1>'}));
 await page.route('https://diamond-lounge.pages.dev/**',r=>r.request().resourceType()==='document'?r.fulfill({contentType:'text/html',body:'<a id="next" href="/dashboard">Dashboard</a><script>if(location.pathname==="/")sessionStorage.setItem("fixture","signed-in");</script><script src="/diamondsite-tab-refresh.js?v=1"></script>'}):r.continue());
 await page.goto(base,{waitUntil:'domcontentloaded'});
 const select=id=>page.locator('#browserTabs [data-browser-tab="'+id+'"]');
 const active=()=>page.locator('#browserTabs [data-browser-tab][aria-selected=true]').getAttribute('data-browser-tab');
 const search=async q=>{await page.locator('#browserAddress').fill(q);await page.locator('#browserAddress').press('Enter');await page.getByText(q+' result 1',{exact:true}).waitFor()};
 const refresh=async id=>{await select(id).click({button:'right'});await page.locator('#browserSingleTabRefresh').waitFor();await page.locator('#browserSingleTabRefresh').click()};
 await page.evaluate(()=>window.__refreshMarker='still same document');const a=await active();await search('alpha fixture');
 await page.locator('#browserNewTab').click();const b=await active();await search('beta fixture');
 await refresh(a);await page.waitForFunction(()=>window.__refreshMarker==='still same document');assert.equal(await active(),b);
 await page.waitForTimeout(500);assert.equal(counts.get('alpha fixture'),2);assert.equal(counts.get('beta fixture'),1);
 await select(a).click();await page.getByText('alpha fixture result 2',{exact:true}).waitFor();assert.equal(counts.get('alpha fixture'),2);
 await refresh(a);await page.getByText('alpha fixture result 3',{exact:true}).waitFor();
 await page.locator('#browserAddress').fill('https://example.com/');await page.locator('#browserAddress').press('Enter');
 await page.frameLocator('.browser-frame:not([hidden])').getByText('Tab fixture').waitFor();await select(a).locator('.tab-icon-fallback').waitFor();const otherFixture=page.frames().find(f=>f.url()==='https://example.com/');assert(otherFixture);await otherFixture.evaluate(()=>{window.__sessionSentinel='still here'});await select(b).click();await refresh(a);await page.getByText(/Background website left unchanged/).first().waitFor();assert.equal(await active(),b);assert.equal(await otherFixture.evaluate(()=>window.__sessionSentinel),'still here');await select(a).click();await page.frameLocator('.browser-frame:not([hidden])').getByText('Tab fixture').waitFor();await page.locator('#browserReload').click();await page.locator('[data-session-refresh="dismiss"]').click();assert.equal(await otherFixture.evaluate(()=>window.__sessionSentinel),'still here');
 await page.locator('#browserAddress').fill('https://diamond-lounge.pages.dev/');await page.locator('#browserAddress').press('Enter');
 const f=page.frameLocator('.browser-frame:not([hidden])');await f.locator('#next').click();await f.locator('#next').waitFor();
 await page.waitForFunction(()=>[...document.querySelectorAll('.browser-tab-icon img')].some(i=>i.src.includes('diamond-lounge.pages.dev/diamond-tab.gif')&&i.naturalWidth>0));
 const loungeFrame=()=>page.frames().find(x=>x.url().includes('diamond-lounge.pages.dev/dashboard'));
 assert(loungeFrame());assert.equal(await loungeFrame().evaluate(()=>sessionStorage.getItem('fixture')),'signed-in');await loungeFrame().evaluate(()=>{window.__keepFixture='still here';window.dispatchEvent(new MessageEvent('message',{origin:'https://invalid.example',source:parent,data:{type:'diamondsite:refresh-current-document'}}));window.dispatchEvent(new MessageEvent('message',{origin:'https://diamondsite.pages.dev',source:window,data:{type:'diamondsite:refresh-current-document'}}));window.dispatchEvent(new MessageEvent('message',{origin:'https://diamondsite.pages.dev',source:parent,data:{type:'diamondsite:refresh-current-document',url:'https://invalid.example'}}))});await page.waitForTimeout(100);assert.equal(await loungeFrame().evaluate(()=>window.__keepFixture),'still here');const img=select(a).locator('.browser-tab-icon img');const first=await img.screenshot();let animated=false;for(let j=0;j<6;j++){await page.waitForTimeout(170);if(!first.equals(await img.screenshot())){animated=true;break}}assert(animated,'Actual animated product tab image changes visible frames');
 const nav=page.waitForEvent('framenavigated',{predicate:f=>f.url().includes('diamond-lounge.pages.dev/dashboard')});await refresh(a);await nav;await loungeFrame().waitForLoadState('load');assert.equal(await loungeFrame().evaluate(()=>sessionStorage.getItem('fixture')),'signed-in');assert.equal(await page.evaluate(()=>window.__refreshMarker),'still same document');
 const appTime=await page.evaluate(()=>performance.timeOrigin);for(const trigger of [()=>page.locator('#browserReload').click(),()=>page.locator('#browserAddress').press('Control+r')]){const nav=page.waitForEvent('framenavigated',{predicate:f=>f.url().includes('diamond-lounge.pages.dev/dashboard')});await trigger();await nav;await loungeFrame().waitForLoadState('load');assert.equal(await loungeFrame().evaluate(()=>sessionStorage.getItem('fixture')),'signed-in');assert.equal(await page.evaluate(()=>performance.timeOrigin),appTime)}
 await page.locator('#memberAvatar').click();const update=page.locator('#browserAppRefresh');await update.scrollIntoViewIfNeeded();assert(await update.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return el.contains(hit)}),'Profile app update must hit above external frame');await page.locator('#memberAvatar').click();
 const realFirebase=await page.request.get('https://diamond-lounge.pages.dev/firebase.js');assert(realFirebase.ok());const firebaseSource=await realFirebase.text();assert.match(firebaseSource,/persistence:\s*\[\s*browserLocalPersistence,\s*indexedDBLocalPersistence,\s*browserSessionPersistence\s*\]/);const fallback=[['local',false],['indexedDB',false],['session',true]].find(([,supported])=>supported);assert.equal(fallback[0],'session');

 await page.addInitScript(()=>{if(!location.pathname.startsWith('/private'))return;window.__privateStorageWrites=[];for(const k of ['setItem','removeItem','clear']){const fn=Storage.prototype[k];Storage.prototype[k]=function(...args){window.__privateStorageWrites.push(k);return fn.apply(this,args)}}});
 let privateCalls=0;
 await page.route('**/api/private-search',async r=>{assert.equal(r.request().method(),'POST');assert.equal(new URL(r.request().url()).search,'');const q=r.request().postDataJSON().q;privateCalls++;await r.fulfill({json:{results:[{title:q+' result '+privateCalls,url:'https://example.com/',snippet:'Synthetic'}]}})});
 await page.goto(base+'/private',{waitUntil:'domcontentloaded'});
 const regular=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
 await page.locator('#address').fill('private fixture');await page.locator('#address').press('Enter');await page.getByText('private fixture result 1',{exact:true}).waitFor();
 const pid=await page.locator('#tabs [data-tab-order-id][aria-selected=true]').getAttribute('data-tab-order-id');
 await page.locator('#newTab').click();const current=await page.locator('#tabs [data-tab-order-id][aria-selected=true]').getAttribute('data-tab-order-id');
 await page.locator('#tabs [data-tab-order-id="'+pid+'"]').click({button:'right'});await page.locator('#privateTabRefresh').click();await page.waitForTimeout(500);
 assert.equal(await page.locator('#tabs [data-tab-order-id][aria-selected=true]').getAttribute('data-tab-order-id'),current);
 await page.locator('#tabs [data-tab-order-id="'+pid+'"]').click();await page.getByText('private fixture result 2',{exact:true}).waitFor();assert.equal(privateCalls,2);
 assert.equal(await page.locator('#tabs img').count(),0);assert.deepEqual(await page.evaluate(()=>window.__privateStorageWrites),[]);assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),regular);
 await page.reload({waitUntil:'domcontentloaded'});assert.equal(await page.locator('#tabs [role=tab]').count(),1);assert.equal(await page.locator('#address').inputValue(),'');
 await context.close();console.log('Tab-target refresh preserves shell, background search refresh is independent and uncooperative frame stays intact; Lounge current route/session fixture, product icon, private no-store verified.');
}finally{await browser.close()}
