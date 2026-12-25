import {schemaReady} from "./_community_erasure.mjs";
const COOKIE="__Host-ds_public_guest",TTL=1800,POST_TTL=86400;
const json=(value,status=200,extra={})=>Response.json(value,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff",...extra}});
const fail=(error,status=400)=>json({error},status);
const now=()=>Math.floor(Date.now()/1000);
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);
const first=(db,sql,...args)=>stmt(db,sql,...args).first();
const all=async(db,sql,...args)=>(await stmt(db,sql,...args).all()).results||[];
const run=(db,sql,...args)=>stmt(db,sql,...args).run();
const cookie=(value,age)=>COOKIE+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
async function guestKey(env){return crypto.subtle.importKey("raw",new TextEncoder().encode(env.COMMUNITY_GUEST_RATE_SALT),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);}
const guestClaims=(request,token,expiry)=>new TextEncoder().encode("community-guest-v1\0"+new URL(request.url).origin+"\0"+token+"\0"+expiry);
export async function signedGuestToken(request,env){
 const value=(request.headers.get("cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
 if(!/^[a-f0-9]{64}\.\d{10}\.[a-f0-9]{64}$/.test(value||""))return null;
 const [token,expiry,signature]=value.split("."),t=now();if(+expiry<=t||+expiry>t+TTL)return null;
 return await crypto.subtle.verify("HMAC",await guestKey(env),unhex(signature),guestClaims(request,token,expiry))?token:null;
}
export async function revokeGuestForMember(request,db,env){
 const token=await signedGuestToken(request,env);if(token)await run(db,"DELETE FROM community_guest_sessions WHERE token_hash=?1",await hash(token));
}
async function guestSession(request,db,env){
 const t=await signedGuestToken(request,env);if(!t)return null;
 return first(db,"SELECT guest_id,expires_at,token_hash FROM community_guest_sessions WHERE token_hash=?1 AND expires_at>?2",await hash(t),now());
}
async function ingress(db,env,request){
 // Platform-generated CF-Connecting-IP is used only as input to a rotating keyed
 // digest; never persist raw IP, geolocation or network identifiers.
 const salt=env.COMMUNITY_GUEST_RATE_SALT;
 const ip=request.headers.get("CF-Connecting-IP")||"";
 if(typeof salt!=="string"||salt.length<32||!(/^[0-9a-f:.]{3,64}$/i.test(ip)))return false;
 const bucket=Math.floor(now()/3600);
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(salt),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const digest=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(bucket+"\0"+ip))),b=>b.toString(16).padStart(2,"0")).join("");
 const minute=Math.floor(now()/60);
 const global=await first(db,"INSERT INTO community_guest_ingress(digest,expires_at,count) VALUES(?1,?2,1) ON CONFLICT(digest) DO UPDATE SET count=count+1 WHERE count<12 RETURNING count","global:"+minute,(minute+1)*60);
 if(!global)return false;
 return Boolean(await first(db,"INSERT INTO community_guest_ingress(digest,expires_at,count) VALUES(?1,?2,1) ON CONFLICT(digest) DO UPDATE SET count=count+1 WHERE count<8 RETURNING count",digest,(bucket+1)*3600));
}
async function rate(db,id,key,limit,seconds=60){
 const bucket=Math.floor(now()/seconds);
 return Boolean(await first(db,"INSERT INTO community_rate(account_id,action,bucket,count) VALUES(?1,?2,?3,1) ON CONFLICT(account_id,action,bucket) DO UPDATE SET count=count+1 WHERE count<?4 RETURNING count",id,key,bucket,limit));
}
async function prune(db){
 const t=now();
 await db.batch([
  stmt(db,"DELETE FROM community_guest_sessions WHERE token_hash IN(SELECT token_hash FROM community_guest_sessions WHERE expires_at<=?1 LIMIT 100)",t),
  stmt(db,"DELETE FROM community_guest_ingress WHERE digest IN(SELECT digest FROM community_guest_ingress WHERE expires_at<=?1 LIMIT 100)",t),
  stmt(db,"DELETE FROM community_guest_messages WHERE id IN(SELECT id FROM community_guest_messages WHERE expires_at<=?1 LIMIT 100)",t),
  stmt(db,"DELETE FROM community_public_blocks WHERE rowid IN(SELECT rowid FROM community_public_blocks WHERE expires_at<=?1 LIMIT 100)",t),
  stmt(db,"DELETE FROM community_rate WHERE rowid IN(SELECT rowid FROM community_rate WHERE account_id LIKE 'guest:%' AND ((action='guest-message-hour' AND bucket<?1) OR (action<>'guest-message-hour' AND bucket<?2)) LIMIT 100)",Math.floor(t/3600)-1,Math.floor(t/60)-60),
  stmt(db,"UPDATE community_public_reports SET reporter_id='expired-report:'||id WHERE id IN(SELECT id FROM community_public_reports WHERE reporter_kind='guest' AND reporter_id LIKE 'guest:%' AND created_at<=?1 LIMIT 100)",t-POST_TTL)
 ]);
}
const SOURCE_KIND="CASE WHEN f.guest_message_id IS NOT NULL THEN 'guest' ELSE 'member' END";
const SOURCE_ID="coalesce(g.guest_id,m.sender)";
const JOIN="FROM community_public_feed f LEFT JOIN community_messages m ON m.id=f.member_message_id LEFT JOIN community_members p ON p.account_id=m.sender LEFT JOIN community_guest_messages g ON g.id=f.guest_message_id";
const MEMBER_VISIBLE="(m.id IS NOT NULL AND m.recipient IS NULL AND m.hidden=0 AND p.account_id IS NOT NULL AND m.created_at>?3-2592000)";
const VISIBLE="("+MEMBER_VISIBLE+" AND (?1='member' OR m.created_at>=?5) OR (g.id IS NOT NULL AND g.hidden=0 AND g.expires_at>?3))";
const NOT_BLOCKED="NOT EXISTS(SELECT 1 FROM community_public_blocks b WHERE b.expires_at>?3 AND ((b.blocker_kind=?1 AND b.blocker_id=?2 AND b.blocked_kind="+SOURCE_KIND+" AND b.blocked_id="+SOURCE_ID+") OR (b.blocked_kind=?1 AND b.blocked_id=?2 AND b.blocker_kind="+SOURCE_KIND+" AND b.blocker_id="+SOURCE_ID+"))) AND (?1<>'member' OR m.id IS NULL OR NOT EXISTS(SELECT 1 FROM community_blocks b WHERE (b.blocker=?2 AND b.blocked=m.sender) OR (b.blocker=m.sender AND b.blocked=?2)))";
const reasons=new Set(["spam","harassment","threat","sexual","other"]);
const publicActions=new Set(["guest-session","guest-leave","global","send-global","report-public","block-public","public-prune","public-moderation-list","public-moderation-hide","public-moderation-review"]);
export const isPublicAction=action=>publicActions.has(action);
export async function publicGuestMe(request,db,env){
 if(env.COMMUNITY_GUEST_ENABLED!=="true")return null;
 const guest=await guestSession(request,db,env);
 return guest?{authenticated:false,guest:true,displayName:"Guest",profile:null,expiresAt:guest.expires_at}:null;
}
export async function handlePublic({request,env,db,body,auth,self}){
 const action=body.action,t=now(),guestEnabled=env.COMMUNITY_GUEST_ENABLED==="true",visible=(guestEnabled?VISIBLE:MEMBER_VISIBLE).replace("m.hidden=0",schemaReady(env)?"m.hidden=0 AND NOT EXISTS(SELECT 1 FROM community_erasure_requests e WHERE e.account_id=m.sender AND e.state!='preview')":"m.hidden=0"),cutoff=Number(env.COMMUNITY_GUEST_PUBLIC_SINCE)||Number.MAX_SAFE_INTEGER;
 if(action==="guest-session"){
  if(auth)return fail("Use your verified member profile.",403);
  if(!guestEnabled)return fail("Guest public chat is unavailable.",503);
  // Reading uses a temporary guest session; sending requires explicit public posting consent.
  const existing=await guestSession(request,db,env);
  if(existing)return json({guest:true,displayName:"Guest",expiresAt:existing.expires_at});
  if(!await ingress(db,env,request))return fail("Guest session capacity reached or unavailable. Try again later.",429);
  // Dedicated scheduled retention; guest requests do not run prune queries.
  const token=random(),id="guest:"+random();
  await run(db,"INSERT INTO community_guest_sessions(token_hash,guest_id,expires_at) VALUES(?1,?2,?3)",await hash(token),id,t+TTL);
  return json({guest:true,displayName:"Guest",expiresAt:t+TTL},201,{"set-cookie":cookie(token+"."+String(t+TTL)+"."+hex(await crypto.subtle.sign("HMAC",await guestKey(env),guestClaims(request,token,String(t+TTL)))),TTL)});
 }
 if(action==="guest-leave"){
  const guest=await guestSession(request,db,env);
  if(guest){
   if(body.removePosts===true)await run(db,"DELETE FROM community_guest_messages WHERE guest_id=?1",guest.guest_id);
   await run(db,"DELETE FROM community_guest_sessions WHERE token_hash=?1",guest.token_hash);
  }
  return json({ok:true},200,{"set-cookie":cookie("",0)});
 }
 const guest=auth?null:(guestEnabled?await guestSession(request,db,env):null);
 if(!auth&&!guest)return fail("Join Global as Guest or sign in with DIAMOND.",401);
 if(auth&&(!self||self.handle!==auth.handle))return fail("Choose your community profile first.",403);
 const kind=auth?"member":"guest",id=auth?auth.account_id:guest.guest_id;
 if(action.startsWith("public-moderation-")||action==="public-prune"){
  if(kind!=="member"||!String(env.COMMUNITY_MODERATOR_ACCOUNTS||"").split(",").map(v=>v.trim()).includes(id))return fail("Not authorized.",403);
  if(!await rate(db,id,"public-moderation",10))return fail("Moderation rate limit reached.",429);
  if(action==="public-prune"){await prune(db);return json({ok:true});}
  if(action==="public-moderation-list"){
   const reports=await all(db,"SELECT r.id,r.reason,r.created_at,coalesce(m.body,g.body) AS body,CASE WHEN g.id IS NOT NULL THEN 'Guest' ELSE p.handle END AS public_sender FROM community_public_reports r JOIN community_public_feed f ON f.id=r.feed_id LEFT JOIN community_messages m ON m.id=f.member_message_id LEFT JOIN community_members p ON p.account_id=m.sender LEFT JOIN community_guest_messages g ON g.id=f.guest_message_id WHERE r.status='open' AND "+(guestEnabled?"(g.id IS NULL OR g.expires_at>?1)":"m.id IS NOT NULL AND m.recipient IS NULL AND m.created_at>?1-2592000")+" ORDER BY r.id LIMIT 50",t);
   return json({reports});
  }
  if(!Number.isSafeInteger(body.reportId)||body.reportId<=0)return fail("Choose a report.");
  if(!guestEnabled&&!await first(db,"SELECT r.id FROM community_public_reports r JOIN community_public_feed f ON f.id=r.feed_id JOIN community_messages m ON m.id=f.member_message_id WHERE r.id=?1 AND r.status='open' AND m.recipient IS NULL AND m.created_at>?2-2592000",body.reportId,t))return fail("Member Global report unavailable.",404);
  if(action==="public-moderation-hide")await db.batch([
   stmt(db,"UPDATE community_messages SET hidden=1 WHERE id=(SELECT f.member_message_id FROM community_public_reports r JOIN community_public_feed f ON f.id=r.feed_id WHERE r.id=?1 AND r.status='open')",body.reportId),
   stmt(db,"UPDATE community_guest_messages SET hidden=1 WHERE id=(SELECT f.guest_message_id FROM community_public_reports r JOIN community_public_feed f ON f.id=r.feed_id WHERE r.id=?1 AND r.status='open')",body.reportId),
   stmt(db,"UPDATE community_public_reports SET status='reviewed' WHERE id=?1",body.reportId)]);
  else await run(db,"UPDATE community_public_reports SET status='reviewed' WHERE id=?1",body.reportId);
  return json({ok:true});
 }
 if(action==="global"){
  if(!await rate(db,id,"public-read",20))return fail("Global refresh rate reached. Try again shortly.",429);
  const before=Number.isSafeInteger(body.before)&&body.before>0?body.before:Number.MAX_SAFE_INTEGER;
  const window=await first(db,"SELECT min(id) AS oldest,count(*) AS size FROM (SELECT id FROM community_public_feed WHERE id<?1 ORDER BY id DESC LIMIT 150)",before);
  const rows=await all(db,"SELECT f.id AS feedId,CASE WHEN g.id IS NOT NULL THEN 'g'||g.id ELSE m.id END AS id,coalesce(m.body,g.body) AS body,coalesce(m.created_at,g.created_at) AS created_at,CASE WHEN g.id IS NOT NULL THEN NULL ELSE p.handle END AS handle,CASE WHEN g.id IS NOT NULL THEN 'Guest' ELSE p.display_name END AS display_name,CASE WHEN "+SOURCE_KIND+"=?1 AND "+SOURCE_ID+"=?2 THEN 1 ELSE 0 END AS own "+JOIN.replace("community_public_feed f","(SELECT * FROM community_public_feed WHERE id<?4 ORDER BY id DESC LIMIT 150) f")+" WHERE "+visible+" AND "+NOT_BLOCKED+" ORDER BY f.id DESC LIMIT 51",kind,id,t,before,...(guestEnabled?[cutoff]:[]));
  return json({messages:rows.slice(0,50).reverse(),next:rows.length>50?rows[49].feedId:window?.size===150?window.oldest:null});
 }
 if(action==="send-global"){
  const max=kind==="guest"?1000:2000;
  if(typeof body.text!=="string"||!body.text.trim()||body.text.trim().length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(body.text))return fail("Write 1–"+max+" characters.");
  if(kind==="guest"&&body.consent!==true)return fail("Confirm public posting consent.");
  if(!await rate(db,id,"message",kind==="guest"?5:10))return fail("Message rate limit reached. Try again in a minute.",429);
  if(kind==="guest"&&!await rate(db,id,"guest-message-hour",30,3600))return fail("Guest session posting limit reached.",429);
  const row=kind==="guest"?await first(db,"INSERT INTO community_guest_messages(guest_id,body,created_at,expires_at) VALUES(?1,?2,?3,?4) RETURNING id",id,body.text.trim(),t,t+POST_TTL):await first(db,"INSERT INTO community_messages(sender,recipient,body,created_at) VALUES(?1,NULL,?2,?3) RETURNING id",id,body.text.trim(),t);
  return json({id:kind==="guest"?"g"+row.id:row.id},201);
 }
 if(action==="report-public"||action==="block-public"){
  if(!Number.isSafeInteger(body.feedId)||body.feedId<=0)return fail("Choose a public message.");
  if(action==="report-public"&&!reasons.has(body.reason))return fail("Choose a valid report reason.");
  if(!await rate(db,id,"public-"+action,kind==="guest"?3:8))return fail("Too many reports or blocks.",429);
  // Only a currently visible public feed row can be reported or blocked; never a DM or guessed identity.
  const row=await first(db,"SELECT "+SOURCE_KIND+" AS source_kind,"+SOURCE_ID+" AS source_id "+JOIN+" WHERE f.id=?4 AND "+visible+" AND "+NOT_BLOCKED+" AND NOT ("+SOURCE_KIND+"=?1 AND "+SOURCE_ID+"=?2)",kind,id,t,body.feedId,...(guestEnabled?[cutoff]:[]));
  if(!row)return fail("Public message unavailable.",404);
  if(action==="report-public"){
   const reported=await first(db,"INSERT INTO community_public_reports(feed_id,reporter_kind,reporter_id,reason,created_at) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(feed_id,reporter_kind,reporter_id) DO NOTHING RETURNING id",body.feedId,kind,id,body.reason,t);
   return reported?json({ok:true},201):fail("Already reported.",409);
  }
  const expires=kind==="guest"?guest.expires_at:row.source_kind==="guest"?t+POST_TTL:t+86400*30;
  await run(db,"INSERT INTO community_public_blocks(blocker_kind,blocker_id,blocked_kind,blocked_id,expires_at) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(blocker_kind,blocker_id,blocked_kind,blocked_id) DO UPDATE SET expires_at=excluded.expires_at",kind,id,row.source_kind,row.source_id,expires);
  return json({ok:true});
 }
 return fail("Unknown public operation.",404);
}
