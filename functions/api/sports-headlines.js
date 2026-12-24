/* Public ESPN RSS headline reader, as permitted by ESPN RSS Terms:
   https://www.espn.com/espn/news/story?page=rssinfo
   Exact title and destination only, prominent ESPN attribution; no ads in feed. */
const FEEDS=['https://www.espn.com/espn/rss/news','https://www.espn.com/espn/rss/soccer/news'];
const TTL=900000,MAX_BYTES=524288,MAX_STORIES=12;
let memo=null,pending=null;
function decode(s=''){return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&quot;/g,'"').replace(/&apos;|&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(0x10ffff,Number(n)))).replace(/&amp;/g,'&').trim()}
function tag(b,name){return decode(b.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>','i'))?.[1]||'')}
export function safeArticle(value){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='www.espn.com'&&!u.username&&!u.password&&!u.port&&/^\/[a-z]+\//i.test(u.pathname)&&!/(?:\/video\/|\/watch\/|\.(?:mp4|webm|m3u8|mp3)$)/i.test(u.pathname)?u.href:null}catch{return null}}
function category(url){const p=new URL(url).pathname.split('/')[1];return ({nba:'Basketball',nfl:'Football',ncf:'College football',ncb:'College basketball',mlb:'Baseball',nhl:'Hockey',soccer:'Soccer',wnba:'Basketball',tennis:'Tennis',golf:'Golf',f1:'Formula 1',mma:'MMA',boxing:'Boxing'})[p]||'Sports'}
export function parseSports(xml,now=Date.now()){
 const items=String(xml).match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi)||[];
 return items.slice(0,25).flatMap(b=>{const title=tag(b,'title'),url=safeArticle(tag(b,'link')),ts=Date.parse(tag(b,'pubDate'));if(!title||!url||title.length>350||!Number.isFinite(ts)||ts>now+3600000||ts<now-7*86400000)return [];return [{title,url,source:'ESPN',category:category(url),publishedAt:new Date(ts).toISOString(),thumbnail:null}]});
}
export function mergeSports(groups){
 const unique=new Map;for(const row of groups.flat()){if(!unique.has(row.url))unique.set(row.url,row)}return [...unique.values()].sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).slice(0,MAX_STORIES);
}
async function read(url){
 const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)','Accept':'application/rss+xml, application/xml, text/xml'},signal:AbortSignal.timeout(8500)});
 if(!r.ok||!/(?:xml|rss)/i.test(r.headers.get('content-type')||''))throw Error('Feed unavailable');
 const reader=r.body.getReader(),decoder=new TextDecoder();let n=0,xml='';
 try{for(;;){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>MAX_BYTES)throw Error('Feed too large');xml+=decoder.decode(value,{stream:true})}xml+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
 return parseSports(xml)
}
async function snapshot(request,waitUntil){
 const now=Date.now();if(memo&&now-memo.fetchedAt<TTL)return memo;
 const cache=globalThis.caches?.default,key=request?new Request(new URL('/api/sports-headlines-cache-v1',request.url)):null;
 try{if(cache&&key){const r=await cache.match(key);if(r){const d=await r.json();if(now-d.fetchedAt<TTL){memo=d;return d}}}}catch{}
 if(!pending)pending=(async()=>{
  const all=await Promise.allSettled(FEEDS.map(read));const rows=mergeSports(all.filter(x=>x.status==='fulfilled').map(x=>x.value));
  const data={items:rows,fetchedAt:Date.now(),source:'ESPN',unavailable:rows.length===0};
  memo=data;if(cache&&key&&waitUntil)waitUntil(cache.put(key,Response.json(data,{headers:{'Cache-Control':'public,max-age=900'}})).catch(()=>{}));return data
 })().finally(()=>pending=null);
 return pending
}
export async function onRequestGet({request,waitUntil}={}){return Response.json(await snapshot(request,waitUntil),{headers:{'Cache-Control':'public,max-age=900,stale-while-revalidate=300'}})}
