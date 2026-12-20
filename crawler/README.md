# DiamondSite crawler foundation

This folder contains an opt-in crawler worker and the D1 schema for a future first-party search index. It is separate from the public `/api/search` endpoint.

## Current state

- A dedicated Cloudflare D1 database named `diamondsite-dev` has been created for development (US jurisdiction).
- The schema in `schema.sql` has been applied to that database, including the domain allowlist, crawl queue, host policy cache, page records, FTS5 index, and synchronization triggers.
- Cloudflare Pages project `diamondsite` has a preview-only D1 binding named `DB` pointing to this development database. The production environment has no D1 binding.
- The latest preview deployment was created before the binding was added. A subsequent preview deployment is needed for Pages Functions to receive the new binding.
- The optional `/api/search` local-index integration is present in the development branch. Until the next preview deployment, it continues using public search sources.
- The development crawler Worker `diamondsite-crawler-dev` is deployed, but has no Cron schedule.
- No domains are enabled and no URLs are queued.
- The crawler can discover links across hosts only when each destination hostname is separately enabled in `crawl_domains`; unapproved hosts are ignored.
- It checks and caches `robots.txt`, fails closed when that check cannot be completed, identifies itself, limits page size and crawl depth, and spaces requests to each host.
- It indexes HTML title, description, and bounded body text. It does not execute page scripts or download media.

## Free-tier architecture

1. Cloudflare D1 stores the allowlist, crawl queue, host policy cache, and page records.
2. A separately deployed Worker will run on a conservative Cron schedule only after domain approval.
3. D1 FTS5 provides an initial text-search index.
4. The Pages preview search endpoint can query this index and blend its results with public-source fallbacks.

The crawler starter processes at most three pages per scheduled invocation, caps HTML at 750 KB, caps extracted text at 18,000 characters, and limits crawl depth to four. Cross-domain discovery does not auto-approve new hosts: every hostname must first be added to the allowlist and enabled. Cloudflare's Workers Free D1 allowance currently includes 5 million rows read/day, 100,000 rows written/day, and 5 GB total account storage; exceeding daily read/write limits blocks further queries until reset. Monitor usage before enabling recurring crawling.

## Controlled indexing checklist (not performed)

1. Choose the first domain and confirm you have permission to crawl it.
2. Review its robots policy and applicable site terms.
3. Add the hostname to `crawl_domains` with `enabled=0`.
4. Insert a small number of reviewed seed URLs into `crawl_queue`.
5. Enable the domain only after review.
6. Deploy the Worker separately and configure a conservative Cron schedule only after the first domain and seeds are approved.
7. Monitor storage, CPU, request volume, and errors.

The Pages preview binding is configured as `DB`; do not add the binding to the production environment. The crawler Worker has its own `DB` binding.

Example allowlist/seed setup after the domain is approved:

```sql
INSERT INTO crawl_domains (hostname, enabled) VALUES ('example.org', 0);
INSERT INTO crawl_queue (url, hostname, depth)
VALUES ('https://example.org/', 'example.org', 0);
```

Set `enabled=1` only after the domain has been reviewed. The worker will not crawl a host unless it is explicitly enabled.

## Important limitations

This is a cautious prototype, not a production-grade web crawler. It currently extracts links and text with bounded HTML parsing, supports same-host crawling only, and uses simplified robots matching. Before public launch, it needs a standards-compliant robots parser, stronger canonicalization and duplicate handling, language detection, spam/malware screening, deletion/recrawl policies, query ranking, operational monitoring, and legal/abuse review. Do not treat the index as comprehensive or authoritative.


## DiamondChat assistant panel

The DiamondSite header now includes a Copilot-style DiamondChat AI panel. The UI posts to `/api/assistant`, which uses the same Cloudflare Workers AI model family as the DIAMOND workspace (`@cf/zai-org/glm-4.7-flash`). The endpoint requires a same-origin request, limits prompt/history sizes, and does not persist assistant messages.

**Preview setup still required:** attach a Workers AI binding named `AI` to the DiamondSite Pages preview environment before the assistant can answer. Until that binding is available, the endpoint returns a clear 503 response. No production AI binding is configured.
