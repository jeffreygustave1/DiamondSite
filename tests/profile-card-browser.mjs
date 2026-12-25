import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),baseDirectory=resolve(root);
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.gif':'image/gif','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/')){res.writeHead(200,{'content-type':'application/json'}).end(url.pathname==='/api/profile-photo/account'?'{"authenticated":false}':'{}');return;}
    const target=resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
    if(target!==baseDirectory&&!target.startsWith(baseDirectory+sep))throw Error();
    if(!(await stat(target)).isFile())throw Error();
    res.writeHead(200,{'content-type':types[extname(target)]||'application/octet-stream'}).end(await readFile(target));
  }catch{res.writeHead(404).end();}
});
await new Promise((r,j)=>server.listen(0,'127.0.0.1',r).once('error',j));
const base='http://127.0.0.1:'+server.address().port;
const binary=process.env.DIAMOND_CHROMIUM_MODULE?(await import(process.env.DIAMOND_CHROMIUM_MODULE)).default:null;const browser=await chromium.launch({headless:true,...(binary?{executablePath:await binary.executablePath(),args:binary.args.filter(a=>!['--disable-web-security','--allow-running-insecure-content','--disable-site-isolation-trials'].includes(a))}:{})});
const fixtureScript=`window.fixtureIdentity=null;window.fixtureVerified=false;window.fixtureSignIn=0;window.DiamondIdentity={isSignedIn:()=>!!window.fixtureIdentity&&window.fixtureIdentity.expiresAt>Date.now(),hasVerifiedAccount:()=>window.fixtureVerified&&window.DiamondIdentity.isSignedIn(),getIdentity:()=>window.DiamondIdentity.isSignedIn()?window.fixtureIdentity:null,formatId:x=>x+'@Diamond.com',signIn:async()=>{window.fixtureSignIn++},signOut:()=>{window.fixtureIdentity=null;window.fixtureVerified=false;window.dispatchEvent(new Event('diamond:signedout'))}};`;
const fixturePhoto='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=';
try{
 const context=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});
 const page=await context.newPage();const external=[];let scopedLogoutRequests=0;page.on('request',r=>{if(new URL(r.url()).pathname==='/api/profile-photo/logout')scopedLogoutRequests++;});
 await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===base)return route.continue();
   if(u.hostname==='diamondcloud.pages.dev'&&u.pathname==='/diamond-identity.js')return route.fulfill({body:fixtureScript,contentType:'text/javascript'});
   external.push(u.hostname+u.pathname);return route.abort();
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.DiamondSiteScopedAccount?.availability()==='signedout');
 const button=page.locator('#memberAvatar'),menu=page.locator('#profilePopover'),card=page.locator('#diamondSiteAccountPreview'),photo=card.locator('.site-profile-photo'),icon=button.locator('.site-profile-photo');
 const picture=page.locator('#diamondSiteProfilePicture'),actions=page.locator('#diamondSiteProfilePictureActions'),upload=page.locator('#diamondSiteProfilePhotoEditor'),view=page.locator('#diamondSiteProfileView'),reconnect=page.locator('#diamondSiteProfileReconnect'),action=page.locator('#diamondIdMainButton'),fullId=page.locator('#diamondSiteProfileId'),viewDialog=page.locator('#diamondSiteProfileViewDialog'),viewPhoto=page.locator('#diamondSiteProfileViewPhoto');
 for(const width of [1366,820,390,320]){
   await page.setViewportSize({width,height:844});
   await button.click();await card.waitFor();assert.equal(await card.getAttribute('data-account-state'),'guest');
   const b=await button.boundingBox(),m=await menu.boundingBox(),p=await card.locator('.site-account-picture').boundingBox();
   assert(b.width>=36&&Math.abs(b.width-b.height)<1);assert(await page.locator('#browserAddress').evaluate(el=>el.getBoundingClientRect().width>50));assert(p.width>=86&&Math.abs(p.width-p.height)<1);assert(m.x>=-1&&m.x+m.width<=width+1);
   assert(await icon.evaluate(i=>i.getAttribute('src').startsWith('/assets/diamondsite-tab.gif')));assert(await upload.isHidden());assert(await view.isHidden());assert(await actions.isHidden());assert(await picture.isDisabled());assert(await reconnect.isHidden());assert(await action.isVisible());assert.equal(await action.textContent(),'Sign-in/up');assert.equal(await page.locator('#diamondSiteProfileName').textContent(),'DIAMOND ID');assert(await fullId.isHidden());
   await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>document.activeElement.id),'memberAvatar');
   console.log('Guest profile geometry',width,Math.round(b.width),Math.round(p.width),Math.round(m.width));
 }
 await page.setViewportSize({width:390,height:844});await button.click();await action.click();await page.locator('#diamondIdProviderChooser[open]').waitFor();const normalConnect=page.waitForRequest(r=>new URL(r.url()).pathname==='/api/profile-photo/connect');await page.locator('#diamondIdContinue').click();await normalConnect;assert.equal(await page.evaluate(()=>window.fixtureSignIn),0);await page.keyboard.press('Escape');
 async function setIdentity(verified,picture=fixturePhoto,expiresAt=Date.now()+60000){await page.evaluate(({verified,picture,expiresAt})=>{window.fixtureIdentity={sub:'synthetic-subject',diamondId:'Fixture.Member',name:'Fixture Member',picture,expiresAt};window.fixtureVerified=verified;window.dispatchEvent(new CustomEvent('diamond:authenticated',{detail:{...window.fixtureIdentity,accountVerified:verified}}));},{verified,picture,expiresAt});}
 await setIdentity(true);await button.click();assert.equal(await card.getAttribute('data-account-state'),'connected');assert.equal(await page.locator('#diamondSiteProfileName').textContent(),'Fixture Member');assert.equal(await fullId.textContent(),'Fixture.Member@Diamond.com');assert(await fullId.isVisible());assert(await page.locator('#diamondSiteIdentityStatus').isVisible());await photo.waitFor();await page.waitForFunction(()=>document.querySelector('#diamondSiteAccountPreview .site-profile-photo').naturalWidth>0);assert.equal(await photo.getAttribute('src'),fixturePhoto);assert.equal(await icon.getAttribute('src'),fixturePhoto);assert(await upload.isHidden());assert(await view.isHidden());assert(await reconnect.isVisible());assert(await picture.isEnabled());
 for(const width of [390,1366]){
   await page.setViewportSize({width,height:844});await picture.click();await actions.waitFor();assert.equal(await picture.getAttribute('aria-expanded'),'true');assert.deepEqual(await actions.locator('a,button').allTextContents(),['Upload my profile picture','View my profile picture']);assert(await upload.isVisible());assert.equal(await upload.getAttribute('href'),null);assert.equal(await upload.getAttribute('type'),'button');
   await view.click();await viewDialog.waitFor();assert.equal(await viewPhoto.getAttribute('src'),fixturePhoto);assert.equal(await page.locator('#diamondSiteProfileViewId').textContent(),'Fixture.Member@Diamond.com');const box=await viewDialog.locator('.site-profile-view-picture').boundingBox();assert(box.width>=180&&Math.abs(box.width-box.height)<1);await page.locator('#diamondSiteProfileViewClose').click();await viewDialog.waitFor({state:'hidden'});assert.match(await viewPhoto.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);assert(await actions.isHidden());
   if(await menu.isHidden())await button.click();
 }
 await picture.click();assert(await actions.isVisible());await button.click();await menu.waitFor({state:'hidden'});await button.click();assert(await actions.isHidden());
 await setIdentity(false);assert.equal(await card.getAttribute('data-account-state'),'connected');assert(await upload.isHidden());assert(await view.isHidden());assert(await picture.isEnabled());assert(await reconnect.isVisible());assert.match(await photo.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);assert.equal(await page.locator('#diamondSiteProfileName').textContent(),'Fixture Member');assert.equal(await fullId.textContent(),'Fixture.Member@Diamond.com');assert(await fullId.isVisible());assert(await page.locator('#diamondSiteIdentityStatus').isVisible());
 assert.equal(await action.textContent(),'Sign-in/up');await action.click();await page.locator('#diamondIdProviderChooser[open]').waitFor();assert.equal(await page.locator('#diamondIdContinue').textContent(),'Continue with DIAMOND');const cachedConnect=page.waitForRequest(r=>new URL(r.url()).pathname==='/api/profile-photo/connect');await page.locator('#diamondIdContinue').click();const connectRequest=await cachedConnect;assert.equal(connectRequest.postDataJSON().expectedSub,'synthetic-subject');assert.equal(await page.evaluate(()=>window.fixtureSignIn),0);await page.keyboard.press('Escape');if(await menu.isHidden())await button.click();
 await setIdentity(true,'https://untrusted.test/nonpublic-photo.png');assert.match(await photo.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);assert(!external.some(x=>x.includes('nonpublic-photo')));await picture.click();assert(await upload.isVisible());await view.click();await viewDialog.waitFor();assert.match(await viewPhoto.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);await page.locator('#diamondSiteProfileViewClose').click();if(await menu.isHidden())await button.click();
 await setIdentity(true,'data:image/svg+xml;base64,PHN2Zz4=');assert.match(await photo.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);
 await setIdentity(true,fixturePhoto,Date.now()+4000);await picture.click();await view.click();await viewDialog.waitFor();await page.waitForFunction(()=>document.getElementById('diamondSiteAccountPreview').dataset.accountState==='guest');await viewDialog.waitFor({state:'hidden'});assert(await upload.isHidden());assert(await reconnect.isHidden());assert(await fullId.isHidden());assert.match(await photo.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);assert.match(await viewPhoto.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);assert.equal(await action.textContent(),'Sign-in/up');
 await setIdentity(true);if(await menu.isHidden())await button.click();await picture.click();await view.click();await viewDialog.waitFor();await page.evaluate(()=>window.DiamondIdentity.signOut());await viewDialog.waitFor({state:'hidden'});assert.equal(await card.getAttribute('data-account-state'),'guest');assert(await upload.isHidden());assert.match(await icon.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);assert.match(await viewPhoto.getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);
 assert(await page.locator('#profilePopover [data-browser-action="history"]').count());assert.equal(scopedLogoutRequests,0,'legacy SDK signout must not revoke separate scoped session');
 console.log('Exact Sign-in/up label, guest DIAMOND ID, verified full ID, member-only picture actions, enlarged own picture/fallback, revoked image on logout/expiry, local crop action, preserved browser menu PASS.');
 await context.close();
 if(process.argv[2]){
   const sdk=await readFile(process.argv[2],'utf8'),cached=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   const p=await cached.newPage();await p.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===base)return route.continue();if(u.hostname==='diamondcloud.pages.dev'&&u.pathname==='/diamond-identity.js')return route.fulfill({body:sdk,contentType:'text/javascript'});return route.abort();});
   await p.goto(base,{waitUntil:'domcontentloaded'});
   await p.evaluate(()=>sessionStorage.setItem('diamond.identity.v1',JSON.stringify({sub:'synthetic-live-sdk-reload',name:'Fixture Member',diamondId:'fixture.member',picture:'data:image/png;base64,AAAA',expiresAt:Date.now()+60000})));
   await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.DiamondSiteScopedAccount?.availability()==='signedout');await p.locator('#memberAvatar').click();
   assert.equal(await p.locator('#diamondSiteAccountPreview').getAttribute('data-account-state'),'connected');
   assert.equal(await p.locator('#diamondSiteProfileName').textContent(),'Fixture Member');assert.equal(await p.locator('#diamondSiteProfileId').textContent(),'fixture.member@Diamond.com');assert(await p.locator('#diamondSiteProfileId').isVisible());
   assert(await p.locator('#diamondSiteProfilePicture').isEnabled());assert(await p.locator('#diamondSiteProfileReconnect').isVisible());assert(await p.locator('#diamondSiteProfilePhotoEditor').isHidden());await p.locator('#diamondSiteProfilePicture').click();assert.deepEqual(await p.locator('#diamondSiteProfilePictureActions button').allTextContents(),['Upload my profile picture','View my profile picture']);await p.locator('#diamondSiteProfileView').click();await p.locator('#diamondSiteProfileViewDialog[open]').waitFor();assert(await p.locator('#diamondSiteProfileViewStatus').isVisible());assert.match(await p.locator('#diamondSiteProfileViewPhoto').getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);await p.locator('#diamondSiteProfileViewClose').click();assert.equal(await p.locator('#diamondSiteIdentityStatus').evaluate(el=>el.hidden),false);assert.match(await p.locator('#diamondSiteProfilePicture img').getAttribute('src'),/^\/assets\/diamondsite-tab\.gif/);
   assert.equal(await p.evaluate(()=>DiamondIdentity.hasVerifiedAccount()),false);await p.evaluate(()=>DiamondIdentity.signOut());
   assert.equal(await p.locator('#diamondSiteProfileName').textContent(),'DIAMOND ID');assert(await p.locator('#diamondSiteProfileId').isHidden());
   console.log('Actual public SDK restored display-only cached identity on Chromium reload; reauthentication required for private actions. PASS');await cached.close();
 }
 const transient=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),t=await transient.newPage();
 let failing=true;
 await t.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===base&&u.pathname==='/api/profile-photo/account'){return failing?route.fulfill({status:503,body:'{}',contentType:'application/json'}):route.fulfill({body:'{"authenticated":false}',contentType:'application/json'});}if(u.origin===base)return route.continue();if(u.hostname==='diamondcloud.pages.dev'&&u.pathname==='/diamond-identity.js')return route.fulfill({body:fixtureScript,contentType:'text/javascript'});return route.abort();});
 await t.goto(base+'/?diamond_profile=not-connected&diamond_profile_reason=browser-context',{waitUntil:'domcontentloaded'});
 await t.locator('#profilePopover').waitFor({state:'visible'});
 assert.equal(await t.locator('#diamondSiteAccountPreview').getAttribute('data-account-state'),'checking');
 assert.equal(await t.locator('#diamondIdMainButton').textContent(),'Checking DIAMOND ID…');
 await t.waitForFunction(()=>window.DiamondSiteScopedAccount?.availability()==='unavailable',{},{timeout:15000});
 assert.equal(await t.locator('#diamondSiteAccountPreview').getAttribute('data-account-state'),'unavailable');
 assert.equal(await t.locator('#diamondIdMainButton').textContent(),'Retry DIAMOND session');
 assert.match(await t.locator('#diamondSiteIdentityStatus').textContent(),/different browser context/);
 assert.equal(new URL(t.url()).searchParams.has('diamond_profile_reason'),false);
 failing=false;await t.locator('#diamondIdMainButton').click();await t.waitForFunction(()=>window.DiamondSiteScopedAccount?.availability()==='signedout');
 assert.equal(await t.locator('#diamondIdMainButton').textContent(),'Sign-in/up');
 console.log('Temporary identity errors display checking and retry, never guest/signed out until confirmed; safe callback reason is scrubbed. PASS');
 await transient.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
