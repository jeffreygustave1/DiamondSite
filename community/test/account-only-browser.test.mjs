import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createServer} from "node:https";
import {chromium} from "playwright";
import {standaloneRequest} from "../standalone-api.mjs";
import {ORIGIN,ISSUER,GATEWAY,CALLBACK} from "../account-only-bff.mjs";
const base=new URL("../../",import.meta.url),read=p=>readFileSync(new URL(p,base),"utf8");
const raw=new DatabaseSync(":memory:");for(const file of ["0001_member_community.sql","0002_peer_calls.sql","0003_public_guest.sql","0004_oauth_bff.sql","0005_account_only.sql"])raw.exec(read("community/migrations/"+file));
const db={prepare(sql){return{bind(...args){const q=raw.prepare(sql);return{first:async()=>q.get(...args)||null,all:async()=>({results:q.all(...args)}),run:async()=>({success:true,meta:q.run(...args)})};}};},async batch(qs){raw.exec("BEGIN");try{const out=[];for(const q of qs)out.push(await q.run());raw.exec("COMMIT");return out;}catch(e){raw.exec("ROLLBACK");throw e;}}};
const CLIENT="synthetic-standalone-browser-client",env={SITECHAT_ACCOUNT_ENABLED:"true",SITECHAT_ACCOUNT_RATE_SALT:"synthetic-browser-oauth-rate-salt-000000",DIAMOND_SITECHAT_ACCOUNT_CLIENT_ID:CLIENT,SITECHAT_ACCOUNT_DB:db};
const keys=await crypto.subtle.generateKey({name:"Ed25519"},true,["sign","verify"]),pub=await crypto.subtle.exportKey("jwk",keys.publicKey),b64=v=>Buffer.from(v).toString("base64url"),enc=new TextEncoder();
let authRequest=null,exchanges=0;
async function fixtureIssuer(url,options){
 if(url===GATEWAY+"/token"){
  assert.equal(options.body.get("code"),"synthetic-browser-code");
  assert.equal(options.body.get("redirect_uri"),CALLBACK);assert.equal(options.body.get("client_id"),CLIENT);
  assert.equal(b64(await crypto.subtle.digest("SHA-256",enc.encode(options.body.get("code_verifier")))),authRequest.searchParams.get("code_challenge"));
  exchanges++;const t=Math.floor(Date.now()/1000),head=b64(enc.encode(JSON.stringify({alg:"EdDSA",kid:"browser-fixture"}))),claims=b64(enc.encode(JSON.stringify({iss:ISSUER,aud:CLIENT,sub:"synthetic-browser-sub",nonce:authRequest.searchParams.get("nonce"),iat:t,exp:t+300,preferred_username:"fixture-browser","https://diamondbot.pages.dev/claims/diamond_account_verified":true,at_hash:b64((await crypto.subtle.digest("SHA-512",enc.encode("synthetic_browser_access_token_123456"))).slice(0,32))})));
  return Response.json({token_type:"Bearer",access_token:"synthetic_browser_access_token_123456",id_token:head+"."+claims+"."+b64(await crypto.subtle.sign({name:"Ed25519"},keys.privateKey,enc.encode(head+"."+claims)))});
 }
 if(url===GATEWAY+"/keys")return Response.json({keys:[{...pub,kid:"browser-fixture",alg:"EdDSA",use:"sig"}]});
 if(url===GATEWAY+"/userinfo"){assert.equal(options.headers.authorization,"Bearer synthetic_browser_access_token_123456");return Response.json({sub:"synthetic-browser-sub",preferred_username:"fixture-browser","https://diamondbot.pages.dev/claims/diamond_account_verified":true,email:"never-exposed@example.invalid"});}
 throw Error("unexpected issuer URL");
}
const server=createServer({key:readFileSync(process.env.FIXTURE_TLS_KEY),cert:readFileSync(process.env.FIXTURE_TLS_CERT)},async(req,res)=>{
 try{
  const host=req.headers.host?.split(":")[0],u=new URL(req.url,"https://"+host);
  if(host==="diamondcloud.pages.dev"&&u.pathname==="/identity/authorize"){
   assert.equal(u.searchParams.get("client_id"),CLIENT);assert.equal(u.searchParams.get("redirect_uri"),CALLBACK);assert.equal(u.searchParams.get("response_type"),"code");assert.equal(u.searchParams.get("code_challenge_method"),"S256");authRequest=u;
   // Simulated issuer selection approved explicitly by the synthetic browser click.
   const cb=new URL(CALLBACK);cb.searchParams.set("code","synthetic-browser-code");cb.searchParams.set("state",u.searchParams.get("state"));
   res.writeHead(200,{"content-type":"text/html","referrer-policy":"no-referrer"});res.end('<!doctype html><title>Synthetic issuer</title><a id="approve" href="'+cb.href.replaceAll("&","&amp;")+'">Approve synthetic account</a>');return;
  }
  if(host!=="diamondsitechat.pages.dev"){res.writeHead(404);res.end();return;}
  if(u.pathname==="/"){res.writeHead(200,{"content-type":"text/html"});res.end('<!doctype html><a href="/community.html">Open community</a>');return;}
  const staticFiles={"/account.html":["community/standalone-deployment/account.html","text/html"],"/account.js":["community/standalone-deployment/account.js","text/javascript"],"/account.css":["community/standalone-deployment/account.css","text/css"]};
  if(staticFiles[u.pathname]){const [path,type]=staticFiles[u.pathname];res.writeHead(200,{"content-type":type});res.end(read(path));return;}
  if(!u.pathname.startsWith("/api/")){res.writeHead(404);res.end();return;}
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const headers=new Headers(req.headers);headers.set("CF-Connecting-IP","192.0.2.77");
  const init={method:req.method,headers};if(req.method!=="GET"&&req.method!=="HEAD")init.body=Buffer.concat(chunks);
  const r=await standaloneRequest(new Request(u.href,init),env,fixtureIssuer);
  for(const [k,v] of r.headers)if(k!=="set-cookie")res.setHeader(k,v);
  if(r.headers.getSetCookie().length)res.setHeader("set-cookie",r.headers.getSetCookie());
  res.statusCode=r.status;res.end(Buffer.from(await r.arrayBuffer()));
 }catch(e){console.error("Synthetic HTTPS fixture error",e.message);res.writeHead(500);res.end("fixture error");}
});
test("actual HTTPS account-only browser flow, mobile and desktop, no credentials or community session",{timeout:90000},async()=>{
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const port=server.address().port;
 const browser=await chromium.launch({headless:true,args:["--host-resolver-rules=MAP diamondsitechat.pages.dev 127.0.0.1:"+port+", MAP diamondcloud.pages.dev 127.0.0.1:"+port+", MAP * ~NOTFOUND","--no-proxy-server"]});
 try{
  for(const width of [390,1366]){
   const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:844},isMobile:width===390,hasTouch:width===390});
   const page=await context.newPage();await page.goto(ORIGIN+"/account.html");
   assert.equal(await page.locator("input").count(),0);
   await page.getByRole("button",{name:"Sign in, sign up"}).click();
   await page.getByRole("link",{name:"Approve synthetic account"}).waitFor();
   assert.equal(new URL(page.url()).origin,"https://diamondcloud.pages.dev");
   let cookies=await context.cookies(ORIGIN);const pending=cookies.find(c=>c.name==="__Host-ds_account_pending");assert.ok(pending?.httpOnly&&pending.secure&&pending.sameSite==="Lax");
   await page.getByRole("link",{name:"Approve synthetic account"}).click();
   await page.getByText("Connected as fixture-browser@Diamond.com",{exact:true}).waitFor();
   assert.equal(page.url(),ORIGIN+"/account.html");
   cookies=await context.cookies(ORIGIN);const account=cookies.find(c=>c.name==="__Host-ds_account");
   assert.ok(account?.httpOnly&&account.secure&&account.sameSite==="Strict");
   assert.equal(cookies.some(c=>c.name==="__Host-ds_account_pending"||c.name==="__Host-ds_community"),false);
   assert.equal(await page.evaluate(()=>document.cookie.includes("__Host-ds_account")),false);
   assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await page.evaluate(async()=>{const r=await fetch("/api/community",{method:"POST",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:JSON.stringify({action:"me"})});return r.status;}),503);
   await page.getByRole("button",{name:"Sign out of Site Chat"}).click();
   await page.getByRole("button",{name:"Sign in, sign up"}).waitFor();
   assert.equal((await context.cookies(ORIGIN)).some(c=>c.name==="__Host-ds_account"),false);
   await context.close();
  }
  assert.equal(exchanges,2);assert.equal(raw.prepare("SELECT count(*) n FROM sitechat_account_sessions").get().n,0);
  assert.equal(raw.prepare("SELECT count(*) n FROM community_sessions").get().n,0);
  assert.equal(raw.prepare("SELECT count(*) n FROM community_members").get().n,0);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
