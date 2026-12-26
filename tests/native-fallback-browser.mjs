import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,"http://localhost");let p=path.resolve("."+u.pathname);if(u.pathname==="/")p=path.resolve("index.html");if(!p.startsWith(process.cwd()+"/")){res.writeHead(403).end();return}
 try {const data=await fs.readFile(p);const ext=path.extname(p);res.writeHead(200,{"Content-Type":({".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".gif":"image/gif",".svg":"image/svg"})[ext]||"application/octet-stream"}).end(data)}catch{res.writeHead(404).end()}
});
await new Promise(ok=>server.listen(0,"127.0.0.1",ok));const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.DIAMOND_CHROMIUM||undefined,args:["--disable-gpu","--no-sandbox"]});
try {
 for(const viewport of [{width:1366,height:768},{width:390,height:844}]){
  const ctx=await browser.newContext({viewport,serviceWorkers:"block"});await ctx.route("**/*",async route=>{const u=new URL(route.request().url());if(u.origin===base){if(u.pathname==="/api/search")return route.fulfill({json:{results:[{title:"Synthetic External Search Result",url:"https://blocked-fixture.example/search",snippet:"Fixture content",source:"Fixture"}],sources:["Fixture"]}});return route.continue()}if(["blocked-fixture.example","chatgpt.com"].includes(u.hostname))return route.fulfill({contentType:"text/html",headers:{"X-Frame-Options":"DENY","Content-Security-Policy":"frame-ancestors 'none'"},body:"<h1>Top-level fixture reached</h1>"});return route.abort()});
  const p=await ctx.newPage();await p.goto(base,{waitUntil:"domcontentloaded"});await p.locator("#browserAddress").waitFor();
  async function enter(url){await p.locator("#browserAddress").fill(url);await p.locator("#browserAddress").press("Enter");await p.locator("#browserTopLevelFallback").waitFor({state:"visible"});}
  await enter("https://chatgpt.com/");await enter("https://blocked-fixture.example/");assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/");assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("rel"),"noopener noreferrer");
  const opened=ctx.waitForEvent("page");await p.locator("#browserTopLevelFallback").click();const target=await opened;await target.getByText("Top-level fixture reached").waitFor();assert.equal(await target.evaluate(()=>window.top===window),true);await target.close();assert.equal(new URL(p.url()).origin,base);
  await p.locator("#browserBack").click();assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://chatgpt.com/");await p.locator("#browserForward").click();await p.locator("#browserTopLevelFallback").waitFor();assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/");
  await enter("https://chatgpt.com/");assert.equal(await p.locator("#browserFrameNote").getAttribute("data-embed-status"),"verified-restriction");assert.equal(await p.locator(".browser-frame:not([hidden])").count(),0);
  // explicitly emulate a failing installed bridge; physical native smoke is separate
  await p.evaluate(()=>{window.diamondNativeNavigation={openExternal:async()=>false}});
  await enter("https://blocked-fixture.example/failure");await p.waitForFunction(()=>document.querySelector("#browserFrameNote").dataset.embedStatus==="native-unavailable");assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/failure");assert.equal(await p.locator(".browser-frame:not([hidden])").count(),0);
  await p.reload({waitUntil:"domcontentloaded"});await p.locator("#browserTopLevelFallback").waitFor();assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/failure");
  const search=await ctx.newPage();await search.goto(base,{waitUntil:"domcontentloaded"});await search.locator("#query").fill("synthetic external search");await search.locator("#query").press("Enter");await search.getByRole("link",{name:"Synthetic External Search Result",exact:true}).click();await search.locator("#browserTopLevelFallback").waitFor();assert.equal(await search.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/search");const searched=ctx.waitForEvent("page");await search.locator("#browserTopLevelFallback").click();const resultTab=await searched;await resultTab.getByText("Top-level fixture reached").waitFor();assert.equal(await resultTab.evaluate(()=>window.top===window),true);await resultTab.close();console.log("PASS",viewport.width,"real popup top-level XFO/CSP-denied fixture, shell history, native rejection, reload");
  await ctx.close();
 }
}finally{await browser.close();server.close();}
