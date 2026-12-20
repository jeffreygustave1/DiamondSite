# DiamondSite crawler foundation

This folder contains an opt-in crawler worker and the D1 schema for a future first-party search index. It is separate from the public `/api/search` endpoint.

## Current state

- The existing Pages preview still uses public search sources.
- This worker is source code only. It is not deployed or scheduled.
- No D1 database has been created or modified.
- No domains are enabled and no URLs are queued by default.
- The crawler only follows same-host links from domains explicitly enabled in `crawl_domains`.
- It checks and caches `robots.txt`, fails closed when that check cannot be completed, identifies itself, limits page size and crawl depth, and spaces requests to each host.
- It indexes HTML title, description, and bounded body text. It does not execute page scripts or download media.

## Planned free-tier architecture

1. Cloudflare D1 stores the allowlist, crawl queue, host policy cache, and page records.
2. A separately deployed Worker runs on a conservative Cron schedule.
3. D1 FTS5 provides an initial text-search index.
4. The Pages search endpoint can later query this index and blend its results with clearly labeled public-source fallbacks.

This starter processes at most three pages per scheduled invocation, caps HTML at 750 KB, caps extracted text at 18,000 characters, and limits crawl depth to four. Confirm current Cloudflare free-tier quotas before enabling recurring crawling.

## Setup checklist (not performed)

1. Create a dedicated D1 database for DiamondSite.
2. Apply `schema.sql` to that database.
3. Configure the Worker D1 binding named `DB`.
4. Deploy this worker separately from the Pages project.
5. Add only domains you have permission to crawl to `crawl_domains`, initially with `enabled=0`.
6. Insert a small number of reviewed seed URLs into `crawl_queue`.
7. Enable a domain only after reviewing its robots policy and applicable site terms.
8. Configure a conservative Cron schedule and monitor storage, CPU, request volume, and errors.
9. Configure the optional Pages D1 binding named `DB`; the web search endpoint will then query the local FTS5 index first and retain public-source fallback.

Example allowlist/seed setup after the database exists:

```sql
INSERT INTO crawl_domains (hostname, enabled) VALUES ('example.org', 0);
INSERT INTO crawl_queue (url, hostname, depth)
VALUES ('https://example.org/', 'example.org', 0);
```

Set `enabled=1` only after the domain has been reviewed. The worker will not crawl a host unless it is explicitly enabled.

## Important limitations

This is a cautious prototype, not a production-grade web crawler. It currently extracts links and text with bounded HTML parsing, supports same-host crawling only, and uses simplified robots matching. Before public launch, it needs a standards-compliant robots parser, stronger canonicalization and duplicate handling, language detection, spam/malware screening, deletion/recrawl policies, query ranking, operational monitoring, and legal/abuse review. Do not treat the index as comprehensive or authoritative.
