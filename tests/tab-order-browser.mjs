import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
const key='diamondsite-browser-session-v1';
const order=(page,strip)=>page.locator(strip+' [data-tab-order-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.tabOrderId));
const active=(page,strip)=>page.locator(strip+' [data-tab-order-id][aria-selected=true]').getAttribute('data-tab-order-id');
async function prepare(context){
 const page=await context.newPage();
 await page.route('**/*',route=>route.request().resourceType()==='media'||/tiktok\.com/.test(route.request().url())?route.abort():route.continue());
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#browserTabs [data-tab-order-id]').first().waitFor();
 return page;
}
async function point(el,side='center'){const r=await el.boundingBox();assert(r);return {x:side==='before'?r.x+5:side==='after'?r.x+r.width-5:r.x+r.width/2,y:r.y+r.height/2}}
async function mouseDrag(page,from,to){await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(to.x,to.y,{steps:12});assert(await page.locator('#browserTabs').evaluate(el=>el.classList.contains('tab-order-dragging')));assert.equal(await page.locator('#browserTabs .tab-order-source').evaluate(el=>getComputedStyle(el).cursor),'grabbing');assert.equal(await page.locator('#browserTabs .tab-order-source .tab-close').evaluate(el=>getComputedStyle(el).cursor),'pointer');await page.mouse.up();assert(!await page.locator('#browserTabs').evaluate(el=>el.classList.contains('tab-order-dragging')));}
async function touchDrag(context,page,from,to){
 const cdp=await context.newCDPSession(page);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:from.x,y:from.y}]});
 await page.waitForTimeout(400);
 for(let i=1;i<=8;i++){const x=from.x+(to.x-from.x)*i/8,y=from.y+(to.y-from.y)*i/8;await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]})}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
}
try{
 const desktop=await browser.newContext({viewport:{width:1440,height:900}});
 const page=await prepare(desktop);
 await page.locator('#browserNewTab').click();await page.locator('#browserNewTab').click();
 const strip='#browserTabs',ids=await order(page,strip),selected=await active(page,strip);assert.equal(ids.length,3);
 const tab=(id)=>page.locator(strip+' [data-tab-order-id="'+id+'"]');
 assert.equal(await tab(ids[0]).evaluate(el=>getComputedStyle(el).cursor),'grab');assert.equal(await tab(ids[0]).locator('.tab-close').evaluate(el=>getComputedStyle(el).cursor),'pointer');
 await mouseDrag(page,await point(tab(ids[0])),await point(tab(ids[2]),'after'));
 assert.deepEqual(await order(page,strip),[ids[1],ids[2],ids[0]]);
 assert.equal(await active(page,strip),selected);
 assert.deepEqual(await page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)).tabs.map(t=>String(t.id)),key),[ids[1],ids[2],ids[0]]);
 await tab(ids[0]).focus();await page.keyboard.press('Alt+Shift+ArrowLeft');assert.deepEqual(await order(page,strip),[ids[1],ids[0],ids[2]]);
 await page.reload({waitUntil:'domcontentloaded'});await page.locator(strip+' [data-tab-order-id]').first().waitFor();
 assert.deepEqual(await order(page,strip),[ids[1],ids[0],ids[2]]);assert.equal(await active(page,strip),selected);
 assert.equal(await tab(ids[1]).evaluate(el=>getComputedStyle(el).cursor),'grab');const closeId=ids.find(id=>id!==selected);const beforeClose=await order(page,strip);await tab(closeId).locator('.tab-close').click();assert.deepEqual(await order(page,strip),beforeClose.filter(id=>id!==closeId));assert.equal(await active(page,strip),selected);assert(!await page.locator('#browserTabs').evaluate(el=>el.classList.contains('tab-order-dragging')));
 await desktop.close();
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const mp=await prepare(mobile);
 await mp.locator('#browserNewTab').click();
 const mt=(id)=>mp.locator(strip+' [data-tab-order-id="'+id+'"]');
 const mids=await order(mp,strip),mactive=await active(mp,strip);assert.equal(mids.length,2);
 await touchDrag(mobile,mp,await point(mt(mids[0])),await point(mt(mids[1]),'after'));
 assert.deepEqual(await order(mp,strip),[mids[1],mids[0]]);assert.equal(await active(mp,strip),mactive);
 const regular=await mp.evaluate(key=>sessionStorage.getItem(key),key);
 await mp.addInitScript(()=>{if(!/^\/private(?:\.html)?$/.test(location.pathname))return;window.__privateStorageWrites=0;for(const name of ['setItem','removeItem','clear']){const original=Storage.prototype[name];Storage.prototype[name]=function(...args){window.__privateStorageWrites++;return original.apply(this,args)}}});
 let logoFetched=false;
 await mobile.addCookies([{name:'qa_identity',value:'synthetic',url:base}]);
 await mp.route('**/assets/diamondsite-tab.gif?**',async route=>{if(route.request().resourceType()==='fetch'){assert(!((await route.request().allHeaders()).cookie||'').includes('qa_identity'));logoFetched=true}await route.continue()});
 await mp.locator('#memberAvatar').click();await mp.locator('#profilePopover [data-browser-action="inprivate"]').click();await mp.waitForURL(/\/private(?:\.html)?$/);
 await mp.locator('#privateBrandGem').waitFor({state:'visible'});assert(logoFetched);assert(await mp.locator('#privateBrandGem').evaluate(img=>img.naturalWidth>0&&img.src.startsWith('blob:')));
 assert(await mp.getByText('InPrivate',{exact:true}).isVisible());
 const local=await mp.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));assert.equal(await mp.evaluate(()=>window.__privateStorageWrites),0);
 await mp.locator('#newTab').click();
 const ps='#tabs',pids=await order(mp,ps),pactive=await active(mp,ps);assert.equal(pids.length,2);assert.equal(await mp.locator('#tabs button[aria-label="Close private tab"]').first().evaluate(el=>getComputedStyle(el).cursor),'pointer');
 const pt=(id)=>mp.locator(ps+' [data-tab-order-id="'+id+'"]');
 await touchDrag(mobile,mp,await point(pt(pids[0])),await point(pt(pids[1]),'after'));
 assert.deepEqual(await order(mp,ps),[pids[1],pids[0]]);assert.equal(await active(mp,ps),pactive);
 assert.equal(await mp.evaluate(key=>sessionStorage.getItem(key),key),regular);assert.equal(await mp.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),local);
 assert.equal(await mp.evaluate(()=>window.__privateStorageWrites),0);await mp.reload({waitUntil:'domcontentloaded'});assert.equal((await order(mp,ps)).length,1);assert.equal(await mp.evaluate(()=>window.__privateStorageWrites),0);assert.equal(await mp.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),local);
 console.log('PASS pointing cursor for close X, grab/grabbing for reorder, genuine close click, desktop drag, keyboard reorder and restored regular tab order; mobile long-press reorder; private animated branding, isolated tab order, and cleared private reload.');
}finally{await browser.close()}
