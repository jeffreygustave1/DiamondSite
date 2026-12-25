// Cross-app contract verification using reviewed public Cloud HTML/script and
// isolated synthetic sessions. No real sign-in or photo POST is permitted.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const [htmlPath,profileScriptPath]=process.argv.slice(2);
if(!htmlPath||!profileScriptPath)throw Error('Usage: node tests/cloud-profile-editor-browser.mjs <Cloud public index.html> <Cloud public diamond-cloud-profile.js>');
const [html,script]=await Promise.all([readFile(htmlPath),readFile(profileScriptPath)]);
const editorUrl='https://diamondcloud.pages.dev/#profile-picture-menu';
const browser=await chromium.launch({headless:true});
try{
 for(const authenticated of [false,true]){
  const context=await browser.newContext({viewport:{width:authenticated?390:1366,height:844},serviceWorkers:'block'});
  const page=await context.newPage();const writes=[],photoReads=[];
  await page.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(req.method()!=='GET'){writes.push(u.pathname);return route.abort();}
   if(u.origin!=='https://diamondcloud.pages.dev')return route.abort();
   if(u.pathname==='/')return route.fulfill({body:html,contentType:'text/html'});
   if(u.pathname==='/diamond-cloud-profile.js')return route.fulfill({body:script,contentType:'text/javascript'});
   if(u.pathname==='/api/profile/session')return route.fulfill({json:authenticated?{authenticated:true,name:'Fixture Member',diamondId:'Fixture.Member@Diamond.com'}:{authenticated:false}});
   if(u.pathname==='/identity/native-first/status')return route.fulfill({status:401,json:{authenticated:false}});
   if(u.pathname==='/identity/profile-photo'){photoReads.push(u.pathname);return route.fulfill({status:404,json:{error:'NO_PROFILE_PHOTO'}});}
   return route.abort();
  });
  await page.goto(editorUrl,{waitUntil:'domcontentloaded'});
  const profile=page.locator('#profile-settings');
  // Fragment navigation reveals the actual Cloud account disclosure in Chromium.
  await page.waitForFunction(()=>document.getElementById('profile-settings').open);
  await page.waitForFunction(expected=>document.getElementById('profile-settings').dataset.accountState===expected,authenticated?'member':'guest');
  assert(await page.locator('#profile-picture-menu').isVisible());
  if(!authenticated){assert(await page.locator('#profile-picture-menu').isDisabled());const signIn=page.locator('#profile-guest a').first();assert(await signIn.isVisible());assert.equal(await signIn.getAttribute('href'),'/sign-in?return=cloud');assert.equal(photoReads.length,0);}
  else{
   await page.locator('#profile-picture-menu').click();const upload=page.locator('#profile-picture-upload');await upload.waitFor();
   const data=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=400;canvas.height=200;const x=canvas.getContext('2d');x.fillStyle='#723';x.fillRect(0,0,200,200);x.fillStyle='#ab7';x.fillRect(200,0,200,200);return canvas.toDataURL('image/png').split(',')[1];});
   const chooserPromise=page.waitForEvent('filechooser');await upload.click();const chooser=await chooserPromise;await chooser.setFiles({name:'synthetic-crop.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
   const crop=page.locator('#profile-crop-dialog[open]');await crop.waitFor();assert(await crop.locator('#profile-crop-preview').isVisible());
   const zoom=crop.locator('#profile-crop-zoom');await zoom.fill('2');assert.equal(await zoom.inputValue(),'2');const horizontal=crop.locator('#profile-crop-horizontal'),vertical=crop.locator('#profile-crop-vertical');assert(await horizontal.isEnabled());assert(await vertical.isEnabled());await horizontal.fill('750');await vertical.fill('250');assert.equal(await horizontal.inputValue(),'750');assert.equal(await vertical.inputValue(),'250');assert(await crop.locator('#profile-crop-save').isVisible());
   await crop.locator('#profile-crop-cancel').click();await crop.waitFor({state:'hidden'});assert(photoReads.length>=1);
  }
  assert.deepEqual(writes,[]);console.log(authenticated?'Cloud deep link opens verified profile; upload opens circular live crop dialog, zoom and horizontal/vertical positioning work; canceled with zero writes.':'Cloud deep link opens guest profile with real sign-in route and no private photo read.');
  await context.close();
 }
}finally{await browser.close();}
