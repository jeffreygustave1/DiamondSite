const MAX_PAGE_BYTES = 900000;
const MAX_TEXT = 7000;

function safePublicUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (!host || host.includes(":") || /^[0-9]{1,3}([.][0-9]{1,3}){3}$/.test(host) || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
        /^(?:127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/.test(host) ||
        host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) return null;
    return url;
  } catch { return null; }
}

function decodeEntities(value) {
  return value.replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
    .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(0x10ffff,Number(n))))
    .replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(Math.min(0x10ffff,parseInt(n,16))));
}

function extractText(html) {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/<[^>]+>/g," ")).replace(/\s+/g," ").trim();
  const cleaned = html.replace(/<!--[\s\S]*?-->/g," ")
    .replace(/<(script|style|noscript|svg|canvas|nav|footer|header|form|aside|dialog|template)[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/article|\/section|\/blockquote|\/tr)[^>]*>/gi,"\n");
  const preferred = cleaned.match(/<(?:main|article)[^>]*>([\s\S]*?)<\/(?:main|article)>/i)?.[1] || cleaned;
  const blocks = preferred.replace(/<[^>]+>/g,"\n").split(/\n+/)
    .map(line=>decodeEntities(line).replace(/[ \t]+/g," ").trim())
    .filter(line=>line.length>=35)
    .filter(line=>!/^(accept all|cookie settings|privacy policy|sign in|subscribe now|advertisement)$/i.test(line));
  const seen = new Set();
  const text = blocks.filter(line=>{const key=line.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;}).join("\n\n");
  return { title, text: text.slice(0,MAX_TEXT) };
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
      return json({url:next.href,title:extracted.title||next.hostname,text:extracted.text,product:extractProductMetadata(raw,next.href,extracted.title)});
    }
    if (!response.ok) return json({error:"The page could not be retrieved."},502);
    const type=(response.headers.get("content-type")||"").toLowerCase();
    if (!type.includes("text/html")&&!type.includes("application/xhtml+xml")&&!type.startsWith("text/plain")) return json({error:"This page is not readable text."},415);
    const raw=await response.text();
    if(raw.length>MAX_PAGE_BYTES)return json({error:"The page is too large to read."},413);
    const extracted=extractText(raw);
    return json({url:url.href,title:extracted.title||url.hostname,text:extracted.text,product:extractProductMetadata(raw,url.href,extracted.title)});
  } catch { return json({error:"The page timed out or blocked automated reading."},504); }
}
