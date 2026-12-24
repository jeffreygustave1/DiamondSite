import assert from 'node:assert/strict';import {chromium} from 'playwright';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),calls=[];
 await page.addInitScript(()=>{window.__nativePickerCalls=0;Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{value:async()=>{window.__nativePickerCalls++;throw new DOMException('Cancelled','NotAllowedError')}})});
 await page.route('**/*',route=>route.request().resourceType()==='media'||/tiktok\.com/.test(route.request().url())?route.abort():route.continue());
 await page.route('**/api/assistant',route=>{const body=route.request().postDataJSON();calls.push(body);return route.fulfill({json:{answer:'Context test reply '+body.message}})});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.DiamondComposer);
 await page.evaluate(()=>{document.querySelector('.intro h1').textContent='CONTROLLED VISIBLE HOME TITLE';document.getElementById('query').value='SECRET FORM VALUE';const hidden=document.createElement('p');hidden.hidden=true;hidden.textContent='SECRET HIDDEN ACCOUNT TEXT';document.querySelector('.intro').append(hidden)});
 await page.locator('#aiLaunch').click();const launcher=page.locator('#siteDiamond-launcher'),live=page.locator('#siteDiamond-live'),indicator=page.locator('#siteLiveContextIndicator'),prompt=page.locator('#aiPrompt');
 const openLive=async()=>{await launcher.click();assert.match(await live.textContent(),/Current page content only/);await live.click();await indicator.waitFor({state:'visible'})};
 const send=async message=>{await prompt.fill(message);await prompt.press('Enter');await page.getByText('Context test reply '+message,{exact:true}).waitFor()};
 await openLive();assert.equal(await page.evaluate(()=>window.__nativePickerCalls),0);assert.equal(calls.length,0);
 await send('Explain the page');assert.equal(calls.length,1);assert.equal(calls[0].pageContextActive,true);assert.match(calls[0].pageContext,/CONTROLLED VISIBLE HOME TITLE/);assert(!calls[0].pageContext.includes('SECRET'));assert(!calls[0].pageContext.includes('Explain the page'));assert.equal(calls[0].screenShareActive,false);assert.equal(calls[0].screenImage,undefined);
 await launcher.click();await page.locator('#siteDiamond-stopScreen').click();assert(await indicator.isHidden());
 await send('No context now');assert.equal(calls[1].pageContextActive,false);assert.equal(calls[1].pageContext,'');
 await page.locator('#aiClose').click();await page.locator('#browserAddress').fill('https://example.com/?private=do-not-send');await page.locator('#browserAddress').press('Enter');await page.waitForFunction(()=>document.body.classList.contains('browser-mode'));
 await page.locator('#aiLaunch').click();await openLive();await page.getByText(/Cross-origin website content cannot be read directly/).waitFor();assert.equal(calls.length,2);
 await send('What is on this external page?');assert.match(calls[2].pageContext,/cannot read the cross-origin website frame directly/);assert(!calls[2].pageContext.includes('do-not-send'));assert.equal(calls[2].screenShareActive,false);assert.equal(await page.evaluate(()=>window.__nativePickerCalls),0);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});assert(await indicator.isHidden());
 await page.goto(base+'/private',{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#siteLiveContextIndicator,#siteDiamond-live').count(),0);
 console.log('PASS Allow Live directly enables bounded page text; zero native picker, no auto transmission, secret/hidden/chat excluded, stop/hidden honored, external cross-origin unreadable, no private support.');
}finally{await browser.close()}
