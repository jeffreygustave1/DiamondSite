const MAX_QUERY_LENGTH = 180;
const MAX_RESULTS = 60;




function normalizeVideoResult(item) {
  if (!item?.url) return item;
  try {
    const url = new URL(item.url);
    let videoId = item.videoId || "";
    if (/youtube\.com$/.test(url.hostname) && url.pathname === "/watch") videoId = videoId || url.searchParams.get("v") || "";
    if (/youtu\.be$/.test(url.hostname)) videoId = videoId || url.pathname.slice(1);
    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return {
        ...item,
        videoId,
        thumbnail: item.thumbnail || "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
        displayUrl: "YouTube"
      };
    }
  } catch {}
  return item;
}

function isLikelyVideoResult(item) {
  if (!item?.url) return false;
  let parsed;
  try { parsed = new URL(item.url); } catch { return false; }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (/^(duckduckgo\.com|bing\.com|wikipedia\.org|britannica\.com|merriam-webster\.com|dictionary\.com)$/.test(host)) return false;
  if (/\/y\.js(?:$|\?)/i.test(parsed.pathname + parsed.search)) return false;
  if (/youtube\.com$|youtu\.be$|vimeo\.com$|dailymotion\.com$|tiktok\.com$|twitch\.tv$|rumble\.com$|ted\.com$|pbs\.org$|khanacademy\.org$|ocw\.mit\.edu$|vevo\.com$/.test(host)) return true;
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
    let path=url.pathname.replace(/\/+$/,"")||"/";
    if(/(^|\.)wikipedia\.org$/.test(host)&&path.startsWith("/wiki/"))try{path=decodeURIComponent(path).replace(/ /g,"_")}catch{}
    return host+(url.port?":"+url.port:"")+path+url.search;
  }catch{return ""}
}
function webTerms(value){return [...new Set(String(value||"").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])]}
function webQueryTerms(query){
  const q=String(query||"").replace(/(?:^|\s)-?(?:site|inurl|intitle|filetype):[^\s]+/gi," ").replace(/\b(?:NOT|OR|AND)\b/g," ");
  return webTerms(q).filter(term=>!WEB_STOP_WORDS.has(term)&&!((wikiRequested(query)||wikiExcluded(query))&&["wikipedia","org","wiki"].includes(term))).slice(0,12);
}
function webWordMatches(words,term){
  if(words.has(term))return true;
  if(term.length<4||/^\d+$/.test(term))return false;
  if(words.has(term+"s")||(term.endsWith("s")&&words.has(term.slice(0,-1))))return true;
  return term.endsWith("ies")&&words.has(term.slice(0,-3)+"y");
}
function webMatch(item,query){
  const terms=webQueryTerms(query),title=cleanText(item?.title||"").normalize("NFKC").toLowerCase(),snippet=cleanText(item?.snippet||"").normalize("NFKC").toLowerCase();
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
    return !(/(?:^|\.)(?:bing\.com|google\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)&&(/^\/(?:search|aclick|url|l)(?:\/|$)/i.test(u.pathname)||u.searchParams.has("uddg")));
  }catch{return false}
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
function rankWebResults(items,query){
  const seen=new Map();
  const askedWiki=wikiRequested(query),excludedWiki=wikiExcluded(query);
  // Score each candidate once (not once per sort comparison); Workers' free CPU
  // budget should be spent on actual search work, not repeated text tokenization.
  for(const item of items){
    if(!isDirectWebResult(item))continue;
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
  const candidates=topical.length>=3?direct.filter(entry=>entry.match.matched>0||!entry.match.terms.length):direct;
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
      return url.href.toLowerCase();
    } catch { return String(value || "").toLowerCase(); }
  };
  const candidates = [...(items || [])].filter(item => {
    if (!item?.thumbnail) return false;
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
  const selected=[], domainCounts=new Map(), sourceCounts=new Map();
  for (const entry of unique) {
    if (selected.length >= MAX_RESULTS) break;
    if ((domainCounts.get(entry.domain)||0) >= 7 || (sourceCounts.get(entry.source)||0) >= 20) continue;
    selected.push(entry.item);
    domainCounts.set(entry.domain,(domainCounts.get(entry.domain)||0)+1);
    sourceCounts.set(entry.source,(sourceCounts.get(entry.source)||0)+1);
  }
  return selected;
}

function safeHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function parseDuckDuckGo(html, source) {
  const results = [];
  const blocks = html.match(/<div class="result[^"]*"[^>]*>[\s\S]*?(?=<div class="result[^"]*"|$)/gi) || [];
  for (const block of blocks) {
    const link = block.match(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    let href = link[1];
    try {
      const parsed = new URL(href, "https://duckduckgo.com");
      const redirect = parsed.searchParams.get("uddg");
      if (redirect) href = decodeURIComponent(redirect);
    } catch {}
    const url = safeHttpUrl(href);
    if (!url) continue;
    const snippetMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i) || block.match(/class="result__snippet"[^>]*>([\s\S]*?)<div/i);
    results.push({
      title: cleanText(link[2]),
      url,
      displayUrl: new URL(url).hostname,
      snippet: cleanText(snippetMatch?.[1] || ""),
      source
    });
    if (results.length >= MAX_RESULTS) break;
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
  const html=await response.text(),results=[],seen=new Set();
  const pattern=/"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"[\s\S]*?"title":\{"runs":\[\{"text":"((?:\\.|[^"\\])*)"/g;
  for(const match of html.matchAll(pattern)){const id=match[1];if(seen.has(id))continue;seen.add(id);let title=match[2];try{title=JSON.parse('"'+title+'"')}catch{}results.push({title:cleanText(title)||"YouTube video",url:"https://www.youtube.com/watch?v="+id,thumbnail:"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg",videoId:id,displayUrl:"YouTube",source:"YouTube"});if(results.length>=MAX_RESULTS)break}
  return results;
}

async function fetchGoogleNews(query,page=0){
  // Google News RSS has no supported offset/page parameter and caps the feed.
  // Slice that one feed locally so later pages return its remaining unique items.
  const offset=Math.max(0,Math.min(20,Number(page)||0))*MAX_RESULTS;
  const url=new URL("https://news.google.com/rss/search");url.searchParams.set("q",query);url.searchParams.set("hl","en-US");url.searchParams.set("gl","US");url.searchParams.set("ceid","US:en");
  const response=await fetch(url,{headers:{"User-Agent":"Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)","Accept":"application/rss+xml, application/xml, text/xml"},signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error("Google News returned "+response.status);
  const xml=await response.text(),blocks=xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi)||[];
  return blocks.slice(offset,offset+MAX_RESULTS).map(block=>{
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
}
async function fetchWikipediaSearch(query,limit=12,timeoutMs=3500){
  const topic=String(query||"").replace(/(?:^|\s)(?:site:)?(?:[a-z]+\.)?wikipedia(?:\.org)?\b/gi," ").trim()||String(query||"");
  const count=Math.min(12,Math.max(1,limit)),url=new URL("https://en.wikipedia.org/w/api.php");
  url.search=new URLSearchParams({action:"query",generator:"search",gsrsearch:topic,gsrlimit:String(count),prop:"info|extracts",inprop:"url",exintro:"1",explaintext:"1",exchars:"400",exlimit:String(count),format:"json",origin:"*"}).toString();
  const response=await fetch(url,{headers:{"User-Agent":"DiamondSite/1.0 (+https://diamondsite.pages.dev; public reference search)","Accept":"application/json"},signal:AbortSignal.timeout(timeoutMs)});
  if(!response.ok)throw new Error("Wikipedia search returned "+response.status);
  const data=await response.json();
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

async function fetchDuckDuckGo(query, kind, page=0) {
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
      signal: AbortSignal.timeout(6500)
    });
    if (response.ok) htmlResults = parseDuckDuckGo(await response.text(), source);
  } catch {}
  if (htmlResults.length || kind === "news") return htmlResults;
  const liteUrl = new URL("https://lite.duckduckgo.com/lite/");
  liteUrl.searchParams.set("q", query);
  if (page > 0) liteUrl.searchParams.set("s", String(page * 30));
  const liteResponse = await fetch(liteUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9"
    },
    signal: AbortSignal.timeout(6500)
  });
  if (!liteResponse.ok) throw new Error("DuckDuckGo HTML and Lite search returned " + liteResponse.status);
  return parseDuckDuckGoLite(await liteResponse.text(), source);
}


function xmlValue(block, tag) {
  const match = block.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + ">", "i"));
  if (!match) return "";
  return cleanText(match[1].replace(/^<!\\[CDATA\\[|\\]\\]>$/g, ""));
}

async function fetchBing(query, kind, page=0) {
  const endpoint = kind === "news" ? "https://www.bing.com/news/search"
    : kind === "videos" ? "https://www.bing.com/videos/search"
    : "https://www.bing.com/search";
  const url = new URL(endpoint);
  url.searchParams.set("format", "rss");
  url.searchParams.set("q", query);
  if (page > 0) url.searchParams.set("first", String(page * 10 + 1));
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; DiamondSite/0.1; +https://diamondsite.pages.dev)", "Accept": "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Bing search returned " + response.status);
  const xml = await response.text();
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
  if (kind === "videos" && !parsed.length) {
    const fallback = await fetchBing(query + " video", "web");
    return fallback.map(item => ({ ...item, source: "Bing Video Discovery" }));
  }
  return parsed;
}


async function fetchMojeekSearch(query, page=0) {
  const url = new URL("https://www.mojeek.com/search");
  url.searchParams.set("q", query);
  url.searchParams.set("s", String(page * 10));
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml"
    },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Mojeek Search returned " + response.status);
  const html = await response.text();
  const blocks = [...html.matchAll(/<a\b[^>]*class=["'][^"']*\bob\b[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a\b[^>]*class=["'][^"']*\bob\b|$)/gi)];
  const results = [];
  const seen = new Set();
  for (const match of blocks) {
    const url = safeHttpUrl(match[1]);
    const title = cleanText(match[2]);
    if (!url || !title || seen.has(url) || /mojeek\.com/i.test(url)) continue;
    seen.add(url);
    const snippetMatch = match[3].match(/<p\b[^>]*class=["'][^"']*\bs\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    results.push({title,url,displayUrl:new URL(url).hostname,snippet:cleanText(snippetMatch?.[1]||""),source:"Mojeek"});
    if (results.length >= MAX_RESULTS) break;
  }
  return results;
}

async function fetchBraveSearch(query, kind, apiKey, page=0) {
  if (!apiKey) return [];
  const endpoint = kind === "news" ? "https://api.search.brave.com/res/v1/news/search" : "https://api.search.brave.com/res/v1/web/search";
  const url = new URL(endpoint);
  url.searchParams.set("q", query);
  url.searchParams.set("count", String(Math.min(20, MAX_RESULTS)));
  if (page > 0) url.searchParams.set("offset", String(page * 20));
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "X-Subscription-Token": apiKey },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Brave Search returned " + response.status);
  const data = await response.json();
  const items = kind === "news" ? (data.results || []) : (data.web?.results || []);
  return items.slice(0, MAX_RESULTS).map(item => {
    const resultUrl = safeHttpUrl(item.url);
    if (!resultUrl) return null;
    return {
      title: cleanText(item.title) || new URL(resultUrl).hostname,
      url: resultUrl,
      displayUrl: new URL(resultUrl).hostname,
      snippet: cleanText(item.description || item.extra_snippets?.join(" ") || ""),
      source: kind === "news" ? "Brave News" : "Brave Search"
    };
  }).filter(Boolean);
}

async function fetchBraveVideos(query,apiKey) {
  if(!apiKey)return [];
  const url=new URL("https://api.search.brave.com/res/v1/videos/search");
  url.searchParams.set("q",query);
  url.searchParams.set("count",String(Math.min(50,MAX_RESULTS)));
  url.searchParams.set("country","US");
  url.searchParams.set("search_lang","en");
  url.searchParams.set("safesearch","strict");
  const response=await fetch(url,{headers:{"Accept":"application/json","X-Subscription-Token":apiKey},signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error("Brave Video Search returned "+response.status);
  const data=await response.json();
  return (data.results||[]).slice(0,MAX_RESULTS).map(item=>{
    const resultUrl=safeHttpUrl(item.url);
    if(!resultUrl)return null;
    return {title:cleanText(item.title)||"Video result",url:resultUrl,displayUrl:new URL(resultUrl).hostname,snippet:cleanText(item.description||""),thumbnail:safeHttpUrl(item.thumbnail?.src||item.thumbnail?.original),source:"Brave Videos",duration:item.video?.duration||null,creator:item.video?.creator||item.video?.author?.name||null};
  }).filter(Boolean);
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
  const data = await response.json();
  return (data.results || []).slice(0, MAX_RESULTS).map(item => ({
    title: cleanText(item.title || item.source || "Image"),
    thumbnail: safeHttpUrl(item.thumbnail?.src || item.properties?.url),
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
  url.searchParams.set("page_size", String(MAX_RESULTS));
  if (page > 0) url.searchParams.set("page", String(page + 1));
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "User-Agent": "DiamondSite/0.1 (public NASA image search)" },
    signal: AbortSignal.timeout(6500)
  });
  if (!response.ok) throw new Error("NASA Images returned " + response.status);
  const data = await response.json();
  return (data.collection?.items || []).slice(0, MAX_RESULTS).map(item => {
    const metadata = item.data?.[0] || {};
    const image = (item.links || []).find(link => link.render === "image" && link.href)?.href;
    const nasaId = metadata.nasa_id;
    const thumbnail = safeHttpUrl(image);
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
}


async function fetchCommons(query) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrnamespace: "6",
    gsrlimit: String(MAX_RESULTS), prop: "imageinfo", iiprop: "url|mime",
    iiurlwidth: "640", format: "json", origin: "*"
  }).toString();
  const response = await fetch(url, { headers: { "User-Agent": "DiamondSite/0.1 (public image search)" }, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error("Wikimedia Commons returned " + response.status);
  const data = await response.json();
  return Object.values(data.query?.pages || {}).map(page => {
    const info = page.imageinfo?.[0] || {};
    if (info.mime && !info.mime.startsWith("image/")) return null;
    return { title: cleanText(page.title.replace(/^File:/, "")), thumbnail: safeHttpUrl(info.thumburl || info.url), pageUrl: safeHttpUrl(info.descriptionurl) || "https://commons.wikimedia.org/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")), source: "Wikimedia Commons" };
  }).filter(item => item.thumbnail && item.pageUrl);
}

async function fetchInternetArchiveImages(query, page=0) {
  const searchUrl = new URL("https://archive.org/advancedsearch.php");
  searchUrl.searchParams.set("q", "(" + query + ") AND mediatype:image");
  searchUrl.searchParams.append("fl[]", "identifier");
  searchUrl.searchParams.append("fl[]", "title");
  searchUrl.searchParams.append("fl[]", "description");
  searchUrl.searchParams.set("rows", "24");
  searchUrl.searchParams.set("page", String(page + 1));
  searchUrl.searchParams.set("output", "json");
  const response = await fetch(searchUrl, {
    headers: { "Accept": "application/json", "User-Agent": "DiamondSite/1.0 (+https://diamondsite.pages.dev)" },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Internet Archive image search returned " + response.status);
  const data = await response.json();
  const docs = data.response?.docs || [];
  const details = await Promise.allSettled(docs.slice(0, 16).map(async doc => {
    if (!doc.identifier) return null;
    const metadataResponse = await fetch("https://archive.org/metadata/" + encodeURIComponent(doc.identifier), {
      headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(6000)
    });
    if (!metadataResponse.ok) return null;
    const metadata = await metadataResponse.json();
    const files = metadata.files || [];
    const file = files.find(item => /\.(jpe?g|png|webp|gif)$/i.test(item.name || "") && !/thumb|_small|_med\./i.test(item.name));
    if (!file) return null;
    const thumbnail = safeHttpUrl("https://archive.org/download/" + encodeURIComponent(doc.identifier) + "/" + file.name);
    if (!thumbnail) return null;
    return {
      title: cleanText(doc.title || doc.identifier),
      thumbnail,
      pageUrl: "https://archive.org/details/" + encodeURIComponent(doc.identifier),
      source: "Internet Archive",
      snippet: cleanText(doc.description || "").slice(0, 350)
    };
  }));
  return details.filter(item => item.status === "fulfilled" && item.value).map(item => item.value);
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
  const html = await response.text();
  const matches = [...html.matchAll(/\bm="([^"]+)"/g)];
  const results = [];
  const seen = new Set();
  for (const match of matches) {
    let data;
    try {
      const decoded = match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'");
      data = JSON.parse(decoded);
    } catch { continue; }
    const thumbnail = safeHttpUrl(data.murl || data.turl);
    if (!thumbnail || seen.has(thumbnail)) continue;
    seen.add(thumbnail);
    results.push({
      title: cleanText(data.t || "Image result"),
      thumbnail,
      pageUrl: safeHttpUrl(data.purl) || url.href,
      source: "Bing Images",
      width: Number(data.w) || null,
      height: Number(data.h) || null
    });
    if (results.length >= MAX_RESULTS) break;
  }
  return results;
}

async function fetchLocalIndex(env, query, page=0) {
  if (!env?.DB) return [];
  const stopWords = new Set(["a","an","and","are","as","at","be","but","by","for","from","how","i","in","is","it","of","on","or","the","to","was","what","when","where","who","why","with"]);
  const allTerms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}_-]+/gu) || [])];
  const terms = (allTerms.filter(term => !stopWords.has(term.toLowerCase())).length
    ? allTerms.filter(term => !stopWords.has(term.toLowerCase()))
    : allTerms).slice(0, 10);
  if (!terms.length) return [];
  const matchQuery = terms.map(term => '"' + term.replace(/"/g, '""') + '"').join(" AND ");
  const phrase = "%" + query.toLowerCase().replace(/[%_]/g, "") + "%";
  // Narrow the local FTS scan: never pad a phone search with unrelated pages that only match a version number.
  const localLimit=24;
  try {
    const found = await env.DB.prepare(
      "SELECT p.title, p.url, p.hostname, p.fetched_at, " +
      "snippet(search_pages_fts, 2, '', '', ' … ', 26) AS excerpt " +
      "FROM search_pages_fts JOIN search_pages p ON p.id = search_pages_fts.rowid " +
      "WHERE search_pages_fts MATCH ? " +
      "ORDER BY CASE WHEN lower(p.title) LIKE ? THEN 0 ELSE 1 END, " +
      "bm25(search_pages_fts, 8.0, 4.0, 1.0), p.fetched_at DESC LIMIT ? OFFSET ?"
    ).bind(matchQuery, phrase, localLimit, page * localLimit).all();
    return (found.results || []).map(item => ({
      title: cleanText(item.title) || item.hostname,
      url: safeHttpUrl(item.url),
      displayUrl: item.hostname,
      snippet: cleanText(item.excerpt || ""),
      source: "DiamondSite Index"
    })).filter(item => item.url);
  } catch {
    return [];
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
    ).bind(matchQuery,MAX_RESULTS,page*MAX_RESULTS).all();
    return (found.results||[]).map(item=>({
      title:cleanText(item.title)||item.hostname,
      url:safeHttpUrl(item.page_url),
      displayUrl:item.hostname,
      snippet:cleanText(item.excerpt||""),
      source:"DiamondSite News Index",
      publishedAt:item.published_at||null
    })).filter(item=>item.url);
  } catch { return []; }
}
async function fetchLocalFeedNews(env,query,page=0) {
  if (!env?.DB) return [];
  const matchQuery=makeMatchQuery(query);
  if (!matchQuery) return [];
  try {
    const found=await env.DB.prepare("SELECT r.title,r.page_url,r.hostname,r.published_at,r.description FROM rss_items_fts JOIN rss_items r ON r.id=rss_items_fts.rowid WHERE rss_items_fts MATCH ? ORDER BY bm25(rss_items_fts,8.0,3.0),COALESCE(r.published_at,r.discovered_at) DESC LIMIT ? OFFSET ?").bind(matchQuery,MAX_RESULTS,page*MAX_RESULTS).all();
    return (found.results||[]).map(item=>({title:cleanText(item.title)||item.hostname,url:safeHttpUrl(item.page_url),displayUrl:item.hostname,snippet:cleanText(item.description||""),source:"DiamondSite News Feeds",publishedAt:item.published_at||null})).filter(item=>item.url);
  } catch { return []; }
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
    ).bind(matchQuery,...terms.map(term => "%" + term + "%"),phrase,phrase,MAX_RESULTS).all();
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
  } catch { return []; }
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

async function productSourceShopping(query, apiKey) {
  if (!apiKey) return [];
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


// Do not let one slow index hold useful Web results hostage. All providers start
// immediately; a short grace budget preserves good coverage. If too few results
// are available, wait for the remaining providers instead of returning a weak set.
async function settleWebProviders(tasks, query, softBudgetMs=1500, hardBudgetMs=4200) {
  const outcomes=tasks.map(()=>({status:"fulfilled",value:[]}));
  let remaining=tasks.length,softExpired=false,done=false,softTimer,hardTimer;
  return new Promise(resolve=>{
    const finish=()=>{
      if(done)return;
      done=true;clearTimeout(softTimer);clearTimeout(hardTimer);
      resolve(outcomes.slice());
    };
    const maybeFinish=()=>{
      if(done)return;
      const available=outcomes.filter(item=>item.status==="fulfilled"&&item.value.length);
      const candidates=available.flatMap(item=>item.value).filter(isDirectWebResult);
      const direct=candidates.filter(item=>!isWikipedia(item)&&!isWikipediaMirror(item)&&webMatch(item,query).coverage>=0.5);
      const unique=new Set(direct.map(webURLKey)).size;
      const publishers=new Set(direct.map(webPublisher)).size;
      const wikiCount=new Set(candidates.filter(isWikipedia).map(webURLKey)).size;
      const strongDirect=available.length>=2&&unique>=24&&publishers>=4;
      const terms=webQueryTerms(query);
      const navigational=terms.length>0&&terms.length<=2&&unique>=4&&direct.some(item=>terms.includes(webPublisher(item).split(".")[0]));
      const enoughDirect=softExpired&&((unique>=8&&publishers>=3)||(unique>=6&&publishers>=4)||navigational);
      const enoughWiki=wikiRequested(query)&&softExpired&&wikiCount>=4;
      if(!remaining||(wikiRequested(query)?enoughWiki:(strongDirect||enoughDirect)))finish();
    };
    softTimer=setTimeout(()=>{softExpired=true;maybeFinish()},softBudgetMs);
    hardTimer=setTimeout(finish,hardBudgetMs);
    tasks.forEach((task,index)=>Promise.resolve(task).then(
      value=>{outcomes[index]={status:"fulfilled",value:Array.isArray(value)?value:[]}},
      reason=>{outcomes[index]={status:"rejected",reason}}
    ).finally(()=>{remaining--;maybeFinish()}));
    if(!remaining)finish();
  });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().slice(0, MAX_QUERY_LENGTH);
  const kind = url.searchParams.get("kind") || "web";
  const page = Math.max(0, Math.min(20, Number.parseInt(url.searchParams.get("page") || "0", 10) || 0));
  const imageFilters = { size: url.searchParams.get("size") || "any", orientation: url.searchParams.get("orientation") || "any", type: url.searchParams.get("type") || "any", color: url.searchParams.get("color") || "any", safeSearch: url.searchParams.get("safeSearch") || "moderate" };
  const imageFiltersActive = imageFilters.size !== "any" || imageFilters.orientation !== "any" || imageFilters.type !== "any" || imageFilters.color !== "any" || imageFilters.safeSearch !== "moderate";
  if (!query) return Response.json({ error: "Enter a search term." }, { status: 400 });
  if (!["web", "news", "images", "videos", "maps", "shopping"].includes(kind)) return Response.json({ error: "Unsupported search category." }, { status: 400 });

  if (kind === "shopping") {
    const [shopifyResult, productSourceResult, bhResult] = await Promise.allSettled([
      page === 0 ? shopifyCatalogShopping(query) : Promise.resolve([]),
      page === 0 ? productSourceShopping(query, env?.PRODUCTSOURCE_API_KEY) : Promise.resolve([]),
      fetchBHShopping(query, page)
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
    if (!results.length) {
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
    return Response.json({
      results, sources, hasMore: bhItems.length > 0,
      notice,
      providerWarnings: errors
    }, { headers: { "Cache-Control": "public, max-age=90" } });
  }

  if (kind === "maps") {
    try {
      const categoryRules = [
        { pattern: /\b(coffee shops?|cafes?|coffeehouses?)\b/i, label: "Coffee shop", searchTerm: "coffee", filters: ['["amenity"="cafe"]', '["shop"="coffee"]'] },
        { pattern: /\b(restaurants?|dining)\b/i, label: "Restaurant", searchTerm: "restaurant", filters: ['["amenity"="restaurant"]'] },
        { pattern: /\b(bars?|pubs?)\b/i, label: "Bar", searchTerm: "bar", filters: ['["amenity"="bar"]', '["amenity"="pub"]'] },
        { pattern: /\b(hotels?|motels?|lodging)\b/i, label: "Hotel", searchTerm: "hotel", filters: ['["tourism"="hotel"]', '["tourism"="motel"]'] },
        { pattern: /\b(gas stations?|fuel)\b/i, label: "Gas station", searchTerm: "gas station", filters: ['["amenity"="fuel"]'] },
        { pattern: /\b(grocery stores?|supermarkets?)\b/i, label: "Grocery store", searchTerm: "supermarket", filters: ['["shop"="supermarket"]', '["shop"="grocery"]'] },
        { pattern: /\b(libraries)\b/i, label: "Library", searchTerm: "library", filters: ['["amenity"="library"]'] },
        { pattern: /\b(parks?)\b/i, label: "Park", searchTerm: "park", filters: ['["leisure"="park"]'] },
        { pattern: /\b(pharmacies|drugstores?)\b/i, label: "Pharmacy", searchTerm: "pharmacy", filters: ['["amenity"="pharmacy"]'] },
        { pattern: /\b(hospitals?)\b/i, label: "Hospital", searchTerm: "hospital", filters: ['["amenity"="hospital"]'] },
        { pattern: /\b(banks?)\b/i, label: "Bank", searchTerm: "bank", filters: ['["amenity"="bank"]'] },
        { pattern: /\b(schools?)\b/i, label: "School", searchTerm: "school", filters: ['["amenity"="school"]'] }
      ];
      const rule = categoryRules.find(item => item.pattern.test(query));
      if (rule) {
        const locality = query.replace(rule.pattern, " ").replace(/\b(in|near|around|at)\b/gi, " ").replace(/[,:]+/g, " ").replace(/\s+/g, " ").trim();
        if (locality.length >= 2) {
          const geoUrl = new URL("https://nominatim.openstreetmap.org/search");
          geoUrl.searchParams.set("q", locality);
          geoUrl.searchParams.set("format", "jsonv2");
          geoUrl.searchParams.set("limit", "1");
          const geoResponse = await fetch(geoUrl, {
            headers: { "Accept": "application/json", "Accept-Language": "en-US,en;q=0.9", "User-Agent": "DiamondSite/0.1 (https://diamondsite.pages.dev)" },
            signal: AbortSignal.timeout(6500)
          });
          if (geoResponse.ok) {
            const geoItems = await geoResponse.json();
            const center = geoItems?.[0];
            const lat = Number(center?.lat), lon = Number(center?.lon);
            if (Number.isFinite(lat) && Number.isFinite(lon)) {
              const poiUrl = new URL("https://nominatim.openstreetmap.org/search");
              poiUrl.searchParams.set("q", rule.searchTerm + " " + locality);
              poiUrl.searchParams.set("format", "jsonv2");
              poiUrl.searchParams.set("limit", "40");
              poiUrl.searchParams.set("addressdetails", "1");
              const poiResponse = await fetch(poiUrl, {
                headers: { "Accept": "application/json", "Accept-Language": "en-US,en;q=0.9", "User-Agent": "DiamondSite/0.1 (https://diamondsite.pages.dev)" },
                signal: AbortSignal.timeout(9000)
              });
              if (poiResponse.ok) {
                const places = await poiResponse.json();
                const seen = new Set();
                const results = (places || []).map(place => {
                  const placeLat = Number(place.lat), placeLon = Number(place.lon);
                  if (!Number.isFinite(placeLat) || !Number.isFinite(placeLon)) return null;
                  const dLat = (placeLat - lat) * Math.PI / 180;
                  const dLon = (placeLon - lon) * Math.PI / 180;
                  const distance = 2 * 6371000 * Math.asin(Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(lat * Math.PI / 180) * Math.cos(placeLat * Math.PI / 180) * Math.sin(dLon / 2) ** 2));
                  if (distance > 18000) return null;
                  const key = place.place_id || (place.osm_type + ":" + place.osm_id);
                  if (seen.has(key)) return null;
                  seen.add(key);
                  const address = place.address || {};
                  const name = cleanText(place.name || place.display_name?.split(",")[0] || "");
                  if (!name) return null;
                  const detail = [address.house_number, address.road, address.neighbourhood || address.suburb, address.city || address.town || address.village || locality, address.state, address.postcode].filter(Boolean).join(", ");
                  return {
                    title: name,
                    url: "https://www.openstreetmap.org/?mlat=" + encodeURIComponent(placeLat) + "&mlon=" + encodeURIComponent(placeLon) + "#map=17/" + encodeURIComponent(placeLat) + "/" + encodeURIComponent(placeLon),
                    displayUrl: "OpenStreetMap",
                    snippet: cleanText(place.display_name || rule.label),
                    address: cleanText(detail),
                    category: cleanText(place.type || place.category || rule.label).replace(/_/g, " "),
                    lat: placeLat, lon: placeLon, distance: Math.round(distance), source: "OpenStreetMap"
                  };
                }).filter(Boolean).sort((x,y) => x.distance - y.distance).slice(0, 40);
                return Response.json({ results, sources: results.length ? ["OpenStreetMap"] : [], hasMore: false, notice: results.length + " " + rule.label.toLowerCase() + " locations near " + locality + " · OpenStreetMap" }, { headers: { "Cache-Control": "public, max-age=300" } });
              }
            }
          }
        }
      }
      const geoUrl = new URL("https://nominatim.openstreetmap.org/search");
      geoUrl.searchParams.set("q", query);
      geoUrl.searchParams.set("format", "jsonv2");
      geoUrl.searchParams.set("limit", "40");
      geoUrl.searchParams.set("dedupe", "1");
      geoUrl.searchParams.set("addressdetails", "1");
      const response = await fetch(geoUrl, {
        headers: { "Accept": "application/json", "Accept-Language": "en-US,en;q=0.9", "User-Agent": "DiamondSite/0.1 (https://diamondsite.pages.dev)" },
        signal: AbortSignal.timeout(6500)
      });
      if (!response.ok) throw new Error("Map search returned " + response.status);
      const places = await response.json();
      const seenPlaces = new Set();
      const results = (places || []).map(place => {
        const lat = Number(place.lat), lon = Number(place.lon);
        const key = place.place_id || (place.osm_type + ":" + place.osm_id);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || seenPlaces.has(key)) return null;
        seenPlaces.add(key);
        const address = place.address || {};
        const category = cleanText(place.type || place.category || "Location").replace(/_/g," ");
        const detail = [address.road, address.neighbourhood || address.suburb, address.city || address.town || address.village, address.state].filter(Boolean).join(", ");
        return {
          title: cleanText(place.name || place.display_name?.split(",")[0] || "Place"),
          url: "https://www.openstreetmap.org/?mlat=" + encodeURIComponent(lat) + "&mlon=" + encodeURIComponent(lon) + "#map=16/" + encodeURIComponent(lat) + "/" + encodeURIComponent(lon),
          displayUrl: "OpenStreetMap", snippet: cleanText(place.display_name || ""),
          address: cleanText(detail), category, lat, lon,
          importance: Number(place.importance) || 0, source: "OpenStreetMap"
        };
      }).filter(Boolean).sort((a,b) => b.importance - a.importance);
      return Response.json({ results, sources: results.length ? ["OpenStreetMap"] : [], hasMore:false, notice: results.length + " map locations · OpenStreetMap · Up to 40 matches per search" }, { headers: { "Cache-Control": "public, max-age=300" } });
    } catch (error) {
      return Response.json({ results: [], sources: [], notice: "Map search is temporarily unavailable. Please try again." }, { headers: { "Cache-Control": "public, max-age=60" } });
    }
  }

  if (kind === "images") {
    const sources = [];
    // Page zero blends all sources. Later pages use providers with page parameters.
    if (page > 0) {
      const nasaEnabled = !imageFiltersActive && isNasaRelatedQuery(query);
      const [nasaResult, bingResult, archiveResult] = await Promise.allSettled([
        nasaEnabled ? fetchNasaImages(query,page) : Promise.resolve([]),
        fetchBingImages(query,page,imageFilters),
        imageFiltersActive ? Promise.resolve([]) : fetchInternetArchiveImages(query,page)
      ]);
      const candidates = [
        ...(nasaResult.status === "fulfilled" ? nasaResult.value : []),
        ...(bingResult.status === "fulfilled" ? bingResult.value : []),
        ...(archiveResult.status === "fulfilled" ? archiveResult.value : [])
      ];
      const results = rankAndDedupeImages(candidates, query);
      if (nasaResult.status === "fulfilled" && nasaResult.value.length) sources.push("NASA Images");
      if (bingResult.status === "fulfilled" && bingResult.value.length) sources.push("Bing Images");
      if (archiveResult.status === "fulfilled" && archiveResult.value.length) sources.push("Internet Archive");
      return Response.json({results,sources,hasMore:results.length>0,notice:results.length+" additional image results · "+(sources.join(" + ")||"No more paged image results available")},{headers:{"Cache-Control":"public, max-age=120"}});
    }
    let results = imageFiltersActive ? [] : await fetchLocalImages(env,query);
    if (results.length) sources.push("DiamondSite Image Index");
    // Openverse's public search endpoint has recently exhibited widespread
    // timeouts/5xx responses from server environments. Keep it out of the
    // request path until its availability is reliable; no paid key required.
    const nasaEnabled = !imageFiltersActive && isNasaRelatedQuery(query);
    const [commonsResult, nasaResult, braveImagesResult, bingImagesResult, archiveResult] = await Promise.allSettled([
      imageFiltersActive ? Promise.resolve([]) : fetchCommons(query),
      nasaEnabled ? fetchNasaImages(query) : Promise.resolve([]),
      imageFiltersActive ? Promise.resolve([]) : fetchBraveImages(query, env?.BRAVE_SEARCH_API_KEY),
      fetchBingImages(query,0,imageFilters),
      imageFiltersActive ? Promise.resolve([]) : fetchInternetArchiveImages(query)
    ]);
    const externalProviders = [
      commonsResult.status === "fulfilled" ? commonsResult.value : [],
      nasaResult.status === "fulfilled" ? nasaResult.value : [],
      braveImagesResult.status === "fulfilled" ? braveImagesResult.value : [],
      bingImagesResult.status === "fulfilled" ? bingImagesResult.value : [],
      archiveResult.status === "fulfilled" ? archiveResult.value : []
    ];
    if (externalProviders[0].length) sources.push("Wikimedia Commons");
    if (externalProviders[1].length) sources.push("NASA Images");
    if (externalProviders[2].length) sources.push("Brave Images");
    if (externalProviders[3].length) sources.push("Bing Images");
    if (externalProviders[4].length) sources.push("Internet Archive");
    const seen = new Set(results.map(item => item.thumbnail));
    for (let i = 0; i < Math.max(...externalProviders.map(items => items.length)); i++) {
      for (const items of externalProviders) {
        const item = items[i];
        if (item?.thumbnail && !seen.has(item.thumbnail) && results.length < MAX_RESULTS) {
          seen.add(item.thumbnail);
          results.push(item);
        }
      }
    }
    results = rankAndDedupeImages(results, query);
    return Response.json({results,sources,notice:results.length+" image results · "+(sources.join(" + ")||"No image matches in DiamondSite's index yet")},{headers:{"Cache-Control":"public, max-age=120"}});
  }

  if (kind === "videos" && page > 0) {
    const results = (await fetchBing(query, "videos", page).catch(() => [])).filter(isLikelyVideoResult).map(normalizeVideoResult);
    return Response.json({results,sources:results.length?["Bing Video Search"]:[],hasMore:results.length>0,notice:results.length+" additional video results · "+(results.length?"verified video pages":"No more video results available")},{headers:{"Cache-Control":"public, max-age=120"}});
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

  // Search the local index concurrently rather than delaying public providers.
  const indexedPromise = kind === "web" ? fetchLocalIndex(env, query, page) : Promise.resolve([]);

  if (kind === "news") {
    const feedNews = await fetchLocalFeedNews(env,query,page);
    if (feedNews.length) { sources.push("DiamondSite News Feeds"); appendUnique(feedNews); }
    const indexedNews = await fetchLocalNews(env,query,page);
    if (indexedNews.length) {
      sources.push("DiamondSite News Index");
      appendUnique(indexedNews);
    }
  }



  // Search multiple public-web indexes in parallel on every query. This broadens
  // coverage even when DiamondSite already has local matches. Keep first-party
  // results at the top, then blend external providers without duplicate URLs.
  const providerQuery = kind === "shopping" ? query : kind === "videos" ? query + " video" : query;
  const providerTasks = [
    kind==="shopping"?Promise.resolve([]):fetchDuckDuckGo(providerQuery,kind,page),
    kind==="shopping"?Promise.resolve([]):fetchBing(providerQuery,kind,page),
    kind==="videos"?fetchBraveVideos(query,env?.BRAVE_SEARCH_API_KEY):fetchBraveSearch(providerQuery,kind,env?.BRAVE_SEARCH_API_KEY,page),
    kind==="news"?fetchYahooSearch(providerQuery,kind,page):Promise.resolve([]),
    kind==="web"?fetchMojeekSearch(providerQuery,page):Promise.resolve([]),
    kind==="news"?fetchGoogleNews(query,page):Promise.resolve([]),
    kind==="videos"?fetchYouTubeVideos(query):Promise.resolve([]),
    kind==="shopping"?fetchBHShopping(query,page):Promise.resolve([]),
    kind==="web"&&page===0&&wikiRequested(query)?fetchWikipediaSearch(query):Promise.resolve([])
  ];
  // Bound all web work together, including an unavailable local database and
  // the small reference fallback. No sequential provider round can extend the deadline.
  const ordinaryReferenceFallback = kind==="web"&&page===0&&!wikiRequested(query)&&!wikiExcluded(query)
    ? fetchWikipediaSearch(query,2,2500) : Promise.resolve([]);
  let settledProviders, indexed, referenceFallback=[];
  if(kind==="web"){
    const outcomes=await settleWebProviders([...providerTasks,indexedPromise,ordinaryReferenceFallback],query);
    settledProviders=outcomes.slice(0,providerTasks.length);
    indexed=outcomes[providerTasks.length].status==="fulfilled"?outcomes[providerTasks.length].value:[];
    const fallback=outcomes[providerTasks.length+1];
    referenceFallback=fallback.status==="fulfilled"?fallback.value:[];
  } else {
    [settledProviders,indexed]=await Promise.all([Promise.allSettled(providerTasks),indexedPromise]);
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

  const externalSeen = new Set(results.map(item => item.url));
  // Collect bounded candidates from every available provider before ranking Web links.
  const candidateLimit=kind==="web"?MAX_RESULTS*4:MAX_RESULTS;
  for (let i = 0; i < Math.max(...providerResults.map(items => items.length)) && results.length < candidateLimit; i++) {
    for (const items of providerResults) {
      const item = items[i];
      if (item?.url && (kind==="web"||!externalSeen.has(item.url)) && results.length < candidateLimit) {
        externalSeen.add(item.url);
        results.push(item);
      }
    }
  }

  if (kind === "videos") {
    results = results.filter(isLikelyVideoResult).map(normalizeVideoResult);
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

  // Rank broad Web results toward query relevance and primary sources.
  // Encyclopedias remain available, but should not dominate ordinary searches.
  if (kind === "web") {
    results=rankWebResults(results,query);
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
  const notice = results.length
    ? results.length + (kind === "shopping" ? " product listings · " : " results · ") + sources.join(" + ") + (kind === "shopping" ? " · Prices and availability can change; confirm on the merchant page." : kind === "videos" ? " · Video-related pages and sources from public search; playback is provided by the publisher." : onlyWiki ? " · Other free web sources returned no usable direct website links; these are reference results only." : "")
    : kind === "shopping" ? "No matching product listings were found at the available free merchant sources. Try a broader product name." : "No results available right now. DiamondSite's index may not cover this topic yet.";
  return Response.json({ results, sources, notice, page, hasMore: results.length >= MAX_RESULTS }, { headers: { "Cache-Control": "public, max-age=60" } });
}
