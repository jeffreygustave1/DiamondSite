import assert from 'node:assert/strict';import {chromium} from 'playwright';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),calls=[];
 await page.addInitScript(()=>{
   window.__picker=0;window.__scenario='cancel';window.__stopped=0;window.__framesHidden=0;
   window.RestrictionTarget=undefined; // Safari-like browser supports picker, but no Element Capture.
   Object.defineProperty(navigator.mediaDevices,'setCaptureHandleConfig',{value:conf=>{window.__own=conf.handle}});
   Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{value:async options=>{
     window.__picker++;window.__opts={audio:options.audio,monitorTypeSurfaces:options.monitorTypeSurfaces,surfaceSwitching:options.surfaceSwitching};
     const scenario=window.__scenario;if(scenario==='cancel')throw new DOMException('Cancelled','NotAllowedError');
     const canvas=document.createElement('canvas');canvas.width=96;canvas.height=64;const ctx=canvas.getContext('2d');ctx.fillStyle='#657d92';ctx.fillRect(0,0,96,64);const stream=canvas.captureStream(12),track=stream.getVideoTracks()[0];
     const timer=setInterval(()=>{ctx.fillStyle='#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0');ctx.fillRect(0,0,96,64)},86);
     track.getSettings=()=>({displaySurface:scenario==='monitor'?'monitor':scenario==='window'?'window':scenario==='unknown'?undefined:'browser'});
     track.getCaptureHandle=()=>scenario==='self'?{origin:location.origin,handle:window.__own}:scenario==='external'?{origin:'https://example.com',handle:'external'}:null;
     const stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);window.__stopped++;stop()};
     return stream;
   }});
   const draw=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(source,...rest){if(source instanceof HTMLVideoElement&&document.body.classList.contains('diamond-frame-capture-hide-chat')&&getComputedStyle(document.getElementById('aiPanel')).visibility==='hidden')window.__framesHidden++;return draw.call(this,source,...rest)};
 });
 await page.route('**/*',route=>route.request().resourceType()==='media'||/tiktok\.com/.test(route.request().url())?route.abort():route.continue());
 await page.route('**/api/assistant',route=>{calls.push(route.request().postDataJSON());return route.fulfill({json:{answer:'Selected QA reply '+calls.at(-1).message}})});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#siteDiamond-launcher').waitFor();await page.locator('#aiLaunch').click();
 const launcher=page.locator('#siteDiamond-launcher'),selected=page.locator('#siteDiamond-selected'),stop=page.locator('#siteDiamond-stopScreen'),notice=page.locator('#siteSelectedCaptureNotice'),prompt=page.locator('#aiPrompt');
 const choose=async scenario=>{await page.evaluate(s=>window.__scenario=s,scenario);await launcher.click();await selected.click()};
 const send=async message=>{await prompt.fill(message);await prompt.press('Enter');await page.getByText('Selected QA reply '+message,{exact:true}).waitFor()};
 await choose('cancel');await page.getByText('Browser tab sharing was cancelled.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.__picker),1);assert.deepEqual(await page.evaluate(()=>window.__opts),{audio:false,monitorTypeSurfaces:'include',surfaceSwitching:'exclude'});assert.equal(calls.length,0);
 await choose('self');await page.getByText(/Could not safely isolate this website/).waitFor();assert.equal(await page.evaluate(()=>window.__picker),2);assert.equal(await page.evaluate(()=>window.__stopped),1);assert.equal(calls.length,0);
 await choose('unknown');await page.getByText(/did not identify the selected surface/).waitFor();assert.equal(await page.evaluate(()=>window.__stopped),2);
 await choose('external');await notice.waitFor();assert.match(await notice.textContent(),/other browser tab/);assert.match(await notice.textContent(),/private data/);assert.equal(calls.length,0);
 await send('external browser snapshot');assert.equal(calls.at(-1).screenShareActive,true);assert.match(calls.at(-1).screenImage,/^data:image\/jpeg;base64,/);assert.match(calls.at(-1).screenContext,/external-tab/);
 await launcher.click();await stop.click();assert(await notice.isHidden());
 for(const scenario of ['window','monitor']){await choose(scenario);await notice.waitFor();assert.match(await notice.textContent(),scenario==='monitor'?/entire screen/:/window/);const previous=calls.length;await send(scenario+' snapshot');assert.equal(calls.length,previous+1);assert.equal(calls.at(-1).screenShareActive,true);assert.match(calls.at(-1).screenImage,/^data:image\/jpeg;base64,/);assert.equal(await page.evaluate(()=>document.body.classList.contains('diamond-frame-capture-hide-chat')),false);await launcher.click();await stop.click();}
 assert.equal(await page.evaluate(()=>window.__framesHidden),2);assert.equal(await page.evaluate(()=>window.__picker),6);assert.equal(await page.evaluate(()=>window.__stopped),5);
 await send('after stop');assert.equal(calls.at(-1).screenShareActive,false);assert.equal(calls.at(-1).screenImage,undefined);
 assert(!await page.evaluate(()=>JSON.stringify(Object.entries(localStorage)).includes('data:image/jpeg;base64')||JSON.stringify(Object.entries(sessionStorage)).includes('data:image/jpeg;base64')));
 console.log('PASS chooser opens without Element Capture; unsupported self/unknown surface fails closed; explicitly chosen external tab/window/monitor one-frame captures, broader surface hides Diamond chat, no audio/auto send/storage, stop clears.');
}finally{await browser.close()}
