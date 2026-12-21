const MAX_QUERY_LENGTH = 180;
const MAX_RESULTS = 60;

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
  return String(value).replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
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

async function fetchYahooSearch(query,kind,page=0) {
  const endpoint=kind==="news"?"https://news.search.yahoo.com/rss?p=":"https://search.yahoo.com/rss?p=";
  const response=await fetch(endpoint+encodeURIComponent(query)+"&b="+String(page*30+1),{headers:{"User-Agent":"Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)","Accept":"application/rss+xml, application/xml, text/xml"},signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error("Yahoo Search returned "+response.status);
  const xml=await response.text(),blocks=xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi)||[];
  return blocks.slice(0,MAX_RESULTS).map(block=>{const url=safeHttpUrl(xmlValue(block,"link"));if(!url)return null;return {title:xmlValue(block,"title")||new URL(url).hostname,url,displayUrl:new URL(url).hostname,snippet:xmlValue(block,"description"),source:kind==="news"?"Yahoo News":"Yahoo Search"}}).filter(Boolean);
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

async function fetchGoogleNews(query){
  const url=new URL("https://news.google.com/rss/search");url.searchParams.set("q",query);url.searchParams.set("hl","en-US");url.searchParams.set("gl","US");url.searchParams.set("ceid","US:en");
  const response=await fetch(url,{headers:{"User-Agent":"Mozilla/5.0 (compatible; DiamondSite/1.0; +https://diamondsite.pages.dev)","Accept":"application/rss+xml, application/xml, text/xml"},signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error("Google News returned "+response.status);
  const xml=await response.text(),blocks=xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi)||[];
  return blocks.slice(0,MAX_RESULTS).map(block=>{const url=safeHttpUrl(xmlValue(block,"link"));if(!url)return null;return {title:xmlValue(block,"title")||new URL(url).hostname,url,displayUrl:"Google News",snippet:xmlValue(block,"description"),source:"Google News",publishedAt:xmlValue(block,"pubDate")||null}}).filter(Boolean);
}
async function fetchWikipediaSearch(query){
  const url=new URL("https://en.wikipedia.org/w/api.php");url.search=new URLSearchParams({action:"query",generator:"search",gsrsearch:query,gsrlimit:String(MAX_RESULTS),prop:"extracts",exintro:"1",explaintext:"1",format:"json",origin:"*"}).toString();
  const response=await fetch(url,{headers:{"User-Agent":"DiamondSite/1.0 (public web search)","Accept":"application/json"},signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error("Wikipedia search returned "+response.status);
  const data=await response.json();
  return Object.values(data.query?.pages||{}).map(page=>({title:cleanText(page.title),url:"https://en.wikipedia.org/?curid="+encodeURIComponent(page.pageid),displayUrl:"Wikipedia",snippet:cleanText(page.extract||""),source:"Wikipedia"})).filter(item=>item.title&&item.url);
}

async function fetchDuckDuckGo(query, kind, page=0) {
  const url = new URL("https://html.duckduckgo.com/html/");
  url.searchParams.set("q", query);
  if (page > 0) url.searchParams.set("s", String(page * 30));
  if (kind === "news") {
    url.searchParams.set("iar", "news");
    url.searchParams.set("ia", "news");
  }
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; DiamondSite/0.1; +https://diamondsite.pages.dev)", "Accept": "text/html" },
    signal: AbortSignal.timeout(6500)
  });
  if (!response.ok) throw new Error("Public web search returned " + response.status);
  return parseDuckDuckGo(await response.text(), kind === "news" ? "DuckDuckGo News" : "DuckDuckGo");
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
  if (page > 0) url.searchParams.set("first", String(page * 30 + 1));
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; DiamondSite/0.1; +https://diamondsite.pages.dev)", "Accept": "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Bing search returned " + response.status);
  const xml = await response.text();
  const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  const parsed = items.slice(0, MAX_RESULTS).map(item => {
    const rawUrl = xmlValue(item, "link");
    const url = safeHttpUrl(rawUrl);
    if (!url) return null;
    return {
      title: xmlValue(item, "title") || new URL(url).hostname,
      url,
      displayUrl: new URL(url).hostname,
      snippet: xmlValue(item, "description"),
      source: kind === "news" ? "Bing News" : kind === "videos" ? "Bing Video Search" : "Bing"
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

async function fetchBingImages(query, page=0) {
  const url = new URL("https://www.bing.com/images/search");
  url.searchParams.set("q", query);
  url.searchParams.set("form", "HDRSC3");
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
      source: "Bing Images"
    });
    if (results.length >= MAX_RESULTS) break;
  }
  return results;
}

async function fetchLocalIndex(env, query) {
  if (!env?.DB) return [];
  const stopWords = new Set(["a","an","and","are","as","at","be","but","by","for","from","how","i","in","is","it","of","on","or","the","to","was","what","when","where","who","why","with"]);
  const allTerms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}_-]+/gu) || [])];
  const terms = (allTerms.filter(term => !stopWords.has(term.toLowerCase())).length
    ? allTerms.filter(term => !stopWords.has(term.toLowerCase()))
    : allTerms).slice(0, 10);
  if (!terms.length) return [];
  const matchQuery = terms.map(term => '"' + term.replace(/"/g, '""') + '"').join(" OR ");
  const phrase = "%" + query.toLowerCase().replace(/[%_]/g, "") + "%";
  try {
    const found = await env.DB.prepare(
      "SELECT p.title, p.url, p.hostname, p.fetched_at, " +
      "snippet(search_pages_fts, 2, '', '', ' … ', 26) AS excerpt " +
      "FROM search_pages_fts JOIN search_pages p ON p.id = search_pages_fts.rowid " +
      "WHERE search_pages_fts MATCH ? " +
      "ORDER BY CASE WHEN lower(p.title) LIKE ? THEN 0 ELSE 1 END, " +
      "bm25(search_pages_fts, 8.0, 4.0, 1.0), p.fetched_at DESC LIMIT ?"
    ).bind(matchQuery, phrase, MAX_RESULTS).all();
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
async function fetchLocalNews(env,query) {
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
      "ORDER BY bm25(search_pages_fts,8.0,4.0,1.0),COALESCE(n.published_at,n.fetched_at) DESC LIMIT ?"
    ).bind(matchQuery,MAX_RESULTS).all();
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
async function fetchLocalFeedNews(env,query) {
  if (!env?.DB) return [];
  const matchQuery=makeMatchQuery(query);
  if (!matchQuery) return [];
  try {
    const found=await env.DB.prepare("SELECT r.title,r.page_url,r.hostname,r.published_at,r.description FROM rss_items_fts JOIN rss_items r ON r.id=rss_items_fts.rowid WHERE rss_items_fts MATCH ? ORDER BY bm25(rss_items_fts,8.0,3.0),COALESCE(r.published_at,r.discovered_at) DESC LIMIT ?").bind(matchQuery,MAX_RESULTS).all();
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
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().slice(0, MAX_QUERY_LENGTH);
  const kind = url.searchParams.get("kind") || "web";
  const page = Math.max(0, Math.min(20, Number.parseInt(url.searchParams.get("page") || "0", 10) || 0));
  if (!query) return Response.json({ error: "Enter a search term." }, { status: 400 });
  if (!["web", "news", "images", "videos", "maps", "shopping"].includes(kind)) return Response.json({ error: "Unsupported search category." }, { status: 400 });

  if (kind === "maps") {
    try {
      const categoryRules = [
        { pattern: /\b(coffee shops?|cafes?|coffeehouses?)\b/i, label: "Coffee shop", searchTerm: "cafe", filters: ['["amenity"="cafe"]', '["shop"="coffee"]'] },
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
              const photonUrl = new URL("https://photon.komoot.io/api/");
              photonUrl.searchParams.set("q", query);
              photonUrl.searchParams.set("limit", "60");
              photonUrl.searchParams.set("lat", String(lat));
              photonUrl.searchParams.set("lon", String(lon));
              photonUrl.searchParams.set("lang", "en");
              const poiResponse = await fetch(photonUrl, {
                headers: { "Accept": "application/json", "User-Agent": "DiamondSite/0.1 (https://diamondsite.pages.dev)" },
                signal: AbortSignal.timeout(9000)
              });
              if (poiResponse.ok) {
                const payload = await poiResponse.json();
                const allowed = rule.filters.map(filter => {
                  const match = filter.match(/\["(amenity|shop|tourism|leisure)"="([^"]+)"\]/);
                  return match ? match[1] + ":" + match[2] : "";
                }).filter(Boolean);
                const seen = new Set();
                const results = (payload.features || []).map(feature => {
                  const props = feature.properties || {};
                  const coords = feature.geometry?.coordinates || [];
                  const placeLon = Number(coords[0]), placeLat = Number(coords[1]);
                  if (!Number.isFinite(placeLat) || !Number.isFinite(placeLon)) return null;
                  const dLat = (placeLat - lat) * Math.PI / 180;
                  const dLon = (placeLon - lon) * Math.PI / 180;
                  const haversine = 2 * 6371000 * Math.asin(Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(lat * Math.PI / 180) * Math.cos(placeLat * Math.PI / 180) * Math.sin(dLon / 2) ** 2));
                  if (haversine > 18000) return null;
                  const osmType = String(props.osm_key || "") + ":" + String(props.osm_value || "");
                  if (allowed.length && !allowed.includes(osmType)) return null;
                  const name = cleanText(props.name || "");
                  if (!name) return null;
                  const key = String(props.osm_type || "") + ":" + String(props.osm_id || "");
                  if (seen.has(key)) return null;
                  seen.add(key);
                  const address = [props.housenumber, props.street, props.city || props.locality || locality, props.state, props.postcode].filter(Boolean).join(", ");
                  return {
                    title: name,
                    url: "https://www.openstreetmap.org/?mlat=" + encodeURIComponent(placeLat) + "&mlon=" + encodeURIComponent(placeLon) + "#map=17/" + encodeURIComponent(placeLat) + "/" + encodeURIComponent(placeLon),
                    displayUrl: "OpenStreetMap",
                    snippet: [rule.label, props.osm_value].filter(Boolean).join(" · "),
                    address: cleanText(address),
                    category: cleanText(String(props.osm_value || rule.label).replace(/_/g, " ")),
                    lat: placeLat, lon: placeLon, distance: Math.round(haversine), source: "OpenStreetMap"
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
      const nasaEnabled = isNasaRelatedQuery(query);
      const [nasaResult, bingResult] = await Promise.allSettled([
        nasaEnabled ? fetchNasaImages(query,page) : Promise.resolve([]),
        fetchBingImages(query,page)
      ]);
      const candidates = [
        ...(nasaResult.status === "fulfilled" ? nasaResult.value : []),
        ...(bingResult.status === "fulfilled" ? bingResult.value : [])
      ];
      const seen = new Set();
      const results = candidates.filter(item => item?.thumbnail && !seen.has(item.thumbnail) && seen.add(item.thumbnail));
      if (nasaResult.status === "fulfilled" && nasaResult.value.length) sources.push("NASA Images");
      if (bingResult.status === "fulfilled" && bingResult.value.length) sources.push("Bing Images");
      return Response.json({results,sources,hasMore:results.length>0,notice:results.length+" additional image results · "+(sources.join(" + ")||"No more paged image results available")},{headers:{"Cache-Control":"public, max-age=120"}});
    }
    let results = await fetchLocalImages(env,query);
    if (results.length) sources.push("DiamondSite Image Index");
    // Openverse's public search endpoint has recently exhibited widespread
    // timeouts/5xx responses from server environments. Keep it out of the
    // request path until its availability is reliable; no paid key required.
    const nasaEnabled = isNasaRelatedQuery(query);
    const [commonsResult, nasaResult, braveImagesResult, bingImagesResult] = await Promise.allSettled([
      fetchCommons(query),
      nasaEnabled ? fetchNasaImages(query) : Promise.resolve([]),
      fetchBraveImages(query, env?.BRAVE_SEARCH_API_KEY),
      fetchBingImages(query)
    ]);
    const externalProviders = [
      commonsResult.status === "fulfilled" ? commonsResult.value : [],
      nasaResult.status === "fulfilled" ? nasaResult.value : [],
      braveImagesResult.status === "fulfilled" ? braveImagesResult.value : [],
      bingImagesResult.status === "fulfilled" ? bingImagesResult.value : []
    ];
    if (externalProviders[0].length) sources.push("Wikimedia Commons");
    if (externalProviders[1].length) sources.push("NASA Images");
    if (externalProviders[2].length) sources.push("Brave Images");
    if (externalProviders[3].length) sources.push("Bing Images");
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
    results = results.slice(0,MAX_RESULTS);
    return Response.json({results,sources,notice:results.length+" image results · "+(sources.join(" + ")||"No image matches in DiamondSite's index yet")},{headers:{"Cache-Control":"public, max-age=120"}});
  }

  if (kind === "videos" && page > 0) {
    const results = await fetchBing(query, "videos", page).catch(() => []);
    return Response.json({results,sources:results.length?["Bing Video Search"]:[],hasMore:results.length>0,notice:results.length+" additional video results · "+(results.length?"Bing Video Search":"No more paged video results available")},{headers:{"Cache-Control":"public, max-age=120"}});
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

  if (kind === "web" || kind === "shopping") {
    const indexed = await fetchLocalIndex(env, query);
    if (indexed.length) {
      sources.push("DiamondSite Index");
      appendUnique(indexed);
    }
  }

  if (kind === "news") {
    const feedNews = await fetchLocalFeedNews(env,query);
    if (feedNews.length) { sources.push("DiamondSite News Feeds"); appendUnique(feedNews); }
    const indexedNews = await fetchLocalNews(env,query);
    if (indexedNews.length) {
      sources.push("DiamondSite News Index");
      appendUnique(indexedNews);
    }
  }



  // Search multiple public-web indexes in parallel on every query. This broadens
  // coverage even when DiamondSite already has local matches. Keep first-party
  // results at the top, then blend external providers without duplicate URLs.
  const providerQuery = kind === "shopping" ? query + " buy online price shop" : kind === "videos" ? query + " video" : query;
  const [duckResult,bingResult,braveResult,yahooResult,googleNewsResult,youtubeResult] = await Promise.allSettled([
    fetchDuckDuckGo(providerQuery,kind,page),
    fetchBing(providerQuery,kind,page),
    kind==="videos"?fetchBraveVideos(query,env?.BRAVE_SEARCH_API_KEY):fetchBraveSearch(providerQuery,kind,env?.BRAVE_SEARCH_API_KEY,page),
    kind==="videos"?Promise.resolve([]):fetchYahooSearch(providerQuery,kind,page),
    kind==="news"?fetchGoogleNews(query):Promise.resolve([]),
    kind==="videos"?fetchYouTubeVideos(query):Promise.resolve([])
  ]);
  const providerResults=[
    duckResult.status==="fulfilled"?duckResult.value:[],
    bingResult.status==="fulfilled"?bingResult.value:[],
    braveResult.status==="fulfilled"?braveResult.value:[],
    yahooResult.status==="fulfilled"?yahooResult.value:[],
    googleNewsResult.status==="fulfilled"?googleNewsResult.value:[],
    youtubeResult.status==="fulfilled"?youtubeResult.value:[]
  ];
  const providerNames=kind==="news"
    ? ["DuckDuckGo News","Bing News","Brave News","Yahoo News","Google News"]
    : kind==="videos"
      ? ["DuckDuckGo video discovery","Bing Video Search","Brave Videos",null,null,"YouTube"]
      : kind==="shopping"
        ? ["DuckDuckGo Web","Bing Web","Brave Web Search","Yahoo Web Search"]
        : ["DuckDuckGo","Bing","Brave Search","Yahoo Search"];
  providerResults.forEach((items, index) => { if (items.length && providerNames[index]) sources.push(providerNames[index]); });

  const externalSeen = new Set(results.map(item => item.url));
  for (let i = 0; i < Math.max(...providerResults.map(items => items.length)) && results.length < MAX_RESULTS; i++) {
    for (const items of providerResults) {
      const item = items[i];
      if (item?.url && !externalSeen.has(item.url) && results.length < MAX_RESULTS) {
        externalSeen.add(item.url);
        results.push(item);
      }
    }
  }

  if (kind === "shopping") {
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

  // Keep a few strong pages from each publisher near the top instead of
  // allowing one indexed domain (including Wikipedia) to crowd out discovery.
  results = diversifyByDomain(results, 3).slice(0, MAX_RESULTS);
  const notice = results.length
    ? results.length + " results · " + sources.join(" + ") + (kind === "shopping" ? " · Product discovery from public web listings; confirm price and availability with each merchant." : kind === "videos" ? " · Video-related pages and sources from public search; playback is provided by the publisher." : "")
    : "No results available right now. DiamondSite's index may not cover this topic yet.";
  return Response.json({ results, sources, notice }, { headers: { "Cache-Control": "public, max-age=60" } });
}              const poiUrl = new URL("https://nominatim.openstreetmap.org/search");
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
      const nasaEnabled = isNasaRelatedQuery(query);
      const [nasaResult, bingResult] = await Promise.allSettled([
        nasaEnabled ? fetchNasaImages(query,page) : Promise.resolve([]),
        fetchBingImages(query,page)
      ]);
      const candidates = [
        ...(nasaResult.status === "fulfilled" ? nasaResult.value : []),
        ...(bingResult.status === "fulfilled" ? bingResult.value : [])
      ];
      const seen = new Set();
      const results = candidates.filter(item => item?.thumbnail && !seen.has(item.thumbnail) && seen.add(item.thumbnail));
      if (nasaResult.status === "fulfilled" && nasaResult.value.length) sources.push("NASA Images");
      if (bingResult.status === "fulfilled" && bingResult.value.length) sources.push("Bing Images");
      return Response.json({results,sources,hasMore:results.length>0,notice:results.length+" additional image results · "+(sources.join(" + ")||"No more paged image results available")},{headers:{"Cache-Control":"public, max-age=120"}});
    }
    let results = await fetchLocalImages(env,query);
    if (results.length) sources.push("DiamondSite Image Index");
    // Openverse's public search endpoint has recently exhibited widespread
    // timeouts/5xx responses from server environments. Keep it out of the
    // request path until its availability is reliable; no paid key required.
    const nasaEnabled = isNasaRelatedQuery(query);
    const [commonsResult, nasaResult, braveImagesResult, bingImagesResult] = await Promise.allSettled([
      fetchCommons(query),
      nasaEnabled ? fetchNasaImages(query) : Promise.resolve([]),
      fetchBraveImages(query, env?.BRAVE_SEARCH_API_KEY),
      fetchBingImages(query)
    ]);
    const externalProviders = [
      commonsResult.status === "fulfilled" ? commonsResult.value : [],
      nasaResult.status === "fulfilled" ? nasaResult.value : [],
      braveImagesResult.status === "fulfilled" ? braveImagesResult.value : [],
      bingImagesResult.status === "fulfilled" ? bingImagesResult.value : []
    ];
    if (externalProviders[0].length) sources.push("Wikimedia Commons");
    if (externalProviders[1].length) sources.push("NASA Images");
    if (externalProviders[2].length) sources.push("Brave Images");
    if (externalProviders[3].length) sources.push("Bing Images");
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
    results = results.slice(0,MAX_RESULTS);
    return Response.json({results,sources,notice:results.length+" image results · "+(sources.join(" + ")||"No image matches in DiamondSite's index yet")},{headers:{"Cache-Control":"public, max-age=120"}});
  }

  if (kind === "videos" && page > 0) {
    const results = await fetchBing(query, "videos", page).catch(() => []);
    return Response.json({results,sources:results.length?["Bing Video Search"]:[],hasMore:results.length>0,notice:results.length+" additional video results · "+(results.length?"Bing Video Search":"No more paged video results available")},{headers:{"Cache-Control":"public, max-age=120"}});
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

  if (kind === "web" || kind === "shopping") {
    const indexed = await fetchLocalIndex(env, query);
    if (indexed.length) {
      sources.push("DiamondSite Index");
      appendUnique(indexed);
    }
  }

  if (kind === "news") {
    const feedNews = await fetchLocalFeedNews(env,query);
    if (feedNews.length) { sources.push("DiamondSite News Feeds"); appendUnique(feedNews); }
    const indexedNews = await fetchLocalNews(env,query);
    if (indexedNews.length) {
      sources.push("DiamondSite News Index");
      appendUnique(indexedNews);
    }
  }



  // Search multiple public-web indexes in parallel on every query. This broadens
  // coverage even when DiamondSite already has local matches. Keep first-party
  // results at the top, then blend external providers without duplicate URLs.
  const providerQuery = kind === "shopping" ? query + " buy online price shop" : kind === "videos" ? query + " video" : query;
  const [duckResult,bingResult,braveResult,yahooResult,googleNewsResult,youtubeResult] = await Promise.allSettled([
    fetchDuckDuckGo(providerQuery,kind,page),
    fetchBing(providerQuery,kind,page),
    kind==="videos"?fetchBraveVideos(query,env?.BRAVE_SEARCH_API_KEY):fetchBraveSearch(providerQuery,kind,env?.BRAVE_SEARCH_API_KEY,page),
    kind==="videos"?Promise.resolve([]):fetchYahooSearch(providerQuery,kind,page),
    kind==="news"?fetchGoogleNews(query):Promise.resolve([]),
    kind==="videos"?fetchYouTubeVideos(query):Promise.resolve([])
  ]);
  const providerResults=[
    duckResult.status==="fulfilled"?duckResult.value:[],
    bingResult.status==="fulfilled"?bingResult.value:[],
    braveResult.status==="fulfilled"?braveResult.value:[],
    yahooResult.status==="fulfilled"?yahooResult.value:[],
    googleNewsResult.status==="fulfilled"?googleNewsResult.value:[],
    youtubeResult.status==="fulfilled"?youtubeResult.value:[]
  ];
  const providerNames=kind==="news"
    ? ["DuckDuckGo News","Bing News","Brave News","Yahoo News","Google News"]
    : kind==="videos"
      ? ["DuckDuckGo video discovery","Bing Video Search","Brave Videos",null,null,"YouTube"]
      : kind==="shopping"
        ? ["DuckDuckGo Web","Bing Web","Brave Web Search","Yahoo Web Search"]
        : ["DuckDuckGo","Bing","Brave Search","Yahoo Search"];
  providerResults.forEach((items, index) => { if (items.length && providerNames[index]) sources.push(providerNames[index]); });

  const externalSeen = new Set(results.map(item => item.url));
  for (let i = 0; i < Math.max(...providerResults.map(items => items.length)) && results.length < MAX_RESULTS; i++) {
    for (const items of providerResults) {
      const item = items[i];
      if (item?.url && !externalSeen.has(item.url) && results.length < MAX_RESULTS) {
        externalSeen.add(item.url);
        results.push(item);
      }
    }
  }

  if (kind === "shopping") {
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

  // Keep a few strong pages from each publisher near the top instead of
  // allowing one indexed domain (including Wikipedia) to crowd out discovery.
  results = diversifyByDomain(results, 3).slice(0, MAX_RESULTS);
  const notice = results.length
    ? results.length + " results · " + sources.join(" + ") + (kind === "shopping" ? " · Product discovery from public web listings; confirm price and availability with each merchant." : kind === "videos" ? " · Video-related pages and sources from public search; playback is provided by the publisher." : "")
    : "No results available right now. DiamondSite's index may not cover this topic yet.";
  return Response.json({ results, sources, notice }, { headers: { "Cache-Control": "public, max-age=60" } });
}
