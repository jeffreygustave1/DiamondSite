import {isPublicAction,handlePublic,publicGuestMe,revokeGuestForMember} from "./_community_public.mjs";
import {privateAction,privateCallReady,photosReady,privateReportReviewEnabled,CALL_ACTIONS,memberNotPublicBlocked} from "./_community_private.mjs";
import {ERASURE_ACTIONS,schemaReady,erasureReady,tombstone,privacyAction} from "./_community_erasure.mjs";
import {callAction,callFeatureEnabled,revokePeerCalls} from "./_community_calls.mjs";
const ISSUER="https://diamondbot.pages.dev/api/auth/oauth2/userinfo";
const ACCOUNT_VERIFIED="https://diamondbot.pages.dev/claims/diamond_account_verified";
const DEVICE_VERIFIED="https://diamondbot.pages.dev/claims/diamond_device_verified";
const CLAIM="https://diamondbot.pages.dev/claims/diamond_id";
const COOKIE="__Host-ds_community";
const TTL=600;
const HANDLE=/^[a-zA-Z0-9._-]{3,32}$/;
const REASONS=new Set(["spam","harassment","threat","sexual","other"]);
const MAX_BYTES=8192;
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff",...extra}});
const fail=(message,status=400)=>json({error:message},status);
const cookie=(value,age)=>COOKIE+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
const hash=async(value)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const now=()=>Math.floor(Date.now()/1000);
const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);
const first=(db,sql,...args)=>stmt(db,sql,...args).first();
const all=async(db,sql,...args)=>(await stmt(db,sql,...args).all()).results||[];
const run=(db,sql,...args)=>stmt(db,sql,...args).run();
const cleanHandle=value=>typeof value==="string"&&HANDLE.test(value)?value.toLowerCase():null;
const pair=(a,b)=>a<b?[a,b]:[b,a];
const capBefore=value=>Number.isSafeInteger(value)&&value>0?value:Number.MAX_SAFE_INTEGER;
function readCookie(request){
 const c=request.headers.get("cookie")||"";
 const value=c.split(";").map(p=>p.trim()).find(p=>p.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||"";
 return /^[0-9a-f]{64}$/.test(value)?value:null;
}
async function readBody(request,max=MAX_BYTES){
 if(Number(request.headers.get("content-length")||0)>max||!request.body)throw Error("size/body");
 const reader=request.body.getReader();let total=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max)throw Error("size/body");chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(total);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
 const parsed=JSON.parse(new TextDecoder().decode(bytes));if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error("body");
 return parsed;
}
async function authSession(request,db){
 const token=readCookie(request);if(!token)return null;
 return first(db,"SELECT account_id,handle,token_hash FROM community_sessions WHERE token_hash=?1 AND expires_at>?2",await hash(token),now());
}
async function verifyIssuer(token,fetchImpl){
 if(typeof token!=="string"||!/^[a-zA-Z0-9_-]{24,256}$/.test(token))return {error:"A valid DIAMOND token is required.",status:400};
 let response,profile;
 try{
  response=await fetchImpl(ISSUER,{method:"GET",headers:{authorization:"Bearer "+token,accept:"application/json"},cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(7500)});
  if(response.status===429||response.status>=500)return {error:"DIAMOND identity is temporarily unavailable.",status:503};
  if(!response.ok)return {error:"Sign in with DIAMOND again.",status:401};
  profile=await readBody(response);
 }catch{return {error:"DIAMOND identity is temporarily unavailable.",status:503};}
 const handle=cleanHandle(profile[CLAIM]||profile.preferred_username);
 if(typeof profile.sub!=="string"||!profile.sub||profile.sub.length>256||!handle)return {error:"The DIAMOND account could not be verified.",status:401};
 for(const claim of [ACCOUNT_VERIFIED,DEVICE_VERIFIED])if(Object.hasOwn(profile,claim)&&typeof profile[claim]!=="boolean")return {error:"DIAMOND verification assertion is invalid.",status:401};
 if(profile[DEVICE_VERIFIED]===true&&Object.hasOwn(profile,ACCOUNT_VERIFIED)&&profile[ACCOUNT_VERIFIED]!==true)return {error:"DIAMOND verification assertions conflict.",status:401};
 if(profile[ACCOUNT_VERIFIED]!==true)return {error:"Verify your DIAMOND account to use member features. Global is available to guests.",status:403};
 // Authoritative issuer subject, never a claimed body identity/email. Only a digest is stored.
 return {account_id:await hash(ISSUER+"\0"+profile.sub),handle};
}
const notBlocked=(a,b)=>"NOT EXISTS (SELECT 1 FROM community_blocks b WHERE (b.blocker="+a+" AND b.blocked="+b+") OR (b.blocker="+b+" AND b.blocked="+a+")) AND "+memberNotPublicBlocked(a,b);
const isFriend=(a,b)=>"EXISTS (SELECT 1 FROM community_friendships f WHERE f.status='accepted' AND f.lo=min("+a+","+b+") AND f.hi=max("+a+","+b+"))";
const publicFields="handle,display_name,discoverable,dm_allowed";
const targetLookup=(db,handle)=>first(db,"SELECT account_id,handle,display_name,discoverable,dm_allowed FROM community_members WHERE handle=?1 COLLATE NOCASE",handle);
const profileSelf=(db,uid)=>first(db,"SELECT "+publicFields+" FROM community_members WHERE account_id=?1",uid);
async function rate(db,uid,operation,limit){
 const bucket=Math.floor(now()/60);
 return Boolean(await first(db,"INSERT INTO community_rate(account_id,action,bucket,count) VALUES(?1,?2,?3,1) ON CONFLICT(account_id,action,bucket) DO UPDATE SET count=count+1 WHERE count<?4 RETURNING count",uid,operation,bucket,limit));
}
async function permittedDM(db,uid,peer){
 return Boolean(await first(db,"SELECT 1 FROM community_members a JOIN community_members p ON p.account_id=?2 WHERE a.account_id=?1 AND a.dm_allowed=1 AND p.dm_allowed=1 AND "+notBlocked("?1","?2")+" AND "+isFriend("?1","?2"),uid,peer));
}
// Fixed-size, canonical, metadata-free JPEG. The UI crops/re-encodes locally;
 // the server rejects arbitrary data URLs, script formats, oversized frames,
 // EXIF/ICC/comment metadata and malformed JPEG segments.
 function validJpeg(value){
  if(typeof value!=="string"||value.length<32||value.length>6700||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))return false;
  let bytes;try{const raw=atob(value);if(btoa(raw)!==value)return false;bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));}catch{return false}
  if(bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return false;
  let i=2,frame=false,scan=false;
  while(i<bytes.length-2){
   if(bytes[i++]!==255)return false;while(bytes[i]===255)i++;
   const marker=bytes[i++];if(marker===218){if(!frame||scan||i+2>bytes.length)return false;const n=bytes[i]*256+bytes[i+1];if(n<6||i+n>=bytes.length-2)return false;i+=n;scan=true;while(i<bytes.length-2){if(bytes[i++]!==255)continue;while(bytes[i]===255)i++;const code=bytes[i++];if(code!==0&&(code<208||code>215))return false;}break;}
   if(i+2>bytes.length)return false;const n=bytes[i]*256+bytes[i+1];if(n<2||i+n>bytes.length-2)return false;
   if(marker===192){if(frame||n<11||bytes[i+2]!==8)return false;const h=bytes[i+3]*256+bytes[i+4],w=bytes[i+5]*256+bytes[i+6];if(w!==160||h!==160)return false;frame=true;}
   else if(marker===224){if(n!==16||String.fromCharCode(...bytes.slice(i+2,i+7))!=="JFIF\0"||bytes[i+14]!==0||bytes[i+15]!==0)return false;}
   else if(![219,196,221].includes(marker))return false;
   i+=n;
  }
  return frame&&scan&&i===bytes.length-2;
 }
const validDisplay=value=>typeof value==="string"&&value.trim().length>=1&&value.trim().length<=60&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value);
function checkPrivate(request){
 // An explicit normal-app context is required. This is not OS incognito detection.
 return request.headers.get("x-diamond-community")==="regular";
}
export async function communityRequest(request,env,fetchImpl=fetch,{publicOnly=false,memberPrivate=false,memberSession=null}={}){
 if(env.COMMUNITY_ENABLED!=="true"||!env.COMMUNITY_DB)return fail("DiamondSite Chat is staged and its isolated member service is not enabled.",503);
 if(request.method!=="POST")return fail("Use the DiamondSite Chat application.",405);
 const origin=new URL(request.url).origin;
 if(request.headers.get("origin")!==origin||!checkPrivate(request)||!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")||"")||
    (request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin"))return fail("The regular same-origin DiamondSite request could not be verified.",403);
 let body;try{body=await readBody(request);}catch{return fail("The request is invalid or too large.",413);}
 const db=env.COMMUNITY_DB, action=body.action;
 try{
  if(action==="session"){
   const verified=await verifyIssuer(body.accessToken,fetchImpl);
   if(verified.error)return fail(verified.error,verified.status);
   const old=readCookie(request),token=randomToken(),tokenHash=await hash(token);
   const statements=[stmt(db,"INSERT INTO community_sessions(token_hash,account_id,handle,expires_at) VALUES(?1,?2,?3,?4)",tokenHash,verified.account_id,verified.handle,now()+TTL)];
   if(old)statements.unshift(stmt(db,"DELETE FROM community_sessions WHERE token_hash=?1",await hash(old)));
   await db.batch(statements);
   if(env.COMMUNITY_GUEST_ENABLED==="true")await revokeGuestForMember(request,db,env);
   return json({ok:true,handle:verified.handle},200,{"set-cookie":cookie(token,TTL)});
  }
  if(action==="logout"){
   const old=readCookie(request);if(old){try{await run(db,"DELETE FROM community_sessions WHERE token_hash=?1",await hash(old));}catch{return json({ok:false,error:"Sign-out storage is temporarily unavailable. Local session cleared; token expires shortly."},503,{"set-cookie":cookie("",0)});}}
   return json({ok:true},200,{"set-cookie":cookie("",0)});
  }
  const auth=publicOnly?(memberSession?await memberSession(request,env):null):await authSession(request,db), self=auth?await profileSelf(db,auth.account_id):null;
  if(auth&&publicOnly&&schemaReady(env)){
   if(ERASURE_ACTIONS.has(action))return await privacyAction({db,env,uid:auth.account_id,body,action});
   if(await tombstone(db,auth.account_id))return fail("Your Community profile was removed. Your DIAMOND ID is unchanged.",410);
  }
  if(action==="me"&&!auth){const guest=await publicGuestMe(request,db,env);return guest?json(guest):fail("Join Global as Guest or sign in with DIAMOND.",401);}
  if(isPublicAction(action))return await handlePublic({request,env,db,body,auth,self});
  if(!auth)return fail("Verified DIAMOND membership required for this feature.",401);
  const uid=auth.account_id;
  const notBlockedWithErasure=(a,b)=>notBlocked(a,b)+(schemaReady(env)?" AND NOT EXISTS(SELECT 1 FROM community_erasure_requests e WHERE e.state!='preview' AND e.account_id IN ("+a+","+b+"))":"");
  if(publicOnly&&privateAction(action)&&(!memberPrivate||(CALL_ACTIONS.has(action)&&!privateCallReady(env))))return fail("Verified member feature is not available.",404);
  if(action==="me"){
   if(publicOnly&&env.COMMUNITY_GUEST_ENABLED==="true")await revokeGuestForMember(request,db,env);
   return json({authenticated:true,handle:auth.handle,profile:self||null,...(publicOnly?{moderator:String(env.COMMUNITY_MODERATOR_ACCOUNTS||"").split(",").includes(uid),memberPrivateEnabled:memberPrivate,communityErasureEnabled:erasureReady(env),privateReportReviewAvailable:memberPrivate&&privateReportReviewEnabled(env),privateModerator:memberPrivate&&privateReportReviewEnabled(env)&&String(env.COMMUNITY_PRIVATE_MODERATOR_ACCOUNTS||"").split(",").includes(uid),privateCallsEnabled:memberPrivate&&privateCallReady(env),profilePhotosEnabled:memberPrivate&&photosReady(env)}:{})},200,publicOnly?{"set-cookie":"__Host-ds_public_guest=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0"}:{});
  }
  if(action==="activate"){
   if(body.consent!==true||!validDisplay(body.displayName)||typeof body.discoverable!=="boolean"||typeof body.dmAllowed!=="boolean")return fail("Choose your public display name and preferences, and confirm consent.");
   if(publicOnly&&!memberPrivate&&(body.discoverable||body.dmAllowed))return fail("Private messaging and the directory are not enabled.",403);
   if(!await rate(db,uid,"profile",4))return fail("Too many profile changes. Try again in a minute.",429);
   await run(db,"INSERT INTO community_members(account_id,handle,display_name,discoverable,dm_allowed,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?6) ON CONFLICT(account_id) DO UPDATE SET handle=excluded.handle,display_name=excluded.display_name,discoverable=excluded.discoverable,dm_allowed=excluded.dm_allowed,updated_at=excluded.updated_at",uid,auth.handle,body.displayName.trim(),Number(body.discoverable),Number(body.dmAllowed),now());
   if(!body.dmAllowed&&callFeatureEnabled(env))await revokePeerCalls(db,uid);
   return json({profile:await profileSelf(db,uid)});
  }
  if(!self||self.handle!==auth.handle)return fail("Choose or update your community profile before using member chat.",403);
  if(typeof action==="string"&&action.startsWith("call-"))return await callAction(db,env,uid,body);
  if(typeof action==="string"&&action.startsWith("profile-photo")){
   if(!photosReady(env))return fail("Community profile photos are not enabled.",404);
   if(action==="profile-photo-save"){
    if(body.consent!==true||!validJpeg(body.jpeg))return fail("Choose a small Community profile photo and confirm member visibility.");
    if(!await rate(db,uid,"profile-photo",4))return fail("Too many photo changes.",429);
    const row=await first(db,"INSERT INTO community_profile_photos(account_id,jpeg_base64,updated_at) SELECT ?1,?2,?3 WHERE NOT EXISTS(SELECT 1 FROM community_erasure_requests WHERE account_id=?1 AND state!='preview') ON CONFLICT(account_id) DO UPDATE SET jpeg_base64=excluded.jpeg_base64,updated_at=excluded.updated_at RETURNING updated_at",uid,body.jpeg,now());
    return row?json({ok:true}):fail("Community profile unavailable.",404);
   }
   if(action==="profile-photo-remove"){if(!await rate(db,uid,"profile-photo",4))return fail("Too many photo changes.",429);await run(db,"DELETE FROM community_profile_photos WHERE account_id=?1",uid);return json({ok:true});}
   if(action==="profile-photo"&&body.handle===self.handle){const photo=await first(db,"SELECT jpeg_base64 FROM community_profile_photos WHERE account_id=?1",uid);return json({jpeg:photo?.jpeg_base64||null});}
  }
  if(action==="directory"){
   const prefix=typeof body.prefix==="string"&&/^[a-z0-9._-]{0,32}$/i.test(body.prefix)?body.prefix.toLowerCase():"";
   const after=typeof body.after==="string"&&/^[a-z0-9._-]{0,32}$/i.test(body.after)?body.after.toLowerCase():"";
   const like=prefix.replace(/[_%\\]/g,c=>"\\"+c)+"%";
   const members=await all(db,"SELECT handle,display_name FROM community_members m WHERE discoverable=1 AND account_id<>?1 AND handle>?2 COLLATE NOCASE AND handle LIKE ?3 ESCAPE '\\' AND "+notBlockedWithErasure("?1","m.account_id")+" ORDER BY handle COLLATE NOCASE LIMIT 26",uid,after,like);
   return json({members:members.slice(0,25),next:members.length>25?members[24].handle:null});
  }
  if(action==="friends"){
   const rows=await all(db,"SELECT m.handle,m.display_name,f.status,CASE WHEN f.requester=?1 THEN 'outgoing' ELSE 'incoming' END AS direction FROM community_friendships f JOIN community_members m ON m.account_id=CASE WHEN f.lo=?1 THEN f.hi ELSE f.lo END WHERE (f.lo=?1 OR f.hi=?1) AND "+notBlockedWithErasure("?1","m.account_id")+" ORDER BY f.at DESC LIMIT 50",uid);
   return json({friends:rows});
  }
  if(action==="blocks"){
   return json({blocks:await all(db,"SELECT m.handle,m.display_name FROM community_members m WHERE EXISTS(SELECT 1 FROM community_blocks b WHERE b.blocker=?1 AND b.blocked=m.account_id) OR EXISTS(SELECT 1 FROM community_public_blocks b WHERE b.blocker_kind='member' AND b.blocked_kind='member' AND b.blocker_id=?1 AND b.blocked_id=m.account_id AND b.expires_at>?2) ORDER BY m.handle LIMIT 50",uid,now())});
  }
  if(action==="remove-dm"){
   if(!Number.isSafeInteger(body.messageId)||body.messageId<=0||body.confirm!==true)return fail("Confirm removal of your private message.");
   if(!await rate(db,uid,"private-remove",10))return fail("Message removal rate limit reached.",429);
   // Only the author may hide their own private message. Open report evidence remains until retention cleanup.
   const row=await first(db,"UPDATE community_messages SET hidden=1 WHERE id=?1 AND sender=?2 AND recipient IS NOT NULL AND hidden=0 AND created_at>?3 RETURNING id",body.messageId,uid,now()-86400*30);
   return row?json({ok:true}):fail("Private message unavailable.",404);
  }
  if(action==="report"){
   if(!Number.isSafeInteger(body.messageId)||body.messageId<=0||!REASONS.has(body.reason)||(publicOnly&&body.consent!==true))return fail("Choose a valid report reason.");
   if(!await rate(db,uid,"report",5))return fail("Report rate limit reached.",429);
   const row=await first(db,"INSERT INTO community_reports(message_id,reporter,reason,created_at) SELECT m.id,?1,?2,?3 FROM community_messages m WHERE m.id=?4 AND m.hidden=0 AND m.sender<>?1 AND "+notBlockedWithErasure("?1","m.sender")+" AND "+(publicOnly?"m.recipient=?1 AND m.created_at>"+(now()-86400*30):"(m.recipient IS NULL OR m.recipient=?1)")+" ON CONFLICT(message_id,reporter) DO NOTHING RETURNING id",uid,body.reason,now(),body.messageId);
   return row?json({ok:true},201):fail("Message unavailable or already reported.",404);
  }
  if(action==="moderation-list"||action==="moderation-hide"||action==="moderation-review"){
   // The allowlist is a server-only configuration of issuer-subject digests, never public handles.
   const allowed=String((publicOnly?env.COMMUNITY_PRIVATE_MODERATOR_ACCOUNTS:env.COMMUNITY_MODERATOR_ACCOUNTS)||"").split(",").map(v=>v.trim());
   if(publicOnly&&!privateReportReviewEnabled(env)||!allowed.includes(uid))return fail("Not authorized.",403);
   if(action==="moderation-list")return json({reports:await all(db,"SELECT r.id,r.reason,r.created_at,m.body,p.handle FROM community_reports r JOIN community_messages m ON m.id=r.message_id JOIN community_members p ON p.account_id=m.sender WHERE r.status='open'"+(publicOnly?" AND m.recipient IS NOT NULL AND m.created_at>"+(now()-86400*30):"")+" ORDER BY r.id DESC LIMIT 50")});
   if(!Number.isSafeInteger(body.reportId)||body.reportId<=0)return fail("Choose a report.");
   if(publicOnly&&!await first(db,"SELECT 1 FROM community_reports r JOIN community_messages m ON m.id=r.message_id WHERE r.id=?1 AND m.recipient IS NOT NULL",body.reportId))return fail("Report unavailable.",404);
   if(action==="moderation-hide")await db.batch([stmt(db,"UPDATE community_messages SET hidden=1 WHERE id=(SELECT message_id FROM community_reports WHERE id=?1 AND status='open')",body.reportId),stmt(db,"UPDATE community_reports SET status='reviewed' WHERE id=?1",body.reportId)]);
   else await run(db,"UPDATE community_reports SET status='reviewed' WHERE id=?1",body.reportId);
   return json({ok:true});
  }
  const handle=cleanHandle(body.handle);
  if(!handle||handle===self.handle)return fail("Choose another member.");
  const target=await targetLookup(db,handle);if(!target)return fail("Member unavailable.",404);
  const peer=target.account_id,[lo,hi]=pair(uid,peer);
  if(action==="unblock"){
   const owned=await first(db,"SELECT 1 WHERE EXISTS(SELECT 1 FROM community_blocks WHERE blocker=?1 AND blocked=?2) OR EXISTS(SELECT 1 FROM community_public_blocks WHERE blocker_kind='member' AND blocked_kind='member' AND blocker_id=?1 AND blocked_id=?2 AND expires_at>?3)",uid,peer,now());if(!owned)return fail("Member unavailable.",404);await db.batch([stmt(db,"DELETE FROM community_blocks WHERE blocker=?1 AND blocked=?2",uid,peer),stmt(db,"DELETE FROM community_public_blocks WHERE blocker_kind='member' AND blocked_kind='member' AND blocker_id=?1 AND blocked_id=?2",uid,peer)]);return json({ok:true});
  }
  if(action==="block"){
   if(!await rate(db,uid,"relationship",15))return fail("Too many relationship changes.",429);
   // Do not expose hidden accounts just because a handle is guessed. Public posts or a
   // relationship are legitimate grounds to block a sender even when discovery is off.
   const visible=target.discoverable||await first(db,"SELECT 1 WHERE EXISTS(SELECT 1 FROM community_messages WHERE sender=?2 AND recipient IS NULL AND hidden=0) OR EXISTS(SELECT 1 FROM community_friendships WHERE lo=?3 AND hi=?4)",uid,peer,lo,hi);
   if(!visible)return fail("Member unavailable.",404);
   await db.batch([stmt(db,"INSERT INTO community_blocks(blocker,blocked,at) VALUES(?1,?2,?3) ON CONFLICT(blocker,blocked) DO NOTHING",uid,peer,now()),stmt(db,"DELETE FROM community_friendships WHERE lo=?1 AND hi=?2",lo,hi)]);
   if(callFeatureEnabled(env))await revokePeerCalls(db,uid,peer);
   return json({ok:true});
  }
  const relation=await first(db,"SELECT status,CASE WHEN requester=?1 THEN 'outgoing' ELSE 'incoming' END AS direction FROM community_friendships WHERE lo=?2 AND hi=?3 AND "+notBlockedWithErasure("?1","?4"),uid,lo,hi,peer);
  const unblocked=Boolean(await first(db,"SELECT 1 WHERE "+notBlockedWithErasure("?1","?2"),uid,peer));
  if(!unblocked||(!target.discoverable&&!relation))return fail("Member unavailable.",404);
  if(action==="profile-photo"){
   const photo=await first(db,"SELECT p.jpeg_base64 FROM community_profile_photos p JOIN community_members m ON m.account_id=p.account_id WHERE p.account_id=?2 AND "+notBlockedWithErasure("?1","?2")+" AND (m.discoverable=1 OR EXISTS(SELECT 1 FROM community_friendships f WHERE f.lo=min(?1,?2) AND f.hi=max(?1,?2)))",uid,peer);
   return json({jpeg:photo?.jpeg_base64||null});
  }
  if(action==="profile"){
   if(!target.discoverable&&!relation)return fail("Member unavailable.",404);
   return json({photoAvailable:photosReady(env)&&Boolean(await first(db,"SELECT 1 FROM community_profile_photos WHERE account_id=?1",peer)),profile:{handle:target.handle,display_name:target.display_name,dm_allowed:target.dm_allowed},relationship:relation||null,canDM:await permittedDM(db,uid,peer)});
  }
  if(action==="friend-request"){
   if(!target.discoverable)return fail("Member unavailable.",404);
   if(!await rate(db,uid,"relationship",15))return fail("Too many relationship changes.",429);
   const row=await first(db,"INSERT INTO community_friendships(lo,hi,requester,status,at) SELECT ?1,?2,?3,'pending',?4 WHERE "+notBlockedWithErasure("?3","?5")+" AND EXISTS(SELECT 1 FROM community_members WHERE account_id=?5 AND discoverable=1) ON CONFLICT(lo,hi) DO NOTHING RETURNING status",lo,hi,uid,now(),peer);
   return row?json({status:"pending"},201):fail("A request or friendship already exists, or the member is unavailable.",409);
  }
  if(action==="friend-accept"){
   if(!await rate(db,uid,"relationship",15))return fail("Too many relationship changes.",429);
   const row=await first(db,"UPDATE community_friendships SET status='accepted',at=?1 WHERE lo=?2 AND hi=?3 AND requester=?4 AND status='pending' AND "+notBlockedWithErasure("?5","?4")+" RETURNING status",now(),lo,hi,peer,uid);
   return row?json({status:"accepted"}):fail("No incoming request to accept.",404);
  }
  if(action==="friend-remove"){
   const removed=await first(db,"DELETE FROM community_friendships WHERE lo=?1 AND hi=?2 RETURNING lo",lo,hi);if(removed&&callFeatureEnabled(env))await revokePeerCalls(db,uid,peer);return removed?json({ok:true}):fail("Member unavailable.",404);
  }
  if(action==="dm"||action==="send-dm"||action==="export-dm"){
   if(action==="export-dm"&&body.consent!==true)return fail("Confirm local export of this conversation.");
   if(!await permittedDM(db,uid,peer))return fail("Both members must allow private messages and accept the friendship.",403);
   if(action==="send-dm"){
    if(typeof body.text!=="string"||!body.text.trim()||body.text.trim().length>2000)return fail("Write 1–2,000 characters.");
    if(!await rate(db,uid,"message",10))return fail("Message rate limit reached. Try again in a minute.",429);
    const row=await first(db,"INSERT INTO community_messages(sender,recipient,body,created_at) SELECT ?1,?2,?3,?4 WHERE "+notBlockedWithErasure("?1","?2")+" AND "+isFriend("?1","?2")+" AND EXISTS(SELECT 1 FROM community_members WHERE account_id=?1 AND dm_allowed=1) AND EXISTS(SELECT 1 FROM community_members WHERE account_id=?2 AND dm_allowed=1) RETURNING id",uid,peer,body.text.trim(),now());
    return row?json({id:row.id},201):fail("Private messages are not available.",403);
   }
   const rows=await all(db,"SELECT m.id,m.body,m.created_at,p.handle,p.display_name,CASE WHEN m.sender=?1 THEN 1 ELSE 0 END AS own FROM community_messages m JOIN community_members p ON p.account_id=m.sender WHERE ((m.sender=?1 AND m.recipient=?2) OR (m.sender=?2 AND m.recipient=?1)) AND m.hidden=0 AND m.id<?3 AND m.created_at>"+(now()-86400*30)+" AND "+notBlockedWithErasure("?1","?2")+" AND "+isFriend("?1","?2")+" AND EXISTS(SELECT 1 FROM community_members WHERE account_id=?1 AND dm_allowed=1) AND EXISTS(SELECT 1 FROM community_members WHERE account_id=?2 AND dm_allowed=1) ORDER BY m.id DESC LIMIT 51",uid,peer,capBefore(body.before));
   if(action==="export-dm")return json({messages:rows.slice(0,50).reverse().map(({body,created_at,handle,display_name,own})=>({body,created_at,handle,display_name,own:Boolean(own)})),next:rows.length>50?rows[49].id:null,retentionDays:30});
   return json({messages:rows.slice(0,50).reverse(),next:rows.length>50?rows[49].id:null});
  }
  return fail("Unknown community action.",404);
 }catch(error){
  if(/unique|constraint/i.test(String(error?.message||"")))return fail("This profile or relationship could not be updated.",409);
  return fail("The isolated community service is temporarily unavailable.",503);
 }
}
