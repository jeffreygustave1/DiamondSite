import assert from 'node:assert/strict';
import {readFileSync,existsSync,lstatSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {privateFixture} from './member-private.test.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_PATH||'playwright');
const portable=process.env.DIAMOND_CHROMIUM_MODULE?(await import(process.env.DIAMOND_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch(portable?{headless:true,executablePath:await portable.executablePath(),args:portable.args.filter(x=>!x.includes('disable-web-security')&&!x.includes('disable-site-isolation')&&!x.includes('IsolateOrigins'))}:{headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
const f=await privateFixture(),SITE='https://diamondsite.pages.dev',root=resolve(new URL('../..',import.meta.url).pathname),canonical=process.env.DIAMOND_CANONICAL_ASSETS;
f.db.raw.exec(readFileSync(root+"/community/release/fixtures/0006_community_erasure.sql","utf8"));dbPhoto();
function dbPhoto(){f.db.raw.exec(readFileSync(new URL("./fixtures/0007_member_profile_photos.sql",import.meta.url),"utf8"));}
Object.assign(f.env,{COMMUNITY_ERASURE_SCHEMA_READY:"true",COMMUNITY_ERASURE_READY:"true",COMMUNITY_PROFILE_PHOTOS_READY:"true"});
delete f.env.COMMUNITY_PRIVATE_MODERATOR_ACCOUNTS;
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.gif':'image/gif','.png':'image/png','.json':'application/json','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp','.jpg':'image/jpeg'};
async function device(cookie,dims){
 const context=await browser.newContext({viewport:dims,isMobile:dims.width<600,hasTouch:dims.width<600,reducedMotion:'reduce'}),operations=[];
 const split=cookie.indexOf('=');await context.addCookies([{name:cookie.slice(0,split),value:cookie.slice(split+1),domain:'diamondsite.pages.dev',path:'/',secure:true,httpOnly:true,sameSite:'Strict'}]);
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin==='https://diamondchat.pages.dev'&&canonical&&['/diamond-composer.js','/diamond-composer.css'].includes(u.pathname))return route.fulfill({contentType:mime[extname(u.pathname)],body:readFileSync(canonical+u.pathname)});
  if(u.origin!==SITE)return route.abort();
  if(u.pathname==="/community/home-bridge.js"&&process.env.DIAMOND_HOME_BRIDGE_FIXTURE)return route.fulfill({contentType:"text/javascript",body:readFileSync(process.env.DIAMOND_HOME_BRIDGE_FIXTURE)});
  if(u.pathname==='/api/community'&&req.method()==='POST'){
   const headers=await req.allHeaders(),body=JSON.parse(req.postData()),r=await f.call(body.action,Object.fromEntries(Object.entries(body).filter(([k])=>k!=='action')),headers.cookie||'',SITE,f.env,{origin:headers.origin,'x-diamond-community':headers['x-diamond-community'],'content-type':headers['content-type']});
   operations.push(body.action);return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()});
  }
  if(u.pathname.startsWith('/api/'))return route.fulfill({status:404});
  const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(path.startsWith(root+'/')&&existsSync(path)&&lstatSync(path).isFile()&&mime[extname(path)])return route.fulfill({contentType:mime[extname(path)],body:readFileSync(path)});return route.fulfill({status:404});
 });
 const page=await context.newPage();page.on('dialog',d=>d.accept());await page.goto(SITE+'/',{waitUntil:'domcontentloaded'});const frame=page.frameLocator('#homeGlobalCommunity');await frame.locator('#composer[data-locked=false]').waitFor();return {context,page,frame,operations,mobile:dims.width<600};
}
try{
 let b=await device(f.b,{width:1366,height:900}),a;
 await b.page.locator('#homeCommunityAccountLogo').click();
 await b.frame.locator('#showSettings').click();await b.frame.locator('#profilePhotoSettings').waitFor();
 await b.frame.locator('#profilePhotoFile').setInputFiles(new URL('./fixtures/synthetic-profile-photo.png',import.meta.url).pathname);
 await b.frame.locator('#profilePhotoPreview').waitFor();assert.equal(await b.frame.locator('#profilePhotoSave').isDisabled(),true);
 await b.frame.locator('#profilePhotoConsent').check();await b.frame.locator('#profilePhotoSave').click();await b.frame.getByText('Community profile picture saved.',{exact:true}).waitFor();
 await b.frame.locator('#profilePhotoCurrent').click();await b.frame.locator('#profilePhotoPreview').waitFor();assert.equal(await b.frame.locator('#profilePhotoPreview').evaluate(img=>img.complete&&img.naturalWidth===160),true);
 await b.frame.locator('#cancelProfile').click();await b.frame.locator('#composer[data-locked=false]').waitFor();
 await b.frame.locator('#message').fill('Synthetic Global profile click');await b.frame.locator('#message').press('Enter');await b.frame.getByText('Synthetic Global profile click',{exact:true}).waitFor();await b.context.close();
 a=await device(f.a,{width:1366,height:900});
 const select=async(d,mode)=>{await d.page.bringToFront();const button=d.page.locator('[data-community-preview-view="'+mode+'"]');
  if(d.mobile&&process.env.DIAMOND_MOBILE_FRAME_ONLY==="1"){await d.page.evaluate(mode=>document.getElementById("homeGlobalCommunity").contentWindow.postMessage({type:"diamond-community:view",view:mode},location.origin),mode);}
  else if(d.mobile){await button.scrollIntoViewIfNeeded();await d.page.waitForTimeout(250);const rect=await button.boundingBox();assert.ok(rect);await d.page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);}
  else await button.click();
  try{await d.frame.locator('#'+mode+'Panel').waitFor({timeout:10000});}catch(e){console.log('fixture view diagnostic',mode,await d.page.evaluate(()=>({hidden:document.hidden,selected:[...document.querySelectorAll('[data-community-preview-view]')].map(x=>[x.dataset.communityPreviewView,x.getAttribute('aria-selected')])})),await d.frame.locator('#status').textContent(),d.operations);throw e;}
 };
 await a.frame.locator('.community-message').filter({hasText:'Synthetic Global profile click'}).getByRole('button',{name:'View profile of Beta',exact:true}).click();await a.frame.locator('#profileCard').waitFor();
 assert.equal(await a.page.locator('[data-community-preview-view="members"]').getAttribute('aria-selected'),'true');
 await a.frame.getByRole('button',{name:'View profile picture',exact:true}).click();await a.frame.locator('.community-member-picture').waitFor();assert.equal(await a.frame.locator('.community-member-picture').evaluate(img=>img.complete&&img.naturalWidth===160),true);
 await a.frame.getByRole('button',{name:'Close picture',exact:true}).click();await a.frame.getByRole('button',{name:'Add friend',exact:true}).click();
 await a.frame.locator('#profileBody').getByText('outgoing request',{exact:true}).waitFor();await a.context.close();
 b=await device(f.b,{width:390,height:844});await select(b,'members');await b.frame.getByRole('button',{name:'Accept',exact:true}).click();await b.frame.locator('#friendRows').getByRole('button',{name:'View profile of Alpha',exact:true}).waitFor();await b.frame.locator('#friendRows').getByText('Friend',{exact:true}).waitFor();await b.context.close();
 a=await device(f.a,{width:1366,height:900});await select(a,'private');await a.frame.locator('#privateRows button').first().click();await a.frame.locator('#composer[data-locked=false]').waitFor();
 await a.frame.locator('#message').fill('Synthetic private browser delivery');await a.frame.locator('#message').press('Enter');await a.frame.getByText('Synthetic private browser delivery',{exact:true}).waitFor();
 await a.frame.locator('#exportPrivate').click();await a.frame.locator('#privateExportPanel').waitFor();assert.equal(JSON.parse(await a.frame.locator('#privateExportText').inputValue()).messages[0].text,'Synthetic private browser delivery');
 await a.frame.locator('#closePrivateExport').click();assert.equal(await a.frame.locator('#privateExportText').inputValue(),'');
 await a.frame.locator('#message').fill('Synthetic removable authored message');await a.frame.locator('#message').press('Enter');await a.frame.getByText('Synthetic removable authored message',{exact:true}).waitFor();
 await a.frame.locator('.community-message').filter({hasText:'Synthetic removable authored message'}).getByRole('button',{name:'Remove my message'}).click();await a.frame.getByText('Synthetic removable authored message',{exact:true}).waitFor({state:'detached'});
 await a.context.close();
 b=await device(f.b,{width:390,height:844});await select(b,'private');await b.frame.locator('#privateRows button').first().click();await b.frame.getByText('Synthetic private browser delivery',{exact:true}).waitFor();assert.equal(await b.frame.getByText('Synthetic removable authored message',{exact:true}).count(),0);assert.equal(await b.frame.getByRole('button',{name:'Remove my message'}).count(),0);
 await b.frame.locator('.community-message').filter({hasText:'Synthetic private browser delivery'}).getByRole('button',{name:'Message options'}).click();
 await b.frame.locator('.community-message-menu:not([hidden])').getByLabel('Spam').check();await b.frame.locator('.community-message-menu:not([hidden])').getByRole('button',{name:'Report',exact:true}).click();await b.frame.getByText('Private report saved. No private reviewer is currently enabled.',{exact:true}).waitFor();
 // Verify no direct call UI exposed before transport/client launch.
 await select(b,'members');await b.frame.locator('#prefix').fill('member-alpha');await b.frame.locator('#directorySearch button').click();await b.frame.locator('#memberRows').getByRole('button',{name:'View profile of Alpha',exact:true}).click();
 await b.frame.getByText('Voice and video calls are not yet available.',{exact:false}).waitFor();assert.equal(await b.frame.getByRole('button',{name:/Audio call|Video call/}).count(),0);
 await b.frame.getByRole('button',{name:'Block',exact:true}).click();await b.frame.locator('#globalPanel').waitFor();await b.context.close();
 a=await device(f.a,{width:1366,height:900});await select(a,'global');await a.frame.locator('#globalPanel').waitFor();assert.equal(await a.frame.getByText('Synthetic private browser delivery',{exact:true}).count(),0);
 await select(a,'private');await a.frame.getByText('No accepted friends yet.',{exact:true}).waitFor();assert.equal(await a.frame.locator('#privateRows button').count(),0);
 await select(a,'global');
 await a.page.locator('#homeCommunityAccountLogo').click();
 await a.frame.locator('#showPrivacy').click();await a.frame.locator('#privacyPanel').waitFor();await a.frame.locator('#privacyPreview').click();await a.frame.locator('#privacyConfirmForm').waitFor();
 assert.ok((await a.frame.locator('#privacyCounts').textContent()).includes('Nothing is removed'));
 assert.equal((await f.call('me',{},f.a)).status,200);
 await a.frame.locator('#privacyClose').click();
 await a.page.locator('#homeCommunityAccountLogo').click();
 await a.frame.locator('#showPrivacy').click();await a.frame.locator('#privacyPreview').click();await a.frame.locator('#privacyConfirmForm').waitFor();
 await a.frame.locator('#privacyConfirmText').fill('WRONG');await a.frame.locator('#privacyConfirmForm button').click();assert.equal((await f.call('me',{},f.a)).status,200);
 await a.frame.locator('#privacyConfirmText').fill('ERASE COMMUNITY');await a.frame.locator('#privacyConfirmForm button').click();
 await a.frame.getByText('Removal accepted.',{exact:false}).waitFor();assert.equal((await f.call('me',{},f.a)).status,410);

 await a.page.evaluate(()=>document.body.classList.add('browser-private-mode'));await a.page.locator('#homeGlobalCommunity').waitFor({state:'detached'});
 console.log('PASS actual signed-member inline pages (desktop real tab click, mobile '+(process.env.DIAMOND_MOBILE_FRAME_ONLY==='1'?'injected same-origin host view handoff':'real tab tap')+'):  opt-in profile picture, Global author clickable, add/accept friend, two-way private delivery, selected local export, author-only removal, owner-only Community erasure preview/confirm, block/revocation, no Global leak, InPrivate disabled, calls still appropriately unavailable.');
 await a.context.close();
}finally{await browser.close();f.db.raw.close();f.account.raw.close();}
