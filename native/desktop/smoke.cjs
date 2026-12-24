"use strict";
// Local-only synthetic fixture. No real accounts, external pages, protected media,
// certificate bypass or proxy. Both security headers intentionally prohibit framing.
const assert=require("node:assert/strict");
const http=require("node:http");
const https=require("node:https");
const fs=require("node:fs");
const path=require("node:path");
const GIF=Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7","base64");
const response=(req,res)=>{
 if(req.url==="/favicon.gif"){res.writeHead(200,{"Content-Type":"image/gif","Cache-Control":"public, max-age=3600"});res.end(GIF);return;}
 res.writeHead(200,{"Content-Type":"text/html","X-Frame-Options":"DENY","Content-Security-Policy":"frame-ancestors 'none'","Set-Cookie":"diamond-fixture=regular; Path=/"});
 res.end("<!doctype html><title>Unframeable fixture</title><link rel=icon type=image/gif href=/favicon.gif><h1>Loaded as top-level page</h1>");
};
async function listen(server){
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
 return server.address().port;
}
async function waitFor(fn,ms=10000){
 const deadline=Date.now()+ms;
 while(Date.now()<deadline){if(await fn())return;await new Promise(r=>setTimeout(r,50));}
 throw new Error("Smoke stage timed out");
}
async function runSmoke(api){
 const server=http.createServer(response);
 const tls=https.createServer({key:fs.readFileSync(path.join(__dirname,"fixtures","localhost-test.key")),cert:fs.readFileSync(path.join(__dirname,"fixtures","localhost-test.crt"))},response);
 try{
   const port=await listen(server), tlsPort=await listen(tls);
   const url="http://127.0.0.1:"+port+"/";
   const badTls="https://127.0.0.1:"+tlsPort+"/";
   let tab=api.tabs.get(api.active());
   assert.equal(await api.navigate(tab,url),true);
   let wc=tab.view.webContents;
   assert.equal(wc.getURL(),url);
   assert.equal(wc.getTitle(),"Unframeable fixture");
   // A hidden native view has no actual display surface. Show only the synthetic fixture,
   // wait for an active compositor surface, then request a real page-only frame.
   api.window().show();
   let image;
   await waitFor(async()=>{try{
     image=await wc.capturePage();return !image.isEmpty()&&image.getSize().width>0;
   }catch{return false;}},7000);
   assert.equal(image.isEmpty(),false);
   assert.ok(image.getSize().width>0);
   // Deliberately execute only this test fixture, never arbitrary websites.
   assert.deepEqual(await wc.executeJavaScript("({topLevel:window.top===window,noNode:typeof require==='undefined',noBridge:typeof window.diamondToolbar==='undefined',heading:document.querySelector('h1').textContent})"),{topLevel:true,noNode:true,noBridge:true,heading:"Loaded as top-level page"});
   const toolbar=api.toolbar().webContents;
   await waitFor(()=>toolbar.executeJavaScript("document.readyState==='complete'"));
   assert.equal(await toolbar.executeJavaScript("Boolean(window.diamondToolbar && document.querySelector('#address'))"),true);
   await waitFor(()=>tab.favicon==="data:image/gif;base64,"+GIF.toString("base64"));
   await waitFor(()=>toolbar.executeJavaScript("Array.from(document.querySelectorAll('.favicon')).some(i=>i.src.startsWith('data:image/gif;base64,'))"));
   // Use the actual toolbar refresh command and assert persisted synthetic login state.
   await wc.executeJavaScript("document.cookie='diamond-login=fixture; path=/; max-age=3600'; localStorage.setItem('diamond-fixture-login','present');");
   let reloadFinished=false;
   wc.once("did-finish-load",()=>{reloadFinished=true;});
   assert.equal(await toolbar.executeJavaScript("window.diamondToolbar.command('reload')"),true);
   await waitFor(()=>reloadFinished);
   assert.equal(wc.getURL(),url);
   assert.deepEqual(await wc.executeJavaScript("({cookie:document.cookie.includes('diamond-login=fixture'),storage:localStorage.getItem('diamond-fixture-login')})"),{cookie:true,storage:"present"});
   assert.equal(await api.navigate(tab,url+"?page=2"),true);
   assert.equal(wc.navigationHistory.canGoBack(),true);
   wc.navigationHistory.goBack();
   await waitFor(()=>wc.getURL()===url);
   // Closing/reopening a regular tab must share the same durable Chromium profile.
   const regularSession=tab.partition;
   await api.closeTab(tab.id,{replace:false});
   tab=api.newTab();
   wc=tab.view.webContents;
   assert.equal(tab.partition,regularSession);
   assert.equal(await api.navigate(tab,url),true);
   assert.deepEqual(await wc.executeJavaScript("({cookie:document.cookie.includes('diamond-login=fixture'),storage:localStorage.getItem('diamond-fixture-login')})"),{cookie:true,storage:"present"});
   const privateTab=api.newTab({isPrivate:true});
   assert.notEqual(privateTab.partition,tab.partition);
   assert.equal(privateTab.partition.startsWith("persist:"),false);
   assert.deepEqual(await privateTab.ses.cookies.get({url}),[]);
   assert.equal(await api.navigate(privateTab,url),true);
   assert.equal(await privateTab.view.webContents.executeJavaScript("document.cookie.includes('diamond-login=fixture')"),false);
   assert.equal(await privateTab.view.webContents.executeJavaScript("localStorage.getItem('diamond-fixture-login')"),null);
   await privateTab.ses.cookies.set({url,name:"private-only",value:"test"});
   assert.deepEqual(await tab.ses.cookies.get({url,name:"private-only"}),[]);
   api.select(tab.id);
   await api.closeTab(privateTab.id);
   assert.equal(api.tabs.has(privateTab.id),false);
   const nextPrivate=api.newTab({isPrivate:true});
   assert.deepEqual(await nextPrivate.ses.cookies.get({url}),[]);
   await api.closeTab(nextPrivate.id);
   // A self-signed certificate must not be accepted even in smoke mode.
   assert.equal(await api.navigate(tab,badTls),false);
   assert.equal(await api.navigate(tab,"file:///not-accessible"),false);
   console.log("Unframeable top-level navigation, trusted toolbar reload, preserved regular cookie/localStorage after refresh and reopen, actual raster favicon, private isolation, blocked local file and rejected bad TLS verified");
 } finally {
   await Promise.all([new Promise(resolve=>server.close(resolve)),new Promise(resolve=>tls.close(resolve))]);
 }
}
module.exports={runSmoke};
