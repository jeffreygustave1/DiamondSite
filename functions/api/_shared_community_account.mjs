// Distinct Community consent bound to the existing renewable Site identity.
// This server-only adapter never exposes the profile-write access token or
// accepts a handle/subject as authorization. The user's existing immutable
// Community hash and independent profile/posting consent remain unchanged.
import {accountRequest,communityAccount,reserveHomeAccountStart,ISSUER,ORIGIN} from './_community_account.mjs';
import {profilePhotoRequest,verifiedSiteProjection,guardProfileNetwork} from './_profile_photo.mjs';
import {hasScopedSiteCookie,hasAnyScopedSiteCookie,hasSharedCommunityCookie,sharedCommunityEnabled,verifySharedCommunityCookie,issueSharedCommunityCookie,clearSharedCommunityCookie,sharedCommunityConsent,revokeSharedCommunityConsent} from './_shared_community_cookie.mjs';
const same=r=>new URL(r.url).origin===ORIGIN&&r.method==='POST'&&r.headers.get('origin')===ORIGIN&&r.headers.get('x-diamond-community')==='regular'&&r.headers.get('content-type')==='application/json'&&(!r.headers.has('sec-fetch-site')||r.headers.get('sec-fetch-site')==='same-origin');
const json=(body,status=200,cookies=[])=>{const headers=new Headers({'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'});for(const c of cookies)headers.append('set-cookie',c);return Response.json(body,{status,headers});};
async function empty(r){
 const reader=r.body?.getReader();if(!reader)return false;const bytes=new Uint8Array(32);let used=0;
 try{for(;;){const part=await reader.read();if(part.done)break;if(part.value.byteLength>bytes.length-used)return false;bytes.set(part.value,used);used+=part.value.byteLength;}
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,used)));
  return data&&typeof data==='object'&&!Array.isArray(data)&&Object.keys(data).length===0;
 }catch{return false;}finally{await reader.cancel().catch(()=>{});}
}
async function projectionToMember(projection){if(!projection?.account)return null;const account_id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ISSUER+'/oauth2/userinfo'+'\0'+projection.account.sub))),n=>n.toString(16).padStart(2,'0')).join('');return {account_id,handle:projection.account.diamondId.toLowerCase()};}
export async function sharedCommunityAccount(request,env,reserveLookup,fetchImpl=null){
 if(!same(request))return null;
 // A mismatched/expired shared consent must never fall back to a stale
 // separate identity. Legacy signed account sessions are accepted only
 // when the browser has neither a shared consent nor a Site session.
 const shared=hasSharedCommunityCookie(request),scoped=hasScopedSiteCookie(request);
 if(!shared&&!hasAnyScopedSiteCookie(request))return communityAccount(request,env,reserveLookup);
 if(!shared||!scoped||!sharedCommunityEnabled(env))return null;
 const proof=await verifySharedCommunityCookie(request,env);if(!proof)return null;
 if(typeof reserveLookup==='function'&&!await reserveLookup())throw Object.assign(Error('Member verification capacity.'),{status:429});
 const consent=await sharedCommunityConsent(env,proof.tokenHash);if(!consent)return null;
 const projection=await verifiedSiteProjection(request,env,fetchImpl);
 if(!projection.account||projection.digest!==proof.digest)return null;
 const member=await projectionToMember(projection);return member&&member.account_id===consent.account_id?member:null;
}
export async function sharedCommunityStart(request,env,fetchImpl=null){
 if(!same(request)||!await empty(request))return json({error:'Same-origin Community sign-in required.'},403);
 if(!sharedCommunityEnabled(env))return json({error:'DIAMOND account connection unavailable.'},503);
 try{
  let expectedSub='';
  if(hasScopedSiteCookie(request)){
   if(!await guardProfileNetwork(request,env))return json({error:'Please wait a moment before reconnecting.'},429);
   const projection=await verifiedSiteProjection(request,env,fetchImpl);
   if(projection.account)expectedSub=projection.account.sub;
   if(projection.account&&(!projection.account.canRenew||projection.account.renewable)){
    const cookie=await issueSharedCommunityCookie(env,projection.digest,projection.grantExpiry,projection.account);
    return json({connected:true},200,[cookie]);
   }
  }
  // Same reviewed PKCE client, fixed callback and renewable scopes as the
  // regular Site account. The signed pending context carries only the
  // explicit Community sign-in intent and a fixed return UI, no authority.
  const budget=await reserveHomeAccountStart(request,env);if(budget!==204)return json({error:'DIAMOND account connection temporarily unavailable.'},budget);
  const headers=new Headers(request.headers);headers.set('x-diamond-profile','1');headers.delete('content-length');
  return profilePhotoRequest(new Request(ORIGIN+'/api/profile-photo/connect',{method:'POST',headers,body:JSON.stringify({...(expectedSub?{expectedSub}:{})})}),env,fetchImpl,'community');
 }catch{return json({error:'DIAMOND account connection temporarily unavailable.'},503);}
}
export async function sharedCommunityStatus(request,env,fetchImpl=null){
 if(!same(request))return json({error:'Same-origin account request required.'},403);
 if(!hasAnyScopedSiteCookie(request)&&!hasSharedCommunityCookie(request))return accountRequest(request,env);
 if(!await empty(request))return json({error:'Invalid request.'},400);
 try{
  const proof=await verifySharedCommunityCookie(request,env);if(!proof)return json({connected:false});
  if(!await guardProfileNetwork(request,env))return json({error:'Please wait a moment before reconnecting.'},429);
  const consent=await sharedCommunityConsent(env,proof.tokenHash);if(!consent)return json({connected:false});
  const projection=await verifiedSiteProjection(request,env,fetchImpl),member=await projectionToMember(projection);
  return member&&projection.digest===proof.digest&&member.account_id===consent.account_id?json({connected:true,diamondId:projection.account.diamondId+'@Diamond.com',communityEnabled:true}):json({connected:false},200,[clearSharedCommunityCookie()]);
 }catch{return json({error:'Account connection temporarily unavailable.'},503);}
}
export async function sharedCommunityLogout(request,env){
 if(!same(request))return json({error:'Same-origin account request required.'},403);
 const proof=await verifySharedCommunityCookie(request,env);
 const result=await accountRequest(request,env);if(!result.ok)return result;
 try{if(proof)await revokeSharedCommunityConsent(env,proof.tokenHash);}catch{return json({error:'Community sign-out could not be confirmed.'},503);}
 const headers=new Headers(result.headers);headers.append('set-cookie',clearSharedCommunityCookie());
 return new Response(result.body,{status:result.status,headers});
}
