import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {accountRequest,ORIGIN,ISSUER,GATEWAY,CALLBACK} from "../account-only-bff.mjs";
import {standaloneRequest} from "../standalone-api.mjs";
const rawSchema=["0001_member_community.sql","0002_peer_calls.sql","0003_public_guest.sql","0004_oauth_bff.sql","0005_account_only.sql"].map(n=>readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8")).join("\n");
class LocalD1{constructor(){this.raw=new DatabaseSync(":memory:");this.raw.exec(rawSchema);}prepare(sql){const db=this;return{bind(...args){const q=db.raw.prepare(sql);return{first:async()=>q.get(...args)||null,all:async()=>({results:q.all(...args)}),run:async()=>({success:true,meta:q.run(...args)})}}};}async batch(qs){this.raw.exec("BEGIN");try{const out=[];for(const q of qs)out.push(await q.run());this.raw.exec("COMMIT");return out;}catch(e){this.raw.exec("ROLLBACK");throw e;}}}
const enc=new TextEncoder(),b64=v=>Buffer.from(v).toString("base64url"),keypair=await crypto.subtle.generateKey({name:"Ed25519"},true,["sign","verify"]),pub=await crypto.subtle.exportKey("jwk",keypair.publicKey),kid="fixture-key",CLIENT="fixture-diamondsitechat-client-1234";
const jwks={keys:[{...pub,kid,alg:"EdDSA",use:"sig"}]};
const now=()=>Math.floor(Date.now()/1000);
async function signed(claims={},head={},signer=keypair.privateKey){const h=b64(enc.encode(JSON.stringify({alg:"EdDSA",kid,...head}))),p=b64(enc.encode(JSON.stringify({iss:ISSUER,aud:CLIENT,sub:"fixture-subject",nonce:"fixture-nonce",iat:now(),exp:now()+300,...claims})));return h+"."+p+"."+b64(await crypto.subtle.sign({name:"Ed25519"},signer,enc.encode(h+"."+p)));}
const local=()=>({SITECHAT_ACCOUNT_ENABLED:"true",SITECHAT_ACCOUNT_RATE_SALT:"synthetic-oauth-rate-secret-000000000000",DIAMOND_SITECHAT_ACCOUNT_CLIENT_ID:CLIENT,SITECHAT_ACCOUNT_DB:new LocalD1()});
const common={"origin":ORIGIN,"content-type":"application/json","x-diamond-community":"regular","sec-fetch-site":"same-origin","CF-Connecting-IP":"192.0.2.88"};
const cookieFrom=(r,n)=>r.headers.getSetCookie().find(x=>x.startsWith(n+"="))?.split(";")[0];
const pendingName="__Host-ds_account_pending",memberName="__Host-ds_account";
function startReq(extra={}){return new Request(ORIGIN+"/api/identity/account-start",{method:"POST",headers:{...common,...extra},body:"{}"});}
function api(action,body={},cookie="",headers={}){return new Request(ORIGIN+"/api/community",{method:"POST",headers:{...common,cookie,...headers},body:JSON.stringify({action,...body})});}
function callback(a,cookie,code="synthetic-code",state=a.searchParams.get("state")){return new Request(CALLBACK+"&"+new URLSearchParams({state,code}),{headers:{cookie}});}
async function begin(env){const r=await accountRequest(startReq(),env);assert.equal(r.status,200);const a=new URL((await r.json()).authorizationURL),cookie=cookieFrom(r,pendingName);assert.equal(a.origin,"https://diamondcloud.pages.dev");assert.equal(a.pathname,"/identity/authorize");assert.equal(a.searchParams.get("redirect_uri"),CALLBACK);assert.equal(a.searchParams.get("client_id"),CLIENT);assert.equal(a.searchParams.get("code_challenge_method"),"S256");assert.match(r.headers.getSetCookie()[0],/Secure; HttpOnly; SameSite=Lax/);return {a,cookie};}
function issuer(a,options={}){let requests=[];const f=async(url,opts)=>{requests.push(url);assert.equal(opts.redirect,"manual");assert.equal(opts.cache,"no-store");if(url===GATEWAY+"/token"){const p=opts.body;assert.equal(p.get("client_id"),CLIENT);assert.equal(p.get("redirect_uri"),CALLBACK);assert.equal(p.get("code"),"synthetic-code");assert.equal(b64(await crypto.subtle.digest("SHA-256",enc.encode(p.get("code_verifier")))),a.searchParams.get("code_challenge"));if(options.outage)return Response.json({}, {status:503});return Response.json({access_token:"synthetic_access_token_1234567890",token_type:"Bearer",id_token:await signed({nonce:a.searchParams.get("nonce"),preferred_username:"fixture-member","https://diamondbot.pages.dev/claims/diamond_account_verified":true,at_hash:b64((await crypto.subtle.digest("SHA-512",enc.encode("synthetic_access_token_1234567890"))).slice(0,32)),...options.claims})});}if(url===GATEWAY+"/keys")return Response.json(jwks);if(url===GATEWAY+"/userinfo"){assert.equal(opts.headers.authorization,"Bearer synthetic_access_token_1234567890");return Response.json({sub:options.sub??"fixture-subject",preferred_username:"fixture-member","https://diamondbot.pages.dev/claims/diamond_account_verified":options.verified!==false,email:"private@example.invalid"});}throw Error("unexpected URL");};return {f,requests};}
function accountPath(path,cookie="",extra={}){return new Request(ORIGIN+"/api/identity/account-"+path,{method:"POST",headers:{...common,cookie,...extra},body:"{}"});}
test("Cloud-only signed account session; no member/messaging grant, no tokens returned",async()=>{
 const e=local(),{a,cookie}=await begin(e),i=issuer(a,{claims:{iat:now(),exp:now()+36000}}),r=await accountRequest(callback(a,cookie),e,i.f);
 assert.equal(r.status,303);assert.equal(r.headers.get("location"),"/account.html");
 const member=cookieFrom(r,memberName);assert.ok(member);assert.match(r.headers.getSetCookie()[0],/Secure; HttpOnly; SameSite=Strict/);
 assert.equal((await accountRequest(callback(a,cookie),e,i.f)).status,401);
 assert.equal(i.requests.length,3);
 const db=e.SITECHAT_ACCOUNT_DB.raw;
 assert.equal(db.prepare("SELECT count(*) n FROM community_sessions").get().n,0);
 assert.equal(db.prepare("SELECT count(*) n FROM community_members").get().n,0);
 assert.equal(db.prepare("SELECT count(*) n FROM sitechat_account_pending").get().n,0);
 const stored=db.prepare("SELECT * FROM sitechat_account_sessions").get();
 assert.notEqual(stored.token_hash,member.split("=")[1]);assert.equal(stored.handle,"fixture-member");assert.ok(!JSON.stringify(stored).includes("synthetic_access_token"));
 const status=await standaloneRequest(accountPath("status",member),e);
 assert.deepEqual(await status.json(),{connected:true,diamondId:"fixture-member@Diamond.com",communityEnabled:false});
 assert.equal((await standaloneRequest(api("me",{},member),e)).status,503);
 assert.equal((await standaloneRequest(api("global",{},member),e)).status,503);
 assert.equal((await accountRequest(accountPath("status",member,{origin:"https://evil.invalid"}),e)).status,403);
 assert.equal((await accountRequest(accountPath("status",member,{"x-diamond-community":"private"}),e)).status,403);
 assert.equal((await accountRequest(accountPath("logout",member),e)).status,200);
 assert.deepEqual(await (await accountRequest(accountPath("status",member),e)).json(),{connected:false});
 assert.equal(db.prepare("SELECT count(*) n FROM sitechat_account_sessions").get().n,0);
});
test("disabled, invalid verified claims, nonce/audience/subject mismatch, hash mismatch fail closed",async()=>{
 assert.equal((await accountRequest(startReq(),{})).status,503);
 for(const opt of [{verified:false},{sub:"other"},{claims:{exp:now()+36001}},{claims:{aud:"wrong"}},{claims:{nonce:"wrong"}},{claims:{at_hash:"wrong"}},{claims:{"https://diamondbot.pages.dev/claims/diamond_account_verified":false}},{claims:{preferred_username:"other-member"}}]){
  const e=local(),{a,cookie}=await begin(e),i=issuer(a,opt),r=await accountRequest(callback(a,cookie),e,i.f);
  assert.equal(r.status,401,JSON.stringify(opt));assert.equal(e.SITECHAT_ACCOUNT_DB.raw.prepare("SELECT count(*) n FROM sitechat_account_sessions").get().n,0);
 }
});
test("callback marker exact, state and browser one-time, expiry/rate and no cross-origin start",async()=>{
 const e=local(),{a,cookie}=await begin(e),i=issuer(a);
 assert.equal((await accountRequest(startReq({origin:"https://evil.invalid"}),e)).status,403);
 const noMarker=new URL(CALLBACK);noMarker.searchParams.delete("diamond_auth_callback");noMarker.searchParams.set("state",a.searchParams.get("state"));noMarker.searchParams.set("code","synthetic-code");
 assert.equal((await accountRequest(new Request(noMarker,{headers:{cookie}}),e,i.f)).status,401);
 assert.equal(i.requests.length,0);
 assert.equal((await accountRequest(callback(a,cookie,"synthetic-code","A".repeat(43)),e,i.f)).status,401);
 assert.equal(i.requests.length,0);
 e.SITECHAT_ACCOUNT_DB.raw.exec("UPDATE sitechat_account_pending SET expires_at=1");
 assert.equal((await accountRequest(callback(a,cookie),e,i.f)).status,401);
 assert.equal(i.requests.length,0);
 for(let j=0;j<4;j++)assert.equal((await accountRequest(startReq(),e)).status,200);
 assert.equal((await accountRequest(startReq(),e)).status,429);
});

test("forged cookie MAC rejected before D1 and daily ceiling prevents per-IP allocation",async()=>{
 const e=local(),{a,cookie}=await begin(e),i=issuer(a),db=e.SITECHAT_ACCOUNT_DB;
 const forbidden={...e,SITECHAT_ACCOUNT_DB:{prepare(){throw Error("forged token reached D1");}}};
 const forged=memberName+"="+"f".repeat(64)+"."+(now()+500)+"."+"A".repeat(43);
 assert.deepEqual(await (await accountRequest(accountPath("status",forged),forbidden)).json(),{connected:false});
 const forgedPending=pendingName+"="+"A".repeat(43)+"."+(now()+200)+"."+"A".repeat(43);
 assert.equal((await accountRequest(callback(a,forgedPending),forbidden,i.f)).status,401);
 assert.equal(i.requests.length,0);
 const day="day:"+Math.floor(now()/86400);
 db.raw.prepare("UPDATE sitechat_account_ingress SET count=60 WHERE digest=?").run(day);
 const before=db.raw.prepare("SELECT COUNT(*) n FROM sitechat_account_ingress").get().n;
 assert.equal((await accountRequest(startReq({"CF-Connecting-IP":"192.0.2.123"}),e)).status,429);
 assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM sitechat_account_ingress").get().n,before);
});
