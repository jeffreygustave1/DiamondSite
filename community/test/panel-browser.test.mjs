import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { communityRequest } from "../../functions/api/_community.mjs";
const sourceDir=new URL("../../",import.meta.url);
const read=p=>readFileSync(new URL(p,sourceDir),"utf8");
const bytes=p=>readFileSync(new URL(p,sourceDir));
async function canonicalFixture(page){
 await page.route("https://diamondchat.pages.dev/diamond-composer.js",route=>route.fulfill({contentType:"text/javascript",body:read(".canonical-composer-fixture/diamond-composer.js")}));
 await page.route("https://diamondchat.pages.dev/diamond-composer.css",route=>route.fulfill({contentType:"text/css",body:read(".canonical-composer-fixture/diamond-composer.css")}));
 await page.route("https://diamondsite.pages.dev/assets/diamondsite-tab.gif",route=>route.fulfill({contentType:"image/gif",body:bytes("assets/diamondsite-tab.gif")}));
 await page.route("https://diamondchat.pages.dev/api/brand-logo",route=>route.abort());
}
const raw=new DatabaseSync(":memory:");
for(const file of ["0001_member_community.sql","0002_peer_calls.sql","0003_public_guest.sql"])raw.exec(read("community/migrations/"+file));
const db={
 prepare(sql){return {bind(...args){const s=raw.prepare(sql);return{first:async()=>s.get(...args)||null,all:async()=>({results:s.all(...args)}),run:async()=>({success:true,meta:s.run(...args)})};}};},
 async batch(stmts){raw.exec("BEGIN");try{const result=[];for(const s of stmts)result.push(await s.run());raw.exec("COMMIT");return result;}catch(e){raw.exec("ROLLBACK");throw e;}}
};
const env={COMMUNITY_ENABLED:"true",COMMUNITY_DB:db,COMMUNITY_GUEST_ENABLED:"true",COMMUNITY_GUEST_RATE_SALT:"synthetic-browser-test-salt-0000000000000000"};
const tokenA="a".repeat(40),tokenB="b".repeat(40);
const issuer=async(url,opts)=>{
 assert.equal(url,"https://diamondbot.pages.dev/api/auth/oauth2/userinfo");
 assert.equal(opts.redirect,"manual");
 const a=opts.headers.authorization==="Bearer "+tokenA,b=opts.headers.authorization==="Bearer "+tokenB;
 return a||b?Response.json({sub:a?"browser-test-a":"browser-test-b",preferred_username:a?"member-a":"member-b","https://diamondbot.pages.dev/claims/diamond_account_verified":true}):Response.json({error:"invalid"},{status:401});
};
const fixture=`<!doctype html><html><head><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style></head><body><iframe id="community"></iframe>
<script>const frame=document.getElementById('community');const browserTabs=[{id:1,url:location.origin+'/community.html'}];let activeBrowserTab=1;const browserFrames=new Map([[1,frame]]);
function createBrowserTab(){throw Error('Unexpected new browser tab');}
function switchBrowserTab(id){activeBrowserTab=id;}function openInDiamondBrowser(){throw Error('Unexpected browser navigation');}
function browserNotice(){} window.startCommunity=()=>{frame.src='/community.html'};</script>
<script src="/community/host.js"></script></body></html>`;
const files={"/community.html":["community.html","text/html"],"/community/member-chat.js":["community/member-chat.js","text/javascript"],"/community/member-chat.css":["community/member-chat.css","text/css"],"/community/host.js":["community/host.js","text/javascript"]};
let origin;
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,origin).pathname;
  if(pathname==="/"){res.writeHead(200,{"content-type":"text/html"});res.end(fixture);return;}
  if(files[pathname]){const [file,mime]=files[pathname];res.writeHead(200,{"content-type":mime});res.end(read(file));return;}
  if(pathname!=="/api/community"){res.writeHead(404);res.end();return;}
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const headers=new Headers(req.headers);headers.set("CF-Connecting-IP","192.0.2.33");
  const r=await communityRequest(new Request(origin+req.url,{method:req.method,headers,body:Buffer.concat(chunks)}),env,issuer);
  for(const [k,v] of r.headers)res.setHeader(k,v);res.statusCode=r.status;res.end(Buffer.from(await r.arrayBuffer()));
 }catch(e){console.error("Synthetic panel route failed",e.message);res.writeHead(500);res.end("{}");}
});
async function session(page,token,name){
 await canonicalFixture(page);await page.goto(origin);
 const result=await page.evaluate(async({token,name})=>{
  const post=async(action,args)=>fetch("/api/community",{method:"POST",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:JSON.stringify({action,...args})});
  const s=await post("session",{accessToken:token});if(!s.ok)return [s.status];
  const p=await post("activate",{displayName:name,discoverable:true,dmAllowed:true,consent:true});
  window.startCommunity();return [s.status,p.status];
 },{token,name});assert.deepEqual(result,[200,200]);
 const frame=page.frameLocator("#community");await frame.getByRole("tab",{name:"Global",exact:true}).waitFor();
 return frame;
}
async function navGeometry(frame){
 const rects=await frame.locator("#memberNavigation").evaluate(el=>Array.from(el.children).map(b=>{const r=b.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,width:r.width}}));
 assert.equal(rects.length,3);assert.ok(rects.every(r=>Math.abs(r.y-rects[0].y)<1));assert.ok(rects.every(r=>r.width>90));assert.ok(rects[1].x>rects[0].x&&rects[2].x>rects[1].x);
 assert.equal(await frame.locator("body").evaluate(el=>el.scrollWidth<=window.innerWidth+1),true);
 const r=await frame.locator("#messages").boundingBox();assert.ok(r&&r.height>170,"Conversation uses meaningful vertical space");
}
test("one horizontal community panel at desktop and mobile, two members and guest Global boundaries",{timeout:90000},async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));origin="http://127.0.0.1:"+server.address().port;
 let launch={headless:true};
 if(process.env.DIAMOND_CHROMIUM_MODULE){
  const binary=(await import(process.env.DIAMOND_CHROMIUM_MODULE)).default;
  launch={headless:true,executablePath:await binary.executablePath(),args:binary.args.filter(a=>!["--disable-web-security","--allow-running-insecure-content","--disable-site-isolation-trials"].includes(a))};
 }
 const browser=await chromium.launch(launch);
 try{
  const aPage=await browser.newPage({viewport:{width:1280,height:800}}),bPage=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const a=await session(aPage,tokenA,"Synthetic Alpha"),b=await session(bPage,tokenB,"Synthetic Beta");
  await a.locator("#composer").waitFor();await b.locator("#composer").waitFor();
  await navGeometry(a);await navGeometry(b);
  for(const frame of [a,b]){
   assert.equal(await frame.locator("#composerOptions").getAttribute("data-diamond-composer-variant"),"host-actions");
   assert.equal(await frame.locator("#socialDiamond-launcher img").getAttribute("src"),"https://diamondsite.pages.dev/assets/diamondsite-tab.gif");
   await frame.locator("#socialDiamond-launcher img").evaluate(img=>img.decode());
   assert.ok(await frame.locator("#socialDiamond-launcher img").evaluate(img=>img.naturalWidth>0));
   assert.equal(await frame.locator("#composerOptions [data-mode], #composerOptions .diamond-voice-controls").count(),0);
   const boxes=await Promise.all(["#socialPlus-launcher","#message","#socialDiamond-launcher"].map(selector=>frame.locator(selector).boundingBox()));
   assert.ok(boxes.every(Boolean));assert.ok(boxes[0].x<boxes[1].x&&boxes[1].x<boxes[2].x);assert.ok(boxes[1].width>100);
  }
  assert.equal(await a.getByRole("tab",{name:"Global",exact:true}).getAttribute("aria-selected"),"true");
  await a.locator("#message").fill("synthetic global panel message");
  await a.locator("#socialPlus-launcher").click();assert.equal(await a.locator("#socialPlus-menu [data-diamond-action=photo]").isDisabled(),true);
  await a.locator("#socialPlus-menu [data-diamond-action=emoji]").click();await a.locator("#emojiChoices").getByRole("button",{name:"😊",exact:true}).click();
  await a.locator("#message").press("Enter");
  await a.getByText("synthetic global panel message😊",{exact:true}).waitFor();
  await b.locator("#refresh").click();await b.getByText("synthetic global panel message😊",{exact:true}).waitFor();
  await a.getByRole("tab",{name:"Members & Friends"}).click();await a.getByText("Synthetic Beta · member-b@Diamond.com",{exact:true}).waitFor();
  await a.locator("#memberRows").getByRole("button",{name:"View profile"}).click();await a.getByText("Public ID: member-b@Diamond.com",{exact:true}).waitFor();await a.getByRole("button",{name:"Add friend"}).click();
  await a.getByText("outgoing request",{exact:true}).waitFor();
  await b.getByRole("tab",{name:"Members & Friends"}).click();await b.locator("#friendRows").getByRole("button",{name:"Accept",exact:true}).click();await b.locator("#friendRows").getByText(/Friend$/).waitFor();assert.match(await b.locator("#friendRows").textContent(),/member-a@Diamond\.com/);assert.equal(await b.locator("body").evaluate(el=>el.scrollWidth<=window.innerWidth+1),true);
  await a.locator("#refresh").click();await a.locator("#memberRows").getByRole("button",{name:"View profile"}).click();
  await a.getByRole("button",{name:"Message",exact:true}).click();
  assert.equal(await a.getByRole("tab",{name:"Private Chat"}).getAttribute("aria-selected"),"true");
  await a.locator("#composer").waitFor();await a.locator("#message").fill("synthetic private panel message");await a.locator("#socialDiamond-launcher").click();await a.locator("#socialDiamond-menu [data-diamond-action=send]").click();
  await a.getByText("synthetic private panel message",{exact:true}).waitFor();
  assert.equal(await aPage.locator("iframe").count(),1);
  assert.equal(await aPage.locator("iframe").getAttribute("src"),"/community.html");
  await b.getByRole("tab",{name:"Private Chat"}).click();await b.locator("#privateRows").getByRole("button",{name:/Synthetic Alpha/}).click();assert.match(await b.locator("#conversationTitle").textContent(),/member-a@Diamond\.com/);
  await b.getByText("synthetic private panel message",{exact:true}).waitFor();
  await b.getByRole("tab",{name:"Global",exact:true}).click();await b.getByText("synthetic global panel message😊",{exact:true}).waitFor();
  assert.equal(await b.getByText("synthetic private panel message",{exact:true}).count(),0);
  const guestPage=await browser.newPage({viewport:{width:390,height:844}});await canonicalFixture(guestPage);await guestPage.goto(origin);await guestPage.evaluate(()=>window.startCommunity());
  const g=guestPage.frameLocator("#community");await g.locator("#joinGuest").waitFor();await g.locator("#guestConsent").check();await g.locator("#joinGuest").click();
  await g.locator("#composer").waitFor();assert.equal(await g.getByRole("tab",{name:"Members & Friends"}).isDisabled(),true);assert.equal(await g.getByRole("tab",{name:"Private Chat"}).isDisabled(),true);
  assert.equal(await g.getByText("synthetic private panel message",{exact:true}).count(),0);
  await g.locator("#message").fill("synthetic guest panel post");await g.locator("#socialDiamond-launcher").click();await g.locator("#socialDiamond-menu [data-diamond-action=send]").click();await g.getByText("synthetic guest panel post",{exact:true}).waitFor();
  await b.locator("#refresh").click();await b.getByText("synthetic guest panel post",{exact:true}).waitFor();
  assert.equal(await b.getByText("synthetic private panel message",{exact:true}).count(),0);
  assert.equal(await guestPage.locator("iframe").count(),1);
  console.log("Desktop and mobile: canonical host-actions composer (+, editable text, original Site GIF options), Emoji and keyboard/menu send, unavailable attachments, horizontal nav, in-panel private thread, no Global/Guest private disclosure, guest public posting verified");
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
