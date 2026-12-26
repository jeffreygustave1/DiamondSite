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
 if(cookie){const split=cookie.indexOf('=');await context.addCookies([{name:cookie.slice(0,split),value:cookie.slice(split+1),domain:'diamondsite.pages.dev',path:'/',secure:true,httpOnly:true,sameSite:'Strict'}]);}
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
 const page=await context.newPage();await page.clock.install();page.on('dialog',d=>d.accept());await page.goto(SITE+'/',{waitUntil:'domcontentloaded'});const frame=page.frameLocator('#homeGlobalCommunity');await frame.locator('#composer[data-locked=false]').waitFor();return {context,page,frame,operations,mobile:dims.width<600};
}
const IS_SITE=true;

const handle='member-beta';
async function call(action,args,cookie,status){const resp=await f.call(action,args,cookie);assert.equal(resp.status,status,action+' '+await resp.clone().text());}
async function select(d,mode){
 await d.page.bringToFront();
 const tab=IS_SITE?d.page.locator('[data-community-preview-view="'+mode+'"]'):d.frame.locator('#show'+mode[0].toUpperCase()+mode.slice(1));
 if(d.mobile){await tab.scrollIntoViewIfNeeded();await tab.tap();}else await tab.click();
 await d.frame.locator('#'+mode+'Panel').waitFor({timeout:15000});
}
async function openFriend(d){
 await select(d,'members');const b=d.frame.getByRole('button',{name:'Message Beta',exact:true});
 await b.waitFor();if(d.mobile)await b.tap();else await b.click();
 await d.frame.locator('#composer[data-locked=false]').waitFor();await d.frame.locator('#messages').getByText('Synthetic private sample 55',{exact:true}).waitFor();
}
async function revoked(d){
 await d.frame.locator('#conversation').waitFor({state:'hidden'});
 assert.equal(await d.frame.locator('#messages').textContent(),'');
 assert.equal(await d.frame.locator('#message').inputValue(),'');
 assert.equal(await d.frame.locator('#privateExportText').inputValue(),'');
 assert.equal(await d.frame.locator('.community-message-menu:not([hidden])').count(),0);
 await d.frame.getByText('This private conversation is no longer accessible.',{exact:true}).waitFor();
}
try{
 await call('friend-request',{handle},f.a,201);await call('friend-accept',{handle:'member-alpha'},f.b,200);
 await call('friend-request',{handle:'member-alpha'},f.c,201);
 const a=f.db.raw.prepare('SELECT account_id FROM community_members WHERE handle=?').get('member-alpha').account_id;
 const b=f.db.raw.prepare('SELECT account_id FROM community_members WHERE handle=?').get(handle).account_id;
 const insert=f.db.raw.prepare('INSERT INTO community_messages(sender,recipient,body,created_at) VALUES(?,?,?,?)');
 for(let i=1;i<=55;i++)insert.run(b,a,'Synthetic private sample '+i,Math.floor(Date.now()/1000));
 for(const dims of [{width:1366,height:900},{width:390,height:844}]){
  // Separate simulated test windows: reset only disposable rate counters.
  f.db.raw.prepare("DELETE FROM community_rate WHERE account_id=? AND action=?").run(b,"profile");
  const d=await device(f.a,dims);await select(d,'members');
  const requests=d.frame.locator('#friendRows .row');
  await requests.first().getByRole('button',{name:'View profile of Charlie'}).waitFor();
  assert.equal(await requests.first().getByRole('button',{name:'Accept'}).count(),1);
  assert.equal(await requests.filter({hasText:'Charlie'}).getByRole('button',{name:/Message/}).count(),0);
  await openFriend(d);
  // The same 30s check must retain older history and an open report menu while permitted.
  await d.frame.locator('#older').click();await d.frame.locator('#messages').getByText('Synthetic private sample 1',{exact:true}).waitFor();
  await d.frame.locator('.community-message').filter({hasText:'Synthetic private sample 55'}).getByRole('button',{name:'Message options'}).click();
  const menu=d.frame.locator('.community-message-menu:not([hidden])');await menu.waitFor();
  const before=d.operations.filter(x=>x==='dm').length;await d.page.clock.fastForward(31000);
  await d.page.waitForTimeout(200);
  assert.equal(d.operations.filter(x=>x==='dm').length,before+1);
  assert.equal(await menu.isVisible(),true);assert.equal(await d.frame.locator('#messages').getByText('Synthetic private sample 1',{exact:true}).count(),1);
  // Turning DM permission off returns 403 and removes all private state, even with history/menu.
  await call('activate',{displayName:'Beta',consent:true,discoverable:true,dmAllowed:false},f.b,200);
  await d.page.clock.fastForward(31000);await revoked(d);
  await call('activate',{displayName:'Beta',consent:true,discoverable:true,dmAllowed:true},f.b,200);
  await openFriend(d);await d.frame.locator('#message').fill('Never send revoked draft');
  await call('friend-remove',{handle:'member-alpha'},f.b,200);
  await d.frame.locator('#message').press('Enter');await revoked(d);
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM community_messages WHERE body=?').get('Never send revoked draft').n,0);
  await call('friend-request',{handle},f.a,201);await call('friend-accept',{handle:'member-alpha'},f.b,200);
  if(dims.width===390){
   await openFriend(d);await d.frame.locator('#exportPrivate').click();await d.frame.locator('#privateExportPanel').waitFor();
   await call('block',{handle:'member-alpha'},f.b,200);
   await d.page.clock.fastForward(31000);await revoked(d);
   await call('unblock',{handle:'member-alpha'},f.b,200);
  }
  assert.equal(await d.frame.getByRole('button',{name:/Audio call|Video call/}).count(),0);
  await d.context.close();console.log('PASS '+dims.width+': accepted friend quick Message, incoming first, quiet authorized check, 403 old history/menu cleared, send denial clears unsent draft'+(dims.width===390?', block404 clears export':''));
 }
 // Guest never sees a local member relationship control. Backend rejects direct private routes.
 f.env.COMMUNITY_GUEST_ENABLED='true';f.env.COMMUNITY_GUEST_PUBLIC_SINCE=String(Math.floor(Date.now()/1000));
 const guestSession=await f.call('guest-session');assert.equal(guestSession.status,201);
 const guest=await device(guestSession.headers.get('set-cookie').split(';')[0],{width:390,height:844});await select(guest,'members');
 assert.equal(await guest.frame.getByRole('button',{name:/Message Beta|Accept friend request/}).count(),0);
 assert.equal(await guest.frame.locator('#membersLocked').isVisible(),true);
 assert.equal((await f.call('friends',{},'')).status,401);assert.equal((await f.call('call-start',{},'')).status,404);
 await guest.context.close();console.log('PASS guest Global only; private direct denied, calls disabled.');
}finally{await browser.close();f.db.raw.close();f.account.raw.close();}
