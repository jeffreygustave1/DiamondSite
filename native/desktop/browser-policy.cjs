"use strict";
const crypto = require("node:crypto");
const HOME = "https://diamondsite.pages.dev/";
const AI = "https://diamondchat.pages.dev/";
function safeURL(value) {
  if (typeof value !== "string" || value.length > 4096 || /[\s\u0000-\u001f\u007f\\]/u.test(value)) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}
function addressTarget(input) {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return safeURL(text);
  // Reject explicit non-web schemes, while permitting a bare hostname and port.
  if (/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[\w.-]+:\d+(?:[/?#]|$)/.test(text)) return null;
  if (!/^(?:localhost|(?:[a-z\d-]+\.)+[a-z\d-]+)(?::\d+)?(?:[/?#]|$)/i.test(text)) return null;
  return safeURL("https://" + text);
}
function isolatedPartition(isPrivate) {
  return isPrivate ? "diamond-private-" + crypto.randomUUID() : "persist:diamondsite-pilot-regular";
}
function guestPreferences(partition) {
  return {partition, sandbox:true, contextIsolation:true, nodeIntegration:false,
    nodeIntegrationInSubFrames:false, nodeIntegrationInWorker:false, webSecurity:true,
    allowRunningInsecureContent:false, webviewTag:false, autoplayPolicy:"user-gesture-required"};
}
function defaultSettingsGuide(platform, packaged) {
  if (!packaged) return "The disposable pilot is not installed or registered. Do not uninstall your current browser yet.";
  if (platform === "win32") return "Open Windows Settings > Apps > Default apps and select DiamondSite after its installer registers HTTP and HTTPS.";
  if (platform === "darwin") return "Choose DiamondSite in macOS System Settings > Desktop & Dock > Default web browser.";
  return "Choose DiamondSite using your desktop's Default Applications controls after installation.";
}
function searchQuery(input) {
  if(typeof input!=="string")return null;
  const query=input.trim();
  if(!query || query.length>300 || /[\u0000-\u001f\u007f]/u.test(query) || /^[a-z][a-z\d+.-]*:/i.test(query))return null;
  return query;
}
function searchResults(payload) {
  if(!Array.isArray(payload?.results))return [];
  return payload.results.slice(0,30).flatMap(item=>{
    const url=safeURL(item?.url);
    if(!url)return [];
    return [{url,title:String(item.title||url).slice(0,300),description:String(item.description||item.snippet||"").slice(0,600)}];
  });
}
async function lookupSearch(query,fetchImpl=fetch) {
  if(!searchQuery(query))return [];
  const endpoint=new URL("https://diamondsite.pages.dev/api/search");
  endpoint.searchParams.set("q",query);
  endpoint.searchParams.set("kind","web");
  const response=await fetchImpl(endpoint.href,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error("Search unavailable");
  const reader=response.body.getReader(),chunks=[];
  let bytes=0;
  try {
    for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>524288)throw Error("Search response too large");chunks.push(Buffer.from(value));}
  } finally {await reader.cancel().catch(()=>{});}
  return searchResults(JSON.parse(Buffer.concat(chunks).toString("utf8")));
}
function canPreviewPage(url,isPrivate=false) {
  if(isPrivate || !safeURL(url))return false;
  const u=new URL(url);
  // Hosted assistant and common auth/payment routes are excluded. Unknown page
  // sensitivity cannot be guaranteed; only an on-device preview is allowed.
  return !["diamondsite.pages.dev","diamondchat.pages.dev"].includes(u.hostname) &&
    !/(?:^|[./_-])(login|signin|sign-in|oauth|auth|account|checkout|payment|password)(?:$|[./_?-])/i.test(u.hostname+u.pathname);
}
const FAVICON_MAX=131072;
function rasterIcon(bytes,mediaType) {
  const b=Buffer.from(bytes);
  if(!b.length||b.length>FAVICON_MAX)return null;
  const mime=String(mediaType||"").split(";")[0].trim().toLowerCase();
  let valid=false;
  if(mime==="image/gif")valid=["GIF87a","GIF89a"].includes(b.subarray(0,6).toString("ascii"));
  if(mime==="image/png")valid=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(mime==="image/jpeg")valid=b[0]===255&&b[1]===216&&b[2]===255;
  if(mime==="image/webp")valid=b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP";
  if(["image/x-icon","image/vnd.microsoft.icon"].includes(mime))valid=b.subarray(0,4).equals(Buffer.from([0,0,1,0]));
  return valid?"data:"+mime+";base64,"+b.toString("base64"):null;
}
async function siteFavicon(pageURL,urls,fetchImpl) {
  const page=safeURL(pageURL);
  if(!page||!Array.isArray(urls)||typeof fetchImpl!=="function")return null;
  for(const item of urls.slice(0,4)){
    if(typeof item!=="string"||item.length>FAVICON_MAX*2)continue;
    const data=/^data:(image\/[a-z.+-]+);base64,([a-z0-9+/=]+)$/i.exec(item);
    if(data){const icon=rasterIcon(Buffer.from(data[2],"base64"),data[1]);if(icon)return icon;continue;}
    const target=safeURL(item);
    if(!target||new URL(target).origin!==new URL(page).origin)continue;
    try{
      const res=await fetchImpl(target,{credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",cache:"force-cache",signal:AbortSignal.timeout(2500)});
      if(!res.ok||!res.body)continue;
      const mime=res.headers.get("content-type")||"";
      if(!/^image\/(gif|png|jpeg|webp|x-icon|vnd\.microsoft\.icon)(?:;|$)/i.test(mime))continue;
      const reader=res.body.getReader(),chunks=[];let bytes=0;
      try {for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>FAVICON_MAX)throw Error("Icon too large");chunks.push(Buffer.from(value));}}
      finally {await reader.cancel().catch(()=>{});}
      const icon=rasterIcon(Buffer.concat(chunks),mime);if(icon)return icon;
    }catch{}
  }
  return null;
}
module.exports = {HOME,AI,safeURL,addressTarget,isolatedPartition,guestPreferences,defaultSettingsGuide,searchQuery,searchResults,lookupSearch,canPreviewPage,rasterIcon,siteFavicon};
