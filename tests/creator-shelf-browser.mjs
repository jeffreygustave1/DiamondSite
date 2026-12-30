import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const start=Date.UTC(2026,11,24,20,0,5);await page.clock.install({time:new Date(start)});
 await page.route('**/api/search*',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({results:[{title:'YouTube',url:'https://www.youtube.com/',snippet:'Watch videos'}],sources:['QA']})}));
 const embedStub='<title>Intercepted YouTube embed player</title><p>QA embed only</p><script>addEventListener("message",e=>{let d;try{d=JSON.parse(e.data)}catch{d=e.data}const post=o=>parent.postMessage(JSON.stringify(o),"*");if(d==="__diamond_test_end__"){post({event:"onStateChange",info:0});return}if(d.event==="listening"){post({event:"onReady",info:{}});post({event:"infoDelivery",info:{playerState:1,muted:window.__muted!==false}})}if(d.event==="command"&&d.func==="unMute"){window.__muted=false;post({event:"infoDelivery",info:{playerState:1,muted:false}})}if(d.event==="command"&&d.func==="mute"){window.__muted=true;post({event:"infoDelivery",info:{playerState:1,muted:true}})}if(d.event==="command"&&d.func==="loadVideoById"){post({event:"infoDelivery",info:{playerState:1,muted:window.__muted!==false}})}})</'+'script>';
 await page.route('**/*',route=>{const u=route.request().url();if(/youtube-nocookie\.com\/embed\//.test(u))return route.fulfill({status:200,contentType:'text/html',body:embedStub});return route.request().resourceType()==='media'||(route.request().resourceType()==='image'&&!/is1-ssl\.mzstatic\.com/.test(u))||/tiktok\.com/.test(u)?route.abort():route.continue()});
 const fruitOverlayCount=p=>p.locator('#fruitAIspotlight .creator-pause-button,#fruitAIspotlight .creator-watch-badge,#fruitAIspotlight .creator-sound-button').count();
 const root=page.locator('#realisticAIspotlight'),shelf=root.locator('[data-creator-shelf]'),cards=shelf.locator('.creator-shelf-card');
 const ids=()=>cards.evaluateAll(xs=>xs.map(x=>x.dataset.creatorId));
 await page.goto(base,{waitUntil:'domcontentloaded'});await cards.nth(2).waitFor();await root.scrollIntoViewIfNeeded();await page.mouse.move(1,1);
 const first=await ids();assert.equal(new Set(first).size,3);
 const columns=()=>shelf.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
 assert.equal(await columns(),3);
 for(const card of await cards.all()){const link=await card.locator('.creator-watch-link').getAttribute('href');assert.match(link,/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);assert.match(await card.locator('.creator-shelf-meta').textContent(),/ · /)}
 assert.equal(await shelf.locator('iframe.creator-inline-player').count(),3);
 for(const frame of await shelf.locator('iframe.creator-inline-player').all()){const src=await frame.getAttribute('data-src');assert.match(src,/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?/);const u=new URL(src);assert.equal(u.searchParams.get('autoplay'),'1');assert.equal(u.searchParams.get('mute'),'1');assert.equal(u.searchParams.get('playsinline'),'1');assert.ok(u.searchParams.get('origin'));assert.ok(u.searchParams.get('widget_referrer'));assert.ok(await frame.getAttribute('id'));assert.equal(await frame.getAttribute('loading'),null)}
 await page.clock.fastForward(3000);
 // Desktop regression: shelves are relocated out of #homeEntertainment, so the
 // iframe must still be positioned over the poster and actually get its src.
 for(const frame of await shelf.locator('iframe.creator-inline-player').all()){
  assert.ok(await frame.getAttribute('src'),'visible desktop card iframe must load its embed');
  assert.equal(await frame.evaluate(f=>getComputedStyle(f).position),'absolute');
 }
 // No DiamondSite overlay buttons over the video: YouTube's own controls
 // (controls=1) pause/unmute inside the card.
 assert.equal(await shelf.locator('.creator-pause-button,.creator-watch-badge,.creator-sound-button').count(),0);
 assert.equal(await fruitOverlayCount(page),0);
 for(const frame of await shelf.locator('iframe.creator-inline-player').all())assert.equal(new URL(await frame.getAttribute('data-src')).searchParams.get('controls'),'1');
 // Ended video generates a new unseen title in that card.
 const beforeEnd=await ids();
 await cards.first().locator('iframe.creator-inline-player').evaluate(f=>f.contentWindow.postMessage('__diamond_test_end__','*'));
 await page.waitForFunction(prev=>document.querySelector('#realisticAIspotlight .creator-shelf-card').dataset.creatorId!==prev,beforeEnd[0]);
 const afterEnd=await ids();assert.ok(!beforeEnd.includes(afterEnd[0]));assert.equal(new Set(afterEnd).size,3);
 await page.clock.fastForward(60000);assert.deepEqual(await ids(),first,'playing cards must not auto-rotate away');
 const currentSet=await ids();
 await root.getByRole('button',{name:'Next ›'}).click();const second=await ids();assert.notDeepEqual(second,currentSet);
 await root.getByRole('button',{name:'‹ Previous'}).click();assert.deepEqual(await ids(),currentSet);
 await page.reload({waitUntil:'domcontentloaded'});await cards.nth(2).waitFor();const reloaded=await ids();assert.deepEqual(reloaded,currentSet,'reload resumes the same timeline videos, never regenerates');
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
 assert.equal(await cards.first().locator('.creator-source-play').count(),0);assert.equal(await cards.first().locator('.creator-poster').evaluate(el=>el.tagName),'DIV');assert.equal(await cards.first().locator('.creator-pause-button,.creator-watch-badge').count(),0);
 let before=await tabCount();await cards.first().locator('.creator-poster').click();assert.equal(await tabCount(),before);assert.equal(popupCount,0);
 await internalSource(cards.first().locator('.creator-watch-link'));await nativeClick(page.locator('#browserOpenOriginal'));await home();
 assert.equal(await fruitCards.first().locator('.creator-source-play').count(),0);assert.equal(await fruitCards.first().locator('.creator-poster').evaluate(el=>el.tagName),'DIV');
 before=await tabCount();await fruitCards.first().locator('.creator-poster').click();assert.equal(await tabCount(),before);
 await internalSource(fruitCards.first().locator('.creator-watch-link'));await home();
 await internalSource(fruit.locator('a[data-diamond-source-tab][href^="https://youtu.be/gN_iAbWjsk8"]').last());await home();
 await nativeClick(fruit.locator('a[href="https://fruitloveisland.ai/episodes/"]'));await nativeClick(app.locator('.creator-watch-link'));
 // Edge behavior: bare "youtube" search shows results first, not the player.
 await page.locator('#query').fill('youtube');await page.locator('#searchForm').evaluate(f=>f.requestSubmit());
 await page.waitForFunction(()=>document.body.classList.contains('browser-search-mode')&&document.querySelector('#results [data-search-open-url="https://www.youtube.com/"]'));
 assert.equal(await page.evaluate(()=>document.body.classList.contains('browser-mode')),false);
 // Clicking the YouTube result opens the YouTube home inside DiamondSite:
 // sidebar, search box, category chips and a real video grid.
 await page.locator('#results [data-search-open-url="https://www.youtube.com/"]').first().click();
 await page.waitForFunction(()=>document.body.classList.contains('browser-mode')&&document.querySelector('.dyh .dyh-grid .dyh-card'));
 assert.match(await page.locator('.dyh-side').textContent(),/Home/);
 assert.match(await page.locator('.dyh-side').textContent(),/Shorts/);
 assert.match(await page.locator('.dyh-side').textContent(),/Watch later/);
 assert.ok(await page.locator('.dyh-chips button').count()>=8);
 assert.ok(await page.locator('.dyh-search input').isVisible());
 // Category chip actually reloads the grid; clicking a video plays in-site.
 await page.locator('.dyh-chips button',{hasText:'Gaming'}).click();
 await page.waitForFunction(()=>document.querySelector('.dyh .dyh-grid .dyh-card'));
 await page.locator('.dyh-grid .dyh-card').first().click();
 await page.waitForFunction(()=>/youtube-nocookie\.com\/embed\/[\w-]{11}/.test(document.querySelector('.dyh-player iframe')?.src||''));
 assert.match(await page.locator('.dyh-player iframe').getAttribute('src'),/mute=1/);
 assert.doesNotMatch(await page.locator('.dyh-actions').textContent(),/Pause|Tap for sound/);
 assert.match(await page.locator('.dyh-actions').textContent(),/Back to YouTube home/);
 assert.equal(new URL(await page.locator('.dyh-player iframe').getAttribute('src')).searchParams.get('controls'),'1');
 assert.match(await page.locator('.dyh-actions a.creator-source-link').getAttribute('href'),/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
 // Tab history: video pushed watch URL; Back returns to YouTube home
 // (Gaming grid), Back again to All home, Back again to search results;
 // Forward walks back to the video. Never exits YouTube on first Back.
 assert.match(await page.locator('#browserAddress').inputValue(),/^https:\/\/www\.youtube\.com\/(watch\?v=|shorts\/)[\w-]{11}$/);
 await page.locator('#browserBack').click();
 await page.waitForFunction(()=>document.querySelector('.dyh .dyh-grid .dyh-card')&&document.querySelector('.dyh-chips button[aria-pressed="true"]')?.textContent==='Gaming');
 assert.equal(await page.locator('#browserAddress').inputValue(),'https://www.youtube.com/results?search_query=Gaming');
 await page.locator('#browserBack').click();
 await page.waitForFunction(()=>document.querySelector('.dyh .dyh-grid .dyh-card'));
 assert.equal(await page.locator('#browserAddress').inputValue(),'https://www.youtube.com/');
 // Sign in button in YouTube header opens honest panel (DIAMOND ID +
 // explicit youtube.com choice; no fake Google form).
 assert.ok(await page.locator('.dyh-signin').isVisible());
 assert.ok(await page.locator('.dyh-profile').isVisible());
 assert.match(await page.locator('.dyh-profile').textContent(),/Sign in/);
 assert.match(await page.locator('.dyh-profile').textContent(),/DIAMOND ID/);
 await page.locator('.dyh-signin').click();
 await page.waitForFunction(()=>document.querySelector('.dyh-signin-panel'));
 assert.match(await page.locator('.dyh-signin-panel').textContent(),/DIAMOND ID/);
 assert.match(await page.locator('.dyh-signin-panel').textContent(),/Google does not allow/);
 assert.equal(await page.locator('.dyh-signin-panel a').getAttribute('href'),'https://www.youtube.com/');
 await page.locator('.dyh-signin').click();
 await page.locator('#browserBack').click();
 await page.waitForFunction(()=>document.body.classList.contains('browser-search-mode'));
 await page.locator('#browserForward').click();
 await page.waitForFunction(()=>document.querySelector('.dyh .dyh-grid .dyh-card'));
 await page.locator('#browserForward').click();
 await page.waitForFunction(()=>document.querySelector('.dyh .dyh-grid .dyh-card'));
 await page.locator('#browserForward').click();
 await page.waitForFunction(()=>document.querySelector('.dyh-player iframe'));
 await home();
 // Typing the full domain navigates directly to the YouTube home inside DiamondSite.
 await page.locator('#browserAddress').fill('youtube.com');await page.locator('#browserAddress').press('Enter');
 await page.waitForFunction(()=>document.body.classList.contains('browser-mode')&&document.querySelector('.dyh .dyh-grid .dyh-card'));await home();
 // Blocked sites open automatically as a working in-site equivalent,
 // never a blank page or dead fallback card. ChatGPT -> DIAMOND AI chat.
 await page.locator('#browserAddress').fill('chatgpt.com');await page.locator('#browserAddress').press('Enter');
 await page.waitForFunction(()=>document.querySelector('.dse .dse-composer textarea'));
 assert.match(await page.locator('.dse').textContent(),/ChatGPT/);
 assert.match(await page.locator('.dse').textContent(),/DIAMOND AI inside DiamondSite/);
 assert.equal(await page.locator('.dse-official').first().getAttribute('href'),'https://chatgpt.com/');
 assert.match(await page.locator('.dse-profile').textContent(),/DIAMOND ID/);
 assert.equal(await page.locator('#browserAddress').inputValue(),'https://chatgpt.com/');
 // Google -> Google-style search home inside DiamondSite.
 await page.locator('#browserAddress').fill('google.com');await page.locator('#browserAddress').press('Enter');
 await page.waitForFunction(()=>document.querySelector('.dse-hero h1')?.textContent==='Google');
 // Unknown generic domain equivalent profile exists for any site.
 assert.equal(await page.evaluate(()=>window.DiamondSiteEquivalent.profileForUrl('https://www.example-shop.com/').type),'generic');
 // Only ONE search-results list: no duplicate catalog at the bottom.
 await home();
 await page.locator('#browserAddress').fill('haiti news');await page.locator('#browserAddress').press('Enter');
 await page.waitForFunction(()=>document.querySelectorAll('#results [data-search-result]').length>0);
 assert.equal(await page.locator('[data-catalog-discovery]').count(),0);
 await home();
 assert.ok(await page.locator('#diamondIdButton').isVisible());
 assert.match(await page.locator('#diamondIdButton').textContent(),/Sign in/);
 // Single-tab refresh isolation + sign-in preservation + dormant restore.
 await page.context().route('**/qa-tab-*.html',route=>route.fulfill({status:200,contentType:'text/html',body:'<title>QA tab</title><script>const k="loads:"+location.pathname;const n=Number(localStorage.getItem(k)||0)+1;localStorage.setItem(k,n);document.body.textContent=location.pathname+" loads="+n+" signed-in="+(document.cookie.includes("qa=1"));</'+'script>'}));
 const openQa=async path=>{await page.locator('#browserAddress').fill(base+path);await page.locator('#browserAddress').press('Enter');await page.waitForFunction(p=>document.querySelector('.browser-frame:not([hidden])')?.src.endsWith(p),path)};
 await openQa('/qa-tab-a.html');
 await page.locator('.browser-frame:not([hidden])').evaluate(f=>{f.contentDocument.cookie='qa=1; path=/';f.contentDocument.body.dataset.marker='alive'});
 const frameSrcs=()=>page.locator('.browser-frame').evaluateAll(fs=>fs.map(f=>f.getAttribute('src')));
 await page.evaluate(()=>{const b=document.createElement('button');b.id='qaNewTab';b.textContent='qa';b.onclick=()=>document.getElementById('browserNewTab').click();document.body.append(b)});
 await page.locator('#browserNewTab').click();await openQa('/qa-tab-b.html');
 const srcsBefore=await frameSrcs();
 // Switch back to tab A: no reload, sign-in marker intact.
 await page.locator('#browserTabs [data-browser-tab]').filter({hasText:/qa-tab-a|QA tab/}).first().click().catch(async()=>{await page.locator('#browserTabs [data-browser-tab]').nth(1).click()});
 await page.waitForFunction(()=>document.querySelector('.browser-frame:not([hidden])')?.src.endsWith('/qa-tab-a.html'));
 assert.equal(await page.locator('.browser-frame:not([hidden])').evaluate(f=>f.contentDocument.body.dataset.marker),'alive');
 // Refresh only tab A (same-origin true reload): A reloads signed-in, B untouched.
 await page.locator('#browserReload').click();
 await page.waitForFunction(()=>{const f=document.querySelector('.browser-frame:not([hidden])');return f?.contentDocument?.body?.textContent.includes('signed-in=true')&&!f.contentDocument.body.dataset.marker});
 assert.deepEqual((await frameSrcs()).filter(Boolean).sort(),srcsBefore.filter(Boolean).sort());
 // Cross-origin refresh keeps the live page by default, never resets src.
 await page.locator('#browserNewTab').click();
 await page.locator('#browserAddress').fill('example.com');await page.locator('#browserAddress').press('Enter');
 await page.waitForFunction(()=>document.querySelector('.browser-frame:not([hidden])')?.src.includes('example.com'));
 const exampleSrc=await page.locator('.browser-frame:not([hidden])').getAttribute('src');
 await page.locator('#browserReload').click();
 await page.waitForFunction(()=>document.getElementById('browserFrameNote').classList.contains('session-refresh'));
 assert.match(await page.locator('#browserFrameNote').textContent(),/Keep current page \(stay signed in\)/);
 assert.equal(await page.locator('.browser-frame:not([hidden])').getAttribute('src'),exampleSrc);
 await page.locator('#browserFrameNote [data-session-refresh="dismiss"]').click();
 // Keyboard refresh (F5, Ctrl+R) refreshes only the active tab: the app
 // does not reload (window marker survives) and no frame src changes.
 await page.evaluate(()=>{window.__diamondRefreshMarker='alive'});
 const srcsBeforeKeys=await frameSrcs();
 await page.keyboard.press('F5');
 await page.waitForFunction(()=>document.getElementById('browserFrameNote').classList.contains('session-refresh'));
 assert.equal(await page.evaluate(()=>window.__diamondRefreshMarker),'alive');
 assert.deepEqual(await frameSrcs(),srcsBeforeKeys);
 await page.locator('#browserFrameNote [data-session-refresh="dismiss"]').click();
 await page.keyboard.press('Control+r');
 await page.waitForFunction(()=>document.getElementById('browserFrameNote').classList.contains('session-refresh'));
 assert.equal(await page.evaluate(()=>window.__diamondRefreshMarker),'alive');
 assert.deepEqual(await frameSrcs(),srcsBeforeKeys);
 await page.locator('#browserFrameNote [data-session-refresh="dismiss"]').click();
 // Dormant restore: after app reload only the active tab frame loads.
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelectorAll('.browser-frame[src]').length>=1);
 assert.equal(await page.locator('.browser-frame[src]').count(),1,'only active tab should load on restore');
 // DiamondSite-owned external links route into an internal tab, no popup.
 await home();const tabsBefore=await tabCount(),popupsBefore=popupCount;
 await page.evaluate(()=>{const a=document.createElement('a');a.href='https://example.org/owned-link';a.target='_blank';a.textContent='owned';a.id='qaOwnedLink';document.body.append(a)});
 await page.locator('#qaOwnedLink').click();
 await page.waitForFunction(()=>document.body.classList.contains('browser-mode'));
 assert.equal(await tabCount(),tabsBefore+1);assert.equal(popupCount,popupsBefore);
 console.log('PASS creator shelves autoplay muted in-card with no rotation cutoff, manual prev/next and continuous-timeline reload resume, responsive 3/2/1 columns, source/playlist/typing-YouTube open the shuffled muted embed player inside DiamondSite with no popup, ended cards generate unseen titles, no DiamondSite overlay pause/mute buttons (YouTube controls only), single-tab refresh (button, F5, Ctrl+R) preserves other tabs and sign-in with no app reload, YouTube Back returns home then results and Forward returns to video, YouTube Sign in panel offers DIAMOND ID plus explicit youtube.com sign-in, restore is dormant, owned links stay internal, ChatGPT/Google open as working in-site equivalents with DIAMOND ID profile, single top search-results list (no duplicate bottom catalog), distinct Fruvella titles and PineDrama App Store promotion.');
} finally {await browser.close()}
