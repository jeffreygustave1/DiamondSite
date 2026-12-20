# DiamondSite crawler foundation

This folder contains an opt-in crawler worker and the D1 schema for a future first-party search index. It is separate from the public `/api/search` endpoint.

## Current state

- A dedicated Cloudflare D1 database named `diamondsite-dev` has been created for development (US jurisdiction).
- The schema in `schema.sql` has been applied to that database, including the domain allowlist, crawl queue, host policy cache, page records, FTS5 index, and synchronization triggers.
- Cloudflare Pages project `diamondsite` has a preview-only D1 binding named `DB` pointing to this development database. The production environment has no D1 binding.
- The latest preview deployment was created before the binding was added. A subsequent preview deployment is needed for Pages Functions to receive the new binding.
- The optional `/api/search` local-index integration is present in the development branch. Until the next preview deployment, it continues using public search sources.
- The development crawler Worker `diamondsite-crawler-dev` is deployed with a 15-minute Cron schedule. Production has not been changed.
- Five development hostnames are currently enabled: `en.wikipedia.org`, `developer.mozilla.org`, `docs.github.com`, `developers.cloudflare.com`, and `www.nasa.gov`. No other hostname is approved.
- The crawler follows links only when their destination hostname is already enabled in `crawl_domains`; discovering a link never approves a new host.
- It checks and caches `robots.txt`, fails closed when that check cannot be completed, identifies itself, limits page size and crawl depth, and spaces requests to each host.
- URL filtering rejects account/authentication, search, edit/history, special-page, API, feed, and common non-HTML asset routes. Tracking parameters are removed. Wikipedia's `/w/index.php` action routes are excluded.
- Link discovery scores likely article and documentation pages ahead of administrative/navigation links. The batch selector also prioritizes article and documentation URLs within the same crawl depth.
- It indexes HTML title, description, and bounded body text. It does not execute page scripts or download media.

## Free-tier architecture

1. Cloudflare D1 stores the allowlist, crawl queue, host policy cache, and page records.
2. The development Worker runs at most once every 15 minutes; production crawling remains disabled.
3. D1 FTS5 provides an initial text-search index.
4. The Pages preview search endpoint can query this index and blend its results with public-source fallbacks.

The crawler processes at most three pages per scheduled invocation, caps HTML at 750 KB, caps extracted text at 18,000 characters, and limits crawl depth to four. It runs every 15 minutes in development. Cross-domain discovery does not auto-approve new hosts: every hostname must first be added to the allowlist and enabled. Keep monitoring D1 reads/writes and Worker usage as the index grows.

## Current crawl guardrails

- Maximum three pages per scheduled invocation.
- 750 KB maximum HTML response and 18,000 characters of extracted text per page.
- Maximum crawl depth of four.
- At least 30 seconds between requests to the same hostname.
- Maximum 40 prioritized outgoing links queued from one page.
- HTTP(S) only, bounded URL length, manual redirects, and no cross-host redirect following.
- Existing queued account/action/special-page URLs were marked skipped when the URL filter was introduced. The rows remain in D1 for auditability.

The Pages preview binding is configured as `DB`; do not add the binding to the production environment. The crawler Worker has its own `DB` binding.

Example allowlist/seed setup after the domain is approved:

```sql
INSERT INTO crawl_domains (hostname, enabled) VALUES ('example.org', 0);
INSERT INTO crawl_queue (url, hostname, depth)
VALUES ('https://example.org/', 'example.org', 0);
```

Set `enabled=1` only after the domain has been reviewed. The worker will not crawl a host unless it is explicitly enabled.

## Important limitations

This is a cautious development prototype, not a production-grade web crawler. It extracts links and text with bounded HTML parsing, can follow links across the five explicitly approved hosts, and uses simplified robots matching. Before public launch, it needs a standards-compliant robots parser, stronger canonicalization and duplicate handling, language detection, spam/malware screening, deletion/recrawl policies, query ranking, operational monitoring, and legal/abuse review. Do not treat the index as comprehensive or authoritative.


## DiamondChat assistant panel

The DiamondSite header now includes a Copilot-style DiamondChat AI panel. The UI posts to `/api/assistant`, which uses the same Cloudflare Workers AI model family as the DIAMOND workspace (`@cf/zai-org/glm-4.7-flash`). The endpoint requires a same-origin request, limits prompt/history sizes, and does not persist assistant messages.

**Preview setup still required:** attach a Workers AI binding named `AI` to the DiamondSite Pages preview environment before the assistant can answer. Until that binding is available, the endpoint returns a clear 503 response. No production AI binding is configured.
