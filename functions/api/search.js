const MAX_QUERY_LENGTH = 180;
const MAX_RESULTS = 12;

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

async function fetchDuckDuckGo(query, kind) {
  const url = new URL("https://html.duckduckgo.com/html/");
  url.searchParams.set("q", query);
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

async function fetchBing(query, kind) {
  const endpoint = kind === "news" ? "https://www.bing.com/news/search" : "https://www.bing.com/search";
  const url = new URL(endpoint);
  url.searchParams.set("format", "rss");
  url.searchParams.set("q", query);
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; DiamondSite/0.1; +https://diamondsite.pages.dev)", "Accept": "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Bing search returned " + response.status);
  const xml = await response.text();
  const items = xml.match(/<item(?:\\s[^>]*)?>[\\s\\S]*?<\\/item>/gi) || [];
  return items.slice(0, MAX_RESULTS).map(item => {
    const rawUrl = xmlValue(item, "link");
    const url = safeHttpUrl(rawUrl);
    if (!url) return null;
    return {
      title: xmlValue(item, "title") || new URL(url).hostname,
      url,
      displayUrl: new URL(url).hostname,
      snippet: xmlValue(item, "description"),
      source: kind === "news" ? "Bing News" : "Bing"
    };
  }).filter(Boolean);
}

async function fetchWikipedia(query) {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({ action: "query", list: "search", srsearch: query, srlimit: "6", format: "json", origin: "*" });
  const response = await fetch(url, { headers: { "User-Agent": "DiamondSite/0.1 (public search project)" }, signal: AbortSignal.timeout(5500) });
  if (!response.ok) throw new Error("Wikipedia returned " + response.status);
  const data = await response.json();
  return (data.query?.search || []).map(item => ({
    title: cleanText(item.title),
    url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(item.title.replace(/ /g, "_")),
    displayUrl: "en.wikipedia.org",
    snippet: cleanText(item.snippet),
    source: "Wikipedia"
  }));
}

async function fetchCommons(query) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrnamespace: "6",
    gsrlimit: String(MAX_RESULTS), prop: "imageinfo", iiprop: "url",
    iiurlwidth: "640", format: "json", origin: "*"
  });
  const response = await fetch(url, { headers: { "User-Agent": "DiamondSite/0.1 (public image search)" }, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error("Wikimedia Commons returned " + response.status);
  const data = await response.json();
  return Object.values(data.query?.pages || {}).map(page => {
    const info = page.imageinfo?.[0] || {};
    return { title: cleanText(page.title.replace(/^File:/, "")), thumbnail: safeHttpUrl(info.thumburl || info.url), pageUrl: "https://commons.wikimedia.org/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")) };
  }).filter(item => item.thumbnail && item.pageUrl);
}

async function fetchLocalIndex(env, query) {
  if (!env?.DB) return [];
  const terms = query.match(/[\p{L}\p{N}_-]+/gu) || [];
  if (!terms.length) return [];
  const matchQuery = terms.slice(0, 8).map(term => '"' + term.replace(/"/g, '""') + '"').join(" AND ");
  try {
    const found = await env.DB.prepare(
      "SELECT p.title, p.url, p.hostname, snippet(search_pages_fts, 2, '', '', ' … ', 22) AS excerpt " +
      "FROM search_pages_fts JOIN search_pages p ON p.id = search_pages_fts.rowid " +
      "WHERE search_pages_fts MATCH ? ORDER BY bm25(search_pages_fts) LIMIT ?"
    ).bind(matchQuery, MAX_RESULTS).all();
    return (found.results || []).map(item => ({
      title: cleanText(item.title) || item.hostname,
      url: safeHttpUrl(item.url),
      displayUrl: item.hostname,
      snippet: cleanText(item.excerpt || ""),
      source: "DiamondSite Index"
    })).filter(item => item.url);
  } catch {
    // A missing or not-yet-migrated index must not take public search offline.
    return [];
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().slice(0, MAX_QUERY_LENGTH);
  const kind = url.searchParams.get("kind") || "web";
  if (!query) return Response.json({ error: "Enter a search term." }, { status: 400 });
  if (!["web", "news", "images"].includes(kind)) return Response.json({ error: "Unsupported search category." }, { status: 400 });

  if (kind === "images") {
    try {
      const results = await fetchCommons(query);
      return Response.json({ results, sources: ["Wikimedia Commons"], notice: results.length + " image results · Wikimedia Commons" }, { headers: { "Cache-Control": "public, max-age=120" } });
    } catch {
      return Response.json({ results: [], sources: [], notice: "Image search is temporarily unavailable. Please try again." });
    }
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

  // Real web pages are the primary results. Use a second independent provider
  // when the first provider blocks the request or returns an empty page.
  try {
    const publicResults = await fetchDuckDuckGo(query, kind);
    if (publicResults.length) {
      sources.push(kind === "news" ? "DuckDuckGo News" : "DuckDuckGo");
      appendUnique(publicResults);
    }
  } catch {}

  if (results.length < 8) {
    try {
      const bingResults = await fetchBing(query, kind);
      if (bingResults.length) {
        sources.push(kind === "news" ? "Bing News" : "Bing");
        appendUnique(bingResults);
      }
    } catch {}
  }

  // The independent index is a supplement, never a replacement for live web results.
  if (kind === "web" && results.length < 5) {
    appendUnique(await fetchLocalIndex(env, query));
    if (results.some(item => item.source === "DiamondSite Index")) sources.push("DiamondSite Index");
  }

  // Do not silently turn ordinary web searches into Wikipedia-only results.
  // Wikipedia can be visited through a normal search result when relevant,
  // but it is not used as the emergency search provider.

  results = results.slice(0, MAX_RESULTS);
  const notice = results.length
    ? results.length + " results · " + sources.join(" + ")
    : "No results available right now. Public search providers may be unavailable.";
  return Response.json({ results, sources, notice }, { headers: { "Cache-Control": "public, max-age=60" } });
}
