// Live mobile-sized Chromium verification of the native AI film and full-size cinema UI.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const BASE=process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev';
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const page=await context.newPage();
 // Live external-film transport is verified separately. Keep this regression test
 // deterministic and avoid downloading third-party media from every CI run.
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.resourceType()==='media'&&url.protocol!=='blob:'&&url.hostname!==new URL(BASE).hostname)return route.abort();
  return route.continue();
 });
 for(let attempt=0;attempt<5;attempt++){
  await page.goto(BASE+'/?cinema-smoke='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});
  if(await page.locator('script[src="/assets/cinema-feeds-live-v2.js"]').count())break;
  if(attempt===4)throw Error('Production schedule release not propagated');
  await new Promise(resolve=>setTimeout(resolve,5000));
 }

 assert(await page.locator('#aiMovieSpotlight').isHidden());await page.locator('#optionalOriginalsArchive>summary').click();
 await page.getByRole('heading',{name:'The Last Light',exact:true}).waitFor({timeout:45000});
 // Canonical DIAMOND Core source verification: acceptable live or explicitly stale metadata.
 const central=await page.request.get(BASE+'/api/creator-uploads',{timeout:20000});
 const metadata=await central.json();
 assert.ok([200,503].includes(central.status()));assert.equal(metadata.creator,'BingeBites Drama');
 assert.equal(metadata.playlist,'https://www.youtube.com/playlist?list=UUrCM7u5xb9yHw94MzfqzjKg');
 assert.ok(metadata.items.length>0,'Verified central metadata must remain available even when RSS is down');
 assert.ok(metadata.engine&&metadata.source&&metadata.permissionScope,'Canonical service provenance required');
 assert.equal(new Set(metadata.items.map(x=>x.id)).size,metadata.items.length);
 for(const item of metadata.items){assert.equal(item.playback,'external');assert.equal(item.review,'unreviewed');assert.equal(item.url,'https://www.youtube.com/watch?v='+item.id)}
 if(central.status()===503){assert.equal(metadata.stale,true);assert.ok(Number.isFinite(Date.parse(metadata.metadataVerifiedAt)));assert.equal(central.headers()['cache-control'],'no-store')}
 console.log('Canonical creator discovery',JSON.stringify({http:central.status(),engine:metadata.engine,engineVersion:metadata.engineVersion,source:metadata.source,permissionScope:metadata.permissionScope,items:metadata.items.length,stale:metadata.stale,metadataVerifiedAt:metadata.metadataVerifiedAt}));
 const ai=page.locator('#aiMoviePlayer');
 await ai.scrollIntoViewIfNeeded();
 const decode=await ai.evaluate(v=>v.canPlayType('video/mp4; codecs="avc1.42E01E"'));
 if(decode){
  await page.waitForFunction(()=>{const v=document.querySelector('#aiMoviePlayer');return v.readyState>=2&&v.currentTime>0&&!v.paused},null,{timeout:30000});
  const initial=await ai.evaluate(v=>({time:v.currentTime,duration:v.duration,src:v.getAttribute('data-cinema-source-url'),seekable:v.seekable.length?v.seekable.end(v.seekable.length-1):0}));
  assert.equal(initial.duration,105);assert.match(initial.src,/chapter-01\.mp4/);assert.ok(initial.seekable>=104,'local chapter must be fully seekable');
 }else console.log('Bundled Chromium has no H.264 decoder; UI and media metadata regressions still run.');
 await page.locator('#aiMovieSpotlight [data-cinema-open]').click();
 assert.equal(await page.locator('#cinemaViewer').isVisible(),true);
 assert.equal(await ai.evaluate(v=>v.parentElement.hasAttribute('data-cinema-stage')),true);
 const slider=page.locator('#cinemaViewer [data-viewer-progress]');
 assert.equal(await slider.getAttribute('max'),'2520');
 if(decode){
  await slider.evaluate(e=>{e.value='106';e.dispatchEvent(new Event('change',{bubbles:true}))});
  await page.waitForFunction(()=>{const v=document.querySelector('#aiMoviePlayer');return v.getAttribute('data-cinema-source-url')?.includes('chapter-02.mp4')&&v.readyState>=2&&!v.paused},null,{timeout:20000});
  assert.equal(await page.locator('#cinemaViewer [data-viewer-title]').textContent(),'The Last Light');
  // Seek natively near the end of chapter 2; observe the genuine ended event
  // automatically load chapter 3 without changing the movie's title.
  await ai.evaluate(v=>{v.currentTime=v.duration-1});
  try{await page.waitForFunction(()=>document.querySelector('#aiMoviePlayer').getAttribute('data-cinema-source-url')?.includes('chapter-03.mp4'),null,{timeout:20000});}
  catch(e){console.log('Chapter advance diagnostic',await ai.evaluate(v=>({currentTime:v.currentTime,duration:v.duration,paused:v.paused,ended:v.ended,seeking:v.seeking,ready:v.readyState,src:v.currentSrc,source:v.getAttribute('data-cinema-source-url'),seekable:v.seekable.length?v.seekable.end(v.seekable.length-1):0,error:v.error?.message})));throw e}
  assert.equal(await page.locator('#cinemaViewer [data-viewer-title]').textContent(),'The Last Light');
  // The last chapter's genuine end must advance to the next complete AI film.
  await slider.evaluate(e=>{e.value='2516';e.dispatchEvent(new Event('change',{bubbles:true}))});
  try{await page.waitForFunction(()=>{const v=document.querySelector('#aiMoviePlayer');return v.getAttribute('data-cinema-source-url')?.includes('/midnight-ledger/chapter-01.mp4')&&v.readyState>=2&&!v.paused},null,{timeout:25000});}
  catch(e){console.log('Title advance diagnostic',await ai.evaluate(v=>({currentTime:v.currentTime,duration:v.duration,paused:v.paused,ended:v.ended,seeking:v.seeking,ready:v.readyState,src:v.currentSrc,source:v.getAttribute('data-cinema-source-url'),seekable:v.seekable.length?v.seekable.end(v.seekable.length-1):0,error:v.error?.message})));throw e}
  assert.equal(await page.locator('#cinemaViewer [data-viewer-title]').textContent(),'The Midnight Ledger');
  assert.equal(await slider.getAttribute('max'),'1260');
 }
 await page.getByRole('button',{name:'Close full-size movie'}).click();
 assert.equal(await page.locator('#cinemaViewer').isVisible(),false);
 assert.equal(await ai.evaluate(v=>v.parentElement.hasAttribute('data-cinema-video-home')),true);
 await page.locator('#classicArchiveToggle').click();
 await page.locator('#movieSpotlight [data-cinema-open]').click();
 const original=await page.locator('#cinemaViewer [data-viewer-title]').textContent();
 const fit=await page.locator('#moviePlayer').evaluate(v=>{const a=v.getBoundingClientRect(),b=v.parentElement.getBoundingClientRect();return {a:{w:a.width,h:a.height},b:{w:b.width,h:b.height}}});
 assert.ok(fit.a.w<=fit.b.w+1&&fit.a.h<=fit.b.h+1,'movie must fit inside viewport stage without cropping');
 async function swipe(yStart,yEnd){
  await page.locator('#cinemaViewer [data-cinema-stage]').evaluate((stage,[a,b])=>{
   const start=new Touch({identifier:1,target:stage,clientX:140,clientY:a});
   const end=new Touch({identifier:1,target:stage,clientX:140,clientY:b});
   stage.dispatchEvent(new TouchEvent('touchstart',{touches:[start],bubbles:true,cancelable:true}));
   stage.dispatchEvent(new TouchEvent('touchend',{changedTouches:[end],bubbles:true,cancelable:true}));
  },[yStart,yEnd]);
 }
 await swipe(350,150);const next=await page.locator('#cinemaViewer [data-viewer-title]').textContent();assert.notEqual(next,original);
 await swipe(150,350);assert.equal(await page.locator('#cinemaViewer [data-viewer-title]').textContent(),original);
 await page.getByRole('button',{name:'Close full-size movie'}).click();
 assert.equal(await page.locator('#cinemaViewer').isVisible(),false);
 // A three-hour absence must derive title/offset from the stored epoch, not the paused player.
 await page.evaluate(()=>{const epoch=String(Date.now()-3*3600000);for(const key of ['diamondsite-cinema-real-v2-live-epoch','diamondsite-cinema-ai-v2-live-epoch','diamondsite-cinema-drama-v1-live-epoch'])localStorage.setItem(key,epoch)});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#aiMovieSpotlight [data-cinema-live-status]')?.textContent==='Schedule ended'&&document.querySelector('#dramaSpotlight [data-cinema-live-status]')?.textContent==='Schedule ended');
 await page.locator('#classicArchiveToggle').click();
 await page.waitForFunction(()=>document.querySelector('#movieSpotlight [data-feed-title]')?.textContent!=='Feature presentation');
 const current=await page.locator('#movieSpotlight [data-feed-title]').textContent();
 assert.notEqual(current,original,'3-hour absence should advance the live classic movie');
 assert.match(await page.locator('#movieSpotlight [data-cinema-live-status]').textContent(),/Virtual live/);
 await page.locator('#movieSpotlight [data-cinema-prev]').click();
 assert.equal(await page.locator('#movieSpotlight [data-cinema-live-status]').textContent(),'On demand');
 await page.locator('#movieSpotlight [data-cinema-live]').click();
 assert.equal(await page.locator('#movieSpotlight [data-feed-title]').textContent(),current);
 console.log('Three-hour reopened virtual channel advanced, finite animation/drama ended, on-demand rewind and Return to live verified.');
 console.log('Live AI chapter advancement, full-size movie viewer, mobile swipes and independent real/AI titles passed.');
}finally{await browser.close()}
