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
  await ctx.route(/https:\/\/www\.youtube(?:-nocookie)?\.com\//,route=>route.fulfill({contentType:"text/html",body:"<title>YouTube navigation fixture</title><p>Official destination fixture</p>"}));
  const p=await ctx.newPage();await p.goto(base,{waitUntil:"commit"});await p.waitForFunction(()=>typeof window.DiamondSiteVoiceActions?.execute==="function");await p.locator("#browserAddress").waitFor();
  async function enter(url){await p.locator("#browserAddress").fill(url);await p.locator("#browserAddress").press("Enter");await p.locator("#browserTopLevelFallback").waitFor({state:"visible"});}
  await enter("https://chatgpt.com/");await enter("https://blocked-fixture.example/");assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/");assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("rel"),"noopener noreferrer");
  const opened=ctx.waitForEvent("page");await p.locator("#browserTopLevelFallback").click();const target=await opened;await target.getByText("Top-level fixture reached").waitFor();assert.equal(await target.evaluate(()=>window.top===window),true);await target.close();assert.equal(new URL(p.url()).origin,base);
  await p.locator("#browserBack").click();assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://chatgpt.com/");await p.locator("#browserForward").click();await p.locator("#browserTopLevelFallback").waitFor();assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/");
  await enter("https://chatgpt.com/");assert.equal(await p.locator("#browserFrameNote").getAttribute("data-embed-status"),"verified-restriction");assert.equal(await p.locator(".browser-frame:not([hidden])").count(),0);
  await enter("YouTube");
  assert.equal(await p.locator("#browserAddress").inputValue(),"https://www.youtube.com/");
  assert.equal(await p.locator("#browserFrameNote").getAttribute("data-embed-status"),"verified-restriction");
  assert.equal(await p.locator(".browser-frame:not([hidden])").count(),0);
  const directYouTube=p.getByRole("link",{name:"Open YouTube",exact:true});
  assert.equal(await directYouTube.getAttribute("target"),"_self");
  await Promise.all([p.waitForURL("https://www.youtube.com/"),directYouTube.click()]);
  assert.equal(await p.evaluate(()=>window.top===window),true);
  await p.getByText("Official destination fixture").waitFor();
  await p.goBack({waitUntil:"commit"});
  await directYouTube.waitFor();
  assert.equal(await p.locator("#browserAddress").inputValue(),"https://www.youtube.com/");

  const video="https://www.youtube.com/watch?v=Aw3kX59bc_0&t=1m22s";
  await enter(video);
  const iframe=p.locator(".browser-frame:not([hidden])");
  assert.equal(await iframe.getAttribute("src"),"https://www.youtube-nocookie.com/embed/Aw3kX59bc_0?start=82");
  assert.equal(await iframe.getAttribute("referrerpolicy"),"strict-origin-when-cross-origin");
  assert.equal(await p.locator("#browserAddress").inputValue(),video);
  assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),video);
  await p.frameLocator(".browser-frame:not([hidden])").getByText("Official destination fixture").waitFor();
  await p.locator("#browserBack").click();
  await directYouTube.waitFor();
  await p.locator("#browserForward").click();
  await iframe.waitFor();
  assert.equal(await iframe.getAttribute("src"),"https://www.youtube-nocookie.com/embed/Aw3kX59bc_0?start=82");

  await enter("https://youtu.be/Aw3kX59bc_0?t=25");
  assert.equal(await iframe.getAttribute("src"),"https://www.youtube-nocookie.com/embed/Aw3kX59bc_0?start=25");
  await enter("https://m.youtube.com/@example");
  await directYouTube.waitFor();
  assert.equal(await directYouTube.getAttribute("href"),"https://m.youtube.com/@example");
  assert.equal(await iframe.count(),0);

  // explicitly emulate a failing installed bridge; physical native smoke is separate
  await p.evaluate(()=>{window.diamondNativeNavigation={openExternal:async()=>false}});
  await enter("https://blocked-fixture.example/failure");await p.waitForFunction(()=>document.querySelector("#browserFrameNote").dataset.embedStatus==="native-unavailable");assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/failure");assert.equal(await p.locator(".browser-frame:not([hidden])").count(),0);
  await p.reload({waitUntil:"commit"});await p.locator("#browserTopLevelFallback").waitFor();assert.equal(await p.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/failure");
  const search=await ctx.newPage();await search.goto(base,{waitUntil:"commit"});await search.waitForFunction(()=>typeof window.DiamondSiteVoiceActions?.execute==="function");await search.locator("#query").fill("synthetic external search");await search.locator("#query").press("Enter");await search.getByRole("link",{name:"Synthetic External Search Result",exact:true}).click();await search.locator("#browserTopLevelFallback").waitFor();assert.equal(await search.locator("#browserTopLevelFallback").getAttribute("href"),"https://blocked-fixture.example/search");const searched=ctx.waitForEvent("page");await search.locator("#browserTopLevelFallback").click();const resultTab=await searched;await resultTab.getByText("Top-level fixture reached").waitFor();assert.equal(await resultTab.evaluate(()=>window.top===window),true);await resultTab.close();console.log("PASS",viewport.width,"real popup top-level XFO/CSP-denied fixture, shell history, native rejection, reload");
  if(viewport.width===1366){
   const installed=await ctx.newPage();
   await installed.addInitScript(()=>{
    Object.defineProperty(navigator,"platform",{get:()=>"Win32"});
    const matchMedia=window.matchMedia.bind(window);
    window.matchMedia=(query)=>query.includes("(display-mode: standalone)")
      ?matchMedia("all"):matchMedia(query);
   });
   await installed.goto(base,{waitUntil:"commit"});
   await installed.waitForFunction(()=>typeof openInDiamondBrowser==="function");
   const input=installed.locator("#browserAddress");
   await input.fill("YouTube");
   await input.press("Enter");
   const desktopLink=installed.getByRole("link",{name:"Open in DiamondSite Desktop",exact:true});
   await desktopLink.waitFor();
   assert.equal(await desktopLink.getAttribute("href"),"diamondsite-desktop://youtube");
   assert.equal(await desktopLink.getAttribute("target"),"_self");
   assert.equal(await installed.getByRole("link",{name:"Open YouTube in a new tab"}).getAttribute("href"),"https://www.youtube.com/");
   assert.equal(await installed.locator("#browserTabs").getByRole("button",{name:"New tab",exact:true}).count(),1);
   assert.equal(await installed.locator(".browser-frame:not([hidden])").count(),0);
   await input.fill("https://m.youtube.com/@example");
   await input.press("Enter");
   const direct=installed.getByRole("link",{name:"Open YouTube",exact:true});
   await direct.waitFor();
   assert.equal(await direct.getAttribute("href"),"https://m.youtube.com/@example");
   await installed.close();
   console.log("PASS Windows installed app points YouTube Home to DiamondSite Desktop and retains one New tab button");
  }
  await ctx.close();
 }
}finally{await browser.close();server.close();}
