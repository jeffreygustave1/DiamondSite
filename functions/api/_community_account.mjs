export const ORIGIN="https://diamondsite.pages.dev";
export const ISSUER="https://diamondbot.pages.dev/api/auth";
export const CALLBACK=ORIGIN+"/api/community-auth/callback?diamond_auth_callback=1";
export const GATEWAY="https://diamondcloud.pages.dev/identity";
const VERIFIED="https://diamondbot.pages.dev/claims/diamond_account_verified",HANDLE="https://diamondbot.pages.dev/claims/diamond_id";
const AUTH=GATEWAY+"/authorize",TOKEN=GATEWAY+"/token",JWKS=GATEWAY+"/keys",USERINFO=GATEWAY+"/userinfo";
const PENDING="__Host-ds_home_pending",MEMBER="__Host-ds_home_account",TTL=300,SESSION_TTL=600;
const encoder=new TextEncoder();
const now=()=>Math.floor(Date.now()/1000);
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64=str=>{if(typeof str!=="string"||!str.length||!/^[A-Za-z0-9_-]+$/.test(str)||str.length%4===1)throw Error("encoding");return Uint8Array.from(atob(str.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-str.length%4)%4)),x=>x.charCodeAt(0));};
const rand=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const sha=async str=>b64(await crypto.subtle.digest("SHA-256",encoder.encode(str)));
const hexsha=async str=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(str))),v=>v.toString(16).padStart(2,"0")).join("");
const cookie=(name,value,age,sameSite)=>name+"="+value+"; Path=/; Secure; HttpOnly; SameSite="+sameSite+"; Max-Age="+age;
const cookieValue=(r,name)=>{const values=(r.headers.get("cookie")||"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(name+"="));return values.length===1?values[0].slice(name.length+1):null;};
const signingKey=env=>crypto.subtle.importKey("raw",encoder.encode(env.SITEHOME_ACCOUNT_RATE_SALT),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
async function sealedCookie(env,name,value,expires){
 const base=value+"."+expires;
 const mac=b64(await crypto.subtle.sign("HMAC",await signingKey(env),encoder.encode(name+"\0"+base)));
 return base+"."+mac;
}
async function openCookie(request,env,name,format){
 const raw=cookieValue(request,name);if(!raw||raw.length>160)return null;
 const parts=raw.split("."),[value,expiry,mac]=parts;
 if(parts.length!==3||!format.test(value)||!/^\d{10}$/.test(expiry)||Number(expiry)<=now()||Number(expiry)>now()+SESSION_TTL||!/^[A-Za-z0-9_-]{43}$/.test(mac))return null;
 try{return await crypto.subtle.verify("HMAC",await signingKey(env),unb64(mac),encoder.encode(name+"\0"+value+"."+expiry))?value:null;}catch{return null;}
}
const headers=()=>new Headers({"cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"});
const json=(value,status=200,cookies=[])=>{const h=headers();for(const c of cookies)h.append("set-cookie",c);return Response.json(value,{status,headers:h});};
const err=(message,status=400,cookies=[])=>json({error:message},status,cookies);
const clearPending=()=>cookie(PENDING,"",0,"Lax");
const redirect=(cookies)=>{const h=headers();h.set("location","/?community=global");for(const c of cookies)h.append("set-cookie",c);return new Response(null,{status:303,headers:h});};
const query=(db,sql,...args)=>db.prepare(sql).bind(...args);
function enabled(env){return env.SITEHOME_ACCOUNT_ENABLED==="true"&&env.SITEHOME_ACCOUNT_DB&&typeof env.SITEHOME_ACCOUNT_RATE_SALT==="string"&&env.SITEHOME_ACCOUNT_RATE_SALT.length>=32&&typeof env.DIAMOND_SITEHOME_ACCOUNT_CLIENT_ID==="string"&&/^[A-Za-z0-9_-]{32,128}$/.test(env.DIAMOND_SITEHOME_ACCOUNT_CLIENT_ID);}
const sameOrigin=r=>r.headers.get("origin")===ORIGIN&&r.headers.get("x-diamond-community")==="regular"&&(!r.headers.has("sec-fetch-site")||r.headers.get("sec-fetch-site")==="same-origin")&&r.headers.get("content-type")==="application/json";
async function limitedJson(response,max=32768){
 if(!response.ok)throw Object.assign(Error("upstream"),{status:response.status>=500||response.status===429?503:401});
 const reader=response.body?.getReader();if(!reader)throw Error("missing body");let n=0,parts=[];try{for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>max)throw Error("size");parts.push(x.value);}}finally{try{await reader.cancel()}catch{}}
 const bytes=new Uint8Array(n);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length;}const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));if(!data||typeof data!=="object"||Array.isArray(data))throw Error("json");return data;
}
async function upstream(fetchImpl,url,options={}){
 try{return await limitedJson(await fetchImpl(url,{...options,cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(6000)}));}
 catch(e){throw Object.assign(Error("issuer"),{status:e?.status===401?401:503});}
}
function parseToken(token){
 if(typeof token!=="string"||token.length>12000)throw Error("token");
 const parts=token.split(".");if(parts.length!==3)throw Error("shape");
 const decode=s=>JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(unb64(s)));
 return {parts,head:decode(parts[0]),claims:decode(parts[1]),sig:unb64(parts[2])};
}
export async function verifyIDToken(token,jwks,clientID,nonce,t=now()){
 const {parts,head,claims,sig}=parseToken(token);
 if(head?.alg!=="EdDSA"||typeof head.kid!=="string"||!head.kid||head.kid.length>256||head.crit||head.jku||head.x5u||head.jwk||sig.length!==64)throw Error("header");
 if(!Array.isArray(jwks?.keys)||jwks.keys.length>20)throw Error("keys");
 const matches=jwks.keys.filter(k=>k?.kid===head.kid);
 if(matches.length!==1)throw Error("kid");
 const key=matches[0];if(key.kty!=="OKP"||key.crv!=="Ed25519"||key.d||key.alg&&key.alg!=="EdDSA"||key.use&&key.use!=="sig"||key.key_ops&&!key.key_ops.includes("verify")||unb64(key.x).length!==32)throw Error("key");
 const pub=await crypto.subtle.importKey("jwk",{kty:"OKP",crv:"Ed25519",x:key.x,ext:true},{name:"Ed25519"},false,["verify"]);
 if(!await crypto.subtle.verify({name:"Ed25519"},pub,sig,encoder.encode(parts[0]+"."+parts[1])))throw Error("signature");
 const aud=typeof claims?.aud==="string"?[claims.aud]:claims?.aud;
 const date=v=>Number.isSafeInteger(v)&&v>0;
 if(claims?.iss!==ISSUER||!Array.isArray(aud)||!aud.length||aud.some(x=>typeof x!=="string")||new Set(aud).size!==aud.length||!aud.includes(clientID)||(aud.length>1&&claims.azp!==clientID)||(claims.azp!==undefined&&claims.azp!==clientID)||claims.nonce!==nonce||typeof claims.sub!=="string"||!claims.sub||claims.sub.length>256||!date(claims.exp)||!date(claims.iat)||claims.exp<=t||claims.iat>t+30||claims.iat<t-600||claims.exp<=claims.iat||claims.exp-claims.iat>36000||(claims.nbf!==undefined&&(!date(claims.nbf)||claims.nbf>t+30)))throw Error("claims");
 return claims;
}
// Bounded rate budget: rotating keyed IP digest, no raw IP stored, global ceiling.
async function startBudget(db,env,request,t){
 const ip=request.headers.get("CF-Connecting-IP")||"";
 if(!/^[0-9a-f:.]{3,64}$/i.test(ip))return false;
 const key=await signingKey(env);
 const bucket=Math.floor(t/600),minute=Math.floor(t/60);
 const digest=b64(await crypto.subtle.sign("HMAC",key,encoder.encode("oauth-start\0"+bucket+"\0"+ip)));
 // Reserve the global daily/minute budget BEFORE allocating any per-IP rows.
 const day=Math.floor(t/86400);
 const daily=await query(db,"INSERT INTO sitehome_account_ingress(digest,expires_at,count) VALUES(?1,?2,1) ON CONFLICT(digest) DO UPDATE SET count=count+1 WHERE count<60 RETURNING count","day:"+day,(day+1)*86400).first();
 if(!daily)return false;
 const global=await query(db,"INSERT INTO sitehome_account_ingress(digest,expires_at,count) VALUES(?1,?2,1) ON CONFLICT(digest) DO UPDATE SET count=count+1 WHERE count<10 RETURNING count","global:"+minute,(minute+1)*60).first();
 if(!global)return false;
 const allowed=await query(db,"INSERT INTO sitehome_account_ingress(digest,expires_at,count) VALUES(?1,?2,1) ON CONFLICT(digest) DO UPDATE SET count=count+1 WHERE count<5 RETURNING count",digest,(bucket+1)*600).first();
 return Boolean(allowed);
}
// Shared Site handoff consumes the same old homepage OAuth budget;
// it must not create an unbounded alternate ingress.
export async function reserveHomeAccountStart(request,env){
 if(!enabled(env)||!sameOrigin(request))return 403;
 const ip=request.headers.get("CF-Connecting-IP")||"";
 if(!/^[0-9a-f:.]{3,64}$/i.test(ip)||!env.COMMUNITY_EDGE_GUARD?.fetch)return 503;
 const edgeDigest=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",await signingKey(env),encoder.encode("home-oauth-edge\0"+Math.floor(now()/86400)+"\0"+ip))),v=>v.toString(16).padStart(2,"0")).join("");
 const guard=await env.COMMUNITY_EDGE_GUARD.fetch("https://community-edge.internal/check",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({digest:edgeDigest,action:"me"})});
 if(guard.status!==204)return guard.status===429?429:503;
 return await startBudget(env.SITEHOME_ACCOUNT_DB,env,request,now())?204:429;
}
async function start(request,env){
 if(request.method!=="POST"||!sameOrigin(request))return err("Same-origin sign-in required.",403);
 // Body is exactly an empty object; no redirect/client/identity values accepted.
 if(Number(request.headers.get("content-length")||0)>32)return err("Invalid request.");
 try{const body=await limitedJson(new Response(request.body),32);if(Object.keys(body).length!==0)return err("Invalid request.");}catch{return err("Invalid request.");}
 const db=env.SITEHOME_ACCOUNT_DB,state=rand(),verifier=rand(),nonce=rand(),browser=rand(),old=await openCookie(request,env,PENDING,/^[A-Za-z0-9_-]{43}$/),member=await openCookie(request,env,MEMBER,/^[a-f0-9]{64}$/);
 try{
  const budget=await reserveHomeAccountStart(request,env);
  if(budget!==204)return err(budget===429?"Too many sign-in requests. Try again later.":"Sign-in temporarily unavailable.",budget);
  const commands=[query(db,"DELETE FROM sitehome_account_ingress WHERE digest IN (SELECT digest FROM sitehome_account_ingress WHERE expires_at<=?1 LIMIT 40)",now()),query(db,"DELETE FROM sitehome_account_sessions WHERE token_hash IN (SELECT token_hash FROM sitehome_account_sessions WHERE expires_at<=?1 LIMIT 25)",now()),query(db,"DELETE FROM sitehome_account_pending WHERE token_hash IN (SELECT token_hash FROM sitehome_account_pending WHERE expires_at<=?1 LIMIT 20)",now()),query(db,"INSERT INTO sitehome_account_pending(token_hash,state_hash,verifier,nonce,expires_at) VALUES(?1,?2,?3,?4,?5)",await sha(browser),await sha(state),verifier,nonce,now()+TTL)];
  if(old&&/^[A-Za-z0-9_-]{43}$/.test(old))commands.unshift(query(db,"DELETE FROM sitehome_account_pending WHERE token_hash=?1",await sha(old)));
  if(member&&/^[0-9a-f]{64}$/.test(member))commands.unshift(query(db,"DELETE FROM sitehome_account_sessions WHERE token_hash=?1",await hexsha(member)));
  await db.batch(commands);
  const url=new URL(AUTH);url.search=new URLSearchParams({client_id:env.DIAMOND_SITEHOME_ACCOUNT_CLIENT_ID,redirect_uri:CALLBACK,response_type:"code",scope:"openid profile",state,nonce,code_challenge:await sha(verifier),code_challenge_method:"S256"});
  return json({authorizationURL:url.href},200,[cookie(PENDING,await sealedCookie(env,PENDING,browser,now()+TTL),TTL,"Lax"),cookie(MEMBER,"",0,"Strict")]);
 }catch{return err("Sign-in is temporarily unavailable.",503);}
}
async function callback(request,env,fetchImpl){
 if(request.method!=="GET")return err("Invalid callback.",405);
 const url=new URL(request.url),state=url.searchParams.get("state"),code=url.searchParams.get("code"),browser=await openCookie(request,env,PENDING,/^[A-Za-z0-9_-]{43}$/);
 if(url.searchParams.getAll("diamond_auth_callback").length!==1||url.searchParams.get("diamond_auth_callback")!=="1"||url.searchParams.getAll("state").length!==1||!state||!/^[A-Za-z0-9_-]{43}$/.test(state)||!browser||!/^[A-Za-z0-9_-]{43}$/.test(browser))return err("Start sign-in again.",401,[clearPending()]);
 try{
  // Atomic one-time state+browser proof; consume even on issuer error to block replay.
  const pending=await query(env.SITEHOME_ACCOUNT_DB,"DELETE FROM sitehome_account_pending WHERE token_hash=?1 AND state_hash=?2 AND expires_at>?3 RETURNING verifier,nonce",await sha(browser),await sha(state),now()).first();
  if(!pending)return err("Sign-in expired or was already used.",401,[clearPending()]);
  if(url.searchParams.has("error")||url.searchParams.getAll("code").length!==1||typeof code!=="string"||!code||code.length>2048||/[\u0000-\u001f\u007f]/.test(code))return err("Sign-in was not completed.",401,[clearPending()]);
  const tokens=await upstream(fetchImpl,TOKEN,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded","accept":"application/json"},body:new URLSearchParams({grant_type:"authorization_code",client_id:env.DIAMOND_SITEHOME_ACCOUNT_CLIENT_ID,code,redirect_uri:CALLBACK,code_verifier:pending.verifier})});
  if(typeof tokens.access_token!=="string"||!/^[A-Za-z0-9_-]{24,2048}$/.test(tokens.access_token)||String(tokens.token_type).toLowerCase()!=="bearer"||typeof tokens.id_token!=="string")return err("Identity proof was invalid.",401,[clearPending()]);
  const jwks=await upstream(fetchImpl,JWKS,{headers:{accept:"application/json"}});
  let claims;try{claims=await verifyIDToken(tokens.id_token,jwks,env.DIAMOND_SITEHOME_ACCOUNT_CLIENT_ID,pending.nonce);}catch{return err("Identity proof was invalid.",401,[clearPending()]);}
  const profile=await upstream(fetchImpl,USERINFO,{headers:{authorization:"Bearer "+tokens.access_token,accept:"application/json"}});
  if(profile.sub!==claims.sub)return err("Identity proof was invalid.",401,[clearPending()]);
  const claimHandle=claims[HANDLE]||claims.preferred_username,profileHandle=profile[HANDLE]||profile.preferred_username;
  const tokenHash=b64((await crypto.subtle.digest("SHA-512",encoder.encode(tokens.access_token))).slice(0,32));
  if(claims[VERIFIED]!==true||profile[VERIFIED]!==true||typeof claimHandle!=="string"||!/^[A-Za-z0-9._-]{3,32}$/.test(claimHandle)||typeof profileHandle!=="string"||claimHandle.toLowerCase()!==profileHandle.toLowerCase()||claims.at_hash!==tokenHash)return err("Verified DIAMOND account proof required.",401,[clearPending()]);
  const session=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
  const digest=await hexsha(session),expires=now()+SESSION_TTL,accountDB=env.SITEHOME_ACCOUNT_DB;
  const save=query(accountDB,"INSERT INTO sitehome_account_sessions(token_hash,handle,expires_at) VALUES(?1,?2,?3)",digest,claimHandle.toLowerCase(),expires);
  if(env.SITEHOME_COMMUNITY_SUBJECT_ENABLED==="true"){
    const account_id=await hexsha(ISSUER+"/oauth2/userinfo"+"\0"+claims.sub);
    await accountDB.batch([save,query(accountDB,"INSERT INTO sitehome_account_subjects(token_hash,account_id,expires_at) VALUES(?1,?2,?3)",digest,account_id,expires)]);
  }else await save.run();
  return redirect([cookie(MEMBER,await sealedCookie(env,MEMBER,session,now()+SESSION_TTL),SESSION_TTL,"Lax"),clearPending()]);
 }catch(e){return err(e?.status===401?"Sign in with DIAMOND again.":"Sign-in is temporarily unavailable.",e?.status===401?401:503,[clearPending()]);}
}
export async function accountRequest(request,env,fetchImpl=fetch){
 const url=new URL(request.url);if(url.origin!==ORIGIN)return err("Unknown application origin.",403);
 if(!enabled(env))return err("DIAMOND account connection is not enabled.",503);
 if(url.pathname==="/api/community-auth/start")return start(request,env);
 if(url.pathname==="/api/community-auth/callback")return callback(request,env,fetchImpl);
 if(!["/api/community-auth/status","/api/community-auth/logout"].includes(url.pathname))return err("Unknown account route.",404);
 if(request.method!=="POST"||!sameOrigin(request))return err("Same-origin account request required.",403);
 try{
   const body=await limitedJson(new Response(request.body),32);if(Object.keys(body).length)return err("Invalid request.");
   const token=await openCookie(request,env,MEMBER,/^[a-f0-9]{64}$/);
   if(!token||!/^[a-f0-9]{64}$/.test(token))return json({connected:false});
   const digest=await hexsha(token),db=env.SITEHOME_ACCOUNT_DB;
   if(url.pathname.endsWith("logout")){
     await query(db,"DELETE FROM sitehome_account_sessions WHERE token_hash=?1",digest).run();
     return json({connected:false},200,[cookie(MEMBER,"",0,"Strict")]);
   }
   const session=await query(db,"SELECT handle FROM sitehome_account_sessions WHERE token_hash=?1 AND expires_at>?2",digest,now()).first();
   return session?json({connected:true,diamondId:session.handle+"@Diamond.com",communityEnabled:env.COMMUNITY_PUBLIC_ENABLED==="true"&&env.SITEHOME_COMMUNITY_SUBJECT_ENABLED==="true"}):json({connected:false},200,[cookie(MEMBER,"",0,"Strict")]);
 }catch{return err("Account connection temporarily unavailable.",503);}
}

// Read proof from exact signed account BFF session, never a submitted handle/token. No provider call per chat request.
export async function communityAccount(request,env,reserveLookup){
 if(!enabled(env)||env.SITEHOME_COMMUNITY_SUBJECT_ENABLED!=="true"||new URL(request.url).origin!==ORIGIN||!sameOrigin(request))return null;
 const token=await openCookie(request,env,MEMBER,/^[a-f0-9]{64}$/);if(!token)return null;
 if(typeof reserveLookup==="function"&&!await reserveLookup())throw Object.assign(Error("Member verification capacity."),{status:429});
 const row=await query(env.SITEHOME_ACCOUNT_DB,"SELECT s.handle,p.account_id FROM sitehome_account_sessions s JOIN sitehome_account_subjects p ON p.token_hash=s.token_hash WHERE s.token_hash=?1 AND s.expires_at>?2 AND p.expires_at>?2",await hexsha(token),now()).first();
 return row&&/^[a-f0-9]{64}$/.test(row.account_id)&&/^[a-z0-9._-]{3,32}$/.test(row.handle)?row:null;
}
