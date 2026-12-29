import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const start=Date.UTC(2026,11,24,20,0,5);await page.clock.install({time:new Date(start)});
 await page.route('**/*',route=>{const u=route.request().url();if(/youtube-nocookie\.com\/embed\//.test(u))return route.fulfill({status:200,contentType:'text/html',body:'<title>Intercepted YouTube embed player</title><p>QA embed only</p>'});return route.request().resourceType()==='media'||(route.request().resourceType()==='image'&&!/is1-ssl\.mzstatic\.com/.test(u))||/tiktok\.com/.test(u)?route.abort():route.continue()});
 const root=page.locator('#realisticAIspotlight'),shelf=root.locator('[data-creator-shelf]'),cards=shelf.locator('.creator-shelf-card');
 const ids=()=>cards.evaluateAll(xs=>xs.map(x=>x.dataset.creatorId));
 await page.goto(base,{waitUntil:'domcontentloaded'});await cards.nth(2).waitFor();await root.scrollIntoViewIfNeeded();await page.mouse.move(1,1);
 const first=await ids();assert.equal(new Set(first).size,3);
 const columns=()=>shelf.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
 assert.equal(await columns(),3);
 for(const card of await cards.all()){const link=await card.locator('.creator-watch-link').getAttribute('href');assert.match(link,/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);assert.match(await card.locator('.creator-shelf-meta').textContent(),/ · /)}
 assert.equal(await shelf.locator('iframe.creator-inline-player').count(),3);
 for(const frame of await shelf.locator('iframe.creator-inline-player').all()){const src=await frame.getAttribute('data-src');assert.match(src,/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?/);const u=new URL(src);assert.equal(u.searchParams.get('autoplay'),'1');assert.equal(u.searchParams.get('mute'),'1');assert.equal(u.searchParams.get('playsinline'),'1')}
 assert.match(await cards.first().locator('.creator-watch-badge').textContent(),/Playing muted · tap for sound/);
 await page.clock.fastForward(60000);assert.deepEqual(await ids(),first,'playing cards must not auto-rotate away');
 await root.getByRole('button',{name:'Next ›'}).click();const second=await ids();assert.notDeepEqual(second,first);
 await root.getByRole('button',{name:'‹ Previous'}).click();assert.deepEqual(await ids(),first);
 await page.reload({waitUntil:'domcontentloaded'});await cards.nth(2).waitFor();assert.deepEqual(await ids(),first);
 await page.setViewportSize({width:390,height:844});assert.equal(await columns(),1);assert.equal(await shelf.evaluate(el=>el.scrollWidth-el.clientWidth),0);
 await page.setViewportSize({width:760,height:900});assert.equal(await columns(),2);
 const fruit=page.locator('#fruitAIspotlight'),fruitShelf=fruit.locator('[data-fruit-creator-shelf]'),fruitCards=fruitShelf.locator('.creator-shelf-card');
 await fruitCards.nth(2).waitFor();const fruitUrls=()=>fruitCards.locator('.creator-watch-link').evaluateAll(xs=>xs.map(x=>x.href));
 const firstFruit=await fruitUrls();assert.equal(new Set(firstFruit).size,3);await fruit.getByRole('button',{name:'Next ›'}).click();const nextFruit=await fruitUrls();assert.notDeepEqual(nextFruit,firstFruit);assert.equal(new Set([...firstFruit,...nextFruit]).size,5);assert([...firstFruit,...nextFruit].some(x=>x.startsWith('https://youtu.be/gN_iAbWjsk8')));assert([...firstFruit,...nextFruit].every(x=>x.startsWith('https://www.youtube.com/watch?v=')||x.startsWith('https://youtu.be/')));assert.equal(await fruitShelf.locator('iframe.creator-inline-player').count(),3);
 for(const frame of await fruitShelf.locator('iframe.creator-inline-player').all()){const u=new URL(await frame.getAttribute('data-src'));assert.match(u.pathname,/^\/embed\/[\w-]{11}$/);assert.equal(u.searchParams.get('autoplay'),'1');assert.equal(u.searchParams.get('mute'),'1')}
 const app=page.locator('#pineDramaPromo');assert.match(await app.textContent(),/NOT A PAID SPONSORSHIP/);assert.equal(await app.locator('.creator-watch-link').getAttribute('href'),'https://apps.apple.com/us/app/pinedrama-short-dramas/id6754134922');assert.match(await app.textContent(),/PineDrama - Short Dramas/);
 const icon=app.locator('.pinedrama-icon img');assert.match(await icon.getAttribute('src'),/^https:\/\/is1-ssl\.mzstatic\.com\/image\/thumb\/.+\/512x512bb\.jpg$/);await app.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>{const img=document.querySelector('#pineDramaPromo img');return img.complete});const iconWidth=await icon.evaluate(el=>el.naturalWidth);if(!iconWidth)assert(await app.locator('.pinedrama-icon-fallback').isVisible());console.log('PineDrama official icon natural width:',iconWidth);
 await page.context().route('**/*',route=>{const h=new URL(route.request().url()).hostname;if(route.request().isNavigationRequest()&&['www.youtube.com','youtu.be','fruitloveisland.ai','apps.apple.com'].includes(h))return route.fulfill({status:200,contentType:'text/html',body:'<title>Intercepted official destination</title><p>QA navigation only; no media playback</p>'});return route.continue()});
 const homeTab=await page.locator('#browserTabs [aria-selected=true][data-browser-tab]').getAttribute('data-browser-tab');
 const beforeAddress=await page.locator('#browserAddress').inputValue();let popupCount=0;page.on('popup',()=>popupCount++);
 const nativeClick=async anchor=>{const expected=await anchor.getAttribute('href');assert.equal(await anchor.getAttribute('target'),'_blank');assert.match(await anchor.getAttribute('rel'),/noopener/);const [popup]=await Promise.all([page.waitForEvent('popup'),anchor.click()]);await popup.waitForURL(expected);assert.equal(popup.url(),expected);await popup.close();return expected};
 const tabCount=()=>page.locator('#browserTabs [data-browser-tab]').count();
 const internalSource=async anchor=>{const href=await anchor.getAttribute('href'),u=new URL(href),source=u.hostname==='youtu.be'?'https://www.youtube.com/watch?v='+u.pathname.slice(1):href;const count=await tabCount(),beforePopup=popupCount;
   await anchor.click();await page.waitForFunction(source=>document.body.classList.contains('browser-mode')&&document.getElementById('browserOpenOriginal').href===source,source);
   assert.equal(await tabCount(),count+1);assert.equal(popupCount,beforePopup);assert(await page.locator('#browserTabs').isVisible());assert(await page.locator('#browserAddress').isVisible());
   assert.equal(await page.locator('#browserOpenOriginal').getAttribute('href'),source);
   const frameSrc=await page.locator('.browser-frame:not([hidden])').getAttribute('src');assert.match(frameSrc,/^https:\/\/www\.youtube-nocookie\.com\/embed\/(?:[\w-]{11}|videoseries)\?/);const fu=new URL(frameSrc);assert.equal(fu.searchParams.get('autoplay'),'1');assert.equal(fu.searchParams.get('mute'),'1');
   assert.notEqual(await page.locator('#browserFrameNote').getAttribute('data-embed-status'),'verified-restriction');
   return source;
 };
 const home=async()=>{await page.locator('#browserTabs [data-browser-tab="'+homeTab+'"]').click();await page.waitForFunction(()=>document.body.classList.contains('browser-newtab-mode'))};
 assert.equal(await cards.first().locator('.creator-source-play').count(),0);assert.equal(await cards.first().locator('.creator-poster').evaluate(el=>el.tagName),'DIV');assert.match(await cards.first().locator('.creator-watch-badge').textContent(),/Playing muted · tap for sound/);
 let before=await tabCount();await cards.first().locator('.creator-poster').click();assert.equal(await tabCount(),before);assert.equal(popupCount,0);
 await internalSource(cards.first().locator('.creator-watch-link'));await nativeClick(page.locator('#browserOpenOriginal'));await home();
 assert.equal(await fruitCards.first().locator('.creator-source-play').count(),0);assert.equal(await fruitCards.first().locator('.creator-poster').evaluate(el=>el.tagName),'DIV');
 before=await tabCount();await fruitCards.first().locator('.creator-poster').click();assert.equal(await tabCount(),before);
 await internalSource(fruitCards.first().locator('.creator-watch-link'));await home();
 await internalSource(fruit.locator('a[data-diamond-source-tab][href^="https://youtu.be/gN_iAbWjsk8"]').last());await home();
 await nativeClick(fruit.locator('a[href="https://fruitloveisland.ai/episodes/"]'));await nativeClick(app.locator('.creator-watch-link'));
 // Typing YouTube in the main search opens the embed player inside DiamondSite.
 await page.locator('#query').fill('youtube');await page.locator('#searchForm').evaluate(f=>f.requestSubmit());
 await page.waitForFunction(()=>document.body.classList.contains('browser-mode')&&/youtube-nocookie\.com\/embed\/videoseries/.test(document.querySelector('.browser-frame:not([hidden])')?.src||''));
 assert.match(await page.locator('.browser-frame:not([hidden])').getAttribute('src'),/list=UUrCM7u5xb9yHw94MzfqzjKg/);await home();
 // Blocked sites get a clean fallback card, never a blank page.
 await page.locator('#browserAddress').fill('chatgpt.com');await page.locator('#browserAddress').press('Enter');
 await page.waitForFunction(()=>document.getElementById('browserFrameNote').classList.contains('restricted'));
 assert.match(await page.locator('#browserFrameNote').textContent(),/ChatGPT doesn't allow itself to be displayed inside other websites/);
 assert.equal(await page.locator('#browserFrameNote .browser-blocked-original').textContent(),'Open ChatGPT externally ↗');
 assert.equal(await page.locator('#browserFrameNote .browser-blocked-original').getAttribute('href'),'https://chatgpt.com/');await home();
 console.log('PASS creator shelves autoplay muted in-card with no rotation cutoff, manual prev/next and reload continuity, responsive 3/2/1 columns, source/playlist/typing-YouTube open the embed player inside DiamondSite with no popup, ChatGPT shows a clean external-open fallback card, distinct Fruvella titles and PineDrama App Store promotion.');
} finally {await browser.close()}
