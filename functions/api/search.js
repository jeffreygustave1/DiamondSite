const MAX_QUERY_LENGTH = 180;
const MAX_RESULTS = 60;
const MAX_WEB_PAGE = 250;
const IMAGE_PAGE_SIZE=24;
const LOCAL_WEB_LIMIT=24;
// A deterministic FTS candidate window bounds the join/ranking work before
// pagination; one extra candidate proves another page rather than inventing a total.
const LOCAL_WEB_CANDIDATE_CAP=241;
// The owner-reported D1 daily read quota is exhausted until the UTC reset. This
// one-time bypass expires automatically; later quota errors trip the circuit.
const KNOWN_D1_RESET=Date.UTC(2026,11,25,0,0,0);
let webIndexBlockedUntil=KNOWN_D1_RESET;
function localCategoryStatus(env,page){return !env?.DB?'disabled':page>0?'first-page-only':Date.now()<webIndexBlockedUntil?'quota-paused':''}
function localIndexFailure(error){if(isD1QuotaError(error))webIndexBlockedUntil=nextUtcReset();const unavailable=[];unavailable.indexError=isD1QuotaError(error)?'quota-paused':'unavailable';return unavailable}
function nextUtcReset(now=Date.now()){const d=new Date(now);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+1)}
function isD1QuotaError(error){return /daily row read limit|daily.*(?:read|rows).*limit|D1.*(?:quota|exceeded).*read/i.test(String(error?.message||error||''))}
// Respect explicit provider access/rate restrictions. This is a best-effort
// per-isolate cooldown, not a cross-account rate-limit workaround. No retries.
const providerCooldown=new Map();
function providerCheck(name){if(Date.now()<(providerCooldown.get(name)||0))throw Error(name+" temporarily unavailable (provider cooldown)")}
function providerRestriction(name,response){if([403,429].includes(response.status)){
 const raw=response.headers.get("retry-after"),seconds=/^\d+$/.test(raw||"")?Number(raw)*1000:Date.parse(raw||"")-Date.now();
 const duration=Number.isFinite(seconds)&&seconds>0?Math.max(60000,seconds):300000;
 providerCooldown.set(name,Date.now()+duration);const e=Error(name+" provider access restricted");e.providerRestricted=true;throw e;
}}
function duckChallenge(html){return /anomaly-modal|challenge-form|bots use DuckDuckGo too/i.test(html||"")}
function searchSignal(ms,signal){return signal&&typeof AbortSignal.any==='function'?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms)}
async function boundedSearchText(response,limit=1572864){
 if(Number(response.headers.get('content-length')||0)>limit)throw Error('Provider response too large');
 if(!response.body)throw Error('Empty provider response');
 const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,raw='';try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit)throw Error('Provider response too large');raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}return raw
}




function normalizeVideoResult(item) {
  if (!item?.url) return item;
  try {
    const url = new URL(item.url);
    let videoId = "";
    if (/(?:^|\.)youtube\.com$/i.test(url.hostname) && url.pathname === "/watch") videoId = url.searchParams.get("v") || "";
    if (/^youtu\.be$/i.test(url.hostname)) videoId = url.pathname.slice(1);
    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return {
        ...item,
        videoId,
        thumbnail: safeStillThumbnail(item.thumbnail) || "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
        displayUrl: "YouTube"
      };
    }
  } catch {}
  return {...item,thumbnail:safeStillThumbnail(item.thumbnail)};
}

function isLikelyVideoResult(item) {
  if (!item?.url) return false;
  let parsed;
  try { parsed = new URL(item.url); } catch { return false; }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (/^(duckduckgo\.com|bing\.com|wikipedia\.org|britannica\.com|merriam-webster\.com|dictionary\.com)$/.test(host)) return false;
  if (/\/y\.js(?:$|\?)/i.test(parsed.pathname + parsed.search)) return false;
  if (/(?:^|\.)(?:youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|tiktok\.com|twitch\.tv|rumble\.com|ted\.com|pbs\.org|khanacademy\.org|ocw\.mit\.edu|vevo\.com)$/.test(host)) return true;
  const pathAndText = (parsed.pathname + " " + item.title + " " + item.snippet).toLowerCase();
  return /\/(video|videos|watch|embed|talks|playlist|episode|documentary)(\/|$)/i.test(parsed.pathname) &&
    /\b(video|watch|trailer|documentary|lecture|talk|episode|interview|webinar|livestream|full episode)\b/i.test(pathAndText);
}

// Relevance comes before publisher authority. Keep Wikipedia available while
// treating its language/mobile editions as one publisher, not diverse websites.
const WEB_STOP_WORDS=new Set(["a","an","and","are","as","at","be","but","by","for","from","how","i","in","is","it","of","on","or","the","to","was","what","when","where","which","who","why","with","do","does","can","me","about"]);
const WEB_MULTI_TENANT=new Set(["pages.dev","github.io","blogspot.com","wordpress.com","wixsite.com","notion.site","vercel.app","netlify.app","myshopify.com","tumblr.com","substack.com"]);
const WEB_COUNTRY_SUFFIXES=new Set(["co.uk","org.uk","ac.uk","gov.uk","com.au","net.au","org.au","co.nz","co.jp","co.in","com.br","com.mx","co.za","com.sg"]);
function webHost(item){try{return new URL(typeof item==="string"?item:item?.url).hostname.toLowerCase().replace(/\.$/,"")}catch{return ""}}
function isWikipedia(item){return /(^|\.)wikipedia\.org$/.test(webHost(item))}
function isWikipediaMirror(item){return !isWikipedia(item)&&/(?:[-–—|]\s*Wikipedia\b|\bWikipedia, the free encyclopedia\b)/i.test(cleanText(item?.title||""))}
function wikiExcluded(query){return /(?:-\s*(?:site:)?|\b(?:NOT|without|exclude|excluding)\s+(?:site:)?)(?:[a-z]+\.)?wikipedia(?:\.org)?\b/i.test(String(query||""))}
function wikiRequested(query){return !wikiExcluded(query)&&/\bwikipedia(?:\.org)?\b/i.test(String(query||""))}
function webPublisher(item){
  const host=webHost(item).replace(/^(?:www\.|m\.)+/,"");
  if(!host)return "";
  if(isWikipedia(item))return "wikipedia.org";
  const labels=host.split(".");
  if(labels.length<=2)return host;
  const suffix=labels.slice(-2).join(".");
  return WEB_MULTI_TENANT.has(suffix)||WEB_COUNTRY_SUFFIXES.has(suffix)?labels.slice(-3).join("."):suffix;
}
function webURLKey(item){
  try{
    const url=new URL(typeof item==="string"?item:item.url);
    if(!["http:","https:"].includes(url.protocol)||url.username||url.password)return "";
    let host=url.hostname.toLowerCase().replace(/^www\./,"");
    if(/(^|\.)wikipedia\.org$/.test(host))host=host.replace(/\.m\.wikipedia\.org$/,".wikipedia.org").replace(/^m\.wikipedia\.org$/,"wikipedia.org");
    url.hash="";
    for(const key of [...url.searchParams.keys()])if(/^(?:utm_.+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|_hsenc|_hsmi)$/i.test(key))url.searchParams.delete(key);
    url.searchParams.sort();
    let path=(url.pathname.replace(/\/+$/,"")||"/").replace(/%([0-9a-f]{2})/gi,(m,h)=>{const c=String.fromCharCode(parseInt(h,16));return /[a-z0-9_.~-]/i.test(c)?c:"%"+h.toUpperCase()});
    if(/(^|\.)wikipedia\.org$/.test(host)&&path.startsWith("/wiki/"))try{path=decodeURIComponent(path).replace(/ /g,"_")}catch{}
    return host+(url.port?":"+url.port:"")+path+url.search;
  }catch{return ""}
}
// Opaque, bounded pagination identifiers: these are not authentication,
 // security or proof tokens. Hash canonical public result URLs, not account data.
 // Two independently seeded 32-bit lanes avoid sending long URLs back to the API.
 const WEB_CONTINUATION_MAX=MAX_RESULTS*MAX_WEB_PAGE;
 function webContinuationKey(item){
   const key=webURLKey(item);if(!key)return "";
   let a=2166136261,b=0x9e3779b9;
   for(let i=0;i<key.length;i++){
     const ch=key.charCodeAt(i);
     a=Math.imul(a^ch,16777619);
     b=Math.imul(b^ch,0x85ebca6b);b^=b>>>13;
   }
   return (a>>>0).toString(16).padStart(8,"0")+(b>>>0).toString(16).padStart(8,"0");
 }
 function parseSeenWebKeys(value){
   if(value===null)return new Set();
   if(value.length>WEB_CONTINUATION_MAX*17)return null;
   const keys=value?value.split(","):[];
   if(keys.length>WEB_CONTINUATION_MAX||keys.some(x=>!/^[0-9a-f]{16}$/.test(x)))return null;
   return new Set(keys);
 }
 function isNewWeb(item,seen){
   return !seen?.size||!seen.has(webContinuationKey(item));
 }
 // Fold Latin accents for matching only; preserve original display text and URLs.
function webFold(value){return String(value||"").normalize("NFKD").replace(/(\p{Script=Latin})\p{M}+/gu,"$1").normalize("NFC").toLowerCase().replace(/œ/g,"oe").replace(/æ/g,"ae")}
function webTerms(value){return [...new Set(webFold(value).match(/[\p{L}\p{N}]+/gu)||[])]}
const WEB_SCOPE_PATTERN=/(?:^|\s)(-?)(site|inurl|intitle|filetype):(?:"([^"]{1,160})"|([^\s"]{1,160}))/gi;
function webScopeFilters(query){return [...String(query||"").matchAll(WEB_SCOPE_PATTERN)].map(m=>({negative:m[1]==="-",type:m[2].toLowerCase(),value:m[3]||m[4]}))}
function webTopicText(query){return String(query||"").replace(WEB_SCOPE_PATTERN," ").replace(/\b(?:NOT|OR|AND)\b/g," ").trim()}
const HAITI_TERM=new Set(["haiti","haitian","haitians","haitien","haitienne","haitiens","haitiennes","ayiti","ayisyen","ayisyens","ayisyen"]);
// Explicit multilingual aliases for the country/demonym; no general fuzzy synonym expansion.

function webQueryTerms(query){
  const q=webTopicText(query);
  return webTerms(q).filter(term=>!WEB_STOP_WORDS.has(term)&&!((wikiRequested(query)||wikiExcluded(query))&&["wikipedia","org","wiki"].includes(term))).slice(0,12);
}
function webWordMatches(words,term){
  if(words.has(term))return true;
  if(HAITI_TERM.has(term)&&[...HAITI_TERM].some(t=>words.has(t)))return true;
  if(term.length<4||/^\d+$/.test(term))return false;
  if(words.has(term+"s")||(term.endsWith("s")&&words.has(term.slice(0,-1))))return true;
  return (term.endsWith("ies")&&words.has(term.slice(0,-3)+"y"))||(term.endsWith("y")&&words.has(term.slice(0,-1)+"ies"));
}
function webMatch(item,query){
  const terms=webQueryTerms(query),title=webFold(cleanText(item?.title||"")),snippet=webFold(cleanText(item?.snippet||""));
  let path="";try{path=decodeURIComponent(new URL(item.url).pathname)}catch{}
  const titleWords=new Set(webTerms(title)),snippetWords=new Set(webTerms(snippet)),hostWords=new Set(webTerms(webHost(item))),pathWords=new Set(webTerms(path));
  const titleHits=terms.filter(t=>webWordMatches(titleWords,t)).length,hostHits=terms.filter(t=>webWordMatches(hostWords,t)).length,snippetHits=terms.filter(t=>webWordMatches(snippetWords,t)).length,pathHits=terms.filter(t=>webWordMatches(pathWords,t)).length;
  const matched=terms.filter(t=>[titleWords,hostWords,snippetWords,pathWords].some(words=>webWordMatches(words,t)));
  const meaningful=terms.filter(t=>!(/^\d+$/.test(t)));
  return {terms,title,snippet,titleHits,hostHits,snippetHits,pathHits,matched:matched.length,meaningfulMatched:meaningful.filter(t=>matched.includes(t)).length,meaningfulTotal:meaningful.length,coverage:terms.length?matched.length/terms.length:1,phrase:terms.length>=2&&title.includes(terms.join(" "))};
}
function webResultRank(item,query,m=webMatch(item,query)){
  const host=webHost(item),publisher=webPublisher(item);
  const topic=m.coverage>=0.5&&(!m.meaningfulTotal||m.meaningfulMatched>0);
  let score=m.titleHits*5+m.hostHits*3+m.snippetHits*2+m.pathHits*1.5+m.coverage*10;
  if(m.phrase)score+=5;
  if(m.terms.length>1&&m.coverage===1)score+=5;
  if(m.titleHits||m.hostHits)score+=3;
  // A government page mentioning a number cannot outrank actual phone sites.
  if(topic){
    if(m.terms.includes(publisher.split(".")[0])&&!isWikipedia(item))score+=7;
    // A bare brand query is often navigational. Prefer the already returned
    // brand homepage over its social account/channel, without constructing a URL
    // or boosting a lookalike hostname whose registered domain differs.
    if(m.terms.length===1&&m.terms[0].length>=3&&m.terms[0]===publisher.split(".")[0]&&!isWikipedia(item)){
      try{const u=new URL(item.url),h=u.hostname.toLowerCase().replace(/^www\./,"");
        if(h===publisher&&u.pathname==="/"&&!u.search&&m.titleHits)score+=20;
      }catch{}
    }
    if(/(?:^|\.)gov$/.test(host)||/(?:^|\.)gov\.[a-z]{2}$/.test(host))score+=4;
    else if(/(?:^|\.)edu$/.test(host)||/(?:^|\.)ac\.[a-z]{2}$/.test(host))score+=3;
    if(/(?:^|\.)(?:who\.int|un\.org|europa\.eu|nationalacademies\.org)$/.test(host))score+=2;
    if(/\b(?:official website|press release|official statement|technical documentation|research paper|dataset|annual report)\b/.test(m.title+" "+m.snippet))score+=2;
  }else score-=8;
  if(isWikipedia(item)){
    score+=wikiRequested(query)?28:-12;
    if(/^en(?:\.m)?\.wikipedia\.org$/.test(host))score+=3;
    let articlePath="";try{articlePath=decodeURIComponent(new URL(item.url).pathname)}catch{}
    if(/^\/wiki\/(?:Wikipedia|Talk|Help|Category|File|Template|Portal|User|Special):/i.test(articlePath))score-=16;
  }
  else if(isWikipediaMirror(item))score-=18;
  if(/(?:^|\.)britannica\.com$/.test(host)&&!/\bencyclopedia\b/i.test(query))score-=3;
  if(/(?:^|\.)(?:dictionary\.com|merriam-webster\.com|cambridge\.org)$/.test(host)&&!/\b(definition|meaning|dictionary)\b/i.test(query))score-=4;
  if(/\b(?:sponsored|affiliate|coupon|promo code)\b/.test(m.title+" "+m.snippet))score-=3;
  if(item.source==="DiamondSite Index")score-=1;
  const published=Date.parse(item.publishedAt||"");
  if(Number.isFinite(published)&&published<=Date.now()&&/\b(?:latest|today|current|recent|this week|news|20\d{2})\b/i.test(query)){
    const days=(Date.now()-published)/86400000;if(days<=30)score+=3;else if(days<=365)score+=1;
  }
  return score;
}
function isDirectWebResult(item){
  if(!webURLKey(item))return false;
  try{
    const u=new URL(item.url),host=u.hostname.toLowerCase().replace(/^www\./,"");
    // Authorization URLs are transient login challenges, not indexable pages.
    // Do not present a provider-returned OAuth state/challenge as a normal result.
    if(u.searchParams.has("client_id")&&(u.searchParams.has("code_challenge")||u.searchParams.has("response_type")&&u.searchParams.has("redirect_uri")))return false;
    return !(/(?:^|\.)(?:bing\.com|google\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)&&(/^\/(?:search|aclick|url|l|ck\/a)(?:\/|$)/i.test(u.pathname)||u.searchParams.has("uddg")));
  }catch{return false}
}
function matchesSiteOperator(item,query){
 const filters=webScopeFilters(query);if(!filters.length)return true;
 try{
  const u=new URL(item.url),host=u.hostname.toLowerCase().replace(/^www\./,"");
  let decodedPath=u.pathname;try{decodedPath=decodeURIComponent(u.pathname)}catch{}
  const title=webFold(cleanText(item.title||"")),urlText=webFold(host+decodedPath+u.search);
  const matches=f=>{
   if(f.type==="site"){
    const m=f.value.match(/^([A-Za-z0-9.-]+)(\/.*)?$/);if(!m)return false;
    const h=m[1].toLowerCase().replace(/^www\./,""),p=m[2]||"";
    return (host===h||host.endsWith("."+h))&&(!p||u.pathname===p||u.pathname.startsWith(p.endsWith("/")?p:p+"/"));
   }
   if(f.type==="filetype"){
    const ext=f.value.toLowerCase().replace(/^\./,"");return /^[a-z0-9]{1,8}$/.test(ext)&&decodedPath.toLowerCase().endsWith("."+ext);
   }
   const value=webFold(f.value);return !!value&&(f.type==="intitle"?title.includes(value):f.type==="inurl"?urlText.includes(value):false);
  };
  if(filters.some(f=>f.negative&&matches(f)))return false;
  const sites=filters.filter(f=>!f.negative&&f.type==="site");
  return (!sites.length||sites.some(matches))&&filters.filter(f=>!f.negative&&f.type!=="site").every(matches);
 }catch{return false}
}
// Small, explicitly editorial links from previously verified homepage discovery
// sources. This is not a general web index or recent-news feed; never pad unrelated queries.
const WEB_EDITORIAL=Object.freeze([
 {
  "title": "Haitian cuisine — food guide",
  "url": "https://visithaiti.com/food-drink/haitian-cuisine-food-guide/",
  "snippet": "Visit Haiti guide to Haiti cuisine, local ingredients, seafood, fruit and traditional Haitian food.",
  "publisher": "Visit Haiti",
  "one": [
   "haiti",
   "haitian"
  ]
 },
 {
  "title": "15 Creole feasts — Haiti cuisine",
  "url": "https://visithaiti.com/food-drink/15-creole-feasts/",
  "snippet": "Haitian food and Creole cuisine, including griot, fried plantains and soup.",
  "publisher": "Visit Haiti",
  "one": [
   "griot",
   "griyo"
  ]
 },
 {
  "title": "Haitian street food",
  "url": "https://visithaiti.com/food-drink/haitian-street-food-you-have-to-try/",
  "snippet": "Haiti cuisine and street food, including pikliz, fritay, paté and Haitian coffee.",
  "publisher": "Visit Haiti",
  "one": [
   "pikliz",
   "fritay"
  ]
 },
 {
  "title": "Joumou soup — Haitian cuisine and heritage",
  "url": "https://ich.unesco.org/en/RL/soup-joumou-01853",
  "snippet": "UNESCO-recognized Haitian food tradition shared on Haiti's Independence Day; the meaning of soup joumou.",
  "publisher": "UNESCO",
  "one": [
   "joumou"
  ]
 },
 {
  "title": "Caribbean cuisine — Haitian culinary heritage",
  "url": "https://www.unesco.org/en/articles/caribbean-cuisine-transcends-borders-thanks-unescos-transcultura-programme?hub=365",
  "snippet": "UNESCO Transcultura highlights Haitian chef Weizman and work to preserve Haiti cuisine and food traditions.",
  "publisher": "UNESCO",
  "one": []
 },
 {
  "title": "Citadelle, Sans-Souci and Ramiers — Haiti World Heritage",
  "url": "https://whc.unesco.org/en/list/180",
  "snippet": "UNESCO National History Park, Haiti's mountain fortress and symbols of independence.",
  "publisher": "UNESCO",
  "one": [
   "citadelle"
  ]
 },
 {
  "title": "Bassin Bleu waterfalls — Haiti nature",
  "url": "https://visithaiti.com/wildlife-nature/bassin-bleu-waterfall/",
  "snippet": "Visit Haiti's guide to the blue waterfalls and pools near Jacmel.",
  "publisher": "Visit Haiti",
  "one": []
 },
 {
  "title": "Jacmel creative city — Haitian arts and culture",
  "url": "https://www.unesco.org/fr/creative-cities/jacmel",
  "snippet": "UNESCO profile of Haiti's Jacmel, crafts, folk art, artisans and carnival traditions.",
  "publisher": "UNESCO",
  "one": [
   "jacmel"
  ]
 },
 {
  "title": "Jacmel city guide — Haiti travel and coastline",
  "url": "https://visithaiti.com/destinations/jacmel-city-guide/",
  "snippet": "Explore Haitian coastline, beaches, galleries and cultural heritage in Jacmel.",
  "publisher": "Visit Haiti",
  "one": [
   "jacmel"
  ]
 },
 {
  "title": "Fédération Haïtienne de Football — Haiti national soccer",
  "url": "https://fhf.ht/",
  "snippet": "Official federation website for Haiti football national teams, news and announcements.",
  "publisher": "FHF",
  "one": [
   "fhf",
   "grenadiers",
   "grenadières"
  ]
 },
 {
  "title": "Haiti national team — FIFA match centre",
  "url": "https://inside.fifa.com/data-centre/teams/haiti",
  "snippet": "Official FIFA Haiti national football and soccer team fixture and result centre.",
  "publisher": "FIFA",
  "one": []
 },
 {
  "title": "NASA — Explore the Solar System",
  "url": "https://science.nasa.gov/solar-system/",
  "snippet": "NASA science resource about solar system planets and exploration missions.",
  "publisher": "NASA",
  "one": [
   "nasa"
  ]
 },
 {
  "title": "USGS Earthquake Hazards Program",
  "url": "https://www.usgs.gov/programs/earthquake-hazards",
  "snippet": "USGS information about earthquakes, earthquake science and hazard monitoring.",
  "publisher": "USGS",
  "one": [
   "usgs",
   "earthquake",
   "earthquakes"
  ]
 },
 {
  "title": "National Weather Service — weather forecasts and alerts",
  "url": "https://www.weather.gov/",
  "snippet": "Official NWS forecasts, weather observations and local alerts in the United States.",
  "publisher": "National Weather Service",
  "one": [
   "nws",
   "weather"
  ]
 },
 {
  "title": "National Park Service — Find a Park",
  "url": "https://www.nps.gov/findapark/index.htm",
  "snippet": "Official NPS national park finder, park activities and locations.",
  "publisher": "National Park Service",
  "one": [
   "nps"
  ]
 },
 {
  "title": "Federal Reserve Economic Data (FRED)",
  "url": "https://fred.stlouisfed.org/",
  "snippet": "Federal Reserve Bank of St. Louis economic data and time-series charts.",
  "publisher": "FRED",
  "one": [
   "fred"
  ]
 },
 {
  "title": "MDN Web Docs — web development",
  "url": "https://developer.mozilla.org/en-US/",
  "snippet": "Mozilla Developer Network documentation and guides for building websites.",
  "publisher": "MDN",
  "one": [
   "mdn"
  ]
 },
 {
  "title": "Project Gutenberg — free ebook library",
  "url": "https://www.gutenberg.org/",
  "snippet": "Project Gutenberg public-domain book and ebook collection.",
  "publisher": "Project Gutenberg",
  "one": [
   "gutenberg"
  ]
 },
 {
  "title": "OpenStreetMap — open maps",
  "url": "https://www.openstreetmap.org/",
  "snippet": "Community-maintained geographic map for places and routes.",
  "publisher": "OpenStreetMap",
  "one": [
   "openstreetmap"
  ]
 }
]);
function curatedWebResults(query){
  if(wikiRequested(query)||wikiExcluded(query)&&!webQueryTerms(query).length)return [];
  const terms=webQueryTerms(query);if(!terms.length)return [];
  return WEB_EDITORIAL.filter(item=>{
    if(terms.length===1&&!item.one.some(t=>webWordMatches(new Set([webFold(t)]),terms[0])))return false;
    const m=webMatch(item,query);return m.coverage===1&&(m.titleHits>0||m.hostHits>0)&&matchesSiteOperator(item,query);
  }).map(({one,...item})=>({...item,displayUrl:new URL(item.url).hostname,source:"DiamondSite Editorial",editorial:true,verifiedOn:"2026-12-24",publishedAt:null})).slice(0,8);
}

function localWebMatch(item,query,m=webMatch(item,query)){
  if(item.source!=="DiamondSite Index")return true;
  if(!m.terms.length||m.meaningfulTotal&&!m.meaningfulMatched)return false;
  return m.coverage>=0.5&&(m.titleHits+m.hostHits+m.pathHits>0||m.coverage===1);
}
function orderWebPublishers(items,perPublisher=2){
  const counts=new Map(),first=[],overflow=[];
  for(const item of items){const key=webPublisher(item),count=counts.get(key)||0;(count<perPublisher?first:overflow).push(item);counts.set(key,count+1)}
  return first.concat(overflow);
}
function rankWebResults(items,query,seenKeys){
  const seen=new Map();
  const askedWiki=wikiRequested(query),excludedWiki=wikiExcluded(query);
  // Score each candidate once (not once per sort comparison); Workers' free CPU
  // budget should be spent on actual search work, not repeated text tokenization.
  for(const item of items){
    if(!isDirectWebResult(item)||!matchesSiteOperator(item,query)||!isNewWeb(item,seenKeys))continue;
    const match=webMatch(item,query),wiki=isWikipedia(item),mirror=isWikipediaMirror(item);
    if(!localWebMatch(item,query,match)||(excludedWiki&&(wiki||mirror)))continue;
    const key=webURLKey(item),prior=seen.get(key),score=webResultRank(item,query,match);
    if(!prior||score>prior.score)seen.set(key,{item,match,wiki,mirror,score});
  }
  const sorted=[...seen.values()].sort((a,b)=>b.score-a.score);
  const genuineWiki=sorted.filter(entry=>entry.wiki).map(entry=>entry.item);
  const mirrors=sorted.filter(entry=>entry.mirror).map(entry=>entry.item);
  const direct=sorted.filter(entry=>!entry.wiki&&!entry.mirror);
  if(askedWiki)return genuineWiki.concat(orderWebPublishers(direct.map(entry=>entry.item)),genuineWiki.length?[]:mirrors.slice(0,1)).slice(0,MAX_RESULTS);
  // If enough topical results exist, omit clearly unrelated provider matches.
  // Keep weakly lexical matches when the coverage is sparse; synonyms can be real.
  const topical=direct.filter(entry=>entry.match.coverage>=0.5);
  const candidates=topical.length>=3?direct.filter(entry=>!entry.match.terms.length||(!entry.match.meaningfulTotal||entry.match.meaningfulMatched>0)&&(entry.match.coverage>=0.34||entry.match.titleHits+entry.match.hostHits>0)):direct;
  const ordered=orderWebPublishers(candidates.map(entry=>entry.item)),wikiLimit=ordered.length>=5?2:ordered.length?1:2;
  const selectedWiki=genuineWiki.slice(0,wikiLimit),at=Math.min(6,ordered.length);
  return ordered.slice(0,at).concat(selectedWiki,ordered.slice(at)).slice(0,MAX_RESULTS);
}

function diversifyByDomain(items, perDomain = 3) {
  const counts = new Map();
  const primary = [];
  const overflow = [];
  for (const item of items) {
    let host = "";
    try { host = new URL(item.url).hostname.toLowerCase().replace(/^www\./, ""); } catch {}
    const count = counts.get(host) || 0;
    if (count < perDomain) {
      primary.push(item);
      counts.set(host, count + 1);
    } else {
      overflow.push(item);
    }
  }
  return primary.concat(overflow);
}

function cleanText(value = "") {
  return String(value)
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#(?:x([0-9a-f]{1,6})|([0-9]{1,7}));/gi,(m,hex,dec)=>{const n=parseInt(hex||dec,hex?16:10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)&&!(n<32&&n!==9&&n!==10&&n!==13)?String.fromCodePoint(n):m})
    .replace(/&(eacute|egrave|ecirc|euml|aacute|agrave|acirc|auml|iacute|iuml|icirc|oacute|ocirc|ouml|uacute|ugrave|ucirc|uuml|ccedil|ntilde|oelig|aelig);/gi,(m,name)=>{const keys={eacute:"é",egrave:"è",ecirc:"ê",euml:"ë",aacute:"á",agrave:"à",acirc:"â",auml:"ä",iacute:"í",iuml:"ï",icirc:"î",oacute:"ó",ocirc:"ô",ouml:"ö",uacute:"ú",ugrave:"ù",ucirc:"û",uuml:"ü",ccedil:"ç",ntilde:"ñ",oelig:"œ",aelig:"æ"};const c=keys[name.toLowerCase()];return name[0]===name[0].toUpperCase()?c.toUpperCase():c})
    .replace(/&#0*39;|&#x27;/gi, "'").replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&middot;/g, "·").replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–").replace(/&rsquo;/g, "’").replace(/&lsquo;/g, "‘")
    .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function normalizePublishedAt(value) {
  const raw = cleanText(value || "");
  if (!raw) return null;
  // Require an explicit year for absolute dates; Date.parse("3") and similar
  // ambiguous strings can otherwise be interpreted as historical calendar dates.
  const absolute = /\b(?:19|20)\d{2}\b/.test(raw) ? Date.parse(raw) : NaN;
  if (Number.isFinite(absolute)) return new Date(absolute).toISOString();
  const relative = raw.match(/^(\d+|a|an)\s*(minute|hour|day|week)s?\s+ago$/i);
  if (relative) {
    const amount = /^(?:a|an)$/i.test(relative[1]) ? 1 : Number(relative[1]);
    const units = { minute: 60000, hour: 3600000, day: 86400000, week: 604800000 };
    if (Number.isFinite(amount) && amount >= 0 && amount <= 100000) {
      return new Date(Date.now() - amount * units[relative[2].toLowerCase()]).toISOString();
    }
  }
  if (/^(just now|moments ago)$/i.test(raw)) return new Date().toISOString();
  if (/^yesterday$/i.test(raw)) return new Date(Date.now() - 86400000).toISOString();
  return null;
}

function safeStillThumbnail(value){
 try{
  const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||/\.(?:mp3|m4a|mp4|webm|wav|ogg|m3u8|mov|flac|aac)(?:$|\/)/i.test(u.pathname)||[...u.searchParams.values()].some(v=>/^(?:audio|video)\/|^(?:mp3|mp4|webm|m4a|m3u8|ogg)$/i.test(v)))return null;
  if(/\.(?:jpe?g|png|webp|avif|gif)$/i.test(u.pathname))return u.href;
  if(/^tse\d*\.mm\.bing\.net$/i.test(u.hostname)&&u.pathname==="/th"&&/^OIP\.[-\w]+/.test(u.searchParams.get("id")||""))return u.href;
  return null;
 }catch{return null}
}
function rankAndDedupeImages(items, query) {
  const rawTerms = (String(query || "").toLowerCase().match(/[a-z0-9]{2,}/g) || []);
  const stopWords = new Set(["a","an","and","are","as","at","be","by","for","from","how","in","is","it","of","on","or","the","to","what","when","where","with"]);
  const terms = [...new Set(rawTerms.filter(term => !stopWords.has(term)))];
  const phrase = String(query || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const score = item => {
    const title = cleanText(item?.title || "").toLowerCase();
    const description = cleanText(item?.description || item?.snippet || "").toLowerCase();
    const context = title + " " + description;
    const hits = terms.filter(term => context.includes(term)).length;
    const titleHits = terms.filter(term => title.includes(term)).length;
    const phraseMatch = phrase.length > 3 && (title.includes(phrase) || description.includes(phrase));
    const coverage = terms.length ? hits / terms.length : 0;
    let value = hits * 3 + titleHits * 2 + (phraseMatch ? 7 : 0) + Math.round(coverage * 4);
    if (terms.length >= 3 && coverage < 0.34) value -= 5;
    if (/\b(logo|icon|clipart|wallpaper|背景|placeholder|thumbnail)\b/i.test(title) && !/\b(logo|icon|wallpaper|clipart)\b/i.test(phrase)) value -= 3;
    return value;
  };
  const normalizedUrl = value => {
    try {
      const url = new URL(value);
      url.hash = "";
      ["utm_source","utm_medium","utm_campaign","ref","fbclid"].forEach(key => url.searchParams.delete(key));
      return url.href;
    } catch { return String(value || "").toLowerCase(); }
  };
  const candidates = [...(items || [])].filter(item => {
    if (!item?.thumbnail || !safeStillThumbnail(item.thumbnail) || !safeHttpUrl(item.pageUrl||item.url)) return false;
    const title = cleanText(item?.title || "").toLowerCase();
    const description = cleanText(item?.description || item?.snippet || "").toLowerCase();
    const context = title + " " + description;
    const hits = terms.filter(term => context.includes(term)).length;
    // Prefer fewer useful matches over padding image search with unrelated thumbnails.
    if (terms.length >= 3 && hits < 2) return false;
    if (terms.length === 2 && hits === 0) return false;
    return true;
  }).map(item => ({
    item, score: score(item),
    domain: (() => { try { return new URL(item.pageUrl || item.url || item.thumbnail).hostname.replace(/^www\./,"").toLowerCase(); } catch { return "unknown"; } })(),
    source: String(item.source || "Other")
  })).sort((a,b) => b.score-a.score);
  const seenThumbnails = new Set(), seenPages = new Set(), seenTitles = new Set();
  const unique = candidates.filter(entry => {
    const item=entry.item;
    const thumb=normalizedUrl(item.thumbnail);
    const page=normalizedUrl(item.pageUrl || item.url || "");
    const title=cleanText(item.title || "").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
    if (seenThumbnails.has(thumb) || (page && seenPages.has(page)) || (title.length>=18 && seenTitles.has(title))) return false;
    seenThumbnails.add(thumb);
    if(page) seenPages.add(page);
    if(title.length>=18) seenTitles.add(title);
    return true;
  });
  const selected=[],overflow=[],domainCounts=new Map(), sourceCounts=new Map();
  for (const entry of unique) {
    if (selected.length >= MAX_RESULTS) break;
    if ((domainCounts.get(entry.domain)||0) >= 7 || (sourceCounts.get(entry.source)||0) >= 20) {overflow.push(entry.item);continue;}
    selected.push(entry.item);
    domainCounts.set(entry.domain,(domainCounts.get(entry.domain)||0)+1);
    sourceCounts.set(entry.source,(sourceCounts.get(entry.source)||0)+1);
  }
  return selected.concat(overflow).slice(0,MAX_RESULTS);
}

function safeHttpUrl(value) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:")&&!url.username&&!url.password ? url.href : null;
  } catch {
    return null;
  }
}

function parseDuckDuckGo(html, source) {
  if(!html||/anomaly-modal|challenge-form|bots use DuckDuckGo too/i.test(html))return [];
  const results=[],seen=new Set();
  // Only top-level result-card class, not nested result__body/result__snippet.
  const blocks = html.match(/<div\b[^>]*class\s*=\s*["']result(?:\s[^"']*)?["'][^>]*>[\s\S]*?(?=<div\b[^>]*class\s*=\s*["']result(?:\s[^"']*)?["']|$)/gi)||[];
  for(const block of blocks){
    const links=[...block.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
    const match=links.find(x=>/\bclass=["'][^"']*\bresult__a\b[^"']*["']/i.test(x[1]));
    if(!match)continue;
    let href=match[1].match(/\bhref=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g,"&")||"";
    try{const u=new URL(href,"https://duckduckgo.com");href=u.searchParams.get("uddg")||u.href}catch{}
    const url=safeHttpUrl(href),title=cleanText(match[2]);if(!url||!title||seen.has(url))continue;
    const snippetMatch=block.match(/class=["'][^"']*\bresult__snippet\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div)/i);
    seen.add(url);results.push({title,url,displayUrl:new URL(url).hostname,snippet:cleanText(snippetMatch?.[1]||""),source});if(results.length>=MAX_RESULTS)break;
  }
  return results;
}

function shoppingRelevance(item, query) {
  const terms = (String(query || "").toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((term,index,all)=>all.indexOf(term)===index);
  const title = cleanText(item?.title || "").toLowerCase();
  const context = (title + " " + cleanText(item?.snippet || "")).toLowerCase();
  const hits = terms.filter(term => context.includes(term)).length;
  const compactQuery = String(query || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const compactTitle = title.replace(/[^a-z0-9]/g, "");
  let score = hits * 3 + (compactQuery.length >= 6 && compactTitle.includes(compactQuery) ? 8 : 0);
  if (!/\b(parts|replacement|repair|earpads|ear pads|hinge|cable|case|cover|accessory|accessories)\b/i.test(query) && /\b(parts|replacement|repair|earpads|ear pads|hinge|cable|case|cover|accessory|accessories)\b/i.test(title)) return -100;
  return score;
}

function shoppingTitleMatch(item, query) {
  const terms = [...new Set((String(query || "").toLowerCase().match(/[a-z0-9]{3,}/g) || []))];
  if (terms.length < 2) return true;
  const title = cleanText(item?.title || item?.product?.title || "").toLowerCase();
  const titleHits = terms.filter(term => title.includes(term)).length;
  return titleHits >= Math.max(2, Math.ceil(terms.length * 0.6));
}

async function fetchBHShopping(query, page=0) {
  const url = new URL("https://www.bhphotovideo.com/c/search");
  url.searchParams.set("q", query);
  if (page > 0) url.searchParams.set("page", String(page + 1));
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)", "Accept": "text/html" },
    signal: AbortSignal.timeout(16000)
  });
  if (!response.ok) throw new Error("B&H product search returned " + response.status);
  const html = await response.text();
  const starts = [...html.matchAll(/<div\b[^>]*data-selenium=["']miniProductPage["'][^>]*>/gi)];
  if (!starts.length) throw new Error("B&H returned no product-card markup (" + html.length + " bytes; " + cleanText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").slice(0,100) + ").");
  const results = [];
  for (let index = 0; index < starts.length; index++) {
    const block = html.slice(starts[index].index, starts[index + 1]?.index || html.length);
    const title = block.match(/data-selenium=["']miniProductPageProductName["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] || "";
    const href = block.match(/<a\b[^>]*data-selenium=["']miniProductPageProductNameLink["'][^>]*href=["']([^"']+)["']/i)?.[1] ||
      block.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*data-selenium=["']miniProductPageProductNameLink["']/i)?.[1];
    const image = block.match(/<img\b[^>]*data-selenium=["']miniProductPageImg["'][^>]*src=["']([^"']+)["']/i)?.[1];
    const whole = block.match(/data-selenium=["']uppedDecimalPriceFirst["'][^>]*>([^<]+)/i)?.[1] || "";
    const cents = block.match(/data-selenium=["']uppedDecimalPriceSecond["'][^>]*>([^<]+)/i)?.[1] || "";
    const stock = block.match(/data-selenium=["']stockStatus["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] || "";
    const productUrl = safeHttpUrl(href ? new URL(href, url).href : "");
    if (!productUrl || !title) continue;
    const cleanTitle = cleanText(title);
    const productImage = image ? safeHttpUrl(new URL(image, url).href) : null;
    results.push({
      title: cleanTitle, url: productUrl, displayUrl: "B&H Photo",
      snippet: cleanText(stock) || "B&H Photo product listing",
      source: "B&H Photo", product: {
        title: cleanTitle, image: productImage,
        price: whole ? cleanText(whole) + "." + cleanText(cents).padEnd(2,"0").slice(0,2) : "",
        currency: whole ? "USD" : "", availability: cleanText(stock) || "Check merchant",
        merchant: "B&H Photo Video"
      }
    });
  }
  if (!results.length && starts.length) {
    const sample = html.slice(starts[0].index, starts[1]?.index || html.length);
    const rawHref = sample.match(/<a\b[^>]*data-selenium=["']miniProductPageProductNameLink["'][^>]*href=["']([^"']+)["']/i)?.[1] || sample.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*data-selenium=["']miniProductPageProductNameLink["']/i)?.[1] || "missing";
    const rawName = sample.match(/data-selenium=["']miniProductPageProductName["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] || "missing";
    throw new Error("B&H product parser got no results; href=" + rawHref.slice(0,120) + "; title=" + cleanText(rawName).slice(0,80) + "; html=" + html.length + ".");
  }
  return results;
}

async function fetchYahooSearch(query,kind,page=0) {
  if (kind === "news") {
    const url = new URL("https://news.search.yahoo.com/search");
    url.searchParams.set("p", query);
    url.searchParams.set("b", String(page * 10 + 1));
    url.searchParams.set("pz", "10");
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9"
      },
      signal: AbortSignal.timeout(7500)
    });
    if (!response.ok) throw new Error("Yahoo News returned " + response.status);
    const html = await response.text();
    const blocks = [...html.matchAll(/<div\b[^>]*class=["'][^"']*\bNewsArticle\b[^"']*["'][^>]*>([\s\S]*?)(?=<div\b[^>]*class=["'][^"']*\bNewsArticle\b|<\/ol>)/gi)];
    const results = [];
    for (const match of blocks) {
      const block = match[1];
      const titleMatch = block.match(/<h4\b[^>]*class=["'][^"']*\bs-title\b[^"']*["'][^>]*>\s*<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
      const rawHref = titleMatch?.[1] || "";
      let publisherHref = rawHref;
      const yahooRedirect = rawHref.match(/\/RU=([^/]+)/i);
      if (yahooRedirect) {
        try { publisherHref = decodeURIComponent(yahooRedirect[1]); } catch {}
      }
      const url = safeHttpUrl(publisherHref) || safeHttpUrl(rawHref);
      const title = cleanText(titleMatch?.[2] || "");
      if (!url || !title) continue;
      const snippet = block.match(/<p\b[^>]*class=["'][^"']*\bs-desc\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i)?.[1] || "";
      const age = block.match(/<span\b[^>]*class=["'][^"']*\bs-time\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] || "";
      const publisher = block.match(/<span\b[^>]*class=["'][^"']*\bs-source\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] || "";
      results.push({
        title, url, displayUrl: new URL(url).hostname,
        snippet: cleanText(snippet), source: "Yahoo News",
        publisher: cleanText(publisher), publishedAt: normalizePublishedAt(age)
      });
      if (results.length >= MAX_RESULTS) break;
    }
    if (!results.length) {
      const pageTitle = cleanText(html.split("<title")[1]?.split("</title>")[0]?.replace(/^.*?>/, "") || "unknown page").slice(0, 90);
      throw new Error("Yahoo News returned no parseable article cards (" + html.length + " bytes; " + pageTitle + ").");
    }
    return results;
  }
  return [];
}
async function fetchYouTubeVideos(query){
  const url=new URL("https://www.youtube.com/results");url.searchParams.set("search_query",query);
  const response=await fetch(url,{headers:{"User-Agent":"Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)","Accept":"text/html"},signal:AbortSignal.timeout(8500)});
  if(!response.ok)throw new Error("YouTube search returned "+response.status);
  const html=await boundedSearchText(response,3145728),results=[],seen=new Set();
  const pattern=/"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"[\s\S]*?"title":\{"runs":\[\{"text":"((?:\\.|[^"\\])*)"/g;
  for(const match of html.matchAll(pattern)){const id=match[1];if(seen.has(id))continue;seen.add(id);let title=match[2];try{title=JSON.parse('"'+title+'"')}catch{}results.push({title:cleanText(title)||"YouTube video",url:"https://www.youtube.com/watch?v="+id,thumbnail:"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg",videoId:id,displayUrl:"YouTube",source:"YouTube"});if(results.length>=MAX_RESULTS)break}
  return results;
}

async function fetchGoogleNews(query,page=0){
  // Google News RSS has no supported offset/page parameter and caps the feed.
  // Slice that one feed locally so later pages return its remaining unique items.
  const count=20,offset=Math.max(0,Math.min(MAX_WEB_PAGE,Number(page)||0))*count;
  const url=new URL("https://news.google.com/rss/search");url.searchParams.set("q",query);url.searchParams.set("hl","en-US");url.searchParams.set("gl","US");url.searchParams.set("ceid","US:en");
  const response=await fetch(url,{headers:{"User-Agent":"Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)","Accept":"application/rss+xml, application/xml, text/xml"},signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error("Google News returned "+response.status);
  const xml=await boundedSearchText(response,2097152),blocks=xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi)||[];
  const results=blocks.slice(offset,offset+count).map(block=>{
    const url=safeHttpUrl(xmlValue(block,"link"));
    if(!url)return null;
    const sourceMatch=block.match(/<source\b([^>]*)>([\s\S]*?)<\/source>/i);
    const sourceUrl=safeHttpUrl(sourceMatch?.[1]?.match(/\burl=["']([^"']+)["']/i)?.[1]||"");
    const publisher=cleanText(sourceMatch?.[2]||"");
    return {
      title:xmlValue(block,"title")||new URL(url).hostname,
      url,
      displayUrl:sourceUrl?new URL(sourceUrl).hostname:(publisher||"Google News"),
      snippet:xmlValue(block,"description"),
      source:"Google News",
      publisher,
      publishedAt:xmlValue(block,"pubDate")||null
    };
  }).filter(Boolean);
  results.moreAvailable=offset+count<blocks.length;return results;
}
async function fetchWikipediaSearch(query,limit=12,timeoutMs=3500){
  const topic=String(query||"").replace(/(?:^|\s)(?:site:)?(?:[a-z]+\.)?wikipedia(?:\.org)?\b/gi," ").trim()||String(query||"");
  const count=Math.min(12,Math.max(1,limit)),url=new URL("https://en.wikipedia.org/w/api.php");
  url.search=new URLSearchParams({action:"query",generator:"search",gsrsearch:topic,gsrlimit:String(count),prop:"info|extracts",inprop:"url",exintro:"1",explaintext:"1",exchars:"400",exlimit:String(count),format:"json",origin:"*"}).toString();
  const response=await fetch(url,{headers:{"User-Agent":"DiamondSite/1.0 (+https://diamondsite.pages.dev; public reference search)","Accept":"application/json"},signal:AbortSignal.timeout(timeoutMs)});
  if(!response.ok)throw new Error("Wikipedia search returned "+response.status);
  const data=JSON.parse(await boundedSearchText(response,524288));
  return Object.values(data.query?.pages||{}).sort((a,b)=>(a.index||0)-(b.index||0)).map(page=>({title:cleanText(page.title),url:safeHttpUrl(page.fullurl)||"https://en.wikipedia.org/wiki/"+encodeURIComponent(String(page.title||"").replace(/ /g,"_")),displayUrl:"Wikipedia",snippet:cleanText(page.extract||"").slice(0,400),source:"Wikipedia"})).filter(item=>item.title&&item.url&&isWikipedia(item));
}

function parseDuckDuckGoLite(html, source) {
  if (!html || /anomaly-modal|challenge-form|bots use DuckDuckGo too/i.test(html)) return [];
  const links = [...html.matchAll(/<a\b([^>]*?)href=["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi)];
  const results = [];
  const seen = new Set();
  for (const match of links) {
    const attrs = match[1] + " " + match[3];
    if (!/class=["'][^"']*\bresult-link\b/i.test(attrs)) continue;
    let href = match[2].replace(/&amp;/g, "&");
    try {
      const parsed = new URL(href, "https://lite.duckduckgo.com");
      const redirect = parsed.searchParams.get("uddg");
      if (redirect) href = redirect;
    } catch {}
    const url = safeHttpUrl(href);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const title = cleanText(match[4]);
    if (!title) continue;
    const after = html.slice(match.index + match[0].length, match.index + match[0].length + 1100);
    const snippetMatch = after.match(/<td\b[^>]*class=["'][^"']*\bresult-snippet\b[^"']*["'][^>]*>([\s\S]*?)<\/td>/i);
    results.push({
      title, url, displayUrl: new URL(url).hostname,
      snippet: cleanText(snippetMatch?.[1] || ""), source
    });
    if (results.length >= MAX_RESULTS) break;
  }
  return results;
}

async function fetchDuckDuckGo(query, kind, page=0, signal=null) {
  providerCheck("duckduckgo");
  const source = kind === "news" ? "DuckDuckGo News" : "DuckDuckGo";
  const url = new URL("https://html.duckduckgo.com/html/");
  url.searchParams.set("q", query);
  if (page > 0) url.searchParams.set("s", String(page * 30));
  if (kind === "news") {
    url.searchParams.set("iar", "news");
    url.searchParams.set("ia", "news");
  }
  let htmlResults = [];
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)", "Accept": "text/html" },
      signal: searchSignal(6500,signal)
    });
    providerRestriction("duckduckgo",response);
    if (response.ok){const html=await boundedSearchText(response);if(duckChallenge(html)){providerCooldown.set("duckduckgo",Date.now()+300000);const e=Error("DuckDuckGo challenge; search unavailable");e.providerRestricted=true;throw e}htmlResults=parseDuckDuckGo(html,source)}
  } catch(error){if(error?.providerRestricted)throw error;}
  if (htmlResults.length || kind === "news" || signal?.aborted) return htmlResults;
  const liteUrl = new URL("https://lite.duckduckgo.com/lite/");
  liteUrl.searchParams.set("q", query);
  if (page > 0) liteUrl.searchParams.set("s", String(page * 30));
  const liteResponse = await fetch(liteUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9"
    },
    signal: searchSignal(6500,signal)
  });
  providerRestriction("duckduckgo",liteResponse);
  if (!liteResponse.ok) throw new Error("DuckDuckGo HTML and Lite search returned " + liteResponse.status);
  const html=await boundedSearchText(liteResponse);if(duckChallenge(html)){providerCooldown.set("duckduckgo",Date.now()+300000);throw Error("DuckDuckGo challenge; search unavailable")}
  return parseDuckDuckGoLite(html, source);
}


function xmlValue(block, tag) {
  const match = block.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + ">", "i"));
  if (!match) return "";
  return cleanText(match[1].replace(/^<!\\[CDATA\\[|\\]\\]>$/g, ""));
}

async function fetchBing(query, kind, page=0, signal=null) {
  providerCheck("bing");
  const endpoint = kind === "news" ? "https://www.bing.com/news/search"
    : kind === "videos" ? "https://www.bing.com/videos/search"
    : "https://www.bing.com/search";
  const url = new URL(endpoint);
  url.searchParams.set("format", "rss");
  url.searchParams.set("q", query);
  if (page > 0) url.searchParams.set("first", String(page * 10 + 1));
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; DiamondSite/0.1; +https://diamondsite.pages.dev)", "Accept": "application/rss+xml, application/xml, text/xml" },
    signal: searchSignal(7000,signal)
  });
  providerRestriction("bing",response);
  if (!response.ok) throw new Error("Bing search returned " + response.status);
  const xml = await boundedSearchText(response);
  const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  const parsed = items.slice(0, MAX_RESULTS).map(item => {
    let rawUrl = xmlValue(item, "link");
    if (kind === "news" && rawUrl) {
      try {
        const clickUrl = new URL(rawUrl);
        const publisherUrl = clickUrl.searchParams.get("url") || clickUrl.searchParams.get("u");
        if (publisherUrl) rawUrl = publisherUrl;
      } catch {}
    }
    const url = safeHttpUrl(rawUrl);
    if (!url) return null;
    return {
      title: xmlValue(item, "title") || new URL(url).hostname,
      url,
      displayUrl: new URL(url).hostname,
      snippet: xmlValue(item, "description"),
      source: kind === "news" ? "Bing News" : kind === "videos" ? "Bing Video Search" : "Bing",
      publishedAt: kind === "news" ? normalizePublishedAt(xmlValue(item, "pubDate")) : null
    };
  }).filter(Boolean);
  // Bing's dedicated video RSS endpoint is inconsistent. Fall back to public
  // web RSS results for video-specific queries rather than returning a blank tab.
  if (kind === "videos" && !parsed.length && page===0) {
    const fallback = await fetchBing(query + " video", "web",page,signal);
    const links=fallback.map(item => ({ ...item, source: "Bing Video Discovery" }));links.moreAvailable=false;return links;
  }
  return parsed;
}


async function fetchMojeekSearch(query, page=0, signal=null) {
  providerCheck("mojeek");
  const url = new URL("https://www.mojeek.com/search");
  url.searchParams.set("q", query);
  url.searchParams.set("s", String(page * 10));
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml"
    },
    signal: searchSignal(7000,signal)
  });
  providerRestriction("mojeek",response);
  if (!response.ok) throw new Error("Mojeek Search returned " + response.status);
  const html = await boundedSearchText(response);
  const blocks=[...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].filter(m=>/\bclass=["'][^"']*\bob\b[^"']*["']/i.test(m[1]));
  const results=[],seen=new Set();
  for(let i=0;i<blocks.length;i++){
    const match=blocks[i],href=match[1].match(/\bhref=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g,"&")||"";
    const url=safeHttpUrl(href),title=cleanText(match[2]);
    if(!url||!title||seen.has(url)||/(?:^|\.)mojeek\.com$/.test(new URL(url).hostname))continue;
    const block=html.slice(match.index+match[0].length,blocks[i+1]?.index||html.length);
    const snippetMatch=block.match(/<p\b[^>]*class=["'][^"']*\bs\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    seen.add(url);results.push({title,url,displayUrl:new URL(url).hostname,snippet:cleanText(snippetMatch?.[1]||""),source:"Mojeek"});
    if(results.length>=MAX_RESULTS)break;
  }
  return results;
}

async function fetchBraveSearch(query, kind, apiKey, page=0, signal=null) {
  if (!apiKey || page>9) return [];
  const endpoint = kind === "news" ? "https://api.search.brave.com/res/v1/news/search" : "https://api.search.brave.com/res/v1/web/search";
  const url = new URL(endpoint);
  url.searchParams.set("q", query);
  url.searchParams.set("count", String(Math.min(20, MAX_RESULTS)));
  if (page > 0) url.searchParams.set("offset", String(page));
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "X-Subscription-Token": apiKey },
    signal: searchSignal(7000,signal)
  });
  if (!response.ok) throw new Error("Brave Search returned " + response.status);
  const data = JSON.parse(await boundedSearchText(response,786432));
  const items = kind === "news" ? (data.results || []) : (data.web?.results || []);
  const results = items.slice(0, MAX_RESULTS).map(item => {
    const resultUrl = safeHttpUrl(item.url);
    if (!resultUrl) return null;
    return {
      title: cleanText(item.title) || new URL(resultUrl).hostname,
      url: resultUrl,
      displayUrl: new URL(resultUrl).hostname,
      snippet: cleanText(item.description || item.extra_snippets?.join(" ") || ""),
      source: kind === "news" ? "Brave News" : "Brave Search",
      publishedAt: normalizePublishedAt(item.page_age||item.age)
    };
  }).filter(Boolean);
  results.moreAvailable=typeof data.query?.more_results_available==='boolean'?data.query.more_results_available:null;
  return results;
}

async function fetchBraveVideos(query,apiKey,page=0) {
  if(!apiKey||page>9)return [];
  const url=new URL("https://api.search.brave.com/res/v1/videos/search");
  url.searchParams.set("q",query);
  url.searchParams.set("count",String(Math.min(50,MAX_RESULTS)));
  if(page>0)url.searchParams.set("offset",String(page));
  url.searchParams.set("country","US");
  url.searchParams.set("search_lang","en");
  url.searchParams.set("safesearch","strict");
  const response=await fetch(url,{headers:{"Accept":"application/json","X-Subscription-Token":apiKey},signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error("Brave Video Search returned "+response.status);
  const data=JSON.parse(await boundedSearchText(response,1048576));
  const results=(data.results||[]).slice(0,MAX_RESULTS).map(item=>{
    const resultUrl=safeHttpUrl(item.url);
    if(!resultUrl)return null;
    return {title:cleanText(item.title)||"Video result",url:resultUrl,displayUrl:new URL(resultUrl).hostname,snippet:cleanText(item.description||""),thumbnail:safeStillThumbnail(item.thumbnail?.src||item.thumbnail?.original),source:"Brave Videos",duration:item.video?.duration||null,creator:item.video?.creator||item.video?.author?.name||null};
  }).filter(Boolean);
  results.moreAvailable=data.query?.more_results_available===true;return results;
}

async function fetchBraveImages(query, apiKey) {
  if (!apiKey) return [];
  const url = new URL("https://api.search.brave.com/res/v1/images/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", String(MAX_RESULTS));
  url.searchParams.set("country", "US");
  url.searchParams.set("search_lang", "en");
  url.searchParams.set("safesearch", "strict");
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "X-Subscription-Token": apiKey },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Brave Image Search returned " + response.status);
  const data = JSON.parse(await boundedSearchText(response,2097152));
  return (data.results || []).slice(0, MAX_RESULTS).map(item => ({
    title: cleanText(item.title || item.source || "Image"),
    thumbnail: safeStillThumbnail(item.thumbnail?.src)||safeStillThumbnail(item.properties?.url),
    pageUrl: safeHttpUrl(item.url),
    source: "Brave Images"
  })).filter(item => item.thumbnail && item.pageUrl);
}



function isNasaRelatedQuery(query) {
  return /\b(nasa|space|astronom(y|ical)|planet(s|ary)?|mars|jupiter|saturn|moon|lunar|apollo|artemis|hubble|james webb|jwst|galaxy|galaxies|nebula|asteroid(s)?|comet(s)?|solar system|sunspot(s)?|eclipse|rocket(s)?|spacecraft|iss|international space station|earth observation|aurora|cosmos)\b/i.test(query);
}

async function fetchNasaImages(query, page=0) {
  const url = new URL("https://images-api.nasa.gov/search");
  url.searchParams.set("q", query);
  url.searchParams.set("media_type", "image");
  url.searchParams.set("page_size", String(IMAGE_PAGE_SIZE));
  if (page > 0) url.searchParams.set("page", String(page + 1));
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "User-Agent": "DiamondSite/0.1 (public NASA image search)" },
    signal: AbortSignal.timeout(6500)
  });
  if (!response.ok) throw new Error("NASA Images returned " + response.status);
  const data = JSON.parse(await boundedSearchText(response,2097152));
  const results = (data.collection?.items || []).slice(0, IMAGE_PAGE_SIZE).map(item => {
    const metadata = item.data?.[0] || {};
    const image = (item.links || []).find(link => link.render === "image" && link.href)?.href;
    const nasaId = metadata.nasa_id;
    const thumbnail = safeStillThumbnail(image);
    if (!thumbnail || !nasaId) return null;
    return {
      title: cleanText(metadata.title || "NASA image"),
      thumbnail,
      pageUrl: "https://images.nasa.gov/details/" + encodeURIComponent(nasaId),
      source: "NASA Images",
      description: cleanText(metadata.description || ""),
      date: metadata.date_created || null
    };
  }).filter(Boolean);
  const total=Number(data.collection?.metadata?.total_hits);
  results.moreAvailable=Number.isFinite(total)?total>(page+1)*IMAGE_PAGE_SIZE:Boolean(data.collection?.links?.some(x=>x.rel==="next"));
  return results;
}


async function fetchCommons(query,page=0) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrnamespace: "6",
    gsrlimit: String(IMAGE_PAGE_SIZE), gsroffset:String(page*IMAGE_PAGE_SIZE), prop: "imageinfo", iiprop: "url|mime",
    iiurlwidth: "640", format: "json", origin: "*"
  }).toString();
  const response = await fetch(url, { headers: { "User-Agent": "DiamondSite/0.1 (public image search)" }, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error("Wikimedia Commons returned " + response.status);
  const data = JSON.parse(await boundedSearchText(response,2097152));
  const results=Object.values(data.query?.pages || {}).sort((a,b)=>(a.index||0)-(b.index||0)).map(page => {
    const info = page.imageinfo?.[0] || {};
    if (!info.mime || !info.mime.startsWith("image/")) return null;
    return { title: cleanText(page.title.replace(/^File:/, "")), thumbnail: safeStillThumbnail(info.thumburl || info.url), pageUrl: safeHttpUrl(info.descriptionurl) || "https://commons.wikimedia.org/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")), source: "Wikimedia Commons" };
  }).filter(item => item?.thumbnail && item.pageUrl);
  results.moreAvailable=Number.isFinite(Number(data.continue?.gsroffset));return results;
}

async function fetchInternetArchiveImages(query, page=0) {
  const searchUrl = new URL("https://archive.org/advancedsearch.php");
  const terms=(String(query||"").match(/[\p{L}\p{N}]+/gu)||[]).slice(0,10);if(!terms.length)return [];
  searchUrl.searchParams.set("q", terms.map(t=>'"'+t+'"').join(" AND ")+" AND mediatype:image");
  searchUrl.searchParams.append("fl[]", "identifier");
  searchUrl.searchParams.append("fl[]", "title");
  searchUrl.searchParams.append("fl[]", "description");
  searchUrl.searchParams.set("rows", "8");
  searchUrl.searchParams.set("page", String(page + 1));
  searchUrl.searchParams.set("output", "json");
  const response = await fetch(searchUrl, {
    headers: { "Accept": "application/json", "User-Agent": "DiamondSite/1.0 (+https://diamondsite.pages.dev)" },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Internet Archive image search returned " + response.status);
  const data = JSON.parse(await boundedSearchText(response,2097152));
  const docs = data.response?.docs || [];
  const details = await Promise.allSettled(docs.slice(0, 8).map(async doc => {
    if (typeof doc.identifier!=="string"||!/^[A-Za-z0-9_.-]{1,160}$/.test(doc.identifier)) return null;
    const metadataResponse = await fetch("https://archive.org/metadata/" + encodeURIComponent(doc.identifier), {
      headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(6000)
    });
    if (!metadataResponse.ok) return null;
    const metadata = JSON.parse(await boundedSearchText(metadataResponse,524288));
    const files = metadata.files || [];
    const images=files.filter(item=>/\.(jpe?g|png|webp|gif)$/i.test(item.name||"")&&Number(item.size||0)<=4000000);
    const file=images.find(item=>/thumb|_small|_med\./i.test(item.name))||images[0];
    if (!file) return null;
    const thumbnail = safeStillThumbnail("https://archive.org/download/" + encodeURIComponent(doc.identifier) + "/" + String(file.name).split("/").map(encodeURIComponent).join("/"));
    if (!thumbnail) return null;
    return {
      title: cleanText(doc.title || doc.identifier),
      thumbnail,
      pageUrl: "https://archive.org/details/" + encodeURIComponent(doc.identifier),
      source: "Internet Archive",
      snippet: cleanText(doc.description || "").slice(0, 350)
    };
  }));
  const results=details.filter(item => item.status === "fulfilled" && item.value).map(item => item.value);
  const count=Number(data.response?.numFound);results.moreAvailable=Number.isFinite(count)&&count>(page+1)*8;return results;
}

async function fetchBingImages(query, page=0, filters={}) {
  const url = new URL("https://www.bing.com/images/search");
  url.searchParams.set("q", query);
  url.searchParams.set("form", "HDRSC3");
  url.searchParams.set("adlt", filters.safeSearch || "moderate");
  const filterParts = [];
  if (filters.size && filters.size !== "any") filterParts.push("imagesize-" + filters.size);
  if (filters.orientation && filters.orientation !== "any") filterParts.push("aspect-" + filters.orientation);
  if (filters.type && filters.type !== "any") filterParts.push("photo-" + filters.type);
  const colorCodes = { red:"RED", orange:"ORG", yellow:"YLW", green:"GRN", teal:"TEAL", blue:"BLU", purple:"PUR", pink:"PNK", brown:"BRN", black:"BLK", gray:"GRY", white:"WHT" };
  if (colorCodes[filters.color]) filterParts.push("color2-FGcls_" + colorCodes[filters.color]);
  if (filterParts.length) url.searchParams.set("qft", "+" + filterParts.map(value => "filterui:" + value).join("+"));
  if (page > 0) url.searchParams.set("first", String(page * 35 + 1));
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; DiamondSite/0.1; +https://diamondsite.pages.dev)", "Accept": "text/html" },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Bing Images returned " + response.status);
  const html = await boundedSearchText(response,2097152);
  const matches = [...html.matchAll(/\bm="([^"]+)"/g)];
  const results = [];
  const seen = new Set();
  for (const match of matches) {
    let data;
    try {
      const decoded = match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'");
      data = JSON.parse(decoded);
    } catch { continue; }
    const thumbnail = safeStillThumbnail(data.turl)||safeStillThumbnail(data.murl);
    const pageUrl=safeHttpUrl(data.purl);
    if (!thumbnail || !pageUrl || seen.has(thumbnail)) continue;
    seen.add(thumbnail);
    results.push({
      title: cleanText(data.t || "Image result"),
      thumbnail,
      pageUrl,
      source: "Bing Images",
      width: Number(data.w) || null,
      height: Number(data.h) || null
    });
    if (results.length >= MAX_RESULTS) break;
  }
  return results;
}

async function fetchLocalIndex(env, query, page=0) {
  if (!env?.DB||!Number.isInteger(page)||page<0||page>MAX_WEB_PAGE) return [];
  const stopWords = new Set(["a","an","and","are","as","at","be","but","by","for","from","how","i","in","is","it","of","on","or","the","to","was","what","when","where","who","why","with"]);
  const topic=webTopicText(query);
  const allTerms = [...new Set(topic.toLowerCase().match(/[\p{L}\p{N}_-]+/gu) || [])];
  const terms = (allTerms.filter(term => !stopWords.has(term.toLowerCase())).length
    ? allTerms.filter(term => !stopWords.has(term.toLowerCase()))
    : allTerms).slice(0, 10);
  if (!terms.length) return [];
  const matchQuery = terms.map(term => '"' + term.replace(/"/g, '""') + '"').join(" AND ");
  const phrase = "%" + topic.toLowerCase().replace(/[%_]/g, "") + "%";
  // Select a small stable rowid window from the FTS posting list before any
  // join/sort. Never scan or COUNT the whole corpus for an advertised total.
  // Rank only this bounded window; page offsets are at most MAX_WEB_PAGE*24.
  // The one extra row is a real continuation sentinel, not a displayed result.
  const localLimit=LOCAL_WEB_LIMIT;
  try {
    const found = await env.DB.prepare(
      "WITH candidates AS MATERIALIZED (" +
      "SELECT rowid AS id, bm25(search_pages_fts, 8.0, 4.0, 1.0) AS fts_score, " +
      "snippet(search_pages_fts, 2, '', '', ' … ', 26) AS excerpt " +
      "FROM search_pages_fts WHERE search_pages_fts MATCH ? ORDER BY rowid LIMIT ?) " +
      "SELECT p.title, p.url, p.hostname, p.fetched_at, c.excerpt " +
      "FROM candidates c JOIN search_pages p ON p.id = c.id " +
      "ORDER BY CASE WHEN lower(p.title) LIKE ? THEN 0 ELSE 1 END, " +
      "c.fts_score, p.fetched_at DESC, p.id ASC LIMIT ? OFFSET ?"
    ).bind(matchQuery, LOCAL_WEB_CANDIDATE_CAP, phrase, localLimit+1, page * localLimit).all();
    const rows=Array.isArray(found.results)?found.results:[];
    const results=rows.slice(0,localLimit).map(item => ({
      title: cleanText(item.title) || item.hostname,
      url: safeHttpUrl(item.url),
      displayUrl: item.hostname,
      snippet: cleanText(item.excerpt || ""),
      source: "DiamondSite Index"
    })).filter(item => item.url);
    results.moreAvailable=page<MAX_WEB_PAGE&&rows.length>localLimit;
    return results;
  } catch(error) {
    if(isD1QuotaError(error))webIndexBlockedUntil=nextUtcReset();
    // Preserve explicit degraded state for the Web adapter without logging the query.
    const unavailable=[];unavailable.indexError=isD1QuotaError(error)?'quota-paused':'unavailable';return unavailable;
  }
}

function makeMatchQuery(query) {
  const stopWords = new Set(["a","an","and","are","as","at","be","but","by","for","from","how","i","in","is","it","of","on","or","the","to","was","what","when","where","who","why","with"]);
  const allTerms = [...new Set(query.match(/[\p{L}\p{N}_-]+/gu) || [])];
  const terms = (allTerms.filter(term => !stopWords.has(term.toLowerCase())).length
    ? allTerms.filter(term => !stopWords.has(term.toLowerCase()))
    : allTerms).slice(0, 10);
  return terms.map(term => '"' + term.replace(/"/g, '""') + '"').join(" OR ");
}
async function fetchLocalNews(env,query,page=0) {
  if (!env?.DB) return [];
  const matchQuery=makeMatchQuery(query);
  if (!matchQuery) return [];
  try {
    const found=await env.DB.prepare(
      "SELECT n.title,n.page_url,n.hostname,n.published_at," +
      "snippet(search_pages_fts,2,'','',' … ',22) AS excerpt " +
      "FROM search_pages_fts JOIN search_pages p ON p.id=search_pages_fts.rowid " +
      "JOIN search_news n ON n.page_url=p.canonical_url " +
      "WHERE search_pages_fts MATCH ? " +
      "ORDER BY bm25(search_pages_fts,8.0,4.0,1.0),COALESCE(n.published_at,n.fetched_at) DESC LIMIT ? OFFSET ?"
    ).bind(matchQuery,LOCAL_WEB_LIMIT,page*LOCAL_WEB_LIMIT).all();
    return (found.results||[]).map(item=>({
      title:cleanText(item.title)||item.hostname,
      url:safeHttpUrl(item.page_url),
      displayUrl:item.hostname,
      snippet:cleanText(item.excerpt||""),
      source:"DiamondSite News Index",
      publishedAt:item.published_at||null
    })).filter(item=>item.url);
  } catch(error) { return localIndexFailure(error); }
}
async function fetchLocalFeedNews(env,query,page=0) {
  if (!env?.DB) return [];
  const matchQuery=makeMatchQuery(query);
  if (!matchQuery) return [];
  try {
    const found=await env.DB.prepare("SELECT r.title,r.page_url,r.hostname,r.published_at,r.description FROM rss_items_fts JOIN rss_items r ON r.id=rss_items_fts.rowid WHERE rss_items_fts MATCH ? ORDER BY bm25(rss_items_fts,8.0,3.0),COALESCE(r.published_at,r.discovered_at) DESC LIMIT ? OFFSET ?").bind(matchQuery,LOCAL_WEB_LIMIT,page*LOCAL_WEB_LIMIT).all();
    return (found.results||[]).map(item=>({title:cleanText(item.title)||item.hostname,url:safeHttpUrl(item.page_url),displayUrl:item.hostname,snippet:cleanText(item.description||""),source:"DiamondSite News Feeds",publishedAt:item.published_at||null})).filter(item=>item.url);
  } catch(error) { return localIndexFailure(error); }
}
async function fetchLocalImages(env,query) {
  if (!env?.DB) return [];
  const stopWords = new Set(["a","an","and","are","as","at","be","but","by","for","from","how","i","in","is","it","of","on","or","the","to","was","what","when","where","who","why","with"]);
  const allTerms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}_-]+/gu) || [])];
  const terms = (allTerms.filter(term => !stopWords.has(term)).length
    ? allTerms.filter(term => !stopWords.has(term))
    : allTerms).slice(0, 8);
  if (!terms.length) return [];
  const matchQuery = terms.map(term => '"' + term.replace(/"/g, '""') + '"').join(" OR ");
  const phrase = "%" + query.toLowerCase().replace(/[%_]/g, "") + "%";
  const relevanceFilters = terms.map(() =>
    "lower(COALESCE(a.title,'') || ' ' || COALESCE(p.title,'')) LIKE ?"
  ).join(" AND ");
  try {
    const found=await env.DB.prepare(
      "SELECT a.title,p.title AS page_title,a.image_url,a.page_url " +
      "FROM search_pages_fts JOIN search_pages p ON p.id=search_pages_fts.rowid " +
      "JOIN search_assets a ON a.page_url=p.canonical_url " +
      "WHERE search_pages_fts MATCH ? AND " + relevanceFilters + " " +
      "ORDER BY CASE WHEN lower(a.title) LIKE ? THEN 0 WHEN lower(p.title) LIKE ? THEN 1 ELSE 2 END, " +
      "bm25(search_pages_fts,8.0,4.0,1.0),a.fetched_at DESC LIMIT ?"
    ).bind(matchQuery,...terms.map(term => "%" + term + "%"),phrase,phrase,LOCAL_WEB_LIMIT).all();
    return (found.results||[]).filter(item=>{
      const titleText = (String(item.title||"") + " " + String(item.page_title||"")).toLowerCase();
      const pageUrl = safeHttpUrl(item.page_url);
      if (!pageUrl) return false;
      try { if (new URL(pageUrl).pathname === "/") return false; } catch { return false; }
      return terms.every(term=>titleText.includes(term));
    }).map(item=>({
      title:cleanText(item.title||item.page_title||"Image"),
      thumbnail:safeHttpUrl(item.image_url),
      pageUrl:safeHttpUrl(item.page_url),
      source:"DiamondSite Image Index"
    })).filter(item=>item.thumbnail&&item.pageUrl);
  } catch(error) { return localIndexFailure(error); }
}


function parseMcpPayload(responseText) {
  const trimmed = String(responseText || "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:") || trimmed.includes("\ndata:")) {
    const dataLines = trimmed.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trim()).filter(Boolean);
    for (const line of dataLines.reverse()) {
      try { return JSON.parse(line); } catch {}
    }
  }
  try { return JSON.parse(trimmed); } catch { return null; }
}

async function shopifyCatalogShopping(query) {
  const endpoint = "https://catalog.shopify.com/api/ucp/mcp";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
      "User-Agent": "DiamondSite/1.0"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "tools/call",
      id: 1,
      params: {
        name: "search_catalog",
        arguments: {
          meta: {
            "ucp-agent": {
              profile: "https://shopify.dev/ucp/agent-profiles/2026-04-08/valid-with-capabilities.json"
            }
          },
          catalog: {
            query: String(query).slice(0, 160),
            pagination: { limit: 10 },
            filters: { available: true },
            view: "compact"
          }
        }
      }
    }),
    signal: AbortSignal.timeout(8500)
  });
  const responseText = await response.text();
  if (!response.ok) throw new Error("Shopify Global Catalog returned " + response.status);
  const envelope = parseMcpPayload(responseText);
  if (!envelope) throw new Error("Shopify Global Catalog returned an unreadable response.");
  if (envelope.error) throw new Error(envelope.error.message || "Shopify catalog search failed.");
  const payload = envelope.result?.structuredContent || envelope.result?.data || envelope.result || envelope;
  if (envelope.result?.isError) {
    const message = (envelope.result.content || []).map(part => part.text || "").join(" ").trim();
    throw new Error(message || "Shopify catalog search failed.");
  }
  const products = Array.isArray(payload?.products) ? payload.products
    : Array.isArray(payload?.catalog?.products) ? payload.catalog.products
    : Array.isArray(payload?.data?.products) ? payload.data.products : [];
  const results = [];
  const seen = new Set();
  const moneyValue = (value, currency) => {
    if (value === null || value === undefined || value === "") return "";
    let amount = typeof value === "object" ? (value.amount ?? value.value ?? "") : value;
    if (amount === "") return "";
    const numeric = Number(amount);
    if (!Number.isFinite(numeric)) return "";
    // UCP catalog prices are expressed in minor units (for example 34800 USD = $348.00).
    const code = String(currency || (typeof value === "object" ? value.currency || value.currency_code : "") || "USD").toUpperCase();
    const zeroDecimal = new Set(["BIF","CLP","DJF","GNF","ISK","JPY","KMF","KRW","PYG","RWF","UGX","VND","VUV","XAF","XOF","XPF"]);
    const divisor = zeroDecimal.has(code) ? 1 : 100;
    return (numeric / divisor).toFixed(zeroDecimal.has(code) ? 0 : 2);
  };
  for (const product of products) {
    if (!product || typeof product !== "object") continue;
    const title = cleanText(product.title || product.name || "");
    if (!title) continue;
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const variant = variants.find(item => item && (item.url || item.checkout_url || item.price)) || variants[0];
    if (!variant) continue;
    const rawUrl = variant.url || variant.product_url || product.url;
    const url = safeHttpUrl(rawUrl);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const seller = variant.seller || product.seller || {};
    const merchant = cleanText(seller.name || seller.domain || "Shopify merchant");
    const rawMedia = product.media || product.images || [];
    const firstMedia = Array.isArray(rawMedia) ? rawMedia[0] : rawMedia;
    const rawImage = firstMedia?.url || firstMedia?.src || firstMedia?.image?.url ||
      product.image?.url || product.image || "";
    const image = safeHttpUrl(typeof rawImage === "string" ? rawImage : rawImage?.url);
    const rawPrice = variant.price ?? product.price_range?.min ?? product.priceRange?.minVariantPrice ?? "";
    const currency = cleanText(
      (typeof rawPrice === "object" && (rawPrice.currency || rawPrice.currency_code)) ||
      variant.currency || product.currency || "USD"
    ).toUpperCase();
    const price = moneyValue(rawPrice, currency);
    const availabilityValue = variant.availability ?? variant.available ?? product.availability ?? null;
    const availabilityStatus = typeof availabilityValue === "string" ? availabilityValue
      : availabilityValue && typeof availabilityValue === "object"
        ? (availabilityValue.status || availabilityValue.state || (availabilityValue.available === true ? "Available" : availabilityValue.available === false ? "Unavailable" : ""))
        : availabilityValue === true ? "Available"
        : availabilityValue === false ? "Unavailable" : "";
    const availability = cleanText(availabilityStatus || "Check merchant");
    const brandValue = product.brand || product.vendor || "";
    const brand = typeof brandValue === "string" ? cleanText(brandValue) : "";
    results.push({
      title, url, displayUrl: merchant,
      snippet: [brand, typeof product.description === "string" ? cleanText(product.description).slice(0, 220) : "", availability].filter(Boolean).join(" · "),
      source: "Shopify Global Catalog",
      product: { title, image, price, currency, availability, merchant, brand }
    });
  }
  return results.slice(0, 10);
}

/* Billing safety (FREE ONLY): ProductSource free plan is 500 lookups/month
   with no card. Kill switch: PRODUCTSOURCE_ENABLED=false. Daily cap
   (PRODUCTSOURCE_DAILY_CAP, default 16/day ~= free monthly quota) is a
   best-effort per-isolate counter; past it shopping falls back to the
   other free feeds instead of burning quota or risking a paid tier. */
let productSourceDay = "";
let productSourceCallsToday = 0;
async function productSourceShopping(query, apiKey, env) {
  if (!apiKey) return [];
  if (String(env?.PRODUCTSOURCE_ENABLED || "").toLowerCase() === "false") return [];
  const dailyCap = Math.max(0, Number.parseInt(env?.PRODUCTSOURCE_DAILY_CAP || "16", 10) || 0);
  const today = new Date().toISOString().slice(0, 10);
  if (productSourceDay !== today) { productSourceDay = today; productSourceCallsToday = 0; }
  if (productSourceCallsToday >= dailyCap) return [];
  productSourceCallsToday += 1;
  const endpoint = "https://mcp.productsource.io/mcp";
  const protocolVersion = "2025-03-26";
  let sessionId = "";
  let requestId = 0;
  const rpc = async (method, params = {}, notification = false) => {
    const headers = {
      "Authorization": "Bearer " + apiKey,
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
      "MCP-Protocol-Version": protocolVersion
    };
    if (sessionId) headers["Mcp-Session-Id"] = sessionId;
    const body = { jsonrpc: "2.0", method, params };
    if (!notification) body.id = ++requestId;
    const response = await fetch(endpoint, {
      method: "POST", headers, body: JSON.stringify(body),
      signal: AbortSignal.timeout(16000)
    });
    if (method === "initialize") sessionId = response.headers.get("Mcp-Session-Id") || sessionId;
    const text = await response.text();
    if (!response.ok) throw new Error("ProductSource MCP " + method + " returned " + response.status + (text ? ": " + text.slice(0, 220) : ""));
    if (notification || response.status === 202) return null;
    const payload = parseMcpPayload(text);
    if (!payload) throw new Error("ProductSource returned an unreadable MCP response.");
    if (payload.error) throw new Error(payload.error.message || "ProductSource MCP request failed.");
    if (payload.result?.isError) {
      const message = (payload.result.content || []).map(part => part.text || "").join(" ").trim();
      throw new Error(message || "ProductSource search failed.");
    }
    return payload.result ?? payload;
  };

  await rpc("initialize", {
    protocolVersion,
    capabilities: {},
    clientInfo: { name: "DiamondSite", version: "1.0.0" }
  });
  await rpc("notifications/initialized", {}, true);
  // ProductSource documents search_products as an available tool on all plans.
  // Call it directly after initialization to avoid a redundant network round trip.
  const brandMatch = String(query).match(/\b(Apple|Sony|Bose|Sennheiser|Samsung|JBL|Beats|Microsoft|Logitech|Anker|Shokz|Technics|Nintendo|Canon|Nikon|Dell|HP|Lenovo|ASUS|Acer|LG|Google)\b/i);
  const searchArguments = { query: String(query).slice(0, 160), limit: 5 };
  if (brandMatch) searchArguments.brand = brandMatch[1];
  const called = await rpc("tools/call", {
    name: "search_products",
    arguments: searchArguments
  });
  let payload = called?.structuredContent ?? called?.data ?? called;
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch {}
  }
  if (Array.isArray(payload?.content)) {
    const textPart = payload.content.find(part => typeof part.text === "string");
    if (textPart) {
      try { payload = JSON.parse(textPart.text); } catch {}
    }
  }
  const products = Array.isArray(payload) ? payload
    : payload?.products || payload?.results || payload?.items || payload?.data?.products || payload?.data?.results || [];
  if (payload?.error && !products.length) throw new Error(cleanText(payload.error).slice(0, 180));
  const results = [];
  const safePrice = value => {
    if (value === null || value === undefined || value === "") return "";
    if (typeof value === "number") return String(value);
    return String(value).replace(/[^0-9.,]/g, "").replace(/,/g, "");
  };
  for (const product of products) {
    if (!product || typeof product !== "object") continue;
    const title = cleanText(product.title || product.name || product.product_name || product.description || "");
    if (!title) continue;
    const offers = product.offers || product.retailers || product.prices || product.listings || [];
    const offerList = Array.isArray(offers) && offers.length ? offers : [product];
    for (const offer of offerList) {
      const rawUrl = offer.url || offer.product_url || offer.link || offer.buy_url ||
        product.url || product.product_url || product.link || product.buy_url;
      const url = safeHttpUrl(rawUrl);
      if (!url) continue;
      const merchant = cleanText(offer.retailer || offer.merchant || offer.store || offer.source ||
        product.retailer || product.merchant || product.store || "ProductSource retailer");
      const rawImage = product.image || product.image_url || product.thumbnail || product.images?.[0]?.url ||
        product.images?.[0] || offer.image || offer.image_url || "";
      const image = safeHttpUrl(typeof rawImage === "string" ? rawImage : rawImage?.url);
      const price = safePrice(offer.price ?? offer.current_price ?? offer.sale_price ??
        product.lowest_price ?? product.price ?? product.current_price);
      const currency = cleanText(offer.currency || product.currency || "USD").toUpperCase();
      const availability = cleanText(
        offer.availability || offer.stock_status || product.availability || product.stock_status ||
        (offer.in_stock === true || product.in_stock === true ? "In stock" : "Check merchant")
      );
      results.push({
        title, url, displayUrl: merchant, snippet: [product.brand, availability].filter(Boolean).join(" · "),
        source: "ProductSource", product: {
          title, image, price, currency, availability, merchant,
          brand: cleanText(product.brand || product.manufacturer || "")
        }
      });
    }
  }
  const seen = new Set();
  return results.filter(item => {
    const key = item.url + "|" + item.product.price;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, MAX_RESULTS);
}


// Preserve useful quick navigation, but do not quit with only 6–8 results
// while other direct-web providers are still working.
async function settleWebProviders(tasks, query, softBudgetMs=1500, hardBudgetMs=4200, options={}) {
  const outcomes=tasks.map(()=>({status:"pending",value:[]}));
  const qualities=tasks.map(()=>[]);
  let remaining=tasks.length,softExpired=false,done=false,softTimer,hardTimer;
  return new Promise(resolve=>{
    const finish=(reason="completed")=>{
      if(done)return;
      done=true;clearTimeout(softTimer);clearTimeout(hardTimer);
      const result=outcomes.map(o=>o.status==="pending"?{status:reason==="deadline"?"timed-out":"deferred",value:[]}:o);
      if(remaining)options.controller?.abort();
      resolve(result);
    };
    const maybeFinish=()=>{
      if(done)return;
      const candidates=qualities.flat();
      const direct=candidates.filter(x=>!x.wiki&&!x.mirror&&x.coverage>=0.5);
      const unique=new Set(direct.map(x=>x.key)).size,publishers=new Set(direct.map(x=>x.publisher)).size;
      const wikiCount=new Set(candidates.filter(x=>x.wiki).map(x=>x.key)).size;
      const externalCount=Number.isInteger(options.externalCount)?options.externalCount:tasks.length;
      const pendingExternal=outcomes.slice(0,externalCount).some(x=>x.status==="pending");
      const strongDirect=unique>=26&&publishers>=5;
      const enoughDirect=softExpired&&(pendingExternal?(unique>=16&&publishers>=4):(unique>=8&&publishers>=3)||(unique>=6&&publishers>=4));
      const enoughWiki=wikiRequested(query)&&softExpired&&wikiCount>=4;
      if(!remaining)finish();
      else if(wikiRequested(query)?enoughWiki:(strongDirect||enoughDirect))finish("coverage");
    };
    softTimer=setTimeout(()=>{softExpired=true;maybeFinish()},softBudgetMs);
    hardTimer=setTimeout(()=>finish("deadline"),hardBudgetMs);
    tasks.forEach((task,index)=>Promise.resolve(task).then(value=>{
      const rows=Array.isArray(value)?value:[];
      outcomes[index]={status:"fulfilled",value:rows};
      qualities[index]=rows.filter(x=>isDirectWebResult(x)&&matchesSiteOperator(x,query)&&isNewWeb(x,options.seenKeys)).map(item=>({key:webURLKey(item),publisher:webPublisher(item),wiki:isWikipedia(item),mirror:isWikipediaMirror(item),coverage:webMatch(item,query).coverage}));
    },reason=>{outcomes[index]={status:"rejected",reason,value:[]}}).finally(()=>{remaining--;maybeFinish()}));
    if(!remaining)finish();
  });
}
function webProviderSummary(outcome,name,disabled="",page=0,query="",seenKeys){
 if(disabled)return {name,status:disabled,candidateCount:0,morePossible:false};
 if(outcome?.status!=="fulfilled")return {name,status:outcome?.status==="rejected"?"unavailable":outcome?.status||"unavailable",candidateCount:0,morePossible:false};
 const rows=Array.isArray(outcome.value)?outcome.value:[],usable=rows.filter(x=>isDirectWebResult(x)&&matchesSiteOperator(x,query));
 const count=new Set(usable.map(webURLKey)).size;
 const newCount=seenKeys?.size?new Set(usable.filter(x=>isNewWeb(x,seenKeys)).map(webURLKey)).size:count;
 const state=rows.indexError|| (count?"available":"no-results");
 const paged=["DuckDuckGo","Bing","Mojeek","Brave Search","DiamondSite Index"].includes(name)&&page<MAX_WEB_PAGE;
 const morePossible=paged&&state==="available"&&newCount>0&&(["Brave Search","DiamondSite Index"].includes(name)?rows.moreAvailable===true:count>=3);
 return {name,status:state,candidateCount:count,newCandidateCount:newCount,morePossible};
}

// Category pages are bounded independently. Only explicitly supported provider
// IDs are accepted on additional pages, never arbitrary URLs or new services.
function selectedCategory(url,page,eligible,legacy=eligible){
 if(page===0)return new Set(eligible);
 return new Set(url.searchParams.has("providers")?String(url.searchParams.get("providers")||"").split(",").filter(x=>eligible.includes(x)):legacy.filter(x=>eligible.includes(x)));
}
function categoryProvider(name,key,outcome,disabled="",paged=false,page=0){
 if(disabled)return {name,key,status:disabled,candidateCount:0,morePossible:false};
 if(outcome?.status!=="fulfilled")return {name,key,status:outcome?.status==="rejected"?"unavailable":outcome?.status||"unavailable",candidateCount:0,morePossible:false};
 const rows=Array.isArray(outcome.value)?outcome.value:[],count=new Set(rows.map(x=>x.thumbnail||webURLKey(x.url||x.pageUrl||"")).filter(Boolean)).size;
 const state=rows.indexError||(count?"available":"no-results");
 return {name,key,status:state,candidateCount:count,morePossible:paged&&page<MAX_WEB_PAGE&&state==="available"&&(key?.startsWith("brave")?rows.moreAvailable===true:typeof rows.moreAvailable==="boolean"?rows.moreAvailable:count>=3)};
}
function pagedCategoryResponse(results,sources,notice,page,providerStatuses,cacheSeconds=120){
 const providerStatus=providerStatuses.map(x=>({...x,returnedCount:results.filter(r=>r.source===x.name).length}));
 const nextSources=results.length&&page<MAX_WEB_PAGE?providerStatus.filter(x=>x.morePossible&&x.key).map(x=>x.key):[];
 const partial=providerStatus.some(x=>["unavailable","timed-out","quota-paused"].includes(x.status));
 if(partial)notice+=" · Partial coverage: some providers are unavailable or quota-paused.";
 return Response.json({results,sources,notice,page,hasMore:nextSources.length>0,nextPage:nextSources.length?page+1:null,nextSources,pageLimit:MAX_WEB_PAGE,partial,providerStatus},{headers:{"Cache-Control":"public, max-age="+cacheSeconds}});
}
function videoOutcome(outcome){
 if(outcome?.status!=="fulfilled")return outcome;
 const rows=dedupeVideos(outcome.value);rows.moreAvailable=outcome.value.moreAvailable;return {...outcome,value:rows}
}
function dedupeVideos(items){const seen=new Set();return items.filter(isLikelyVideoResult).map(normalizeVideoResult).filter(x=>{const key=x.videoId?"youtube:"+x.videoId:webURLKey(x);if(!key||seen.has(key))return false;seen.add(key);return true})}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().slice(0, MAX_QUERY_LENGTH);
  const kind = url.searchParams.get("kind") || "web";
  const requestedPage=Math.max(0,Number.parseInt(url.searchParams.get("page")||"0",10)||0);
  const page = Math.min(MAX_WEB_PAGE,requestedPage);
  const seenKeys=kind==="web"&&page>0?parseSeenWebKeys(url.searchParams.get("seen")):new Set();
  if(!seenKeys)return Response.json({error:"Invalid web continuation."},{status:400,headers:{"Cache-Control":"no-store"}});
  const imageFilters = { size: url.searchParams.get("size") || "any", orientation: url.searchParams.get("orientation") || "any", type: url.searchParams.get("type") || "any", color: url.searchParams.get("color") || "any", safeSearch: url.searchParams.get("safeSearch") || "moderate" };
  const imageFiltersActive = imageFilters.size !== "any" || imageFilters.orientation !== "any" || imageFilters.type !== "any" || imageFilters.color !== "any" || imageFilters.safeSearch !== "moderate";
  if (!query) return Response.json({ error: "Enter a search term." }, { status: 400 });
  if (!["web", "news", "images", "videos", "maps", "shopping"].includes(kind)) return Response.json({ error: "Unsupported search category." }, { status: 400 });
  if(requestedPage>MAX_WEB_PAGE)return Response.json({results:[],sources:[],notice:"Bounded category pagination finished. Refine your search to discover different results.",page:requestedPage,hasMore:false,nextPage:null,nextSources:[],pageLimit:MAX_WEB_PAGE,partial:false,providerStatus:[]},{headers:{"Cache-Control":"no-store"}});

  if (kind === "shopping") {
    const selectedShopping=selectedCategory(url,page,["bh"],["bh"]);
    const [shopifyResult, productSourceResult, bhResult] = await Promise.allSettled([
      page === 0 ? shopifyCatalogShopping(query) : Promise.resolve([]),
      page === 0 ? productSourceShopping(query, env?.PRODUCTSOURCE_API_KEY, env) : Promise.resolve([]),
      selectedShopping.has("bh")?fetchBHShopping(query,page):Promise.resolve([])
    ]);
    const shopifyItems = shopifyResult.status === "fulfilled" ? shopifyResult.value : [];
    const productSourceItems = productSourceResult.status === "fulfilled" ? productSourceResult.value : [];
    const bhItems = bhResult.status === "fulfilled" ? bhResult.value : [];
    const results = [];
    const seen = new Set();
    const minimumShoppingScore = (query.match(/[a-z0-9]{3,}/gi) || []).length >= 2 ? 6 : 3;
    for (const item of [...shopifyItems, ...productSourceItems, ...bhItems]) {
      if (!item?.url || seen.has(item.url) || shoppingRelevance(item, query) < minimumShoppingScore || (item.product && !shoppingTitleMatch(item, query))) continue;
      seen.add(item.url);
      results.push(item);
    }
    results.sort((a, b) => shoppingRelevance(b, query) - shoppingRelevance(a, query));
    const sources = [];
    if (shopifyItems.length) sources.push("Shopify Global Catalog");
    if (productSourceItems.length) sources.push("ProductSource");
    if (bhItems.length) sources.push("B&H Photo");
    const errors = [];
    if (shopifyResult.status === "rejected") errors.push("Shopify catalog is temporarily unavailable.");
    if (productSourceResult.status === "rejected") errors.push("ProductSource search temporarily timed out.");
    if (bhResult.status === "rejected") errors.push("B&H Photo product feed is temporarily unavailable.");

    // Structured catalog results are preferred. If every product feed is
    // unavailable, public-web links remain explicitly labeled as discovery.
    if (!results.length && page===0) {
      const [duckResult, bingResult, braveResult, yahooResult] = await Promise.allSettled([
        fetchDuckDuckGo(query, "web", page),
        fetchBing(query, "web", page),
        fetchBraveSearch(query, "web", env?.BRAVE_SEARCH_API_KEY, page),
        fetchYahooSearch(query, "web", page)
      ]);
      const fallbacks = [
        { name: "DuckDuckGo Web", items: duckResult.status === "fulfilled" ? duckResult.value : [] },
        { name: "Bing Web", items: bingResult.status === "fulfilled" ? bingResult.value : [] },
        { name: "Brave Web Search", items: braveResult.status === "fulfilled" ? braveResult.value : [] },
        { name: "Yahoo Web Search", items: yahooResult.status === "fulfilled" ? yahooResult.value : [] }
      ];
      const fallbackSeen = new Set();
      for (const provider of fallbacks) {
        const matches = provider.items.filter(item => {
          if (shoppingRelevance(item, query) < minimumShoppingScore) return false;
          try {
            const parsed = new URL(item.url);
            const host = parsed.hostname.toLowerCase().replace(/^www[.]/, "");
            if (host === "duckduckgo.com" || host.endsWith(".duckduckgo.com")) return false;
            if (host === "bing.com" && /\/aclick/i.test(parsed.pathname)) return false;
            if (host === "search.yahoo.com" && /\/RU=/i.test(parsed.pathname)) return false;
            return true;
          } catch { return false; }
        });
        if (!matches.length) continue;
        sources.push(provider.name);
        for (const item of matches) {
          if (!fallbackSeen.has(item.url) && results.length < MAX_RESULTS) {
            fallbackSeen.add(item.url);
            results.push({ ...item, source: provider.name, product: null });
          }
        }
      }
    }
    const feedNote = errors.length ? " Feed status: " + errors.join(" ") : "";
    const hasStructured = results.some(item => item.product);
    const notice = results.length
      ? results.length + (hasStructured ? " verified product listings · " : " product discovery links · ") + sources.join(" + ") + " · Prices and availability are shown only when a merchant provides them; confirm before buying." + feedNote
      : "No matching products were returned by the available product feeds or public search providers. Try a broader product name." + feedNote;
    const hasMore=page<MAX_WEB_PAGE&&results.length>0&&bhItems.filter(x=>shoppingRelevance(x,query)>=minimumShoppingScore).length>=3;
    return Response.json({
      results, sources, page, hasMore, nextPage:hasMore?page+1:null,nextSources:hasMore?["bh"]:[],pageLimit:MAX_WEB_PAGE,partial:errors.length>0,
      notice,
      providerWarnings: errors
    }, { headers: { "Cache-Control": "public, max-age=90" } });
  }

  if (kind === "maps") {
    // Public Nominatim's aggregate rate and acceptable-use constraints cannot
    // be guaranteed by this distributed Pages app. Do not query it. City and
    // landmark results use a single official Wikimedia coordinate search;
    // business / street addresses use the explicit Maps experience fallback.
    const mapReply=(results,notice)=>Response.json({results,sources:results.length?["Wikipedia public geographic coordinates"]:[],hasMore:results.length>0,page,nextPage:results.length?page+1:null,nextSources:results.length?["maps"]:[],pageLimit:MAX_WEB_PAGE,partial:false,notice},{headers:{"Cache-Control":"no-store"}});
    if(/^\d{1,6}[a-z]?\s/i.test(query))return mapReply([],"Street addresses: use the explicit US Census address lookup in Maps.");
    if(/\b(coffee shops?|cafes?|coffeehouses?|restaurants?|dining|bars?|pubs?|hotels?|motels?|gas stations?|fuel|grocery stores?|supermarkets?|pharmacies|drugstores?|banks?|near me|nearby)\b/i.test(query))return mapReply([],"Live business-directory results are unavailable here. Use the official map search link.");
    try {
      const url=new URL("https://en.wikipedia.org/w/api.php");
      for(const [key,value] of Object.entries({action:"query",generator:"search",gsrsearch:query,gsrnamespace:"0",gsrlimit:"20",gsroffset:String(page*20),prop:"coordinates|info",inprop:"url",colimit:"1",format:"json",formatversion:"2",maxlag:"5"}))url.searchParams.set(key,value);
      const response=await fetch(url,{headers:{Accept:"application/json","User-Agent":"DiamondSite/0.1 (https://diamondsite.pages.dev)"},signal:AbortSignal.timeout(3000)});
      if(!response.ok)return mapReply([],"Public place coordinates are temporarily unavailable. Open the official map search.");
      const data=await response.json();if(data.error)return mapReply([],"Public place coordinates are temporarily unavailable. Open the official map search.");
      const terms=String(query).toLowerCase().match(/[a-z0-9]{3,}/g)||[];
      const results=(data.query?.pages||[]).sort((a,b)=>(a.index||999)-(b.index||999)).flatMap(page=>{
        const c=page.coordinates?.find(x=>x.globe==="earth"||!x.globe),title=cleanText(page.title||"");
        if(!title||!Number.isFinite(c?.lat)||!Number.isFinite(c?.lon)||Math.abs(c.lat)>90||Math.abs(c.lon)>180)return [];
        const lower=title.toLowerCase(),hits=terms.filter(t=>lower.includes(t)).length;
        if(terms.length&&hits<Math.max(1,Math.ceil(terms.length/2)))return [];
        const link="https://en.wikipedia.org/wiki/"+encodeURIComponent(title.replace(/ /g,"_"));
        return [{title,label:title,url:link,displayUrl:"Wikipedia",snippet:"Public geographic coordinates from Wikipedia; confirm the place name before navigating.",category:"Public geographic entry",lat:c.lat,lon:c.lon,source:"Wikipedia public coordinates"}];
      }).slice(0,12);
      return mapReply(results,results.length?results.length+" public geographic entries · Confirm the place name.":"No verified public geographic coordinates. Use the official map search.");
    }catch{return mapReply([],"Public place lookup unavailable. Use the official map search.")}
  }

  if (kind === "images") {
    const eligible=["commons","nasa","bing-images","archive","brave-images"];
    const selection=selectedCategory(url,page,eligible,eligible.filter(x=>x!=="brave-images"));
    const localStatus=imageFiltersActive?"filter-unsupported":localCategoryStatus(env,page);
    const configs=[
      {key:"commons",name:"Wikimedia Commons",disabled:imageFiltersActive?"filter-unsupported":!selection.has("commons")?"not-selected":"",run:()=>fetchCommons(query,page),paged:true},
      {key:"nasa",name:"NASA Images",disabled:imageFiltersActive?"filter-unsupported":!isNasaRelatedQuery(query)?"topic-not-supported":!selection.has("nasa")?"not-selected":"",run:()=>fetchNasaImages(query,page),paged:true},
      {key:"bing-images",name:"Bing Images",disabled:!selection.has("bing-images")?"not-selected":"",run:()=>fetchBingImages(query,page,imageFilters),paged:true},
      {key:"archive",name:"Internet Archive",disabled:imageFiltersActive?"filter-unsupported":!selection.has("archive")?"not-selected":"",run:()=>fetchInternetArchiveImages(query,page),paged:true},
      {key:"brave-images",name:"Brave Images",disabled:page>0?"first-page-only":imageFiltersActive?"filter-unsupported":!env?.BRAVE_SEARCH_API_KEY?"disabled":"",run:()=>fetchBraveImages(query,env?.BRAVE_SEARCH_API_KEY),paged:false},
      {key:"",name:"DiamondSite Image Index",disabled:localStatus,run:()=>fetchLocalImages(env,query),paged:false}
    ];
    const outcomes=await Promise.allSettled(configs.map(x=>x.disabled?Promise.resolve([]):x.run()));
    const lists=outcomes.map(x=>x.status==="fulfilled"?x.value:[]);
    const candidates=[];for(let i=0;i<Math.max(0,...lists.map(x=>x.length))&&candidates.length<MAX_RESULTS*3;i++)for(const items of lists){if(items[i])candidates.push(items[i])}
    const results=rankAndDedupeImages(candidates,query),sources=[...new Set(results.map(x=>x.source))];
    const providerStatuses=configs.map((c,i)=>categoryProvider(c.name,c.key,outcomes[i],c.disabled,c.paged,page));
    return pagedCategoryResponse(results,sources,results.length?results.length+" image references · Open the source to verify usage rights.":"No matching still-image references were available.",page,providerStatuses);
  }

  if (kind === "videos" && page > 0) {
    const selection=selectedCategory(url,page,["bing-video","brave-video"],["bing-video"]);
    const bingDisabled=selection.has("bing-video")?"":"not-selected",braveDisabled=!env?.BRAVE_SEARCH_API_KEY?"disabled":selection.has("brave-video")?"":"not-selected";
    const outcomes=await Promise.allSettled([bingDisabled?Promise.resolve([]):fetchBing(query,"videos",page),braveDisabled?Promise.resolve([]):fetchBraveVideos(query,env?.BRAVE_SEARCH_API_KEY,page)]);
    const results=diversifyByDomain(dedupeVideos(outcomes.flatMap(x=>x.status==="fulfilled"?x.value:[])),3).slice(0,MAX_RESULTS);
    return pagedCategoryResponse(results,[...new Set(results.map(x=>x.source))],results.length?results.length+" additional video source links · Open publisher to view.":"No additional video source links were available.",page,[categoryProvider("Bing Video Search","bing-video",videoOutcome(outcomes[0]),bingDisabled,true,page),categoryProvider("Brave Videos","brave-video",videoOutcome(outcomes[1]),braveDisabled,true,page)]);
  }

  const sources = [];
  let results = [];
  const appendUnique = items => {
    const seen = new Set(results.map(item => item.url));
    for (const item of items) {
      if (item?.url && !seen.has(item.url)) {
        seen.add(item.url);
        results.push(item);
      }
    }
  };

  // The local index joins the same provider-selection contract as Web search.
  // First page uses one bounded lookup as before; subsequent pages only use
  // the local D1 index when its explicit continuation ID is selected.
  const ids=kind==="news"?["duckduckgo","bing","brave","yahoo","google-news"]:["duckduckgo","bing","brave","mojeek","index"];
  const selectedWebProviders=selectedCategory(url,page,ids,ids.filter(x=>x!=="brave"&&x!=="index"));
  const selected=id=>!["web","news"].includes(kind)||selectedWebProviders.has(id);
  const localWebStatus=kind!=="web"||!env?.DB?"disabled":!selected("index")?"not-selected":Date.now()<webIndexBlockedUntil?"quota-paused":"";
  const indexedPromise = kind==="web"&&!localWebStatus?fetchLocalIndex(env,query,page):Promise.resolve([]);

  // One bounded local news-feed lookup at most, first page after the quota reset.
  const localNewsStatus=kind==="news"?localCategoryStatus(env,page):"disabled";
  const newsLocalPromise=kind==="news"&&!localNewsStatus?fetchLocalFeedNews(env,query,0):Promise.resolve([]);
  let newsLocalOutcome=null;



  // Search multiple public-web indexes in parallel on every query. This broadens
  // coverage even when DiamondSite already has local matches. Keep first-party
  // results at the top, then blend external providers without duplicate URLs.
  const providerQuery = kind === "shopping" ? query : kind === "videos" ? query + " video" : query;
  const webController=kind==="web"?new AbortController():null;
  const webSignal=webController?.signal||null;
  const providerTasks = [
    kind==="shopping"||!selected("duckduckgo")?Promise.resolve([]):fetchDuckDuckGo(providerQuery,kind,page,webSignal),
    kind==="shopping"||!selected("bing")?Promise.resolve([]):fetchBing(providerQuery,kind,page,webSignal),
    kind==="videos"?fetchBraveVideos(query,env?.BRAVE_SEARCH_API_KEY):selected("brave")?fetchBraveSearch(providerQuery,kind,env?.BRAVE_SEARCH_API_KEY,page,webSignal):Promise.resolve([]),
    kind==="news"&&selected("yahoo")?fetchYahooSearch(providerQuery,kind,page):Promise.resolve([]),
    kind==="web"&&selected("mojeek")?fetchMojeekSearch(providerQuery,page,webSignal):Promise.resolve([]),
    kind==="news"&&selected("google-news")?fetchGoogleNews(query,page):Promise.resolve([]),
    kind==="videos"?fetchYouTubeVideos(query):Promise.resolve([]),
    kind==="shopping"?fetchBHShopping(query,page):Promise.resolve([]),
    kind==="web"&&page===0&&wikiRequested(query)?fetchWikipediaSearch(query):Promise.resolve([])
  ];
  // Bound all web work together, including an unavailable local database and
  // the small reference fallback. No sequential provider round can extend the deadline.
  const ordinaryReferenceFallback = kind==="web"&&page===0&&!wikiRequested(query)&&!wikiExcluded(query)
    ? fetchWikipediaSearch(query,2,2500) : Promise.resolve([]);
  let settledProviders, indexed, referenceFallback=[],localOutcome=null,referenceOutcome=null;
  if(kind==="web"){
    const outcomes=await settleWebProviders([...providerTasks,indexedPromise,ordinaryReferenceFallback],query,1500,4200,{externalCount:providerTasks.length,controller:webController,seenKeys});
    settledProviders=outcomes.slice(0,providerTasks.length);
    localOutcome=outcomes[providerTasks.length];indexed=localOutcome.status==="fulfilled"?localOutcome.value:[];
    const fallback=outcomes[providerTasks.length+1];referenceOutcome=fallback;
    referenceFallback=fallback.status==="fulfilled"?fallback.value:[];
  } else {
    const out=await Promise.all([Promise.allSettled(providerTasks),indexedPromise,newsLocalPromise]);settledProviders=out[0];indexed=out[1];newsLocalOutcome={status:"fulfilled",value:out[2]};
    if(kind==="news"&&out[2].length){sources.push("DiamondSite News Feeds");appendUnique(out[2])}
  }
  if (indexed.length) {
    sources.push("DiamondSite Index");
    appendUnique(indexed);
  }
  const [duckResult,bingResult,braveResult,yahooResult,mojeekResult,googleNewsResult,youtubeResult,bhResult,wikiResult] = settledProviders;
  const providerResults=[
    duckResult.status==="fulfilled"?(kind==="videos"?duckResult.value.filter(isLikelyVideoResult):duckResult.value):[],
    bingResult.status==="fulfilled"?(kind==="videos"?bingResult.value.filter(isLikelyVideoResult):bingResult.value):[],
    braveResult.status==="fulfilled"?braveResult.value:[],
    yahooResult.status==="fulfilled"?yahooResult.value:[],
    mojeekResult.status==="fulfilled"?mojeekResult.value:[],
    googleNewsResult.status==="fulfilled"?googleNewsResult.value:[],
    youtubeResult.status==="fulfilled"?youtubeResult.value:[],
    bhResult.status==="fulfilled"?bhResult.value:[],
    wikiResult.status==="fulfilled"?wikiResult.value:[]
  ];
  const providerNames=kind==="news"
    ? ["DuckDuckGo News","Bing News","Brave News","Yahoo News",null,"Google News",null,null]
    : kind==="videos"
      ? ["DuckDuckGo video discovery","Bing Video Search","Brave Videos",null,null,null,"YouTube",null]
      : kind==="shopping"
        ? [null,null,null,null,null,null,null,"B&H Photo"]
        : ["DuckDuckGo","Bing","Brave Search","Yahoo Search","Mojeek",null,null,null,"Wikipedia"];
  providerResults.forEach((items, index) => { if (items.length && providerNames[index]) sources.push(providerNames[index]); });

  const resultKey=item=>kind==="news"||kind==="videos"?webURLKey(item)||item.url:item.url;
  const externalSeen = new Set(results.map(resultKey));
  // Collect bounded candidates from every available provider before ranking Web links.
  const candidateLimit=kind==="web"?MAX_RESULTS*4:MAX_RESULTS;
  for (let i = 0; i < Math.max(...providerResults.map(items => items.length)) && results.length < candidateLimit; i++) {
    for (const items of providerResults) {
      const item = items[i];
      if (item?.url && (kind==="web"||!externalSeen.has(resultKey(item))) && results.length < candidateLimit) {
        externalSeen.add(resultKey(item));
        results.push(item);
      }
    }
  }

  if (kind === "videos") {
    results = dedupeVideos(results);
  }

  if (kind === "shopping") {
    results = results.filter(item => shoppingRelevance(item, query) >= (query.match(/[a-z0-9]{3,}/gi)?.length >= 2 ? 6 : 3));
    const commerceScore = item => {
      const haystack = (item.url + " " + item.title + " " + item.snippet).toLowerCase();
      let score = 0;
      if (/shop|store|marketplace|retail|jewel|buy|product|catalog/.test(haystack)) score += 2;
      if (/price|\$|\b usd\b|\bshop now\b|\bbuy now\b|\badd to cart\b|\bfor sale\b/.test(haystack)) score += 2;
      if (/bluenile|rarecarat|jamesallen|zales|tiffany|diamondsdirect|etsy|ebay|walmart|amazon|jared|brilliantearth/.test(item.url.toLowerCase())) score += 5;
      if (/wikipedia|britannica|dictionary|definition|meaning|geology\.com/.test(haystack)) score -= 4;
      if (/how-to|guide|types of|facts about/.test(haystack)) score -= 2;
      return score;
    };
    results.sort((a,b) => commerceScore(b) - commerceScore(a));
    // Retain relevant general pages too. Merchant-only filtering can shrink
    // broad shopping searches to a single retailer result.
  }

  const editorialEnabled=kind==='web'&&page===0&&new Set(results.filter(x=>isDirectWebResult(x)&&!isWikipedia(x)&&webMatch(x,query).coverage>=0.5).map(webURLKey)).size<16;
  const editorial=editorialEnabled?curatedWebResults(query):[];
  if(editorial.length)results.push(...editorial);
  // Rank broad Web results toward query relevance and primary sources.
  // Encyclopedias remain available, but should not dominate ordinary searches.
  if (kind === "web") {
    results=rankWebResults(results,query,seenKeys);
    // A limited reference fallback is better than invented websites when
    // every free index returns no usable links. Never pad ordinary results with Wiki.
    if(!results.length&&!wikiExcluded(query)&&!wikiRequested(query)&&page===0){
      results=rankWebResults(referenceFallback,query);
    }
    // Report sources actually represented by the returned links.
    sources.splice(0,sources.length,...new Set(results.map(item=>item.source).filter(Boolean)));
  }else{
    results = diversifyByDomain(results, 3).slice(0, MAX_RESULTS);
  }
  // News providers expose mixed absolute and relative publication dates.
  // Normalize only explicit provider dates and put the newest verified items first.
  if (kind === "news") {
    results = results.map((item, index) => ({
      ...item,
      publishedAt: normalizePublishedAt(item.publishedAt),
      _freshnessOrder: index
    })).sort((a, b) =>
      (Date.parse(b.publishedAt || "") || 0) - (Date.parse(a.publishedAt || "") || 0) ||
      a._freshnessOrder - b._freshnessOrder
    ).map(({ _freshnessOrder, ...item }) => item);
  }
  const onlyWiki=kind==="web"&&results.length>0&&results.every(isWikipedia)&&!wikiRequested(query);
  const providerStatus=kind==="web"?[
   webProviderSummary(duckResult,"DuckDuckGo",selected("duckduckgo")?"":"not-selected",page,query,seenKeys),webProviderSummary(bingResult,"Bing",selected("bing")?"":"not-selected",page,query,seenKeys),
   webProviderSummary(braveResult,"Brave Search",!env?.BRAVE_SEARCH_API_KEY?"disabled":selected("brave")?"":"not-selected",page,query,seenKeys),webProviderSummary(mojeekResult,"Mojeek",selected("mojeek")?"":"not-selected",page,query,seenKeys),
   webProviderSummary(localOutcome,"DiamondSite Index",localWebStatus,page,query,seenKeys),
   webProviderSummary({status:"fulfilled",value:editorial},"DiamondSite Editorial",page>0?"first-page-only":editorialEnabled?"":"not-needed",page,query,seenKeys),
   webProviderSummary(wikiRequested(query)?wikiResult:referenceOutcome,"Wikipedia",page>0?"first-page-only":wikiExcluded(query)?"excluded":"",page,query,seenKeys)
  ].map(x=>({...x,returnedCount:results.filter(r=>r.source===x.name).length})):[];
  const partial=kind==="web"&&providerStatus.some(x=>["unavailable","timed-out","deferred","quota-paused"].includes(x.status));
  const providerIds={"DuckDuckGo":"duckduckgo","Bing":"bing","Brave Search":"brave","Mojeek":"mojeek","DiamondSite Index":"index"};
  const nextSources=kind==="web"&&results.length&&page<MAX_WEB_PAGE?providerStatus.filter(x=>x.morePossible&&providerIds[x.name]).map(x=>providerIds[x.name]):[];
  const webHasMore=nextSources.length>0;
  let notice = results.length
    ? results.length + (kind === "shopping" ? " product listings · " : " results · ") + sources.join(" + ") + (kind === "shopping" ? " · Prices and availability can change; confirm on the merchant page." : kind === "videos" ? " · Video-related pages and sources from public search; playback is provided by the publisher." : onlyWiki ? " · Other free web sources returned no usable direct website links; these are reference results only." : "")
    : kind === "shopping" ? "No matching product listings were found at the available free merchant sources. Try a broader product name." : "No results available right now. DiamondSite's index may not cover this topic yet.";
  if(kind==="web"){
    if(results.some(x=>x.editorial))notice+=" · Includes handpicked official/reference links, not a live editorial news feed.";
    if(partial)notice+=" · Partial coverage: some sources are unavailable, quota-paused or outside the response budget.";
    const pageKeys=[...new Set(results.map(webContinuationKey).filter(Boolean))];
    const repeatedProviders=providerStatus.filter(p=>p.candidateCount>0&&p.newCandidateCount===0).map(p=>p.name);
    if(!results.length&&repeatedProviders.length)notice="Live sources repeated previously shown links; no new unique links were returned.";
    return Response.json({results,sources,notice,page,hasMore:webHasMore,nextPage:webHasMore?page+1:null,nextSources,pageLimit:MAX_WEB_PAGE,partial,providerStatus,pageKeys,repeatedProviders},{headers:{"Cache-Control":seenKeys.size?"private, no-store":"public, max-age=60"}});
  }
  if(kind==="news")return pagedCategoryResponse(results,[...new Set(results.map(x=>x.source))],results.length?results.length+" news article links · Dates shown when supplied by their source.":"No current matching article links were available.",page,[
    categoryProvider("DuckDuckGo News","duckduckgo",duckResult,selected("duckduckgo")?"":"not-selected",true,page),categoryProvider("Bing News","bing",bingResult,selected("bing")?"":"not-selected",true,page),
    categoryProvider("Brave News","brave",braveResult,!env?.BRAVE_SEARCH_API_KEY?"disabled":selected("brave")?"":"not-selected",true,page),categoryProvider("Yahoo News","yahoo",yahooResult,selected("yahoo")?"":"not-selected",true,page),
    categoryProvider("Google News","google-news",googleNewsResult,selected("google-news")?"":"not-selected",true,page),categoryProvider("DiamondSite News Feeds","",newsLocalOutcome,localNewsStatus,false,page)],60);
  if(kind==="videos")return pagedCategoryResponse(results,[...new Set(results.map(x=>x.source))],results.length?results.length+" video source links · Open the publisher to view.":"No matching verified video source links were available.",page,[categoryProvider("DuckDuckGo","",videoOutcome(duckResult),"",false,page),categoryProvider("Bing Video Search","bing-video",videoOutcome(bingResult),"",true,page),categoryProvider("Brave Videos","brave-video",videoOutcome(braveResult),env?.BRAVE_SEARCH_API_KEY?"":"disabled",true,page),categoryProvider("YouTube","",videoOutcome(youtubeResult),"",false,page)],60);
  return Response.json({results,sources,notice,page,hasMore:false,nextPage:null,nextSources:[],pageLimit:MAX_WEB_PAGE},{headers:{"Cache-Control":"public, max-age=60"}});
}
