import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createServer} from "node:https";
import {chromium} from "playwright";
import {standaloneRequest} from "../standalone-api.mjs";
import {ORIGIN,ISSUER,CALLBACK} from "../oauth-bff.mjs";
const base=new URL("../../",import.meta.url),read=p=>readFileSync(new URL(p,base),"utf8");
const raw=new DatabaseSync(":memory:");for(const file of ["0001_member_community.sql","0002_peer_calls.sql","0003_public_guest.sql","0004_oauth_bff.sql"])raw.exec(read("community/migrations/"+file));
const db={prepare(sql){return{bind(...args){const q=raw.prepare(sql);return{first:async()=>q.get(...args)||null,all:async()=>({results:q.all(...args)}),run:async()=>({success:true,meta:q.run(...args)})};}};},async batch(qs){raw.exec("BEGIN");try{const out=[];for(const q of qs)out.push(await q.run());raw.exec("COMMIT");return out;}catch(e){raw.exec("ROLLBACK");throw e;}}};
const CLIENT="synthetic-standalone-browser-client",env={COMMUNITY_ENABLED:"true",COMMUNITY_OAUTH_ENABLED:"true",COMMUNITY_OAUTH_RATE_SALT:"synthetic-browser-oauth-rate-salt-000000",COMMUNITY_GUEST_ENABLED:"true",COMMUNITY_GUEST_RATE_SALT:"synthetic-guest-browser-rate-salt-000000",DIAMOND_COMMUNITY_CLIENT_ID:CLIENT,COMMUNITY_DB:db};
const keys=await crypto.subtle.generateKey({name:"Ed25519"},true,["sign","verify"]),pub=await crypto.subtle.exportKey("jwk",keys.publicKey),b64=v=>Buffer.from(v).toString("base64url"),enc=new TextEncoder();
let authRequest=null,exchanges=0;
async function fixtureIssuer(url,options){
 if(url===ISSUER+"/oauth2/token"){
  assert.equal(options.body.get("code"),"synthetic-browser-code");
  assert.equal(options.body.get("redirect_uri"),CALLBACK);assert.equal(options.body.get("client_id"),CLIENT);
  assert.equal(b64(await crypto.subtle.digest("SHA-256",enc.encode(options.body.get("code_verifier")))),authRequest.searchParams.get("code_challenge"));
  exchanges++;const t=Math.floor(Date.now()/1000),head=b64(enc.encode(JSON.stringify({alg:"EdDSA",kid:"browser-fixture"}))),claims=b64(enc.encode(JSON.stringify({iss:ISSUER,aud:CLIENT,sub:"synthetic-browser-sub",nonce:authRequest.searchParams.get("nonce"),iat:t,exp:t+300})));
  return Response.json({token_type:"Bearer",access_token:"synthetic_browser_access_token_123456",id_token:head+"."+claims+"."+b64(await crypto.subtle.sign({name:"Ed25519"},keys.privateKey,enc.encode(head+"."+claims)))});
 }
 if(url===ISSUER+"/jwks")return Response.json({keys:[{...pub,kid:"browser-fixture",alg:"EdDSA",use:"sig"}]});
 if(url===ISSUER+"/oauth2/userinfo"){assert.equal(options.headers.authorization,"Bearer synthetic_browser_access_token_123456");return Response.json({sub:"synthetic-browser-sub",preferred_username:"fixture-browser",email:"never-exposed@example.invalid"});}
 throw Error("unexpected issuer URL");
}
const server=createServer({key:readFileSync(process.env.FIXTURE_TLS_KEY),cert:readFileSync(process.env.FIXTURE_TLS_CERT)},async(req,res)=>{
 try{
  const host=req.headers.host?.split(":")[0],u=new URL(req.url,"https://"+host);
  if(host==="diamondbot.pages.dev"&&u.pathname==="/api/auth/oauth2/authorize"){
   assert.equal(u.searchParams.get("client_id"),CLIENT);assert.equal(u.searchParams.get("redirect_uri"),CALLBACK);assert.equal(u.searchParams.get("response_type"),"code");assert.equal(u.searchParams.get("code_challenge_method"),"S256");authRequest=u;
   // Simulated issuer selection approved explicitly by the synthetic browser click.
   const cb=new URL(CALLBACK);cb.searchParams.set("code","synthetic-browser-code");cb.searchParams.set("state",u.searchParams.get("state"));
   res.writeHead(200,{"content-type":"text/html","referrer-policy":"no-referrer"});res.end('<!doctype html><title>Synthetic issuer</title><a id="approve" href="'+cb.href.replaceAll("&","&amp;")+'">Approve synthetic account</a>');return;
  }
  if(host!=="diamondsitechat.pages.dev"){res.writeHead(404);res.end();return;}
  if(u.pathname==="/"){res.writeHead(200,{"content-type":"text/html"});res.end('<!doctype html><a href="/community.html">Open community</a>');return;}
  const staticFiles={"/community.html":["community/standalone-panel-dist/community.html","text/html"],"/community/member-chat.js":["community/member-chat.js","text/javascript"],"/community/member-chat.css":["community/member-chat.css","text/css"]};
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
test("actual top-level browser BFF activation, HttpOnly cookie, local logout and guest rejection of member features",{timeout:90000},async()=>{
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const port=server.address().port;
 const browser=await chromium.launch({headless:true,args:["--host-resolver-rules=MAP diamondsitechat.pages.dev 127.0.0.1:"+port+", MAP diamondbot.pages.dev 127.0.0.1:"+port+", MAP * ~NOTFOUND","--no-proxy-server"]});
 try{
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  // All external asset content synthetic fixture; no production request.
  await page.route("https://diamondchat.pages.dev/diamond-composer.js",r=>r.fulfill({contentType:"text/javascript",body:read(".canonical-composer-fixture/diamond-composer.js")}));
  await page.route("https://diamondchat.pages.dev/diamond-composer.css",r=>r.fulfill({contentType:"text/css",body:read(".canonical-composer-fixture/diamond-composer.css")}));
  await page.route("https://diamondsite.pages.dev/assets/diamondsite-tab.gif",r=>r.fulfill({contentType:"image/gif",body:readFileSync(new URL("assets/diamondsite-tab.gif",base))}));
  await page.route("https://diamondchat.pages.dev/api/brand-logo",r=>r.abort());
  await page.goto(ORIGIN+"/community.html");await page.getByRole("button",{name:"Continue with DIAMOND"}).click();
  await page.getByRole("link",{name:"Approve synthetic account"}).waitFor();
  assert.equal(new URL(page.url()).origin,"https://diamondbot.pages.dev");
  let cookies=await context.cookies(ORIGIN);const pending=cookies.find(c=>c.name==="__Host-ds_oauth_pending");assert.ok(pending?.httpOnly&&pending.secure&&pending.sameSite==="Lax");
  await page.getByRole("link",{name:"Approve synthetic account"}).click();await page.locator("#profileForm").waitFor();
  assert.equal(page.url(),ORIGIN+"/community.html");assert.equal(exchanges,1);cookies=await context.cookies(ORIGIN);
  const member=cookies.find(c=>c.name==="__Host-ds_community");assert.ok(member?.httpOnly&&member.secure&&member.sameSite==="Strict");assert.equal(cookies.some(c=>c.name==="__Host-ds_oauth_pending"),false);
  assert.equal(await page.evaluate(()=>document.cookie.includes("__Host-ds_community")),false);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
  await page.locator("#displayName").fill("Synthetic Browser Member");await page.locator("#discoverable").check();await page.locator("#dmAllowed").check();await page.locator("#consent").check();await page.getByRole("button",{name:"Save profile"}).click();
  await page.locator("#composer").waitFor();await page.locator("#message").fill("synthetic browser global");await page.locator("#message").press("Enter");await page.getByText("synthetic browser global",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Sign out",exact:true}).click();await page.getByRole("link",{name:"Open community"}).waitFor();assert.equal((await context.cookies(ORIGIN)).some(c=>c.name==="__Host-ds_community"),false);assert.equal(raw.prepare("SELECT count(*) n FROM community_sessions").get().n,0);
  await page.getByRole("link",{name:"Open community"}).click();await page.locator("#guestConsent").check();await page.getByRole("button",{name:"Continue as Guest"}).click();await page.locator("#composer").waitFor();assert.equal(await page.getByRole("tab",{name:"Members & Friends"}).isDisabled(),true);assert.equal(await page.getByRole("tab",{name:"Private Chat"}).isDisabled(),true);assert.equal(await page.getByText("synthetic browser global",{exact:true}).count(),1);
  console.log("Synthetic HTTPS browser: real cookie behavior, explicit issuer approval, member Global, local logout, guest-only Global. No external identity requests.");
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
