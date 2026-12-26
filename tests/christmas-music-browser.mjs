import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {existsSync,statSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const origin='https://diamondsite.pages.dev',root=process.cwd(),prefs='diamondsite-christmas-music-v1';
const browser=await chromium.launch({headless:true,...(process.env.DIAMOND_CHROMIUM_BINARY?{executablePath:process.env.DIAMOND_CHROMIUM_BINARY}:{}),args:['--no-sandbox','--autoplay-policy=user-gesture-required']});
const wav=readFileSync(join(root,'assets/diamond-winter-lanterns.wav'));
assert.equal(wav.toString('ascii',0,4),'RIFF');
assert.equal(wav.toString('ascii',8,12),'WAVE');
assert.equal(wav.readUInt32LE(24),24000);
assert.equal(wav.readUInt16LE(34),16);
assert(wav.length>2e6);
async function ctx(width,height,calendar='2026-12-25T18:00:00Z'){
 const context=await browser.newContext({viewport:{width,height},timezoneId:'America/Chicago',serviceWorkers:'block'});
 const loads=[];await context.addInitScript(({calendar})=>{
  const DateReal=Date,base=DateReal.now(),offset=DateReal.parse(calendar)-base;
  window.Date=class extends DateReal{constructor(...args){super(...(args.length?args:[DateReal.now()+offset]))}static now(){return DateReal.now()+offset}};
  const RealAudioContext=window.AudioContext;
  if(RealAudioContext){
   window.AudioContext=class extends RealAudioContext{
    constructor(...args){super(...args);window.diamondTestContext=this}
    createGain(){const g=super.createGain();window.diamondTestGain=g;return g}
    createBufferSource(){const n=super.createBufferSource();window.diamondTestBuffer=n;return n}
   };
  }
 },{calendar});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin!==origin)return route.fulfill({status:404,body:''});
  if(u.pathname==='/assets/diamond-winter-lanterns.wav'){loads.push(u.href);return route.fulfill({path:join(root,u.pathname),contentType:'audio/wav'});}
  if(u.pathname.startsWith('/api/'))return route.fulfill({status:200,json:{results:[],sources:[]}});
  const f=join(root,u.pathname==='/'?'index.html':u.pathname==='/private'?'private.html':u.pathname);if(existsSync(f)&&statSync(f).isFile())return route.fulfill({path:f});return route.fulfill({status:404,body:''});
 });
 return {context,loads};
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const view=async (page)=>{await page.goto(origin+'/');await page.waitForFunction(()=>document.documentElement.dataset.diamondScene==='christmas');await page.locator('#diamondChristmasMusic').waitFor({state:'visible'});};
const play=async page=>{
 const button=page.locator('#diamondChristmasMute');if(await button.textContent()!=='Mute')await button.click();
 await page.waitForFunction(()=>document.getElementById('diamondChristmasMusic')?.dataset.playing==='true',{},{timeout:10000});
};
const paused=page=>page.waitForFunction(()=>document.getElementById('diamondChristmasMusic')?.dataset.playing==='false');
try{
 for(const [w,h] of [[1440,900],[390,844]]){
  const {context,loads}=await ctx(w,h),page=await context.newPage();
  await view(page);
  assert.equal(await page.locator('html').getAttribute('data-live-background'),'diamond');
  const metrics=await page.evaluate(()=>{
   const p=document.querySelector('#diamondChristmasMusic'),f=document.getElementById('searchForm'),tree=document.querySelector('.diamond-evergreen-left'),right=document.querySelector('.diamond-evergreen-right'),santa=document.querySelector('.diamond-santa-sleigh'),star=document.querySelector('.diamond-shooting-star');
   const box=e=>{const r=e.getBoundingClientRect();return [r.width,r.height,r.left,r.top,r.bottom]};
   return {panel:box(p),form:box(f),tree:box(tree),right:box(right),santa:box(santa),starAnimation:getComputedStyle(star).animationName,treeAnimation:getComputedStyle(tree).animationName,scrollWidth:document.documentElement.scrollWidth,width:innerWidth,gain:document.getElementById('diamondChristmasVolume').value,select:document.getElementById('diamondChristmasMusicMode').value}
  });
  assert(metrics.panel[3]>=metrics.form[4]-1&&metrics.panel[3]-metrics.form[4]<=20);assert(Math.abs(metrics.panel[0]-metrics.form[0])<2&&Math.abs(metrics.panel[2]-metrics.form[2])<2);
  assert.equal(metrics.gain,'10');assert.equal(metrics.select,'continue');assert(metrics.scrollWidth<=metrics.width+2);assert(metrics.tree[0]>140&&metrics.tree[1]>220&&metrics.right[0]>100);assert(metrics.santa[0]>140);assert.equal(metrics.starAnimation,'diamond-shooting-star');assert.equal(metrics.treeAnimation,'diamond-fir-sway');
  // Browser with user-gesture autoplay policy must not download/play before consent.
  assert.equal(loads.length,0);
  assert.equal(await page.locator('#diamondChristmasMusic').getAttribute('data-playing'),'false');
  await page.screenshot({path:'/tmp/diamond-christmas-'+w+'.png'});
  await play(page);
  const a=page.locator('#diamondChristmasTrack');
  const data=await a.evaluate(e=>({duration:e.duration,loop:e.loop,paused:e.paused,time:e.currentTime}));assert(data.duration>45&&data.duration<49);assert.equal(data.loop,true);assert.equal(data.paused,false);
  assert.equal(await page.evaluate(()=>window.diamondTestContext.state),'running');
  assert(Math.abs(await page.evaluate(()=>window.diamondTestGain.gain.value)-.1)<.015);
  const start=await a.evaluate(e=>e.currentTime);await sleep(450);assert(await a.evaluate(e=>e.currentTime)>start);
  // Actual audio element looping across the end.
  await a.evaluate(e=>{e.currentTime=e.duration-.15});await sleep(550);assert(await a.evaluate(e=>e.currentTime)<1.5);assert.equal(await a.evaluate(e=>e.paused),false);
  // Internal browser tabs/search mode leave the homepage, but keep sound by default.
  await page.evaluate(()=>{document.body.classList.remove('browser-newtab-mode');document.body.classList.add('browser-search-mode')});
  await page.locator('#diamondChristmasMusic').waitFor({state:'hidden'});
  assert.equal(await a.evaluate(e=>e.paused),false);
  assert.equal(await page.locator('#diamondChristmasMusic').evaluate(e=>e.classList.contains('diamond-christmas-floating')),false);
  await page.evaluate(()=>{document.body.classList.remove('browser-search-mode');document.body.classList.add('browser-mode')});
  assert.equal(await page.locator('#diamondChristmasMusic').isVisible(),false);
  assert.equal(await a.evaluate(e=>e.paused),false);
  await page.evaluate(()=>{document.body.classList.remove('browser-mode');document.body.classList.add('browser-newtab-mode')});
  await page.locator('#diamondChristmasMusic').waitFor({state:'visible'});
  await page.locator('#diamondChristmasMusicMode').selectOption('home');
  await page.evaluate(()=>{document.body.classList.remove('browser-newtab-mode');document.body.classList.add('browser-search-mode')});
  await paused(page);assert.equal(await a.evaluate(e=>e.paused),true);
  assert.equal(await page.locator('#diamondChristmasMusic').isVisible(),false);
  await page.evaluate(()=>{document.body.classList.remove('browser-search-mode');document.body.classList.add('browser-newtab-mode')});
  await page.locator('#diamondChristmasMusic').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.getElementById('diamondChristmasMusic').dataset.playing==='true');
  // User-selectable volume affects real WebAudio gain, not visual state only.
  await page.locator('#diamondChristmasVolume').fill('23');await sleep(150);
  assert(Math.abs(await page.evaluate(()=>window.diamondTestGain.gain.value)-.23)<.02);
  await page.locator('#diamondChristmasMusicMode').selectOption('off');await paused(page);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).behavior,prefs),'off');
  await page.reload();await page.waitForFunction(()=>document.getElementById('diamondChristmasMusic')?.dataset.playing==='false');
  assert.equal(await page.locator('#diamondChristmasMusicMode').inputValue(),'off');
  assert.equal(await page.locator('#diamondChristmasVolume').inputValue(),'23');
  await page.locator('#diamondChristmasMute').click();await page.waitForFunction(()=>document.getElementById('diamondChristmasMusic').dataset.playing==='true');
  assert.equal(await page.locator('#diamondChristmasMusicMode').inputValue(),'home');
  await page.locator('#diamondChristmasMute').click();await paused(page);
  await page.reload();await page.waitForFunction(()=>document.getElementById('diamondChristmasMusic')?.dataset.playing==='false');
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).muted,prefs),true);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('.diamond-santa-sleigh').evaluate(e=>getComputedStyle(e).animationName),'none');
  assert.equal(await page.locator('.diamond-shooting-star').first().evaluate(e=>getComputedStyle(e).animationName),'none');
  await context.close();console.log('PASS Christmas scene/player',w,JSON.stringify(metrics));
 }
 const {context}=await ctx(1000,780),p1=await context.newPage();await view(p1);await play(p1);
 const p2=await context.newPage();await view(p2);await p2.locator('#diamondChristmasMute').click();
 await p2.waitForFunction(()=>document.getElementById('diamondChristmasMusicStatus').textContent.includes('another DiamondSite tab'));
 assert.equal(await p1.locator('#diamondChristmasTrack').evaluate(e=>e.paused),false);
 assert.equal(await p2.locator('#diamondChristmasMusic').getAttribute('data-playing'),'false');
 await p1.close();await p2.locator('#diamondChristmasMute').click();await p2.waitForFunction(()=>document.getElementById('diamondChristmasMusic').dataset.playing==='true');
 // Preference change away from DIAMOND stops audio.
 await p2.evaluate(()=>{document.documentElement.dataset.liveBackground='weather'});
 await p2.locator('#diamondChristmasMusic').waitFor({state:'hidden'});assert.equal(await p2.locator('#diamondChristmasTrack').evaluate(e=>e.paused),true);
 await context.close();console.log('PASS exclusive cross-tab playback, handoff and explicit background preference');
 // Mobile-media policy simulation: a genuinely unlocked AudioContext
 // decodes the real local audio, loops it and obeys the exact same settings.
 const {context:fallback,loads:fallbackLoads}=await ctx(390,844);
 await fallback.addInitScript(()=>{HTMLMediaElement.prototype.play=function(){return Promise.reject(new DOMException("Gesture restricted media element","NotAllowedError"))}});
 const fp=await fallback.newPage();await view(fp);assert.equal(fallbackLoads.length,0);
 await play(fp);
 assert.equal(await fp.evaluate(()=>window.diamondTestContext.state),'running');
 const buffer=await fp.evaluate(()=>({duration:window.diamondTestBuffer.buffer.duration,loop:window.diamondTestBuffer.loop}));
 assert(buffer.duration>45&&buffer.duration<49);assert.equal(buffer.loop,true);
 assert(Math.abs(await fp.evaluate(()=>window.diamondTestGain.gain.value)-.1)<.015);
 assert.equal(await fp.locator('#diamondChristmasTrack').evaluate(e=>e.paused),true);
 await fp.locator('#diamondChristmasMusicMode').selectOption('off');await paused(fp);
 assert.equal(await fp.locator('#diamondChristmasMusic').getAttribute('data-playing'),'false');
 await fallback.close();console.log('PASS explicit gesture, genuine decoded looping AudioBuffer fallback after media-element policy rejection');
 const {context:ordinary,loads:ordinaryLoads}=await ctx(390,844,'2026-12-26T18:00:00Z'),q=await ordinary.newPage();
 await q.goto(origin+'/');await q.waitForFunction(()=>!!document.documentElement.dataset.diamondScene);
 assert.notEqual(await q.locator('html').getAttribute('data-diamond-scene'),'christmas');
 assert.equal(await q.locator('#diamondChristmasMusic').isVisible(),false);assert.equal(ordinaryLoads.length,0);await ordinary.close();
 console.log('PASS original instrumental hidden/not downloaded outside Christmas');
}finally{await browser.close()}
