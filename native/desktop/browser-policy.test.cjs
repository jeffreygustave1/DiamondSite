"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const p = require("./browser-policy.cjs");
test("HTTP(S) navigation is direct and strict",()=>{
  for(const bad of ["file:///secret","javascript:alert(1)","data:text/html,hi","https://a:b@x.test","https://x.test\\foo","https://","https://x.test/\n","custom://a"]) assert.equal(p.safeURL(bad),null);
  assert.equal(p.addressTarget("example.com/path"),"https://example.com/path");
  assert.equal(p.addressTarget("https://example.com/a"),"https://example.com/a");
  assert.equal(p.addressTarget("http://localhost:1234"),"http://localhost:1234/");
  assert.equal(p.addressTarget("hello world"),null);
  assert.equal(p.addressTarget("file:///etc/passwd"),null);
});
test("private profiles unique and nonpersistent; regular shares one partition",()=>{
  const regular=p.isolatedPartition(false), a=p.isolatedPartition(true), b=p.isolatedPartition(true);
  assert.ok(regular.startsWith("persist:"));
  assert.equal(p.isolatedPartition(false),regular);
  assert.notEqual(a,b);
  assert.ok(!a.startsWith("persist:"));
  assert.ok(!b.startsWith("persist:"));
});
test("remote contents have no privileged preload or Node",()=>{
 const prefs=p.guestPreferences("session");
 assert.equal(prefs.sandbox,true);
 assert.equal(prefs.contextIsolation,true);
 assert.equal(prefs.nodeIntegration,false);
 assert.equal(prefs.nodeIntegrationInSubFrames,false);
 assert.equal(prefs.nodeIntegrationInWorker,false);
 assert.equal(prefs.webSecurity,true);
 assert.equal(prefs.allowRunningInsecureContent,false);
 assert.equal(prefs.webviewTag,false);
 assert.equal(prefs.preload,undefined);
});
test("pilot does not claim default-browser registration",()=>{
 assert.match(p.defaultSettingsGuide("win32",false),/not installed or registered/);
 assert.match(p.defaultSettingsGuide("win32",true),/Settings > Apps > Default apps/);
});
test("central search results keep only safe top-level destinations",async()=>{
  assert.equal(p.searchQuery("javascript:alert(1)"),null);
  assert.equal(p.searchQuery("AI browser"),"AI browser");
  const result=await p.lookupSearch("AI browser",async(url,options)=>{
    assert.equal(url,"https://diamondsite.pages.dev/api/search?q=AI+browser&kind=web");
    assert.equal(options.redirect,"error");
    return new Response(JSON.stringify({results:[{title:"Safe website",url:"https://example.com/"},{title:"Bad",url:"file:///secret"}]}),{status:200});
  });
  assert.deepEqual(result,[{url:"https://example.com/",title:"Safe website",description:""}]);
});
test("page preview is local-only eligible and excludes private, assistant and sensitive routes",()=>{
 assert.equal(p.canPreviewPage("https://example.com/news"),true);
 assert.equal(p.canPreviewPage("https://example.com/news",true),false);
 assert.equal(p.canPreviewPage("https://diamondchat.pages.dev/"),false);
 assert.equal(p.canPreviewPage("https://diamondsite.pages.dev/"),false);
 assert.equal(p.canPreviewPage("https://example.com/login"),false);
 assert.equal(p.canPreviewPage("https://accounts.example.com/oauth"),false);
 assert.equal(p.canPreviewPage("file:///secret"),false);
});
test("tab icons preserve raster GIF bytes and never fetch third-party or unsafe schemes",async()=>{
 const bytes=Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7","base64");
 let calls=[];
 const icon=await p.siteFavicon("https://example.com/home",["https://tracker.example/icon.gif","file:///secret","https://example.com/icon.gif"],async(url,opts)=>{
   calls.push([url,opts.credentials,opts.redirect]);
   return new Response(bytes,{headers:{"Content-Type":"image/gif"}});
 });
 assert.deepEqual(calls,[["https://example.com/icon.gif","omit","error"]]);
 assert.equal(icon,"data:image/gif;base64,"+bytes.toString("base64"));
 assert.equal(p.rasterIcon(Buffer.from("<svg/>"),"image/svg+xml"),null);
 assert.equal(p.rasterIcon(Buffer.from("<script>"),"image/gif"),null);
 assert.equal(await p.siteFavicon("https://example.com/",["data:image/svg+xml;base64,PHN2Zy8+"],()=>{throw Error("unexpected fetch");}),null);
});
