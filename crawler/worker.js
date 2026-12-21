const USER_AGENT = "DiamondSiteBot/0.1 (+https://diamondsite.pages.dev/crawler)";
const PAGE_LIMIT = 3;
const BYTE_LIMIT = 750000;
const TEXT_LIMIT = 18000;
const HOST_DELAY = 30000;
const ROBOTS_TTL = 86400000;

function isCrawlable(url) {
  if (url.href.length > 2048) return false;
  const path = decodeURIComponent(url.pathname).toLowerCase();
  if (/^\/(?:wp-login\.php|wp-admin|login|logout|log-in|log-out|signin|sign-in|signup|sign-up|register|account|accounts|auth|oauth|search)(?:\/|$)/i.test(path)) return false;
  if (/\/(?:login|logout|signin|sign-in|signup|sign-up|register|account|accounts|auth|oauth|search)(?:\/|$)/i.test(path)) return false;
  if (/\.(?:pdf|zip|gz|tar|rar|7z|dmg|exe|apk|mp[34]|jpg|jpeg|png|gif|webp|svg|ico|css|js|xml|json)$/i.test(path)) return false;
  if (/\/(?:feed|rss|atom|print|printable|history|edit|diff|oldid|random|api)(?:\/|$)/i.test(path)) return false;
  if (/^\/w\/index\.php$/i.test(path)) return false;
  if (/^\/wiki\/(?:special|talk|user|user_talk|wikipedia|mediawiki|template|template_talk):/i.test(path)) return false;
  for (const key of [...url.searchParams.keys()]) {
    const k = key.toLowerCase();
    if (/^(?:action|oldid|diff|curid|returnto|returntoquery|redlink|veaction|printable|wp[a-z_]+|token|session|sid|logout|redirect|redirect_uri|continue|next|state|code|authuser)$/.test(k)) return false;
    if (/^(?:utm_.+|fbclid|gclid|yclid|mc_cid|mc_eid|_ga|_gl)$/.test(k)) url.searchParams.delete(key);
  }
  return true;
}
function normalize(value, base) {
  try {
    const u = new URL(value, base);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) return null;
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    if ((u.protocol === "https:" && u.port === "443") || (u.protocol === "http:" && u.port === "80")) u.port = "";
    if (!isCrawlable(u)) return null;
    return u.href;
  } catch { return null; }
}
function host(url) { return new URL(url).hostname.toLowerCase(); }
function decode(value) {
  return value.replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">");
}
async function limitedText(response, max) {
  if (Number(response.headers.get("content-length") || 0) > max) throw Error("page_too_large");
  if (!response.body) return "";
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let bytes = 0, result = "";
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    bytes += part.value.byteLength;
    if (bytes > max) { await reader.cancel(); throw Error("page_too_large"); }
    result += decoder.decode(part.value, {stream:true});
  }
  return result + decoder.decode();
}
function extract(html, pageUrl) {
  const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/<[^>]+>/g," "))
    .replace(/\s+/g," ").trim().slice(0,300);
  const descriptionRaw = html.match(/<meta\s+[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1]
    || html.match(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*name=["']description["']/i)?.[1] || "";
  const description = decode(descriptionRaw).replace(/\s+/g," ").trim().slice(0,600);
  const robotsMeta = html.match(/<meta\s+[^>]*name=["'](?:robots|googlebot|diamondsitebot)["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1]
    || html.match(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*name=["'](?:robots|googlebot|diamondsitebot)["'][^>]*>/i)?.[1] || "";
  const noindex = /(?:^|[,;\s])noindex(?:$|[,;\s])/i.test(robotsMeta);
  const nofollow = /(?:^|[,;\s])nofollow(?:$|[,;\s])/i.test(robotsMeta);
  const canonicalRaw = html.match(/<link\s+[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1]
    || html.match(/<link\s+[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["']/i)?.[1];
  const canonicalCandidate = normalize(canonicalRaw || pageUrl,pageUrl) || pageUrl;
  const canonicalUrl = host(canonicalCandidate) === host(pageUrl) ? canonicalCandidate : pageUrl;
  const body = html.replace(/<(script|style|noscript|svg|template)[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<!--[\s\S]*?-->/g," ").replace(/<(nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<[^>]+>/g," ");
  const bodyText = decode(body).replace(/\s+/g," ").trim().slice(0,TEXT_LIMIT);
  const candidates = [], seen = new Set(), re = /<a\s+[^>]*href=["']([^"'#]+)["'][^>]*>/gi;
  let match;
  while ((match = re.exec(html)) && candidates.length < 160) {
    const link = normalize(decode(match[1]),pageUrl);
    if (!link || seen.has(link)) continue;
    seen.add(link);
    const tail = html.slice(re.lastIndex,re.lastIndex+500).match(/^([\s\S]*?)<\/a\s*>/i)?.[1] || "";
    const label = decode(tail.replace(/<[^>]*>/g," ")).replace(/\s+/g," ").trim().toLowerCase();
    const target = new URL(link), path = target.pathname.toLowerCase();
    let score = 0;
    if (/\/wiki\/[^/:?#]+$/.test(path)) score += 12;
    if (/\/docs\//.test(path) || /\/documentation\//.test(path)) score += 10;
    if (label.length >= 8) score += 2;
    if (/^(?:about|contact|help|community|privacy|terms|donate|login|sign in|create account|recent changes|special pages)$/.test(label)) score -= 12;
    score -= Math.max(0,path.split("/").filter(Boolean).length-5);
    candidates.push({link,score});
  }
  candidates.sort((a,b)=>b.score-a.score || a.link.localeCompare(b.link));
  const links = candidates.slice(0,40).map(item=>item.link);
  const metaValue = (key) => {
    const patterns = [
      new RegExp("<meta\\s+[^>]*(?:property|name|itemprop)=['\"]" + key + "['\"][^>]*content=['\"]([^'\"]+)['\"][^>]*>", "i"),
      new RegExp("<meta\\s+[^>]*content=['\"]([^'\"]+)['\"][^>]*(?:property|name|itemprop)=['\"]" + key + "['\"][^>]*>", "i")
    ];
    for (const pattern of patterns) { const value = html.match(pattern)?.[1]; if (value) return decode(value).trim(); }
    return "";
  };
  const assetCandidates = [];
  const addAsset = (raw,alt="") => {
    if (!raw || assetCandidates.length >= 10) return;
    try {
      const u = new URL(decode(raw),pageUrl);
      if (!["http:","https:"].includes(u.protocol) || u.username || u.password || u.href.length > 2048) return;
      if (/\.(?:svg|ico)(?:$|[?#])/i.test(u.href)) return;
      if (!assetCandidates.some(item=>item.url===u.href)) assetCandidates.push({url:u.href,title:decode(alt).replace(/\s+/g," ").trim().slice(0,180)});
    } catch {}
  };
  addAsset(metaValue("og:image"),metaValue("og:image:alt"));
  addAsset(metaValue("twitter:image"),metaValue("twitter:image:alt"));
  const imageSource = html.match(/<link\s+[^>]*rel=['"]image_src['"][^>]*href=['"]([^'"]+)['"][^>]*>/i)?.[1]
    || html.match(/<link\s+[^>]*href=['"]([^'"]+)['"][^>]*rel=['"]image_src['"][^>]*>/i)?.[1];
  addAsset(imageSource,title);
  const imageTags = html.match(/<img\b[^>]*>/gi) || [];
  for (const tag of imageTags) {
    const raw = tag.match(/\b(?:src|data-src)=['"]([^'"]+)['"]/i)?.[1];
    const alt = tag.match(/\balt=['"]([^'"]*)['"]/i)?.[1] || title;
    addAsset(raw,alt);
    if (assetCandidates.length >= 10) break;
  }
  const articleType = (metaValue("og:type") + " " + metaValue("article:section") + " " + (html.match(/"@type"\s*:\s*"(NewsArticle|Article|BlogPosting)"/i)?.[1] || "")).toLowerCase();
  const article = /article|news|blogposting/.test(articleType);
  const dateRaw = metaValue("article:published_time") || metaValue("datepublished") || metaValue("date");
  let publishedAt = null;
  if (dateRaw && Number.isFinite(Date.parse(dateRaw))) publishedAt = new Date(dateRaw).toISOString();
  return {title,description,canonicalUrl,bodyText,links,noindex,nofollow,assets:assetCandidates,article,publishedAt};
}
function allows(robots,url) {
  let applies = false;
  const rules = [];
  for (const raw of String(robots || "").split(/\r?\n/)) {
    const line = raw.split("#")[0].trim(), colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0,colon).trim().toLowerCase(), value = line.slice(colon+1).trim();
    if (key === "user-agent") applies = value === "*" || value.toLowerCase() === "diamondsitebot";
    else if (applies && (key === "allow" || key === "disallow") && value) rules.push({key,value});
  }
  const target = new URL(url), path = target.pathname + target.search;
  rules.sort((a,b)=>b.value.length-a.value.length);
  const match = rules.find(rule=>path.startsWith(rule.value));
  return !match || match.key === "allow";
}
async function robotsFor(env,hostname) {
  const old = await env.DB.prepare("SELECT robots_body,robots_checked_at FROM host_policies WHERE hostname=?").bind(hostname).first();
  if (old?.robots_checked_at && Date.now()-Date.parse(old.robots_checked_at)<ROBOTS_TTL) return old.robots_body || "";
  let body = "";
  try {
    const r = await fetch("https://"+hostname+"/robots.txt",{headers:{"User-Agent":USER_AGENT},signal:AbortSignal.timeout(5000),redirect:"manual"});
    if (r.status===200) body = (await limitedText(r,100000)).slice(0,100000);
    else if (r.status>=300 && r.status<400) body = "User-agent: *\nDisallow: /";
  } catch { body = "User-agent: *\nDisallow: /"; }
  await env.DB.prepare("INSERT INTO host_policies(hostname,robots_body,robots_checked_at,next_allowed_at) VALUES(?,?,?,?) ON CONFLICT(hostname) DO UPDATE SET robots_body=excluded.robots_body,robots_checked_at=excluded.robots_checked_at")
    .bind(hostname,body,new Date().toISOString(),new Date().toISOString()).run();
  return body;
}
async function digest(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
  return Array.from(bytes).map(x=>x.toString(16).padStart(2,"0")).join("");
}
async function crawl(env,item) {
  const url = normalize(item.url);
  if (!url) throw Error("invalid_url");
  const hostname = host(url);
  const allowed = await env.DB.prepare("SELECT enabled FROM crawl_domains WHERE hostname=?").bind(hostname).first();
  if (!allowed?.enabled) throw Error("domain_not_allowlisted");
  if (!allows(await robotsFor(env,hostname),url)) {
    await env.DB.prepare("UPDATE crawl_queue SET status='skipped',last_error='blocked_by_robots',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(item.id).run();
    return;
  }
  const policy = await env.DB.prepare("SELECT next_allowed_at FROM host_policies WHERE hostname=?").bind(hostname).first();
  const waitUntil = Date.parse(policy?.next_allowed_at || "");
  if (Number.isFinite(waitUntil) && waitUntil>Date.now()) {
    await env.DB.prepare("UPDATE crawl_queue SET status='queued',next_fetch_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(new Date(waitUntil).toISOString(),item.id).run();
    return;
  }
  await env.DB.prepare("UPDATE host_policies SET next_allowed_at=?,last_fetch_at=? WHERE hostname=?")
    .bind(new Date(Date.now()+HOST_DELAY).toISOString(),new Date().toISOString(),hostname).run();
  const response = await fetch(url,{headers:{"User-Agent":USER_AGENT,"Accept":"text/html,application/xhtml+xml"},redirect:"manual",signal:AbortSignal.timeout(8000)});
  if (response.status >= 300 && response.status < 400) throw Error("redirect_blocked");
  const finalUrl = normalize(response.url || url);
  if (!finalUrl || host(finalUrl)!==hostname) throw Error("cross_host_redirect_blocked");
  if (!response.ok) throw Error("http_"+response.status);
  if (/\bnoindex\b/i.test(response.headers.get("x-robots-tag") || "")) {
    await env.DB.prepare("UPDATE crawl_queue SET status='skipped',last_error='blocked_by_x_robots_tag',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(item.id).run();
    return;
  }
  const type = (response.headers.get("content-type") || "").toLowerCase();
  if (!type.includes("text/html") && !type.includes("application/xhtml+xml")) throw Error("not_html");
  const doc = extract(await limitedText(response,BYTE_LIMIT),finalUrl);
  if (doc.noindex) {
    await env.DB.prepare("UPDATE crawl_queue SET status='skipped',last_error='blocked_by_meta_noindex',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(item.id).run();
    return;
  }
  if (!doc.title && !doc.bodyText) throw Error("empty_document");
  const hash = await digest(doc.title+"\n"+doc.description+"\n"+doc.bodyText);
  await env.DB.prepare("INSERT INTO search_pages(url,canonical_url,hostname,title,description,body_text,http_status,content_hash,fetched_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(canonical_url) DO UPDATE SET url=excluded.url,hostname=excluded.hostname,title=excluded.title,description=excluded.description,body_text=excluded.body_text,http_status=excluded.http_status,content_hash=excluded.content_hash,fetched_at=excluded.fetched_at")
    .bind(finalUrl,doc.canonicalUrl,hostname,doc.title,doc.description,doc.bodyText,response.status,hash,new Date().toISOString()).run();
  await env.DB.prepare("DELETE FROM search_assets WHERE page_url=?").bind(doc.canonicalUrl).run();
  for (const asset of doc.assets) {
    await env.DB.prepare("INSERT OR IGNORE INTO search_assets(image_url,page_url,hostname,title,description,fetched_at) VALUES(?,?,?,?,?,?)")
      .bind(asset.url,doc.canonicalUrl,hostname,asset.title || doc.title,doc.description,new Date().toISOString()).run();
  }
  if (doc.article) {
    await env.DB.prepare("INSERT INTO search_news(page_url,hostname,title,description,published_at,fetched_at) VALUES(?,?,?,?,?,?) ON CONFLICT(page_url) DO UPDATE SET hostname=excluded.hostname,title=excluded.title,description=excluded.description,published_at=excluded.published_at,fetched_at=excluded.fetched_at")
      .bind(doc.canonicalUrl,hostname,doc.title,doc.description,doc.publishedAt,new Date().toISOString()).run();
  } else {
    await env.DB.prepare("DELETE FROM search_news WHERE page_url=?").bind(doc.canonicalUrl).run();
  }
  // Follow links only when their destination host has been explicitly approved.
  // This allows a reviewed multi-domain frontier without silently expanding the crawl.
  if (!doc.nofollow) for (const link of doc.links.slice(0,40)) {
    const destinationHost = host(link);
    const approved = await env.DB.prepare("SELECT enabled FROM crawl_domains WHERE hostname=?").bind(destinationHost).first();
    if (!approved?.enabled) continue;
    await env.DB.prepare("INSERT OR IGNORE INTO crawl_queue(url,hostname,depth) VALUES(?,?,?)").bind(link,destinationHost,item.depth+1).run();
  }
  await env.DB.prepare("UPDATE crawl_queue SET status='indexed',last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(item.id).run();
}
async function runBatch(env) {
  if (!env.DB) throw Error("Missing D1 binding: DB");
  // Recover jobs abandoned by a terminated invocation so the crawl frontier cannot stall.
  await env.DB.prepare("UPDATE crawl_queue SET status='queued',last_error='recovered_stale_fetch',updated_at=CURRENT_TIMESTAMP WHERE status='fetching' AND updated_at < datetime('now','-20 minutes')").run();
  const batch = await env.DB.prepare("SELECT q.id,q.url,q.hostname,q.depth FROM crawl_queue q JOIN crawl_domains d ON d.hostname=q.hostname WHERE q.status='queued' AND q.depth<=4 AND q.next_fetch_at<=CURRENT_TIMESTAMP AND d.enabled=1 AND q.id=(SELECT q2.id FROM crawl_queue q2 WHERE q2.hostname=q.hostname AND q2.status='queued' AND q2.depth<=4 AND q2.next_fetch_at<=CURRENT_TIMESTAMP ORDER BY q2.depth,q2.id LIMIT 1) ORDER BY q.depth,CASE WHEN q.url LIKE '%/wiki/%' AND q.url NOT LIKE '%/wiki/%:%' THEN 0 WHEN q.url LIKE '%/docs/%' OR q.url LIKE '%/documentation/%' THEN 0 ELSE 1 END,q.id LIMIT ?")
    .bind(PAGE_LIMIT).all();
  let claimed = 0;
  for (const item of batch.results || []) {
    const claim = await env.DB.prepare("UPDATE crawl_queue SET status='fetching',attempts=attempts+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='queued'").bind(item.id).run();
    if (!claim.meta?.changes) continue;
    claimed++;
    try { await crawl(env,item); }
    catch (error) {
      const reason = String(error?.message || "crawl_failed").slice(0,180);
      const permanent = ["blocked_by_robots","domain_not_allowlisted","invalid_url","not_html","page_too_large","redirect_blocked","cross_host_redirect_blocked"].includes(reason) || item.attempts + 1 >= 5;
      await env.DB.prepare("UPDATE crawl_queue SET status=?,last_error=?,next_fetch_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(permanent ? "failed" : "queued",reason,new Date(Date.now()+3600000).toISOString(),item.id).run();
    }
  }
  return { claimed };
}
function sameSecret(a,b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export default {
  async scheduled(_event,env,ctx) { ctx.waitUntil(runBatch(env)); },
  async fetch(request,env) {
    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== "/run") return new Response("Not found.",{status:404});
    if (!env.TRIGGER_TOKEN || !sameSecret(request.headers.get("Authorization") || "", "Bearer " + env.TRIGGER_TOKEN)) {
      return new Response("Unauthorized.",{status:401});
    }
    try {
      const result = await runBatch(env);
      const queue = await env.DB.prepare("SELECT status,COUNT(*) AS count FROM crawl_queue GROUP BY status ORDER BY status").all();
      return Response.json({ok:true,...result,queue:queue.results || []},{headers:{"Cache-Control":"no-store"}});
    } catch {
      return Response.json({error:"Crawler batch failed."},{status:500,headers:{"Cache-Control":"no-store"}});
    }
  }
};
