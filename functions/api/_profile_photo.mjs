import {verifyIDToken} from './_community_account.mjs';
import {sharedCommunityEnabled,issueSharedCommunityCookie,clearSharedCommunityCookie} from './_shared_community_cookie.mjs';
import {createProfileRenewal,RENEWAL_SCOPE,exactScope as exactGrantScope,AuthorityUnavailable} from './_profile_renewal.mjs';
// Dedicated owner-profile BFF. Ordinary SDK access token proves the current
// subject only during start; it is never stored or forwarded as write authority.
const ORIGIN='https://diamondsite.pages.dev',GATEWAY='https://diamondcloud.pages.dev/identity',OIDC='https://diamond-bot-api.jeffreygustave1.workers.dev/api/auth',UPSTREAM='https://diamond-bot-api.jeffreygustave1.workers.dev/api/identity/scoped-profile-photo';
const CLIENT='AgB4VQm1xL3k9C0fN6wR2vP7dY5sH8zU',SCOPE='openid profile profile_photo:write',CALLBACK=ORIGIN+'/api/profile-photo/callback?diamond_auth_callback=1';
const VERIFIED='https://diamondbot.pages.dev/claims/diamond_account_verified',PP='__Host-ds_photo_pending',PC='__Host-ds_photo_context',PS='__Host-ds_photo_authority',TTL=300,MAX_SESSION_TTL=600,MAX=131072,enc=new TextEncoder();
const now=()=>Math.floor(Date.now()/1000),rand=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const b64=v=>btoa(String.fromCharCode(...new Uint8Array(v))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const sha=async s=>b64(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const header=()=>new Headers({'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'});
const json=(body,status=200,cookies=[])=>{const h=header();for(const c of cookies)h.append('set-cookie',c);return Response.json(body,{status,headers:h});};
const err=(status,error)=>json({error},status);
const cookie=(name,value,age,site='Strict')=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite='+site+'; Max-Age='+age;
const readCookie=(req,name)=>{const a=(req.headers.get('cookie')||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(name+'='));return a.length===1&&/^[A-Za-z0-9_-]{43}$/.test(a[0].slice(name.length+1))?a[0].slice(name.length+1):null;};
const enabled=e=>e.SITEPROFILE_AUTH_ENABLED==='true'&&e.SITEPROFILE_AUTH_DB&&typeof e.SITEPROFILE_AUTH_SECRET==='string'&&e.SITEPROFILE_AUTH_SECRET.length>=64&&e.COMMUNITY_EDGE_GUARD?.fetch;
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const subject=v=>typeof v==='string'&&v.length>0&&v.length<=200&&!/[\x00-\x1f\x7f]/.test(v);
const same=(r,get=false)=>r.headers.get('x-diamond-profile')==='1'&&(!r.headers.has('sec-fetch-site')||r.headers.get('sec-fetch-site')==='same-origin')&&(get?!r.headers.has('origin')||r.headers.get('origin')===ORIGIN:r.headers.get('origin')===ORIGIN);

async function readBounded(response,max){const r=response.body?.getReader();if(!r)throw Error();let n=0,parts=[];try{for(;;){const x=await r.read();if(x.done)break;n+=x.value.byteLength;if(n>max)throw Error();parts.push(x.value);}}finally{try{await r.cancel()}catch{}}const b=new Uint8Array(n);let off=0;for(const p of parts){b.set(p,off);off+=p.length;}return b;}
async function object(r,max=32768){if(!r.ok)throw Error();const v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBounded(r,max)));if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}
// Worker subrequests do not support redirect:'error' on all runtimes.
 // Explicitly forbid every redirect without opting into automatic follow.
 const outbound=async(fetchImpl,url,options={})=>{
  const target=new URL(url);
  if(target.origin!==new URL(UPSTREAM).origin||target.search||target.hash||target.username||target.password||!['/api/auth/oauth2/userinfo','/api/auth/oauth2/token','/api/auth/jwks','/api/identity/scoped-profile-photo','/api/identity/scoped-profile-account','/api/identity/scoped-profile-revoke'].includes(target.pathname))throw Error('Invalid issuer route');
  const headers=new Headers(options.headers);headers.set('cache-control','no-store');headers.set('pragma','no-cache');
  const response=await fetchImpl(target.href,{...options,headers,cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(8000)});
  if(response.status>=300&&response.status<400)throw Error('Unexpected issuer redirect');
  return response;
 };
const key=async env=>crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode('site-profile-authority\0'+env.SITEPROFILE_AUTH_SECRET)),{name:'AES-GCM'},false,['encrypt','decrypt']);
async function seal(env,digest,token){const iv=crypto.getRandomValues(new Uint8Array(12)),v=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(digest)},await key(env),enc.encode(token));return b64(iv)+'.'+b64(v);}
async function open(env,digest,body){const [iv,c,...rest]=String(body).split('.');if(rest.length||!iv||!c)throw Error();return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:enc.encode(digest)},await key(env),unb64(c)));}
function renewal(env,fetchImpl){
 const issuer=(kind,options={})=>{
  const paths={account:UPSTREAM.replace('scoped-profile-photo','scoped-profile-account'),revoke:UPSTREAM.replace('scoped-profile-photo','scoped-profile-revoke'),token:OIDC+'/oauth2/token'};
  const target=paths[kind];if(!target)throw Error('Invalid profile route');
  return outbound(fetchImpl,target,{...options,headers:{...options.headers,origin:ORIGIN}});
 };
 return createProfileRenewal({env,seal,open,digest:sha,random:rand,issuer,client:CLIENT,readJSON:object});
}
async function session(req,env,fetchImpl,expected=null){const token=readCookie(req,PS);if(!token)return null;const digest=await sha(token);if(expected!==null){const row=await q(env.SITEPROFILE_AUTH_DB,'SELECT subject FROM siteprofile_session WHERE digest=? AND expires_at>?',digest,now()).first();if(!row||row.subject!==expected)return null;}return renewal(env,fetchImpl).resolve(digest);}
async function rawSession(req,env){const token=readCookie(req,PS);if(!token)return null;const digest=await sha(token);const row=await q(env.SITEPROFILE_AUTH_DB,'SELECT subject,sealed,expires_at,refresh_sealed FROM siteprofile_session WHERE digest=?',digest).first();return row?{...row,digest}:null;}
export async function guardProfileNetwork(req,env){if(!enabled(env))return false;const ip=req.headers.get('CF-Connecting-IP')||'';if(!/^[0-9a-f:.]{3,64}$/i.test(ip))return false;const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(env.SITEPROFILE_AUTH_SECRET+'\0profile\0'+Math.floor(now()/86400)+'\0'+ip))),n=>n.toString(16).padStart(2,'0')).join('');const result=await env.COMMUNITY_EDGE_GUARD.fetch('https://community-edge.internal/check',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({digest,action:'me'})});return result.status===204;}
async function communityContextKey(env){return crypto.subtle.importKey('raw',enc.encode('site-profile-return\0'+env.SITEPROFILE_AUTH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function createCommunityContext(env,browser){return b64(await crypto.subtle.sign('HMAC',await communityContextKey(env),enc.encode('community\0'+browser)));}
async function verifiedCommunityContext(req,env,browser,pending){
 if(pending.flow!=='connect'||!sharedCommunityEnabled(env))return false;
 const context=readCookie(req,PC);if(!context)return false;
 try{return await crypto.subtle.verify('HMAC',await communityContextKey(env),unb64(context),enc.encode('community\0'+browser));}catch{return false;}
}
async function start(req,env,fetchImpl,mode='popup',returnContext=''){
 if(req.method!=='POST'||!same(req)||req.headers.get('content-type')!=='application/json')return err(403,'FORBIDDEN');
 if(!await guardProfileNetwork(req,env))return err(429,'TRY_LATER');
 let body;try{body=await object(new Response(req.body),3000);}catch{return err(400,'INVALID_REQUEST');}
 let expected='',community=false;
 if(mode==='popup'){
  if(Object.keys(body).length!==2||!subject(body.sub)||typeof body.accessToken!=='string'||!/^[A-Za-z0-9_-]{24,2048}$/.test(body.accessToken))return err(401,'VERIFIED_SESSION_REQUIRED');
  const response=await outbound(fetchImpl,OIDC+'/oauth2/userinfo',{headers:{accept:'application/json',authorization:'Bearer '+body.accessToken}});
  if(response.status===401||response.status===403)return err(401,'VERIFIED_SESSION_REQUIRED');
  if(!response.ok)return err(503,'IDENTITY_PROVIDER_UNAVAILABLE');
  const profile=await object(response);if(profile.sub!==body.sub||profile[VERIFIED]!==true)return err(401,'VERIFIED_SESSION_REQUIRED');
  expected=body.sub;
 }else{
  if(Object.keys(body).some(k=>k!=='expectedSub')||(body.expectedSub!==undefined&&!subject(body.expectedSub)))return err(400,'INVALID_REQUEST');
  expected=body.expectedSub||'';community=returnContext==='community';
  if(community&&!sharedCommunityEnabled(env))return err(503,'COMMUNITY_UNAVAILABLE');
 }
 const state=rand(),nonce=rand(),verifier=rand(),browser=rand(),db=env.SITEPROFILE_AUTH_DB,t=now(),renewable=mode==='connect'&&env.SITEPROFILE_RENEWAL_ENABLED==='true';
 const old=readCookie(req,PP);
 const batch=[q(db,'DELETE FROM siteprofile_pending WHERE digest IN (SELECT digest FROM siteprofile_pending WHERE expires_at<=? LIMIT 20)',t),q(db,'DELETE FROM siteprofile_session WHERE digest IN (SELECT digest FROM siteprofile_session WHERE expires_at<=? LIMIT 20)',t),q(db,'INSERT INTO siteprofile_pending(digest,state_hash,verifier,nonce,subject,expires_at,flow,renewal) VALUES(?,?,?,?,?,?,?,?)',await sha(browser),await sha(state),verifier,nonce,expected,t+TTL,mode,renewable?1:0)];
 if(old)batch.unshift(q(db,'DELETE FROM siteprofile_pending WHERE digest=?',await sha(old)));
 await db.batch(batch);
 const url=new URL(GATEWAY+'/authorize');url.search=new URLSearchParams({client_id:CLIENT,redirect_uri:CALLBACK,response_type:'code',scope:renewable?RENEWAL_SCOPE:SCOPE,state,nonce,code_challenge:await sha(verifier),code_challenge_method:'S256'});
 return json({authorizationURL:url.href},200,[cookie(PP,browser,TTL,'Lax'),cookie(PC,community?await createCommunityContext(env,browser):'',community?TTL:0,'Lax')]);
}
const CALLBACK_REASONS=new Set(['browser-context','expired-request','declined','invalid-grant','identity-proof','session-proof','service-unavailable']);
function normalResult(success,cookies=[],reason='service-unavailable',community=false){const h=header();h.set('location','/?'+(community?'community=global&':'')+'diamond_profile='+(success?'connected':'not-connected'+(CALLBACK_REASONS.has(reason)?'&diamond_profile_reason='+reason:'')));for(const c of cookies)h.append('set-cookie',c);return new Response(null,{status:303,headers:h});}
function popupResult(success,cookies=[]){const h=header();h.set('content-type','text/html; charset=utf-8');h.set('content-security-policy',"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");for(const c of cookies)h.append('set-cookie',c);return new Response('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DIAMOND profile picture</title><body style="background:#171412;color:#f0ddc5;font:16px system-ui;padding:24px"><h1>'+ (success?'Profile picture update authorized':'Profile picture authorization not completed')+'</h1><p>'+ (success?'Return to DiamondSite to save your cropped picture.':'Close this window and retry from DiamondSite.')+'</p></body></html>',{status:success?200:400,headers:h});}
async function callback(req,env,fetchImpl){
 const url=new URL(req.url),p=url.searchParams,browser=readCookie(req,PP),state=p.get('state'),code=p.get('code'),clear=[cookie(PP,'',0,'Lax'),cookie(PC,'',0,'Lax')];
 if(!browser)return normalResult(false,clear,'browser-context');
 if(req.method!=='GET'||!state||!/^[A-Za-z0-9_-]{43}$/.test(state)||p.get('diamond_auth_callback')!=='1'||['state','diamond_auth_callback','code','error','iss','error_description','error_uri'].some(k=>p.getAll(k).length>1))return normalResult(false,clear,'expired-request');
 const db=env.SITEPROFILE_AUTH_DB,pending=await q(db,'DELETE FROM siteprofile_pending WHERE digest=? AND state_hash=? AND expires_at>? RETURNING nonce,verifier,subject,flow,renewal',await sha(browser),await sha(state),now()).first();
 if(!pending)return normalResult(false,clear,'expired-request');const community=await verifiedCommunityContext(req,env,browser,pending);const responseFor=pending.flow==='connect'?normalResult:popupResult;const finish=(success,cookies,reason)=>{if(!success&&CALLBACK_REASONS.has(reason))console.warn('diamondsite-profile-callback:'+reason);return responseFor(success,cookies,reason,community);};
 if(p.has('error')||!code||code.length>2048||/[\x00-\x1f\x7f]/.test(code))return finish(false,clear,'declined');
 try{
 const tokens=await object(await outbound(fetchImpl,OIDC+'/oauth2/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},body:new URLSearchParams({grant_type:'authorization_code',client_id:CLIENT,code,redirect_uri:CALLBACK,code_verifier:pending.verifier})}));
 if(!exactGrantScope(tokens.scope,pending.renewal===1)||String(tokens.token_type).toLowerCase()!=='bearer'||!/^[A-Za-z]{32}$/.test(tokens.access_token)||typeof tokens.id_token!=='string'||!Number.isSafeInteger(tokens.expires_in)||tokens.expires_in<1||tokens.expires_in>MAX_SESSION_TTL)return finish(false,clear,'invalid-grant');
 const jwks=await object(await outbound(fetchImpl,OIDC+'/jwks',{headers:{accept:'application/json'}})),claims=await verifyIDToken(tokens.id_token,jwks,CLIENT,pending.nonce);
 const profile=await object(await outbound(fetchImpl,OIDC+'/oauth2/userinfo',{headers:{accept:'application/json',authorization:'Bearer '+tokens.access_token}}));
 const atHash=b64((await crypto.subtle.digest('SHA-512',enc.encode(tokens.access_token))).slice(0,32));
 if(!subject(claims.sub)||profile.sub!==claims.sub||(pending.subject&&claims.sub!==pending.subject)||claims[VERIFIED]!==true||profile[VERIFIED]!==true||claims.at_hash!==atHash)return finish(false,clear,'identity-proof');
 const service=renewal(env,fetchImpl),proof=await service.proofFor(tokens.access_token,claims.sub);
 if(!proof||proof.sub!==claims.sub||!!proof.renewable!==(pending.renewal===1))return finish(false,clear,'session-proof');
 const secret=rand(),digest=await sha(secret),issued=await service.initial(tokens,proof,claims.sub,digest);
 if(!issued)return finish(false,clear,'session-proof');
 const previous=await rawSession(req,env);
 await q(db,'INSERT INTO siteprofile_session(digest,subject,sealed,expires_at,access_expires_at,absolute_expires_at,refresh_sealed) VALUES(?,?,?,?,?,?,?)',digest,claims.sub,issued.sealed,issued.expires,issued.accessExpires,issued.absoluteExpires,issued.refresh).run();
 if(previous)await service.revokeRow(previous);
 // Lax is essential for the first same-origin navigation after an OAuth
 // top-level callback. API operations still require exact origin/custom header.
 const cookies=[...clear,cookie(PS,secret,issued.cookieTtl,'Lax')];
 if(community){try{cookies.push(await issueSharedCommunityCookie(env,digest,issued.absoluteExpires??issued.expires,{sub:claims.sub,diamondId:proof.diamondId}));}catch{console.warn('diamondsite-community-consent:service-unavailable');}}
 return finish(true,cookies);
 }catch{return finish(false,clear,'service-unavailable');}
}
async function photo(req,env,fetchImpl){
 if(!['GET','POST'].includes(req.method)||!same(req,req.method==='GET'))return err(403,'FORBIDDEN');
 const expected=req.headers.get('x-diamond-expected-sub');if(!subject(expected))return err(401,'PROFILE_AUTHORIZATION_REQUIRED');const row=await session(req,env,fetchImpl,expected);
 if(!row||row.subject!==expected)return err(401,'PROFILE_AUTHORIZATION_REQUIRED');
 const token=row.token;
 let body;const headers={origin:ORIGIN,authorization:'Bearer '+token,accept:req.method==='GET'?'image/jpeg':'application/json'};
 if(req.method==='POST'){if(req.headers.get('content-type')!=='image/jpeg')return err(415,'JPEG_REQUIRED');try{body=await readBounded(req,MAX);}catch{return err(413,'PHOTO_TOO_LARGE');}if(!body.length)return err(415,'JPEG_REQUIRED');headers['content-type']='image/jpeg';}
 const response=await outbound(fetchImpl,UPSTREAM,{method:req.method,headers,...(body?{body}:{})});
 if(!response.ok)return err([401,403,404,413,415,429].includes(response.status)?response.status:503,'PROFILE_REQUEST_UNAVAILABLE');
 // The authority returns its own verified immutable subject; expected-sub is
 // merely a mismatch guard, never a grant or owner lookup.
 if(response.headers.get('x-diamond-sub')!==row.subject)return err(403,'SUBJECT_MISMATCH');
 if(req.method==='POST'){const ack=await object(response,256);if(ack.ok!==true)return err(503,'SAVE_UNCONFIRMED');return json({ok:true,sub:row.subject});}
 if(response.headers.get('content-type')!=='image/jpeg')return err(503,'PHOTO_UNAVAILABLE');
 const data=await readBounded(response,MAX);if(!data.length)return err(503,'PHOTO_UNAVAILABLE');const h=header();h.set('content-type','image/jpeg');h.set('x-diamond-sub',row.subject);return new Response(data,{headers:h});
}
function issuerTransport(env,fetchImpl){if(fetchImpl)return fetchImpl;if(!env.SITEPROFILE_ISSUER?.fetch)throw new AuthorityUnavailable('Issuer binding unavailable');return (target,options)=>env.SITEPROFILE_ISSUER.fetch(target,options);}
async function verifyAccountProjection(req,env,fetchImpl){
 const service=renewal(env,fetchImpl);
 for(let attempt=0;attempt<2;attempt++){
  const row=await session(req,env,fetchImpl);if(!row)return {account:null,revoked:false};
  const proof=await service.proofFor(row.token,row.subject);
  if(!proof){if(await service.denyCurrent(row))return {account:null,revoked:true};continue;}
  if(typeof proof.diamondId!=='string'||!/^[A-Za-z0-9._-]{3,32}$/.test(proof.diamondId))throw new AuthorityUnavailable('Issuer proof unavailable');
  const name=typeof proof.name==='string'&&!/[\x00-\x1f\x7f]/.test(proof.name)?proof.name.trim().slice(0,120):'';
  const expires=await service.touch(row,proof);
  return {account:{sub:row.subject,name:name||proof.diamondId,diamondId:proof.diamondId,expiresAt:expires*1000,renewable:!!row.refresh_sealed,canRenew:service.enabled},digest:row.digest,grantExpiry:row.absolute_expires_at?Math.min(row.absolute_expires_at,Number.isSafeInteger(proof.absoluteExpiresAt)?Math.floor(proof.absoluteExpiresAt/1000):row.absolute_expires_at):row.expires_at,revoked:false};
 }
 throw new AuthorityUnavailable('Issuer proof unavailable');
}
// Server-only identity projection for explicit same-origin Community consent.
// Callers must enforce their own exact origin/header and ingress budgets.
export async function verifiedSiteProjection(req,env,fetchImpl=null){
 if(new URL(req.url).origin!==ORIGIN||!enabled(env))throw new AuthorityUnavailable('Site identity unavailable');
 return verifyAccountProjection(req,env,issuerTransport(env,fetchImpl));
}
export async function profilePhotoRequest(req,env,fetchImpl=null,returnContext=''){
 const url=new URL(req.url);if(url.origin!==ORIGIN||!enabled(env))return err(503,'PROFILE_SERVICE_UNAVAILABLE');
 // Production must use the same-account private service binding. No fallback
 // to a public network route. An injected transport exists only for isolated
 // tests of the exact issuer functions and signed synthetic sessions.
 if(!fetchImpl){if(!env.SITEPROFILE_ISSUER?.fetch)return err(503,'PROFILE_SERVICE_UNAVAILABLE');fetchImpl=(target,options)=>env.SITEPROFILE_ISSUER.fetch(target,options);}
 try{
  if(url.pathname==='/api/profile-photo/callback')return await callback(req,env,fetchImpl);
  if(url.search)return err(400,'INVALID_REQUEST');
  if(url.pathname==='/api/profile-photo/start')return await start(req,env,fetchImpl);
  if(url.pathname==='/api/profile-photo/connect')return await start(req,env,fetchImpl,'connect',returnContext);
  if(url.pathname==='/api/profile-photo/account'&&req.method==='GET'&&same(req,true)){
   const projection=await verifyAccountProjection(req,env,fetchImpl);
   return projection.account?json({authenticated:true,...projection.account}):json({authenticated:false},200,projection.revoked?[cookie(PS,'',0,'Lax'),clearSharedCommunityCookie()]:[]);
  }
  if(url.pathname==='/api/profile-photo/status'&&req.method==='GET'&&same(req,true)){const service=renewal(env,fetchImpl),expected=req.headers.get('x-diamond-expected-sub');if(!subject(expected))return json({authorized:false});const row=await session(req,env,fetchImpl,expected);if(!row)return json({authorized:false});const proof=await service.proofFor(row.token,row.subject);return json({authorized:!!proof});}
  if(url.pathname==='/api/profile-photo/logout'&&req.method==='POST'&&same(req)){const row=await rawSession(req,env),revoked=await renewal(env,fetchImpl).revokeRow(row);const pending=readCookie(req,PP);if(pending)await q(env.SITEPROFILE_AUTH_DB,'DELETE FROM siteprofile_pending WHERE digest=?',await sha(pending)).run();return json(revoked?{ok:true}:{ok:false,localCleared:true,error:'SIGNOUT_REVOCATION_UNCONFIRMED'},revoked?200:503,[cookie(PS,'',0,'Lax'),cookie(PP,'',0,'Lax'),cookie(PC,'',0,'Lax'),clearSharedCommunityCookie(),cookie('__Host-ds_home_account','',0,'Lax')]);}
  if(url.pathname==='/api/profile-photo')return await photo(req,env,fetchImpl);
  return err(404,'NOT_FOUND');
 }catch(e){return url.pathname==='/api/profile-photo/callback'?normalResult(false,[cookie(PP,'',0,'Lax'),cookie(PC,'',0,'Lax')],'service-unavailable'):err(503,e instanceof AuthorityUnavailable?'IDENTITY_PROVIDER_UNAVAILABLE':'PROFILE_SERVICE_UNAVAILABLE');}
}
