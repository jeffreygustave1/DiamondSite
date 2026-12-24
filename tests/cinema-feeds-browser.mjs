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
  if(req.resourceType()==='media'&&url.hostname!==new URL(BASE).hostname)return route.abort();
  return route.continue();
 });
 await page.goto(BASE+'/?cinema-smoke=1',{waitUntil:'domcontentloaded',timeout:45000});
 await page.getByRole('heading',{name:'The Last Light',exact:true}).waitFor({timeout:45000});
 const ai=page.locator('#aiMoviePlayer');
 await ai.scrollIntoViewIfNeeded();
 const decode=await ai.evaluate(v=>v.canPlayType('video/mp4; codecs="avc1.42E01E"'));
 if(decode){
  await page.waitForFunction(()=>{const v=document.querySelector('#aiMoviePlayer');return v.readyState>=2&&v.currentTime>0&&!v.paused},{timeout:30000});
  const initial=await ai.evaluate(v=>({time:v.currentTime,duration:v.duration,src:v.currentSrc}));
  assert.equal(initial.duration,105);assert.match(initial.src,/chapter-01\.mp4/);
 }else console.log('Bundled Chromium has no H.264 decoder; UI and media metadata regressions still run.');
 await page.locator('#aiMovieSpotlight [data-cinema-open]').click();
 assert.equal(await page.locator('#cinemaViewer').isVisible(),true);
 assert.equal(await ai.evaluate(v=>v.parentElement.hasAttribute('data-cinema-stage')),true);
 const slider=page.locator('#cinemaViewer [data-viewer-progress]');
 assert.equal(await slider.getAttribute('max'),'2520');
 if(decode){
  await slider.evaluate(e=>{e.value='104';e.dispatchEvent(new Event('change',{bubbles:true}))});
  await page.waitForFunction(()=>document.querySelector('#aiMoviePlayer').currentSrc.includes('chapter-02.mp4'),{timeout:12000});
  assert.equal(await page.locator('#cinemaViewer [data-viewer-title]').textContent(),'The Last Light');
 }
 await page.getByRole('button',{name:'Close full-size movie'}).click();
 assert.equal(await page.locator('#cinemaViewer').isVisible(),false);
 assert.equal(await ai.evaluate(v=>v.parentElement.hasAttribute('data-cinema-video-home')),true);
 await page.locator('#movieSpotlight [data-cinema-open]').click();
 const original=await page.locator('#cinemaViewer [data-viewer-title]').textContent();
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
 console.log('Live AI chapter advancement, full-size movie viewer, mobile swipes and independent real/AI titles passed.');
}finally{await browser.close()}
