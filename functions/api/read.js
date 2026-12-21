const MAX_PAGE_BYTES = 900000;
const MAX_TEXT = 7000;

function isBlockedPublicHost(host) {
  if (!host || host.includes(":") || !host.includes(".")) return true;
  if (host === "localhost" || /\.(?:localhost|local|internal|test|invalid|lan|home\.arpa|intranet|private|onion)$/.test(host)) return true;
  // WHATWG URL parsing canonicalizes integer, hexadecimal, and octal IPv4
  // spellings before hostname is inspected here.
  if (!/^[0-9.]+$/.test(host)) return false;
  const parts = host.split(".");
  if (parts.length !== 4 || parts.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return true;
  const [a,b,c] = parts.map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 198 && (b === 18 || b === 19 || b === 51 && c === 100)) ||
    (a === 203 && b === 0 && c === 113);
}

function safePublicUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (isBlockedPublicHost(url.hostname.toLowerCase())) return null;
    return url;
  } catch { return null; }
}

function decodeEntities(value) {
  return value.replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
    .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(0x10ffff,Number(n))))
    .replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(Math.min(0x10ffff,parseInt(n,16))));
}

function extractText(html, pageUrl) {
  const meta = {};
  for (const match of html.matchAll(/<meta\b[^>]*(?:property|name)\s*=\s*["']([^"']+)["'][^>]*content\s*=\s*["']([^"']*)["'][^>]*>/gi)) meta[match[1].toLowerCase()] = decodeEntities(match[2]);
  for (const match of html.matchAll(/<meta\b[^>]*content\s*=\s*["']([^"']*)["'][^>]*(?:property|name)\s*=\s*["']([^"']+)["'][^>]*>/gi)) meta[match[2].toLowerCase()] = decodeEntities(match[1]);
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "") .replace(/<[^>]+>/g," ")).replace(/\s+/g," ").trim();
  const jsonArticles = [];
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(match[1].replace(/^\s*<!--|-->\s*$/g,""));
      const visit = value => {
        if (!value) return;
        if (Array.isArray(value)) return value.forEach(visit);
        if (typeof value !== "object") return;
        const types = Array.isArray(value["@type"]) ? value["@type"] : [value["@type"]];
        if (types.some(type => /article|newsarticle|report|blogposting/i.test(String(type||"")))) {
          jsonArticles.push({
            body: typeof value.articleBody === "string" ? value.articleBody : "",
            description: typeof value.description === "string" ? value.description : "",
            author: typeof value.author === "string" ? value.author : value.author?.name || (Array.isArray(value.author) ? value.author.map(a=>a?.name).filter(Boolean).join(", ") : ""),
            publishedDate: value.datePublished || value.dateCreated || "",
            modifiedDate: value.dateModified || ""
          });
        }
        if (value["@graph"]) visit(value["@graph"]);
        if (value.mainEntity) visit(value.mainEntity);
        if (value.itemListElement) visit(value.itemListElement);
      };
      visit(parsed);
    } catch {}
  }
  const cleaned = html.replace(/<!--[\s\S]*?-->/g," ")
    .replace(/<(script|style|noscript|svg|canvas|nav|footer|header|form|aside|dialog|template)[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<(?:div|section|p|li|h[1-6]|article|blockquote|tr)[^>]*\b(?:hidden|aria-hidden=["']true["']|role=["'](?:navigation|complementary)["'])[^>]*>[\s\S]*?<\/(?:div|section|p|li|h[1-6]|article|blockquote|tr)>/gi," ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/article|\/section|\/blockquote|\/tr)[^>]*>/gi,"\n");
  const preferred = cleaned.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ||
    cleaned.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] || cleaned;
  const blocks = preferred.replace(/<[^>]+>/g,"\n").split(/\n+/)
    .map(line=>decodeEntities(line).replace(/[ \t]+/g," ").trim())
    .filter(line=>line.length>=35)
    .filter(line=>!/^(accept all|cookie settings|privacy policy|sign in|subscribe now|advertisement|skip to content)$/i.test(line));
  const seen = new Set();
  let text = blocks.filter(line=>{const key=line.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;}).join("\n\n");
  const article = jsonArticles.sort((a,b)=>b.body.length-a.body.length)[0] || {};
  if (text.length < 500 && article.body.length > text.length) text = article.body;
  if (text.length < 250 && article.description) text = article.description + "\n\n" + text;
  let canonical = "";
  const canonicalMatch = html.match(/<link\b[^>]*rel=["'][^"']*canonical[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>/i);
  try { if (canonicalMatch) canonical = new URL(decodeEntities(canonicalMatch[1]),pageUrl).href; } catch {}
  const publishedDate = article.publishedDate || meta["article:published_time"] || meta["datepublished"] || meta["pubdate"] || "";
  const modifiedDate = article.modifiedDate || meta["article:modified_time"] || meta["datemodified"] || "";
  const author = article.author || meta["author"] || meta["article:author"] || "";
  const description = article.description || meta["description"] || meta["og:description"] || "";
  return {
    title: title || meta["og:title"] || "",
    description: String(description).replace(/\s+/g," ").trim().slice(0,500),
    author: String(author).replace(/\s+/g," ").trim().slice(0,180),
    publishedDate: String(publishedDate).slice(0,80),
    modifiedDate: String(modifiedDate).slice(0,80),
    canonical,
    text: text.slice(0,9000)
  };
}

function extractProductMetadata(html, pageUrl, fallbackTitle) {
  const metas = {};
  for (const match of html.matchAll(/<meta\b[^>]*(?:property|name)\s*=\s*["']([^"']+)["'][^>]*content\s*=\s*["']([^"']*)["'][^>]*>/gi)) metas[match[1].toLowerCase()] = decodeEntities(match[2]);
  for (const match of html.matchAll(/<meta\b[^>]*content\s*=\s*["']([^"']*)["'][^>]*(?:property|name)\s*=\s*["']([^"']+)["'][^>]*>/gi)) metas[match[2].toLowerCase()] = decodeEntities(match[1]);
  const candidates = [];
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(match[1].replace(/^\s*<!--|-->\s*$/g, ""));
      const visit = value => {
        if (!value) return;
        if (Array.isArray(value)) return value.forEach(visit);
        if (typeof value !== "object") return;
        const types = Array.isArray(value["@type"]) ? value["@type"] : [value["@type"]];
        if (types.some(type => String(type || "").toLowerCase() === "product")) candidates.push(value);
        if (value["@graph"]) visit(value["@graph"]);
        if (value.mainEntity) visit(value.mainEntity);
        if (value.itemListElement) visit(value.itemListElement);
      };
      visit(parsed);
    } catch {}
  }
  const product = candidates[0] || {};
  const offers = Array.isArray(product.offers) ? product.offers[0] : product.offers || {};
  const rawPrice = offers.price ?? offers.lowPrice ?? metas["product:price:amount"] ?? metas["og:price:amount"] ?? "";
  const price = String(rawPrice).trim();
  const currency = String(offers.priceCurrency || metas["product:price:currency"] || metas["og:price:currency"] || "").trim().toUpperCase();
  const rawImage = Array.isArray(product.image) ? product.image[0] : product.image;
  const imageValue = typeof rawImage === "string" ? rawImage : rawImage?.url || rawImage?.contentUrl || metas["og:image"] || metas["twitter:image"] || "";
  let image = "";
  try {
    const parsedImage = new URL(imageValue, pageUrl);
    if (parsedImage.protocol === "https:") image = parsedImage.href;
  } catch {}
  const brandValue = product.brand;
  const brand = typeof brandValue === "string" ? brandValue : brandValue?.name || "";
  const availability = String(offers.availability || "").split("/").pop().replace(/([A-Z])/g, " $1").trim();
  const title = String(product.name || metas["og:title"] || fallbackTitle || "").trim();
  const hasProductSignal = candidates.length > 0 || Boolean(metas["product:price:amount"] || metas["og:price:amount"]);
  if (!hasProductSignal) return null;
  let merchant = "";
  try { merchant = new URL(pageUrl).hostname.replace(/^www\./, ""); } catch {}
  return {
    title: title.slice(0, 180),
    image,
    price: /^\d+(?:[.,]\d{1,2})?$/.test(price) ? price : "",
    currency,
    availability: availability.slice(0, 60),
    brand: String(brand).slice(0, 100),
    merchant
  };
}

export async function onRequestGet({ request }) {
  const headers = { "content-type":"application/json; charset=utf-8", "cache-control":"no-store" };
  const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  const url = safePublicUrl(new URL(request.url).searchParams.get("url") || "");
  if (!url) return json({error:"Only public HTTPS pages can be read."},400);
  try {
    const response = await fetch(url.href,{redirect:"manual",headers:{
      "User-Agent":"Mozilla/5.0 (compatible; DiamondSiteResearch/1.0; +https://diamondsite.pages.dev)",
      "Accept":"text/html,application/xhtml+xml,text/plain;q=0.8"
    },signal:AbortSignal.timeout(6500)});
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      const next = location ? safePublicUrl(new URL(location,url).href) : null;
      if (!next) return json({error:"The page redirected to an unsupported destination."},422);
      const redirected = await fetch(next.href,{redirect:"manual",headers:{"User-Agent":"Mozilla/5.0 (compatible; DiamondSiteResearch/1.0; +https://diamondsite.pages.dev)","Accept":"text/html,application/xhtml+xml,text/plain;q=0.8"},signal:AbortSignal.timeout(6500)});
      if (!redirected.ok) return json({error:"The page could not be retrieved."},502);
      const type=(redirected.headers.get("content-type")||"").toLowerCase();
      if (!type.includes("text/html")&&!type.includes("application/xhtml+xml")&&!type.startsWith("text/plain")) return json({error:"This page is not readable text."},415);
      const raw=await redirected.text();
      if(raw.length>MAX_PAGE_BYTES)return json({error:"The page is too large to read."},413);
      const extracted=extractText(raw);
      return json({url:next.href,title:extracted.title||next.hostname,description:extracted.description,author:extracted.author,publishedDate:extracted.publishedDate,modifiedDate:extracted.modifiedDate,canonical:extracted.canonical,text:extracted.text,product:extractProductMetadata(raw,next.href,extracted.title)});
    }
    if (!response.ok) return json({error:"The page could not be retrieved."},502);
    const type=(response.headers.get("content-type")||"").toLowerCase();
    if (!type.includes("text/html")&&!type.includes("application/xhtml+xml")&&!type.startsWith("text/plain")) return json({error:"This page is not readable text."},415);
    const raw=await response.text();
    if(raw.length>MAX_PAGE_BYTES)return json({error:"The page is too large to read."},413);
    const extracted=extractText(raw);
    return json({url:url.href,title:extracted.title||url.hostname,description:extracted.description,author:extracted.author,publishedDate:extracted.publishedDate,modifiedDate:extracted.modifiedDate,canonical:extracted.canonical,text:extracted.text,product:extractProductMetadata(raw,url.href,extracted.title)});
  } catch { return json({error:"The page timed out or blocked automated reading."},504); }
}
