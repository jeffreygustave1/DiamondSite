import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../functions/api/search.js",import.meta.url),"utf8");
const helpers=await import("data:text/javascript;base64,"+Buffer.from(source+"\nexport {parseDuckDuckGo,fetchBraveSearch,rankWebResults,settleWebProviders,webProviderSummary,webURLKey,KNOWN_D1_RESET,curatedWebResults};").toString("base64"));
const {parseDuckDuckGo,fetchBraveSearch,rankWebResults,settleWebProviders,webProviderSummary,webURLKey,onRequestGet,KNOWN_D1_RESET,curatedWebResults}=helpers;
const res=(i,source="Bing")=>({title:"Haiti cuisine and Haitian food "+i,url:"https://publisher"+i+".example/haiti-cuisine",source,snippet:"Haiti cuisine guide"});
const xml=value=>String(value||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const rss=items=>"<rss><channel>"+items.map(i=>"<item><title>"+xml(i.title)+"</title><link>"+xml(i.url)+"</link><description>"+xml(i.snippet)+"</description></item>").join("")+"</channel></rss>";
const request=(page=0,providers=null)=>new Request("https://diamondsite.pages.dev/api/search?"+new URLSearchParams({q:"Haiti cuisine",kind:"web",page:String(page),...(providers===null?{}:{providers})}));
test("nested DDG result markup and href-before-class are parsed, with no double decoding",()=>{
 const dest="https://example.org/haiti?q=a%2Fb&x=2";
 const html='<div class="result results_links"><div class="result__body"><a href="/l/?uddg='+encodeURIComponent(dest)+'" class="result__a">Haiti cuisine</a><a class="result__snippet">Haitian food guide</a></div></div><div class="result result_deep"><a class="result__a" href="https://example.net/haiti">Haiti recipes</a></div>';
 const rows=parseDuckDuckGo(html,"DuckDuckGo");
 assert.equal(rows.length,2);assert.equal(rows[0].url,new URL(dest).href);assert.equal(rows[0].snippet,"Haitian food guide");
 assert.equal(parseDuckDuckGo('<div class="challenge-form">'+html,"DuckDuckGo").length,0);
});
test("Brave offset is a page index, max9 and explicit more-results signal",async()=>{
 const old=globalThis.fetch;let observed,calls=0;
 try{globalThis.fetch=async(input)=>{calls++;observed=new URL(input);return Response.json({query:{more_results_available:true},web:{results:[{title:"Haiti food",url:"https://example.org/food",description:"Haiti cuisine"}]}})};
 const results=await fetchBraveSearch("Haiti cuisine","web","test-key",2);assert.equal(observed.searchParams.get("offset"),"2");assert.equal(results.moreAvailable,true);
 assert.equal((await fetchBraveSearch("Haiti cuisine","web","test-key",10)).length,0);assert.equal(calls,1);
 const meta=webProviderSummary({status:"fulfilled",value:results},"Brave Search","",2,"Haiti cuisine");assert.equal(meta.morePossible,true);
 }finally{globalThis.fetch=old}
});
test("more genuine providers arrive after early 8-result set; hard limit remains bounded",async()=>{
 const early=Array.from({length:8},(_,i)=>res(i));
 let later=false;const second=new Promise(resolve=>setTimeout(()=>{later=true;resolve(Array.from({length:12},(_,i)=>res(i+8,"Mojeek")))},35));
 const rows=await settleWebProviders([Promise.resolve(early),second],"Haiti cuisine",5,120,{externalCount:2});
 assert(later);assert.equal(rankWebResults(rows.flatMap(x=>x.value),"Haiti cuisine").length,20);
 const bounded=await settleWebProviders([Promise.resolve(early),new Promise(()=>{})],"Haiti cuisine",5,25,{externalCount:2});
 assert.equal(bounded[1].status,"timed-out");
});
test("small page exposes nextPage and eligible nextSources; selected provider prevents wasted requests",async()=>{
 const old=globalThis.fetch;let hosts=[];
 try{globalThis.fetch=async(input)=>{const u=new URL(input);hosts.push(u.hostname);
 if(u.hostname==="www.bing.com")return new Response(rss(Array.from({length:6},(_,i)=>res(i+(u.searchParams.has("first")?10:0)))));
 if(u.hostname==="api.search.brave.com")return Response.json({query:{more_results_available:true},web:{results:[{title:"Haiti cuisine - official source",url:"https://example.org/cuisine",description:"Haitian food"}]}});
 if(u.hostname==="en.wikipedia.org")return Response.json({query:{pages:{}}});
 return new Response("");};
 const first=await(await onRequestGet({request:request(),env:{BRAVE_SEARCH_API_KEY:"mock-only"}})).json();
 assert.equal(first.results.filter(x=>!x.editorial).length,7);assert(first.results.some(x=>x.editorial));assert.equal(first.hasMore,true);assert.equal(first.nextPage,1);
 assert(first.nextSources.includes("bing"));assert(first.nextSources.includes("brave"));assert(first.providerStatus.some(s=>s.name==="Bing"&&s.candidateCount===6));
 hosts=[];const next=await(await onRequestGet({request:request(1,"bing"),env:{BRAVE_SEARCH_API_KEY:"mock-only"}})).json();
 assert.equal(next.results.length,6);assert.deepEqual(hosts,["www.bing.com"]);assert(!next.results.some(r=>first.results.some(f=>webURLKey(f)===webURLKey(r))));
 hosts=[];const end=await(await onRequestGet({request:request(10,"bing"),env:{}})).json();assert.equal(end.hasMore,false);assert.equal(end.nextPage,null);assert.equal(hosts.length,0);
 }finally{globalThis.fetch=old}
});
test("ordinary result rank respects explicit site and excludes numeric-only irrelevant padding",()=>{
 const rows=[...Array.from({length:5},(_,i)=>res(i)),{title:"An unrelated report 2026",url:"https://example.org/2026",source:"Bing",snippet:"2026"}];
 assert(!rankWebResults(rows,"Haiti cuisine 2026").some(r=>r.url.includes("example.org")));
 const sites=rankWebResults([...rows,{title:"Haiti cuisine",url:"https://www.unesco.org/haiti",source:"Bing"}],"Haiti cuisine site:unesco.org");
 assert.equal(sites.length,1);assert.equal(sites[0].url,"https://www.unesco.org/haiti");
});
test("known D1 quota window makes no DB reads and subsequent quota errors trip circuit",async()=>{
 const oldFetch=globalThis.fetch,oldNow=Date.now;let reads=0;
 try{globalThis.fetch=async input=>new URL(input).hostname==="www.bing.com"?new Response(rss([res(1),res(2),res(3)])):new Response("");
 const DB={prepare(){reads++;return {bind(){return {all:async()=>{throw Error("D1_ERROR: Your account has exceeded D1's free tier daily row read limit.")}}}}}};
 Date.now=()=>KNOWN_D1_RESET-1000;const paused=await(await onRequestGet({request:request(),env:{DB}})).json();assert.equal(reads,0);assert(paused.partial);assert(paused.providerStatus.some(x=>x.status==="quota-paused"));
 Date.now=()=>KNOWN_D1_RESET+1000;await onRequestGet({request:request(),env:{DB}});assert.equal(reads,1);
 await onRequestGet({request:request(),env:{DB}});assert.equal(reads,1);
 }finally{Date.now=oldNow;globalThis.fetch=oldFetch}
});

test("editorial fallback covers genuinely matching official topics only, not current news or arbitrary queries",()=>{
 const rows=curatedWebResults("Haiti cuisine");
 assert(rows.length>=4);
 assert(rows.every(x=>x.editorial&&x.source==="DiamondSite Editorial"&&x.verifiedOn==="2026-12-24"&&x.publishedAt===null));
 assert(new Set(rows.map(x=>new URL(x.url).hostname)).size>=2);
 assert(rows.some(x=>x.url.startsWith("https://ich.unesco.org/")));
 assert.equal(curatedWebResults("Haiti crisis 2026").length,0);
 assert.equal(curatedWebResults("latest Haiti cuisine").length,0);
 assert.equal(curatedWebResults("iPhone 17").length,0);
 assert.equal(curatedWebResults("Haiti cuisine Wikipedia").length,0);
 assert(curatedWebResults("NASA solar system").some(x=>x.url.startsWith("https://science.nasa.gov/")));
 assert(curatedWebResults("USGS earthquakes").some(x=>x.url.startsWith("https://www.usgs.gov/")));
 assert(curatedWebResults("NWS weather").some(x=>x.url.startsWith("https://www.weather.gov/")));
});
