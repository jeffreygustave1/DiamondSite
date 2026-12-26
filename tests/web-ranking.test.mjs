import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source=await readFile(new URL("../functions/api/search.js",import.meta.url),"utf8");
const helpers=await import("data:text/javascript;base64,"+Buffer.from(source+"\nexport {rankWebResults,webURLKey,webPublisher,wikiRequested,wikiExcluded,isWikipedia,settleWebProviders,fetchLocalIndex,fetchWikipediaSearch};").toString("base64"));
const {rankWebResults,webURLKey,webPublisher,wikiRequested,wikiExcluded,isWikipedia,settleWebProviders,fetchLocalIndex,fetchWikipediaSearch,onRequestGet}=helpers;
const result=(title,url,source="Bing",snippet="")=>({title,url,source,snippet});
const direct=[
  result("iPhone 17 - Apple","https://www.apple.com/iphone-17"),
  result("Shop iPhone 17 - Apple","https://www.apple.com/shop/iphone-17"),
  result("iPhone 17 - Apple Support","https://support.apple.com/iphone-17"),
  result("Apple iPhone 17 full phone specifications","https://www.gsmarena.com/apple_iphone_17"),
  result("Apple iPhone 17 - Best Buy","https://www.bestbuy.com/apple-iphone-17"),
  result("Apple iPhone 17 review","https://www.pcmag.com/apple-iphone-17"),
  result("Apple iPhone 17 features and prices - T-Mobile","https://www.t-mobile.com/apple-iphone-17"),
];
const wiki=["en","de","es","it","fr","sv","simple","en.m"].map(lang=>result("iPhone 17 - Wikipedia","https://"+lang+".wikipedia.org/wiki/iPhone_17"));

test("ordinary Web results prioritize direct relevant publishers, not Wiki or irrelevant local matches",()=>{
  const noisy=[
    ...wiki,...direct,
    result("NASA SpaceX booster launch","https://www.nasa.gov/launch","DiamondSite Index","Launchpad 17"),
    result("Department of Energy","https://www.energy.gov/news","DiamondSite Index","December 17"),
    result("iPhone 17 - Wikipedia","https://mirror.example/iphone"),
    result("iPhone 17 - Apple","https://apple.com/iphone-17?utm_source=testing#overview"),
    result("Search result copy","https://www.bing.com/search?q=iphone"),
  ];
  const results=rankWebResults(noisy,"Apple iPhone 17");
  assert.equal(webPublisher(results[0]),"apple.com");
  assert(results.slice(0,6).every(item=>!isWikipedia(item)));
  assert.equal(results.filter(isWikipedia).length,2);
  assert(!results.some(item=>item.source==="DiamondSite Index"));
  assert(!results.some(item=>item.url.includes("mirror.example")||item.url.includes("bing.com/search")));
  assert.equal(results.filter(item=>webURLKey(item)==="apple.com/iphone-17").length,1);
  assert(new Set(results.map(webURLKey)).size===results.length);
  assert(results.slice(0,6).map(webPublisher).filter(x=>x==="apple.com").length<=2);
});

test("explicit Wikipedia finds authentic articles first, and exclusion is not positive intent",()=>{
  const results=rankWebResults([
    ...direct,...wiki,
    result("Wikipedia: iPhone 17","https://en.wikipedia.org/wiki/Wikipedia:iPhone_17"),
    result("iPhone 17 - Wikipedia","https://mirror.example/iphone"),
  ],"Apple iPhone 17 Wikipedia");
  assert(wikiRequested("Apple iPhone 17 Wikipedia"));
  assert(wikiRequested("iPhone 17 site:en.wikipedia.org"));
  assert(!wikiRequested("iPhone 17 -site:wikipedia.org"));
  assert(wikiExcluded("iPhone 17 without Wikipedia"));
  assert(isWikipedia(results[0]));
  assert.equal(results[0].url,"https://en.wikipedia.org/wiki/iPhone_17");
  assert(results.some(item=>webPublisher(item)==="apple.com"));
  assert(!results.some(item=>item.url.includes("mirror.example")));
  assert(!rankWebResults([...direct,...wiki],"iPhone 17 -site:wikipedia.org").some(isWikipedia));
});

test("ordinary Wiki-only results stay bounded and canonicalization preserves meaningful URLs",()=>{
  const results=rankWebResults(wiki,"Apple iPhone 17");
  assert(results.length>0&&results.length<=2);
  assert(results.every(isWikipedia));
  assert.equal(webURLKey("https://en.m.wikipedia.org/wiki/iPhone_17#Specs"),webURLKey("https://en.wikipedia.org/wiki/iPhone_17"));
  assert.equal(webURLKey("https://www.example.com/a?utm_medium=test&b=3&a=1#frag"),webURLKey("http://example.com/a?a=1&b=3"));
  assert.notEqual(webURLKey("https://example.com/a?id=3"),webURLKey("https://example.com/a?id=4"));
  assert.notEqual(webPublisher("https://one.pages.dev"),webPublisher("https://two.pages.dev"));
});

test("soft wait never treats early Wikipedia-only coverage as diverse Web results",async()=>{
  let laterFinished=false;
  const later=new Promise(resolve=>setTimeout(()=>{laterFinished=true;resolve(direct)},35));
  const settled=await settleWebProviders([Promise.resolve(wiki),later],"Apple iPhone 17",5,120);
  assert(laterFinished);
  assert(settled[1].value.some(item=>webPublisher(item)==="apple.com"));
});

test("sufficient direct results release the soft budget, while missing providers are hard bounded",async()=>{
  const many=Array.from({length:10},(_,i)=>result("Apple iPhone 17 overview","https://publisher"+i+".example/iphone-17"));
  const never=new Promise(()=>{});
  const settled=await settleWebProviders([Promise.resolve(many),never],"Apple iPhone 17",5,120);
  assert.equal(settled[0].value.length,10);
  assert.equal(settled[1].value.length,0);
  const hard=await settleWebProviders([Promise.resolve(wiki),never],"Apple iPhone 17",5,25);
  assert.equal(hard[0].value.length,wiki.length);
});

test("local index uses one narrowed AND query and bounded result count",async()=>{
  let calls=0,bound;
  const DB={prepare(sql){calls++;assert.match(sql,/search_pages_fts MATCH/);return {bind(...args){bound=args;return {all:async()=>({results:[]})}}}}};
  await fetchLocalIndex({DB},"Apple iPhone 17",0);
  assert.equal(calls,1);
  assert.equal(bound[0],'"apple" AND "iphone" AND "17"');
  assert.deepEqual(bound.slice(1),[241,"%apple iphone 17%",25,0]);
});

test("Wikipedia API requests a bounded topic and genuine article URLs",async()=>{
  const oldFetch=globalThis.fetch;
  let observed;
  try{
    globalThis.fetch=async(url)=>{observed=new URL(url);return Response.json({query:{pages:{1:{title:"Generation Z",fullurl:"https://en.wikipedia.org/wiki/Generation_Z",extract:"An age cohort",index:1},2:{title:"Mirror",fullurl:"https://untrusted.example/mirror",index:2}}}})};
    const results=await fetchWikipediaSearch("Generation Z Wikipedia",2);
    assert.equal(observed.hostname,"en.wikipedia.org");
    assert.equal(observed.searchParams.get("gsrsearch"),"Generation Z");
    assert.equal(observed.searchParams.get("gsrlimit"),"2");
    assert.equal(results.length,1);
    assert.equal(results[0].source,"Wikipedia");
    assert(isWikipedia(results[0]));
  }finally{globalThis.fetch=oldFetch}
});

function asRSS(items){
  const xml=value=>String(value||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  return "<rss><channel>"+items.map(item=>"<item><title>"+xml(item.title)+"</title><link>"+xml(item.url)+"</link><description>"+xml(item.snippet)+"</description></item>").join("")+"</channel></rss>";
}

test("Web endpoint races a reference fallback but only adds it when empty",async()=>{
  const oldFetch=globalThis.fetch;
  let bingItems=[...wiki,...direct],wikiCalls=0;
  try{
    globalThis.fetch=async(input)=>{
      const u=new URL(input);
      if(u.hostname==="www.bing.com")return new Response(asRSS(bingItems));
      if(u.hostname==="en.wikipedia.org"){wikiCalls++;return Response.json({query:{pages:{1:{title:"iPhone 17",fullurl:"https://en.wikipedia.org/wiki/iPhone_17",extract:"Apple phone",index:1}}}})}
      return new Response("");
    };
    const request=q=>new Request("https://diamondsite.pages.dev/api/search?"+new URLSearchParams({q,kind:"web"}));
    const data=await (await onRequestGet({request:request("Apple iPhone 17"),env:{}})).json();
    assert.equal(wikiCalls,1);
    assert(data.results.slice(0,6).every(item=>!isWikipedia(item)));
    assert(data.results.filter(isWikipedia).length<=2);
    assert.equal(webPublisher(data.results[0]),"apple.com");
    const explicit=await (await onRequestGet({request:request("Apple iPhone 17 Wikipedia"),env:{}})).json();
    assert.equal(wikiCalls,2);
    assert(isWikipedia(explicit.results[0]));
    bingItems=[];
    const empty=await (await onRequestGet({request:request("Apple iPhone 17"),env:{}})).json();
    assert.equal(wikiCalls,3);
    assert.equal(empty.results.length,1);
    assert.match(empty.notice,/reference results only/);
  }finally{globalThis.fetch=oldFetch}
});


test("Web deadline also includes a stalled local index and still returns direct publishers",async()=>{
  const oldFetch=globalThis.fetch;
  try{
    globalThis.fetch=async(input)=>new URL(input).hostname==="www.bing.com"?new Response(asRSS(direct)):new Response("");
    const env={DB:{prepare(){return {bind(){return {all(){return new Promise(()=>{})}}}}}}};
    const start=Date.now();
    const data=await (await onRequestGet({request:new Request("https://diamondsite.pages.dev/api/search?q=Apple+iPhone+17&kind=web"),env})).json();
    assert(data.results.length>=6);assert.equal(webPublisher(data.results[0]),"apple.com");assert(Date.now()-start<3000,"Waited on stalled D1 despite diverse direct sources");
  }finally{globalThis.fetch=oldFetch}
});

test("bare service name prefers its returned root homepage and excludes transient auth URLs",()=>{
  const homepage=result("YouTube","https://www.youtube.com/");
  const channel=result("YouTube - YouTube","https://www.youtube.com/youtube");
  const others=[result("About YouTube - YouTube","https://about.youtube/"),result("YouTube history","https://en.wikipedia.org/wiki/YouTube")];
  const maliciousLookalike=result("YouTube official website","https://youtube.example.org/");
  const oauth=result("YouTube sign in","https://accounts.example.com/?client_id=example&response_type=code&redirect_uri=https%3A%2F%2Fexample.com&code_challenge=redacted");
  assert.equal(rankWebResults([channel,...others,maliciousLookalike,oauth,homepage],"YouTube")[0].url,homepage.url);
  assert(!rankWebResults([oauth,homepage],"YouTube").some(item=>item.url===oauth.url));
  assert.equal(rankWebResults([homepage,channel],"YouTube channel")[0].url,channel.url);
});
