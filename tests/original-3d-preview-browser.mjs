import assert from 'node:assert/strict';import {chromium} from 'playwright';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route('**/*',route=>route.request().resourceType()==='media'&&!route.request().url().includes('/assets/ai-cinema/sealed-letter/')?route.abort():route.continue());
 await page.goto(base,{waitUntil:'domcontentloaded'});const video=page.locator('[data-original-3d-preview]');await video.scrollIntoViewIfNeeded();assert(await video.isVisible());assert.equal(await video.getAttribute('src'),'/assets/ai-cinema/sealed-letter/preview.mp4');
 await page.waitForFunction(()=>{const v=document.querySelector('[data-original-3d-preview]');return v.readyState>=2&&v.duration>5.8&&v.currentTime>0},{},{timeout:15000});
 const info=await video.evaluate(v=>({duration:v.duration,muted:v.muted,controls:v.controls,loop:v.loop,width:v.videoWidth,height:v.videoHeight}));assert(info.duration>=5.8&&info.duration<=6.2&&info.muted&&info.controls&&!info.loop&&info.width===360&&info.height===640);
 await page.waitForFunction(()=>{const v=document.querySelector('[data-original-3d-preview]');return v.getAttribute('src').endsWith('/continuation.mp4')&&v.readyState>=2&&v.duration>7.8&&v.currentTime>0},{},{timeout:18000});const sequel=await video.evaluate(v=>({duration:v.duration,muted:v.muted,loop:v.loop,width:v.videoWidth,height:v.videoHeight}));assert(sequel.duration>=7.8&&sequel.duration<=8.2&&sequel.muted&&!sequel.loop&&sequel.width===360&&sequel.height===640);assert.match(await page.locator('[data-original-3d-title]').textContent(),/The Hidden Mark/);
 await page.waitForFunction(()=>document.querySelector('[data-original-3d-preview]').ended,{},{timeout:15000});assert.match(await page.locator('[data-original-3d-status]').textContent(),/Both previews finished/i);
 await page.waitForTimeout(500);assert(await video.evaluate(v=>v.ended));assert.match(await video.getAttribute('src'),/continuation\.mp4$/);assert.equal(await page.locator('[data-preview-select]').count(),2);
 await page.evaluate(()=>{window.__fullScreenRequested=0;document.querySelector('[data-original-3d-preview]').requestFullscreen=async()=>{window.__fullScreenRequested++}});
 await page.locator('#original3dFullScreen').click();assert.equal(await page.evaluate(()=>window.__fullScreenRequested),1);
 assert.match(await page.locator('#original3dPreview').textContent(),/not a complete episode/);
 const reduced=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});await reduced.route('**/*',route=>route.request().resourceType()==='media'&&!route.request().url().includes('/assets/ai-cinema/sealed-letter/')?route.abort():route.continue());await reduced.goto(base,{waitUntil:'domcontentloaded'});const reducedVideo=reduced.locator('[data-original-3d-preview]');await reducedVideo.scrollIntoViewIfNeeded();assert(await reducedVideo.evaluate(v=>v.paused));await reducedVideo.evaluate(v=>v.play());await reduced.waitForFunction(()=>document.querySelector('[data-original-3d-preview]').currentTime>0);
 console.log('PASS genuine local original silent 3D preview advances to distinct eight-second continuation, ends without looping, fullscreen option, and reduced-motion opt-in manual play.');
}finally{await browser.close()}
