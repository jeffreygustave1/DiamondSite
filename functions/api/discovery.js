const FEEDS = [
  { name: "NPR", category: "World", url: "https://feeds.npr.org/1001/rss.xml" },
  { name: "NASA", category: "Space", url: "https://www.nasa.gov/feed/" },
  { name: "ScienceDaily", category: "Science", url: "https://www.sciencedaily.com/rss/top/science.xml" },
  { name: "Phys.org", category: "Science & technology", url: "https://phys.org/rss-feed/" }
];
function decode(value="") {
  return String(value).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n))).replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCharCode(parseInt(n,16))).trim();
}
function tag(block,name) {
  const safe=name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const match=block.match(new RegExp("<"+safe+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+safe+">","i"));
  return match?decode(match[1]):"";
}
function safeUrl(value) {
  try { const u=new URL(value); return ["https:","http:"].includes(u.protocol)?u.href.replace(/^http:/,"https:"):null; } catch { return null; }
}
function imageFrom(block) {
  const candidates=[
    block.match(/<media:thumbnail[^>]+url=["']([^"']+)/i)?.[1],
    block.match(/<media:content[^>]+url=["']([^"']+)/i)?.[1],
    block.match(/<enclosure[^>]+url=["']([^"']+)/i)?.[1],
    block.match(/<News:Image>([\s\S]*?)<\/News:Image>/i)?.[1],
    (block.match(/<(?:content:encoded|description)>[\s\S]*?<img[^>]+src=["']([^"']+)/i)||[])[1]
  ];
  for(const candidate of candidates){const url=safeUrl(decode(candidate||""));if(url)return url;}
  return null;
}
async function readFeed(feed) {
  const response=await fetch(feed.url,{headers:{"User-Agent":"Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)","Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml"},signal:AbortSignal.timeout(8500)});
  if(!response.ok)throw new Error(feed.name+" feed returned "+response.status);
  // Do not allow an unexpectedly large publisher response to consume unlimited memory.
  const reader=response.body.getReader(),decoder=new TextDecoder();let xml='',bytes=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1048576)throw Error('Publisher feed too large');xml+=decoder.decode(value,{stream:true})}xml+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
  const entries=xml.match(/<(?:item|entry)(?:\s[^>]*)?>[\s\S]*?<\/(?:item|entry)>/gi)||[];
  return entries.slice(0,12).map(block=>{
    const title=tag(block,"title").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
    let url=tag(block,"link");
    if(!url){const href=block.match(/<link[^>]+href=["']([^"']+)/i);url=href?.[1]||"";}
    const link=safeUrl(url);
    const description=tag(block,"description")||tag(block,"summary")||tag(block,"content:encoded");
    const pubDate=tag(block,"pubDate")||tag(block,"published")||tag(block,"updated");
    const timestamp=Date.parse(pubDate)||0;
    if(!title||!link)return null;
    return {title,url:link,displayUrl:feed.name,source:feed.name,category:feed.category,snippet:description.replace(/<[^>]*>/g," ").replace(/\s+/g," ").slice(0,300),thumbnail:imageFrom(block),publishedAt:timestamp?new Date(timestamp).toISOString():null,_timestamp:timestamp};
  }).filter(Boolean);
}
const PAGE_SIZE=8, MAX_ITEMS=48, TTL=300000;
let memo=null,pending=null;
export function canonicalId(value){
 try{const u=new URL(value);if(u.protocol!=="https:"&&u.protocol!=="http:")return null;return "https://"+u.host.toLowerCase()+u.pathname.replace(/\/+$/,'') }catch{return null}
}
export function safeThumbnailUrl(value,source){
 try{
  const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!(/\.(?:jpe?g|png|webp|avif)$/i.test(u.pathname)))return null;
  const h=u.hostname.toLowerCase(),domain=name=>h===name||h.endsWith('.'+name);
  const allowed=source==='NPR'?(domain('npr.org')||h==='npr.brightspotcdn.com'):source==='NASA'?domain('nasa.gov'):source==='ScienceDaily'?domain('sciencedaily.com'):source==='Phys.org'?(domain('phys.org')||['scx1.b-cdn.net','scx2.b-cdn.net'].includes(h)):false;
  if(!allowed||[...u.searchParams.values()].some(x=>/^(?:video|audio)\/|^(?:mp3|mp4|webm|m4a|wav|ogg|m3u8)$/i.test(x)))return null;
  return u.href;
 }catch{return null}
}
export function pageOf(snapshot,requested=0,previous=""){
 const reset=Boolean(previous&&previous!==snapshot.updatedAt);
 const page=reset?0:Math.max(0,Math.min(6,Number.isInteger(requested)?requested:0));
 const start=page*PAGE_SIZE,results=snapshot.results.slice(start,start+PAGE_SIZE).map(item=>({...item,thumbnail:safeThumbnailUrl(item.thumbnail,item.source)}));
 const nextPage=start+PAGE_SIZE<snapshot.results.length?page+1:null;
 return {results,updatedAt:snapshot.updatedAt,snapshot:snapshot.updatedAt,sources:snapshot.sources,page,nextPage,hasMore:nextPage!==null,reset,total:snapshot.results.length};
}
async function getSnapshot(request,waitUntil){
 const now=Date.now();if(memo&&now-memo.fetchedAt<TTL)return memo;
 const cache=globalThis.caches?.default;
 const key=request?new Request(new URL("/api/discovery-snapshot-cache-v1",request.url)):null;
 try{if(cache&&key){const hit=await cache.match(key);if(hit){const data=await hit.json();if(now-data.fetchedAt<TTL){memo=data;return data}}}}catch{}
 if(!pending)pending=(async()=>{
  const groups=await Promise.allSettled(FEEDS.map(readFeed));
  const stories=groups.flatMap(result=>result.status==="fulfilled"?result.value:[]);
  const unique=new Map();for(const story of stories){const id=canonicalId(story.url);if(id&&!unique.has(id))unique.set(id,{...story,id});}
  const results=[...unique.values()].sort((a,b)=>b._timestamp-a._timestamp).slice(0,MAX_ITEMS).map(({_timestamp,...story})=>story);
  const data={results,updatedAt:new Date().toISOString(),fetchedAt:Date.now(),sources:FEEDS.filter((_,i)=>groups[i].status==="fulfilled").map(feed=>feed.name)};
  // Cache even temporarily empty results to avoid retry storms.
  memo=data;
  if(cache&&key&&waitUntil)waitUntil(cache.put(key,Response.json(data,{headers:{"Cache-Control":"public,max-age=300"}})).catch(()=>{}));
  return data;
 })().finally(()=>{pending=null});
 return pending;
}
export async function onRequestGet({request,waitUntil}={}){
 const snapshot=await getSnapshot(request,waitUntil);
 const url=request?new URL(request.url):null;
 if(url?.searchParams.has("page")){
  const raw=url.searchParams.get("page"),page=/^\d{1,2}$/.test(raw||"")?Number(raw):0;
  return Response.json(pageOf(snapshot,page,url.searchParams.get("snapshot")||""),{headers:{"Cache-Control":"public,max-age=60"}});
 }
 const results=snapshot.results.slice(0,24).map(item=>({...item,thumbnail:safeThumbnailUrl(item.thumbnail,item.source)}));
 return Response.json({results,updatedAt:snapshot.updatedAt,sources:snapshot.sources,notice:results.length+" fresh stories from "+snapshot.sources.length+" publisher feeds"},{headers:{"Cache-Control":"public, max-age=300, stale-while-revalidate=600"}});
}
