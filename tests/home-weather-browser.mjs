import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'America/Chicago'}),page=await context.newPage();
 await context.addCookies([{name:'weather_qa_identity',value:'synthetic',url:base}]);
 await page.addInitScript(()=>{window.__geoRequested=0;Object.defineProperty(navigator.geolocation,'getCurrentPosition',{value:(ok,fail)=>{window.__geoRequested++;fail({code:1,message:'Permission denied'})}})});
 await page.route('**/*',route=>route.request().resourceType()==='media'||/tiktok\.com/.test(route.request().url())?route.abort():route.continue());
 let count=0;await page.route('**/api/weather',async route=>{count++;const data=route.request().postDataJSON();assert.equal(route.request().method(),'POST');assert(!new URL(route.request().url()).search);assert(!((await route.request().allHeaders()).cookie||'').includes('weather_qa_identity'));
 if(data.lon===-95.8)return route.fulfill({status:503,json:{error:'Weather temporarily unavailable.'}});const rain=data.lon===-95.4;return route.fulfill({json:{location:rain?'Houston, TX':'Dallas, TX',temperatureC:20,description:rain?'Light Rain':'Clear',condition:rain?'rain':'clear',basis:rain?'observation':'hourly-forecast',isDaytime:true,asOf:new Date().toISOString(),source:'National Weather Service'}})});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#homeClockTime').waitFor();await page.waitForFunction(()=>document.getElementById('homeClockTime').textContent!=='—');
 assert.match(await page.locator('#homeClockZone').textContent(),/America\/Chicago/);assert.equal(count,0);assert.equal(await page.evaluate(()=>window.__geoRequested),0);
 const boxes=()=>page.evaluate(()=>['homeWeather','searchForm','homeClock'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
 let [w,s,c]=await boxes();assert(w.x+w.w<=s.x+1&&s.x+s.w<=c.x+1,'Desktop side weather, search and time');assert(w.w>=180&&c.w>=180&&w.h>=110&&c.h>=110);
 await page.locator('#homeWeatherChoices summary').click();await page.getByRole('button',{name:'Use my location'}).click();assert.equal(await page.evaluate(()=>window.__geoRequested),1);assert.equal(count,0);
 assert.match(await page.locator('#homeWeatherStatus').textContent(),/Choose a city/);
 await page.locator('#homeWeatherCity').selectOption('Houston, TX');await page.waitForFunction(()=>document.body.dataset.homeWeather==='rain');
 assert.equal(await page.locator('#homeWeatherTemp').textContent(),'68°F');assert.match(await page.locator('#homeWeatherStatus').textContent(),/Observed/);
 const rainBg=await page.evaluate(()=>getComputedStyle(document.getElementById('homeWeatherBackdrop')).backgroundImage);const rain=await page.evaluate(()=>{const el=document.getElementById('homeWeatherBackdrop'),r=el.getBoundingClientRect(),p=getComputedStyle(el,'::before');return{width:r.width,height:r.height,animation:p.animationName,opacity:Number(p.opacity)}});assert(rain.width>=1400&&rain.height>=880&&rain.animation==='diamond-rain-layer'&&rain.opacity>.2);
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('homeWeatherBackdrop'),'::before').animationName),'none');
 await page.locator('#homeWeatherChoices summary').click();await page.locator('#homeWeatherCity').selectOption('Dallas, TX');await page.waitForFunction(()=>document.body.dataset.homeWeather==='clear');
 assert.notEqual(await page.evaluate(()=>getComputedStyle(document.getElementById('homeWeatherBackdrop')).backgroundImage),rainBg);assert.match(await page.locator('#homeWeatherStatus').textContent(),/Hourly forecast/);
 await page.setViewportSize({width:390,height:844});[w,s,c]=await boxes();assert(w.x<c.x&&Math.abs(w.y-c.y)<30&&s.y>=Math.max(w.y+w.h,c.y+c.h)-1,'Mobile weather/time above full width composer');
 await page.locator('#homeWeatherChoices summary').click();await page.locator('#homeWeatherCity').selectOption('Katy, TX');await page.waitForFunction(()=>document.getElementById('homeWeatherDesc').textContent==='Weather unavailable');assert.equal(await page.locator('body').getAttribute('data-home-weather'),null);
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.getElementById('homeClockTime').textContent!=='—');assert.equal(count,3);assert.equal(await page.evaluate(()=>window.__geoRequested),0);assert(!await page.evaluate(()=>Object.keys(localStorage).some(k=>/weather-location|weather-coordinates/.test(k))));
 const actual=await page.request.post(base+'/api/weather',{data:{lat:29.8,lon:-95.4},timeout:20000});const payload=await actual.json();console.log('Live Houston NOAA result:',actual.status(),JSON.stringify(payload));assert([200,503].includes(actual.status()));assert.match(actual.headers()['cache-control'],/no-store/);if(actual.ok())assert(Number.isFinite(payload.temperatureC)&&payload.source==='National Weather Service');
 console.log('PASS weather opt-in, location denial fallback, city selection, live condition background, reduced motion, mobile/desktop composer geometry, timezone, failure and no location restore.');
}finally{await browser.close()}
