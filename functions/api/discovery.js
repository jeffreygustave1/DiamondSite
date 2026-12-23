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
  const xml=await response.text();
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
export async function onRequestGet() {
  const groups=await Promise.allSettled(FEEDS.map(readFeed));
  const stories=groups.flatMap((result)=>result.status==="fulfilled"?result.value:[]);
  const unique=new Map();
  for(const story of stories){const key=story.url.replace(/[?#].*$/,"");if(!unique.has(key))unique.set(key,story);}
  const results=[...unique.values()].sort((a,b)=>b._timestamp-a._timestamp).slice(0,24).map(({_timestamp,...story})=>story);
  const updatedAt=new Date().toISOString();
  return Response.json({results,updatedAt,sources:FEEDS.map(feed=>feed.name),notice:results.length+" fresh stories from "+FEEDS.length+" publisher feeds"},{headers:{"Cache-Control":"public, max-age=300, stale-while-revalidate=600"}});
}
