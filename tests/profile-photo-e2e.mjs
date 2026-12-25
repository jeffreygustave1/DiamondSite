import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,readdir,rm,symlink,mkdir,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {profilePhotoRequest} from '../functions/api/_profile_photo.mjs';
import {sharedCommunityStart,sharedCommunityAccount,sharedCommunityLogout,sharedCommunityStatus} from '../functions/api/_shared_community_account.mjs';
import {publicRequest} from '../functions/api/_community_release.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bot=resolve(process.argv[2]),root=resolve(new URL('..',import.meta.url).pathname),dir=await mkdtemp(join(tmpdir(),'diamond-site-profile-e2e-'));
const origin='https://diamondbot.pages.dev',site='https://diamondsite.pages.dev',cloud='https://diamondcloud.pages.dev',verified=origin+'/claims/diamond_account_verified';
let sqlite,db,browser;const RealDate=Date;let offset=0,refreshCalls=0,blockProof=null;
function wrap(native){const stmt=(sql,params=[])=>{const s=native.prepare(sql);return {bind(...a){return stmt(sql,a)},first(){return s.get(...params)??null},all(){return {results:s.all(...params)}},run(){return {meta:{changes:Number(s.run(...params).changes)}}}};};return {native,prepare:stmt,batch(statements){native.exec('BEGIN IMMEDIATE');try{const r=statements.map(s=>s.run());native.exec('COMMIT');return r;}catch(e){native.exec('ROLLBACK');throw e;}}};}
try{
 await symlink(join(bot,'node_modules'),join(dir,'node_modules'),'dir');await mkdir(join(dir,'src'));
 for(const f of await readdir(join(bot,'worker/src')))await writeFile(join(dir,'src',f),await readFile(join(bot,'worker/src',f)));
 const entry=join(dir,'src/index.ts');await writeFile(entry,(await readFile(entry,'utf8')).replace('database: env.DB,','database: env.DB.native,'));
 const bundle=join(dir,'worker.mjs');execFileSync(join(bot,'node_modules/.bin/esbuild'),[entry,'--bundle','--platform=node','--format=esm','--packages=external','--outfile='+bundle],{stdio:'ignore'});
 const {default:worker}=await import(bundle);sqlite=new DatabaseSync(join(dir,'issuer.sqlite'));sqlite.exec('PRAGMA foreign_keys=ON');for(const f of (await readdir(join(bot,'worker/migrations'))).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(await readFile(join(bot,'worker/migrations',f),'utf8'));
 // Enable only the dedicated photo client in this disposable DB fixture.
 sqlite.prepare('UPDATE oauthClient SET disabled=0 WHERE clientId=?').run('AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU');
 const issuerEnv={DB:wrap(sqlite),APP_ORIGIN:origin,BETTER_AUTH_SECRET:randomBytes(48).toString('hex'),DIAMOND_SITE_PROFILE_SCOPE_ENABLED:'1',DIAMOND_SITE_PROFILE_RENEWAL_ENABLED:'1'};
 const call=(path,options={})=>worker.fetch(new Request(origin+path,options),issuerEnv);
 const password=randomBytes(24).toString('hex');
 const signup=await call('/api/auth/sign-up/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'Fixture Member',username:'fixture_member',email:'fixture@example.invalid',password})});assert.equal(signup.status,200);
 const user=(await signup.json()).user,issuerCookie=signup.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
 sqlite.prepare('UPDATE user SET emailVerified=1 WHERE id=?').run(user.id);
 async function approve(url){
  const u=new URL(url);const res=await call('/api/auth/oauth2/authorize?'+u.searchParams,{headers:{origin,cookie:issuerCookie,accept:'application/json'}});
  const consent=new URL(res.headers.get('location')||(await res.json()).url,origin);assert.equal(consent.pathname,'/consent');
  const signed=new Set(['sig','ba_param',...consent.searchParams.getAll('ba_param')]),query=new URLSearchParams([...consent.searchParams].filter(([k])=>signed.has(k))).toString();
  const decision=await call('/api/auth/oauth2/consent',{method:'POST',headers:{origin,cookie:issuerCookie,'content-type':'application/json'},body:JSON.stringify({accept:true,oauth_query:query})});
  assert.equal(decision.status,200);return new URL((await decision.json()).url);
 }
 const verifier=randomBytes(32).toString('base64url'),callback=site+'/?diamond_auth_callback=1',client='xmc1CgdM5IByyuwAOFKOLPmvH6eBiyhc';const auth=new URL(cloud+'/identity/authorize');auth.search=new URLSearchParams({client_id:client,redirect_uri:callback,response_type:'code',scope:'openid profile',state:randomBytes(32).toString('base64url'),nonce:randomBytes(32).toString('base64url'),code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
 const ordinary=await approve(auth),normal=await call('/api/auth/oauth2/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:client,redirect_uri:callback,code:ordinary.searchParams.get('code'),code_verifier:verifier})});assert.equal(normal.status,200);const regular=await normal.json();
 db=new DatabaseSync(join(dir,'site.sqlite'));for(const migration of ['0001_scope_bff.sql','0002_scope_account_mode.sql','0003_durable_scope_session.sql'])db.exec(await readFile(join(root,'profile-photo/migrations',migration),'utf8'));
 const env={SITEPROFILE_AUTH_ENABLED:'true',SITEPROFILE_RENEWAL_ENABLED:'true',SITEPROFILE_AUTH_SECRET:randomBytes(48).toString('hex'),SITEPROFILE_AUTH_DB:wrap(db),COMMUNITY_EDGE_GUARD:{fetch:async()=>new Response(null,{status:204})}};
 const issuerFetch=async(url,options={})=>{
  const u=new URL(url);
  const routes={'/identity/token':'/api/auth/oauth2/token','/identity/userinfo':'/api/auth/oauth2/userinfo','/identity/keys':'/api/auth/jwks','/api/auth/oauth2/token':'/api/auth/oauth2/token','/api/auth/oauth2/userinfo':'/api/auth/oauth2/userinfo','/api/auth/jwks':'/api/auth/jwks','/api/identity/scoped-profile-photo':'/api/identity/scoped-profile-photo','/api/identity/scoped-profile-account':'/api/identity/scoped-profile-account','/api/identity/scoped-profile-revoke':'/api/identity/scoped-profile-revoke'};
  assert.ok(routes[u.pathname]);if(u.pathname==='/api/identity/scoped-profile-account'&&blockProof){const gate=blockProof;blockProof=null;gate.entered();await gate.release;const response=await call(routes[u.pathname],options);gate.status=response.status;return response;}if(u.pathname==='/api/auth/oauth2/token'&&options.body instanceof URLSearchParams&&options.body.get('grant_type')==='refresh_token'){refreshCalls++;await new Promise(r=>setTimeout(r,200));}return call(routes[u.pathname],options);
 };
 const bff=(url,options={})=>profilePhotoRequest(new Request(url,options),env,issuerFetch);
 const deniedStart=await bff(site+'/api/profile-photo/start',{method:'POST',headers:{origin:site,'x-diamond-profile':'1','content-type':'application/json','cf-connecting-ip':'127.0.0.1'},body:JSON.stringify({sub:user.id,accessToken:'A'.repeat(32)})});assert.equal(deniedStart.status,401);assert.equal((await deniedStart.json()).error,'VERIFIED_SESSION_REQUIRED');
 const noCookie=await bff(site+'/api/profile-photo/callback?diamond_auth_callback=1&state='+'a'.repeat(43)+'&code=fixture');assert.equal(noCookie.status,303);assert.equal(noCookie.headers.get('location'),'/?diamond_profile=not-connected&diamond_profile_reason=browser-context');
 const providerFail=await profilePhotoRequest(new Request(site+'/api/profile-photo/start',{method:'POST',headers:{origin:site,'x-diamond-profile':'1','content-type':'application/json','cf-connecting-ip':'127.0.0.1'},body:JSON.stringify({sub:user.id,accessToken:'A'.repeat(32)})}),env,async()=>new Response('{}',{status:503}));assert.equal(providerFail.status,503);assert.equal((await providerFail.json()).error,'IDENTITY_PROVIDER_UNAVAILABLE');
 let redirects=0;const redirected=await profilePhotoRequest(new Request(site+'/api/profile-photo/start',{method:'POST',headers:{origin:site,'x-diamond-profile':'1','content-type':'application/json','cf-connecting-ip':'127.0.0.1'},body:JSON.stringify({sub:user.id,accessToken:'A'.repeat(32)})}),env,async(url,opts)=>{redirects++;assert.equal(opts.redirect,'manual');assert.equal(opts.headers.get('cache-control'),'no-store');return new Response(null,{status:302,headers:{location:'https://evil.invalid'}});});assert.equal(redirected.status,503);assert.equal(redirects,1);
 const bound=await profilePhotoRequest(new Request(site+'/api/profile-photo/start',{method:'POST',headers:{origin:site,'x-diamond-profile':'1','content-type':'application/json','cf-connecting-ip':'127.0.0.1'},body:JSON.stringify({sub:user.id,accessToken:'A'.repeat(32)})}),{...env,SITEPROFILE_ISSUER:{fetch:issuerFetch}});assert.equal(bound.status,401);
 const start=await bff(site+'/api/profile-photo/start',{method:'POST',headers:{origin:site,'x-diamond-profile':'1','content-type':'application/json','cf-connecting-ip':'127.0.0.1'},body:JSON.stringify({sub:user.id,accessToken:regular.access_token})});assert.equal(start.status,200);
 const pending=start.headers.getSetCookie()[0].split(';')[0],authorizationURL=(await start.json()).authorizationURL;
 const returned=await approve(authorizationURL),authorized=await bff(returned,{headers:{cookie:pending}});
 assert.equal(authorized.status,200);assert.equal(db.prepare('SELECT refresh_sealed FROM siteprofile_session').get().refresh_sealed,null);const authority=authorized.headers.getSetCookie().find(v=>v.startsWith('__Host-ds_photo_authority=')).split(';')[0];assert.ok(authority);
 assert.equal((await bff(returned,{headers:{cookie:pending}})).status,303);
 const unauthorized=await bff(site+'/api/profile-photo',{method:'POST',headers:{origin:site,'x-diamond-profile':'1','x-diamond-expected-sub':user.id,'content-type':'image/jpeg'},body:new Uint8Array([1,2])});assert.equal(unauthorized.status,401);
 const mismatch=await bff(site+'/api/profile-photo',{headers:{cookie:authority,'x-diamond-profile':'1','x-diamond-expected-sub':'other-subject'}});assert.equal(mismatch.status,401);
 const binary=process.env.DIAMOND_CHROMIUM_MODULE?(await import(process.env.DIAMOND_CHROMIUM_MODULE)).default:null;browser=await chromium.launch({headless:true,...(binary?{executablePath:await binary.executablePath(),args:binary.args.filter(a=>!['--disable-web-security','--allow-running-insecure-content','--disable-site-isolation-trials'].includes(a))}:{})});const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage();
 const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.gif':'image/gif','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
 const fixture='window.DiamondIdentity={isSignedIn:()=>true,hasVerifiedAccount:()=>true,getIdentity:()=>('+JSON.stringify({sub:user.id,diamondId:'fixture_member',name:'Fixture Member',expiresAt:Date.now()+60000})+'),getAccessToken:()=>'+JSON.stringify(regular.access_token)+'};';
 await context.addCookies([{name:authority.split('=')[0],value:authority.split('=')[1],domain:'diamondsite.pages.dev',path:'/',secure:true,httpOnly:true,sameSite:'Strict'}]);
 let uploadCount=0;
 await page.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin===cloud&&u.pathname==='/diamond-identity.js')return route.fulfill({body:fixture,contentType:'text/javascript'});
  if(u.origin!==site)return route.abort();
  if(u.pathname.startsWith('/api/profile-photo')){
   const headers=await r.allHeaders();
   if(r.method()==='POST')headers.origin=site;
   const body=r.postDataBuffer();
   if(u.pathname==='/api/profile-photo'&&r.method()==='POST')uploadCount++;
   const result=await bff(u,{method:r.method(),headers,...(body?{body}:{})});
   return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
  }
  if(u.pathname.startsWith('/api/'))return route.fulfill({body:'{}',contentType:'application/json'});
  try{const f=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/')||!(await stat(f)).isFile())throw Error();return route.fulfill({body:await readFile(f),contentType:types[extname(f)]||'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto(site,{waitUntil:'domcontentloaded'});await page.locator('#memberAvatar').click();await page.locator('#diamondSiteProfilePicture').click();
 assert.deepEqual(await page.locator('#diamondSiteProfilePictureActions button').allTextContents(),['Upload my profile picture','View my profile picture']);
 const chooserPromise=page.waitForEvent('filechooser');await page.locator('#diamondSiteProfilePhotoEditor').click();const picker=await chooserPromise;
 const png=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=200;const x=c.getContext('2d');x.fillStyle='#c6772f';x.fillRect(0,0,200,200);x.fillStyle='#283e71';x.fillRect(200,0,200,200);return c.toDataURL('image/png').split(',')[1];}),'base64');
 await picker.setFiles({name:'synthetic.png',mimeType:'image/png',buffer:png});await page.locator('#diamondSiteCrop[open]').waitFor();
 assert.equal(new URL(page.url()).origin,site);assert.equal(uploadCount,0);
 await page.locator('#diamondSiteCropZoom').fill('2');await page.locator('#diamondSiteCropX').fill('750');await page.locator('#diamondSiteCropY').fill('250');
 await page.waitForFunction(()=>document.getElementById('diamondSiteCropStatus').textContent.startsWith('Ready'));
 await page.locator('#diamondSiteCropSave').click();await page.locator('#diamondSiteCrop').waitFor({state:'hidden'});assert.equal(uploadCount,1);
 assert.match(await page.locator('#diamondSiteProfilePicture img').getAttribute('src'),/^blob:/);
 const fromCloud=await call('/api/identity/profile-photo',{headers:{origin,cookie:issuerCookie}});assert.equal(fromCloud.status,200);const saved=new Uint8Array(await fromCloud.arrayBuffer());assert.ok(saved.length>100&&saved.length<=131072);
 sqlite.prepare("UPDATE oauthAccessToken SET revoked=datetime('now') WHERE userId=? AND clientId=?").run(user.id,'AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU');
 const revoked=await bff(site+'/api/profile-photo',{headers:{cookie:authority,'x-diamond-profile':'1','x-diamond-expected-sub':user.id}});assert.equal(revoked.status,401);
 await context.close();
 if(process.argv[3]){
  // Reconnect an old read-only Site identity through the normal same-tab
  // DIAMOND sign-in. Subsequent photo saves never open an authorization popup.
  // Route fulfillment simulates two origins; only actual fixture cookies are
  // assigned, including the BFF's pending/capability cookies from responses.
  const cloudRoot=resolve(process.argv[3]),{identityGateway}=await import(join(cloudRoot,'functions/identity/[action].js'));
  sqlite.prepare('DELETE FROM oauthConsent WHERE clientId=? AND userId=?').run('AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU',user.id);
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await ctx.newPage();
  for(const pair of issuerCookie.split('; ')){const at=pair.indexOf('=');await ctx.addCookies([{name:pair.slice(0,at),value:pair.slice(at+1),domain:'diamondcloud.pages.dev',path:'/',secure:true,httpOnly:true,sameSite:'Lax'}]);}
  const setBffCookies=async (result,targetContext=ctx)=>{for(const raw of result.headers.getSetCookie()){const [part]=raw.split(';'),at=part.indexOf('='),name=part.slice(0,at),value=part.slice(at+1);if(!value){await targetContext.clearCookies({name});continue;}await targetContext.addCookies([{name,value,domain:'diamondsite.pages.dev',path:'/',secure:true,httpOnly:true,sameSite:raw.includes('SameSite=Lax')?'Lax':'Strict',expires:Math.floor(RealDate.now()/1000)+Number(/Max-Age=(\d+)/.exec(raw)?.[1]||0)}]);}};
  let localWrites=0,legacySDK=true;
  const routeHandler=async route=>{
   const r=route.request(),u=new URL(r.url()),headers=await r.allHeaders(),body=r.postDataBuffer();
   if(u.origin===cloud){
    if(u.pathname==='/diamond-identity.js')return route.fulfill({body:legacySDK?fixture:'window.DiamondIdentity={isSignedIn:()=>false,hasVerifiedAccount:()=>false,getIdentity:()=>null,getAccessToken:()=>null,signOut:()=>{}};',contentType:'text/javascript'});
    if(u.pathname.startsWith('/identity/')){
     const action=u.pathname.split('/').at(-1),original=globalThis.fetch;
     try{
      globalThis.fetch=(target,opt)=>{const dest=new URL(target);return call(dest.pathname+dest.search,{...opt,...(opt?.body?{duplex:'half'}:{})});};
      if(r.method()==='POST')headers.origin=cloud;
      const result=await identityGateway({request:new Request(u,{method:r.method(),headers,...(body?{body}:{})}),params:{action}});
      if(result.status>=300&&result.status<400&&result.headers.get('location')){const target=new URL(result.headers.get('location'),cloud);assert.ok([site,cloud].includes(target.origin));return route.fulfill({contentType:'text/html',body:'<!doctype html><script>location.replace('+JSON.stringify(target.href)+')</script>'});}
      return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
     }finally{globalThis.fetch=original;}
    }
    if(u.pathname==='/consent'||u.pathname==='/cloud-login.js'){const file=u.pathname==='/consent'?'consent.html':'cloud-login.js';return route.fulfill({body:await readFile(join(cloudRoot,file)),contentType:u.pathname==='/consent'?'text/html':'text/javascript'});}
    return route.fulfill({status:404,body:''});
   }
   if(u.origin!==site)return route.abort();
   if(u.pathname.startsWith('/api/profile-photo')){
    if(r.method()==='POST')headers.origin=site;headers['cf-connecting-ip']='127.0.0.1';
    if(u.pathname==='/api/profile-photo'&&r.method()==='POST')localWrites++;
    const response=await bff(u,{method:r.method(),headers,...(body?{body}:{})});if(u.pathname==='/api/profile-photo/callback'&&response.status===303){assert.ok(response.headers.getSetCookie().some(v=>v.startsWith('__Host-ds_photo_authority=')&&v.includes('SameSite=Lax')));legacySDK=false;}await setBffCookies(response,r.frame().page().context());
    // Browser cookie installation above preserves both distinct response
    // cookies; route.fulfill's scalar header map cannot preserve duplicates.
    const out=Object.fromEntries(response.headers);delete out['set-cookie'];
    // Route fulfillment can let a synthetic 303 continue as actual network
    // navigation. Keep the isolated fixture explicit and verify the actual
    // BFF redirect target, then perform the same-origin navigation ourselves.
    if(u.pathname==='/api/profile-photo/callback'&&response.status===303){assert.equal(out.location,'/?diamond_profile=connected');return route.fulfill({contentType:'text/html',body:'<!doctype html><script>location.replace('+JSON.stringify(out.location)+')</script>'});}
    return route.fulfill({status:response.status,headers:out,body:Buffer.from(await response.arrayBuffer())});
   }
   if(u.pathname.startsWith('/api/'))return route.fulfill({body:'{}',contentType:'application/json'});
   try{const file=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(root+'/')||!(await stat(file)).isFile())throw Error();return route.fulfill({body:await readFile(file),contentType:types[extname(file)]||'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
  };await ctx.route('**/*',routeHandler);
  await p.goto(site,{waitUntil:'domcontentloaded'});await p.locator('#memberAvatar').click();await p.locator('#diamondSiteProfilePicture').click();
  const choose=p.waitForEvent('filechooser');await p.locator('#diamondSiteProfilePhotoEditor').click();await (await choose).setFiles({name:'synthetic.png',mimeType:'image/png',buffer:png});
  await p.locator('#diamondSiteCrop[open]').waitFor();await p.locator('#diamondSiteCropReconnect').waitFor();
  assert.equal(ctx.pages().length,1);assert.equal(new URL(p.url()).origin,site);assert.equal(localWrites,0);
  await p.locator('#diamondSiteCropSave').click();assert.match(await p.locator('#diamondSiteCropStatus').textContent(),/Reconnect your DIAMOND ID once/);assert.equal(ctx.pages().length,1);assert.equal(localWrites,0);
  await p.locator('#diamondSiteCropReconnect').click();await p.getByRole('heading',{name:'Continue with DIAMOND'}).waitFor();assert.match(await p.locator('#description').textContent(),/replace and view your own DIAMOND account profile picture/);assert.match(await p.locator('#description').textContent(),/keep this browser signed in for up to seven days/);
  assert.equal(ctx.pages().length,1);await p.locator('#allow').click();
  await p.waitForURL(url=>url.origin===site);await p.waitForFunction(()=>window.DiamondSiteScopedAccount?.account()?.name==='Fixture Member');
  assert.equal(await p.evaluate(()=>DiamondIdentity.getAccessToken()),null);
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.DiamondSiteScopedAccount?.account()?.name==='Fixture Member');assert.equal(ctx.pages().length,1);
  assert.equal(await p.evaluate(()=>DiamondSiteScopedAccount.account().renewable),true);
  const authorityBefore=(await ctx.cookies()).find(x=>x.name==='__Host-ds_photo_authority');assert.ok(authorityBefore.expires>RealDate.now()/1000+600);
  const beforeRow=db.prepare('SELECT digest,refresh_sealed,access_expires_at,expires_at FROM siteprofile_session ORDER BY absolute_expires_at DESC LIMIT 1').get();assert.ok(beforeRow.refresh_sealed&&beforeRow.expires_at>beforeRow.access_expires_at);
  const oldRefreshCount=refreshCalls;
  globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[RealDate.now()+offset]));}static now(){return RealDate.now()+offset;}};
  offset=610000;
  // Two tabs request an actual expired access token at once. Only one encrypted
  // CAS owner rotates it; both recover the same verified member without UI auth.
  const other=await ctx.newPage();await Promise.all([p.reload({waitUntil:'domcontentloaded'}),other.goto(site,{waitUntil:'domcontentloaded'})]);
  await Promise.all([p.waitForFunction(()=>window.DiamondSiteScopedAccount?.account()?.name==='Fixture Member'),other.waitForFunction(()=>window.DiamondSiteScopedAccount?.account()?.name==='Fixture Member')]);
  assert.equal(refreshCalls-oldRefreshCount,1);assert.equal(await p.evaluate(()=>DiamondIdentity.getAccessToken()),null);assert.equal(await other.evaluate(()=>DiamondIdentity.getAccessToken()),null);
  const afterRow=db.prepare('SELECT refresh_sealed,access_expires_at FROM siteprofile_session WHERE digest=?').get(beforeRow.digest);assert.notEqual(afterRow.refresh_sealed,beforeRow.refresh_sealed);assert.ok(afterRow.access_expires_at>beforeRow.access_expires_at);
  assert.equal((await ctx.cookies()).find(x=>x.name==='__Host-ds_photo_authority').value,authorityBefore.value);
  // A read-only proof starts with the now-current access token, hangs
  // while another tab renews, and returns the genuine issuer's 401 only
  // after rotation. The stale proof must not delete the new session.
  let entered,release;
  const proofEntered=new Promise(r=>entered=r),proofRelease=new Promise(r=>release=r);
  const staleGate={entered,release:proofRelease,status:0};blockProof=staleGate;
  const staleRead=p.evaluate(()=>DiamondSiteScopedAccount.refresh(true));
  await proofEntered;
  offset+=610000;const oldRaceRefresh=refreshCalls;
  await other.reload({waitUntil:'domcontentloaded'});
  await other.waitForFunction(()=>window.DiamondSiteScopedAccount?.account()?.name==='Fixture Member');
  assert.equal(refreshCalls-oldRaceRefresh,1);const raceRow=db.prepare('SELECT refresh_sealed FROM siteprofile_session WHERE digest=?').get(beforeRow.digest);assert.notEqual(raceRow.refresh_sealed,afterRow.refresh_sealed);
  release();assert.equal((await staleRead).name,'Fixture Member');assert.equal(staleGate.status,401);
  assert.equal((await p.evaluate(()=>DiamondSiteScopedAccount.refresh(true))).name,'Fixture Member');
  assert.equal(db.prepare('SELECT refresh_sealed FROM siteprofile_session WHERE digest=?').get(beforeRow.digest).refresh_sealed,raceRow.refresh_sealed);
  console.log('PASS two tabs: genuine old access token 401 after another tab rotates does not revoke renewed family');
  await other.close();assert.equal(ctx.pages().length,1);
  await p.locator('#memberAvatar').click();assert.equal(await p.locator('#diamondSiteProfileName').textContent(),'Fixture Member');assert.equal(await p.locator('#diamondSiteProfileId').textContent(),'fixture_member@Diamond.com');
  await p.locator('#diamondSiteProfilePicture').click();const second=p.waitForEvent('filechooser');await p.locator('#diamondSiteProfilePhotoEditor').click();await (await second).setFiles({name:'synthetic.png',mimeType:'image/png',buffer:png});
  await p.locator('#diamondSiteCrop[open]').waitFor();await p.waitForFunction(()=>document.getElementById('diamondSiteCropStatus').textContent.startsWith('Ready'));
  assert(await p.locator('#diamondSiteCropReconnect').isHidden());sqlite.prepare('UPDATE identity_profile_photo_write SET created_ms=created_ms-31000 WHERE user_id=?').run(user.id);
  await p.locator('#diamondSiteCropSave').click();await p.locator('#diamondSiteCrop').waitFor({state:'hidden'});assert.equal(localWrites,1);assert.equal(ctx.pages().length,1);assert.equal(new URL(p.url()).origin,site);
  // Explicit issuer revocation removes the actual BFF identity on refresh.
  sqlite.prepare("UPDATE oauthAccessToken SET revoked=datetime('now') WHERE userId=? AND clientId=?").run(user.id,'AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU');
  await p.evaluate(()=>DiamondSiteScopedAccount.refresh(true));assert.equal(await p.evaluate(()=>DiamondSiteScopedAccount.account()),null);
  // Normal Sign-in/up for a returning member who has an existing Cloud SSO
  // and previously consented scope does not require a second approval.
  if(await p.locator('#profilePopover').isHidden())await p.locator('#memberAvatar').click();
  assert.equal(await p.locator('#diamondIdMainButton').textContent(),'Sign-in/up');
  await p.locator('#diamondIdMainButton').click();await p.locator('#diamondIdContinue').click();
  await p.waitForFunction(()=>window.DiamondSiteScopedAccount?.account()?.name==='Fixture Member');assert.equal(ctx.pages().length,1);assert.equal(new URL(p.url()).origin,site);
  const persisted=await ctx.storageState(),persistentCookie=persisted.cookies.find(x=>x.name==='__Host-ds_photo_authority');assert.ok(persistentCookie.httpOnly&&persistentCookie.secure&&persistentCookie.sameSite==='Lax'&&persistentCookie.expires>RealDate.now()/1000+600);
  await p.close();const tab=await ctx.newPage();await tab.goto(site,{waitUntil:'domcontentloaded'});await tab.waitForFunction(()=>window.DiamondSiteScopedAccount?.account()?.name==='Fixture Member');assert.equal(await tab.evaluate(()=>DiamondIdentity.getAccessToken()),null);
  await ctx.close();offset+=610000;const priorReopenRefresh=refreshCalls;
  const reopened=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',storageState:persisted});await reopened.route('**/*',routeHandler);const restored=await reopened.newPage();await restored.goto(site,{waitUntil:'domcontentloaded'});await restored.waitForFunction(()=>window.DiamondSiteScopedAccount?.account()?.name==='Fixture Member');assert.equal(await restored.evaluate(()=>DiamondIdentity.getAccessToken()),null);assert.equal(refreshCalls-priorReopenRefresh,1);
  const newest=sqlite.prepare('SELECT id FROM oauthRefreshToken WHERE userId=? AND clientId=? AND revoked IS NULL ORDER BY createdAt DESC LIMIT 1').get(user.id,'AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU');assert.ok(newest);
  await restored.evaluate(()=>DiamondSiteScopedAccount.signOut());assert.equal(await restored.evaluate(()=>DiamondSiteScopedAccount.account()),null);assert.ok(sqlite.prepare('SELECT revoked FROM oauthRefreshToken WHERE id=?').get(newest.id).revoked);
  await reopened.close();
  console.log('PASS dedicated renewable normal sign-in, old read-only reconnect, explicit consent, 610s clock advance with two tabs exactly one encrypted CAS renewal, canonical Save without popup, revocation clears, returning SSO no second approval, close/reopen with renewal after another 610s, explicit logout revokes original family');
 }
 // Shared Community consent is created only by an explicit same-origin
 // sign-in, either after the real renewable OAuth callback or from a
 // verified current Site BFF. No second user identity or issuer token.
 db.exec('PRAGMA foreign_keys=ON');db.exec(await readFile(join(root,'community/release/sitehome-account-schema.sql'),'utf8'));
 for(const file of (await readdir(join(root,'community/release/fixtures'))).filter(x=>x.endsWith('.sql')).sort())db.exec(await readFile(join(root,'community/release/fixtures',file),'utf8'));
 const accountId=createHash('sha256').update(origin+'/api/auth/oauth2/userinfo'+'\0'+user.id).digest('hex');
 const sharedEnv={...env,SITEHOME_ACCOUNT_ENABLED:'true',SITEHOME_COMMUNITY_SUBJECT_ENABLED:'true',SITEHOME_ACCOUNT_RATE_SALT:randomBytes(48).toString('hex'),SITEHOME_ACCOUNT_DB:wrap(db),DIAMOND_SITEHOME_ACCOUNT_CLIENT_ID:'b809eca62a276f0850e34a2a4c6c5047d7f950503f27b7014167b9dcd6f9adc5',COMMUNITY_ENABLED:'true',COMMUNITY_PUBLIC_ENABLED:'true',COMMUNITY_GUEST_ENABLED:'true',COMMUNITY_GUEST_PUBLIC_SINCE:String(Math.floor(Date.now()/1000)-1),COMMUNITY_MODERATION_READY:'true',COMMUNITY_MODERATOR_ACCOUNTS:accountId,COMMUNITY_GUEST_RATE_SALT:randomBytes(48).toString('hex'),COMMUNITY_DB:wrap(db)};
 const communityReq=(route,cookie='',body={})=>new Request(site+route,{method:'POST',headers:{origin:site,'x-diamond-community':'regular','content-type':'application/json','cf-connecting-ip':'127.0.0.1',...(cookie?{cookie}:{})},body:JSON.stringify(body)});
 const combinedCookie=(response,names)=>response.headers.getSetCookie().filter(c=>names.some(n=>c.startsWith(n+'='))).map(c=>c.split(';')[0]).join('; ');
 async function beginShared(tamper=false,issuerSessionCookie=issuerCookie){
  const start=await sharedCommunityStart(communityReq('/api/community-auth/start'),sharedEnv,issuerFetch);assert.equal(start.status,200);
  const url=new URL((await start.json()).authorizationURL);assert.equal(url.searchParams.get('client_id'),'AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU');assert.equal(url.searchParams.get('scope'),'openid profile profile_photo:write offline_access');
  let pending=combinedCookie(start,['__Host-ds_photo_pending','__Host-ds_photo_context']);assert.match(pending,/__Host-ds_photo_context=[A-Za-z0-9_-]{43}/);
  if(tamper)pending=pending.replace(/__Host-ds_photo_context=[A-Za-z0-9_-]{43}/,'__Host-ds_photo_context='+'A'.repeat(43));
  // Prior consent may legitimately let the issuer return directly.
  const auth=await call('/api/auth/oauth2/authorize?'+url.searchParams,{headers:{origin,cookie:issuerSessionCookie,accept:'application/json'}});
  let callback=new URL(auth.headers.get('location')||(await auth.json()).url,origin);
  if(callback.pathname==='/consent'){
   const keys=new Set(['sig','ba_param',...callback.searchParams.getAll('ba_param')]),query=new URLSearchParams([...callback.searchParams].filter(([k])=>keys.has(k))).toString();
   const consent=await call('/api/auth/oauth2/consent',{method:'POST',headers:{origin,cookie:issuerSessionCookie,'content-type':'application/json'},body:JSON.stringify({accept:true,oauth_query:query})});
   assert.equal(consent.status,200);callback=new URL((await consent.json()).url);
  }
  const result=await profilePhotoRequest(new Request(callback,{headers:{cookie:pending}}),sharedEnv,issuerFetch);assert.equal(result.status,303);
  assert.equal(result.headers.get('location'),tamper?'/?diamond_profile=connected':'/?community=global&diamond_profile=connected');
  const browserCookie=combinedCookie(result,['__Host-ds_photo_authority','__Host-ds_home_shared']);assert.ok(browserCookie.startsWith('__Host-ds_photo_authority='));assert.equal(browserCookie.includes('__Host-ds_home_shared='),!tamper);
  return browserCookie;
 }
 const forged=await beginShared(true);
 assert.equal(await sharedCommunityAccount(communityReq('/api/community',forged),sharedEnv,async()=>{throw Error('forged consent spent budget');},issuerFetch),null);
 await profilePhotoRequest(new Request(site+'/api/profile-photo/logout',{method:'POST',headers:{origin:site,'x-diamond-profile':'1',cookie:forged}}),sharedEnv,issuerFetch);
 let shared=await beginShared();const siteCookie=shared.split('; ')[0],sharedPart=shared.split('; ')[1];
 let reserved=0;
 const member=()=>sharedCommunityAccount(communityReq('/api/community',shared),sharedEnv,async()=>{reserved++;return true;},issuerFetch);
 assert.deepEqual(await member(),{account_id:accountId,handle:'fixture_member'});assert.equal(reserved,1);
 assert.equal(await sharedCommunityAccount(communityReq('/api/community',sharedPart),sharedEnv,async()=>{throw Error('unbound consent spent budget');},issuerFetch),null);
 const callCommunity=(action,args={},cookie=shared)=>publicRequest(communityReq('/api/community',cookie,{action,...args}),sharedEnv,{origin:site,memberSession:(request,e,reserve)=>sharedCommunityAccount(request,e,reserve,issuerFetch)});
 const me=await callCommunity('me');assert.equal(me.status,200);assert.equal((await me.json()).moderator,true);
 assert.equal((await callCommunity('activate',{displayName:'Synthetic Community Member',consent:true,discoverable:false,dmAllowed:false})).status,200);
 assert.equal((await callCommunity('public-moderation-list')).status,200);assert.equal((await callCommunity('send-dm',{text:'unsupported'})).status,404);
 // Private features remain independently gated; prove the same renewable,
 // signed issuer account consent authorizes only the two opted-in participants.
 Object.assign(sharedEnv,{COMMUNITY_MEMBER_PRIVATE_ENABLED:'true',COMMUNITY_PRIVATE_RETENTION_READY:'true',COMMUNITY_PRIVATE_MODERATION_READY:'true',COMMUNITY_PRIVATE_MODERATOR_ACCOUNTS:'d'.repeat(64)});
 assert.equal((await (await callCommunity('me')).json()).memberPrivateEnabled,true);
 assert.equal((await callCommunity('moderation-list')).status,403,'public moderator is not granted selected-DM review');
 assert.equal((await callCommunity('activate',{displayName:'Synthetic Community Member',consent:true,discoverable:true,dmAllowed:true})).status,200);
 const friendSignup=await call('/api/auth/sign-up/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'Private Fixture Friend',username:'private_fixture_friend',email:'private-friend@example.invalid',password:randomBytes(24).toString('hex')})});
 assert.equal(friendSignup.status,200);const friendUser=(await friendSignup.json()).user,friendIssuerCookie=friendSignup.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
 sqlite.prepare('UPDATE user SET emailVerified=1 WHERE id=?').run(friendUser.id);
 const friendShared=await beginShared(false,friendIssuerCookie);
 assert.notEqual(friendShared,shared);assert.equal((await callCommunity('activate',{displayName:'Private Fixture Friend',consent:true,discoverable:true,dmAllowed:true},friendShared)).status,200);
 assert.equal((await callCommunity('friend-request',{handle:'private_fixture_friend'})).status,201);
 assert.equal((await callCommunity('send-dm',{handle:'private_fixture_friend',text:'denied before acceptance'})).status,403);
 assert.equal((await callCommunity('friend-accept',{handle:'fixture_member'},friendShared)).status,200);
 assert.equal((await callCommunity('send-dm',{handle:'private_fixture_friend',text:'Renewable private fixture message'})).status,201);
 const received=await callCommunity('dm',{handle:'fixture_member'},friendShared);assert.equal(received.status,200);assert.equal((await received.json()).messages[0].body,'Renewable private fixture message');
 assert.equal((await (await callCommunity('global',{},friendShared)).json()).messages.some(x=>x.body==='Renewable private fixture message'),false);
 assert.equal((await callCommunity('friends',{},sharedPart)).status,401,'shared consent without matching Site cookie cannot reach private');

 const guest=await callCommunity('guest-session',{},'');assert.equal(guest.status,201);const guestCookie=guest.headers.getSetCookie()[0].split(';')[0];assert.equal((await callCommunity('me',{},guestCookie)).status,200);assert.equal((await callCommunity('public-moderation-list',{},guestCookie)).status,401);assert.equal((await callCommunity('friends',{},guestCookie)).status,401);assert.equal((await callCommunity('dm',{handle:'fixture_member'},guestCookie)).status,401);
 const otherContext=await sharedCommunityStart(communityReq('/api/community-auth/start',siteCookie),sharedEnv,issuerFetch);assert.equal(otherContext.status,200);assert.equal((await otherContext.json()).connected,true);assert.match(otherContext.headers.getSetCookie()[0],/Secure; HttpOnly; SameSite=Lax/);
 // The shared cookie survives a real renewal beyond the old 600-second
 // Community limit. Renewed token still refers to precisely the same user.
 globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[RealDate.now()+offset]));}static now(){return RealDate.now()+offset;}};
 const renewBefore=refreshCalls;offset+=610000;assert.deepEqual(await member(),{account_id:accountId,handle:'fixture_member'});assert.equal(refreshCalls-renewBefore,1);
 const status=await sharedCommunityStatus(communityReq('/api/community-auth/status',shared),sharedEnv,issuerFetch);assert.equal(status.status,200);assert.equal((await status.json()).connected,true);
 const localOut=await sharedCommunityLogout(communityReq('/api/community-auth/logout',shared),sharedEnv);assert.equal(localOut.status,200);assert.equal(await member(),null);assert.equal((await callCommunity('friends',{},shared)).status,401);
 const remain=await profilePhotoRequest(new Request(site+'/api/profile-photo/account',{headers:{'x-diamond-profile':'1',cookie:siteCookie}}),sharedEnv,issuerFetch);assert.equal((await remain.json()).authenticated,true);
 // Re-adopt explicitly, then issuer lock/revoke prevents the next member
 // operation and Site logout invalidates the bound Community consent.
 const reAdopt=await sharedCommunityStart(communityReq('/api/community-auth/start',siteCookie),sharedEnv,issuerFetch);shared=siteCookie+'; '+reAdopt.headers.getSetCookie()[0].split(';')[0];assert.ok(await member());
 sqlite.prepare("UPDATE oauthAccessToken SET revoked=datetime('now') WHERE userId=? AND clientId=?").run(user.id,'AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU');assert.equal(await member(),null);
 const lockedShared=await beginShared();shared=lockedShared;assert.ok(await member());
 const lockedSession=sqlite.prepare("SELECT sessionId FROM oauthAccessToken WHERE userId=? AND clientId=? AND revoked IS NULL ORDER BY createdAt DESC LIMIT 1").get(user.id,'AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU').sessionId;
 sqlite.prepare('INSERT INTO identity_locked_session(session_id,user_id,sealed_token,token_digest,placeholder_token,locked_ms) VALUES(?,?,?,?,?,?)').run(lockedSession,user.id,'synthetic-sealed',randomBytes(32).toString('hex'),'synthetic-placeholder',Date.now());
 assert.equal(await member(),null);sqlite.prepare('DELETE FROM identity_locked_session WHERE session_id=?').run(lockedSession);
 const finalShared=await beginShared();shared=finalShared;assert.ok(await member());
 const signOut=await profilePhotoRequest(new Request(site+'/api/profile-photo/logout',{method:'POST',headers:{origin:site,'x-diamond-profile':'1',cookie:shared}}),sharedEnv,issuerFetch);assert.equal(signOut.status,200);assert.equal(await member(),null);
 console.log('PASS exact signed renewable Site-to-Community sign-in/consent, tampered context rejected, same immutable member, guest/mod/private gates, actual signed renewable friend and DM delivery, >600s renewal, consent-only logout replay denied, issuer revocation/locked device and Site logout deny');
 console.log('PASS actual signed Better Auth dedicated scope consent, browser local picker/crop, same-origin BFF canonical Cloud save, revoked token and guest/mismatch denied');
}finally{globalThis.Date=RealDate;await browser?.close();db?.close();sqlite?.close();await rm(dir,{recursive:true,force:true});}
