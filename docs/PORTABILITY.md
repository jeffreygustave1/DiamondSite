# DiamondSite infrastructure and portability map

**Status date:** 2026-12-20  
**Scope:** Development branch `build/diamondsite-search-foundation` only.  
**Production protection:** Do not merge this work, change `main`, alter production bindings, or enable production deployments without explicit approval.

This document records the current architecture and the work required to make DiamondSite recoverable outside any single hosting provider. It is an inventory and plan, not a claim that a second environment or disaster-recovery system is already operational.

## 1. What we control

- **Application source:** Git repository `jeffreygustave1/DiamondSite`. The development branch is the working source for this phase.
- **Application behavior:** Frontend, Pages Functions, crawler source, SQL schema, and documentation are stored as source files in Git.
- **Search product direction:** DiamondSite is intended to grow its own crawler and first-party search index. The current public search experience is still an aggregator and is not yet an independent full-web search engine.
- **Data model:** `crawler/schema.sql` defines the crawl allowlist, crawl queue, host policy cache, indexed pages, FTS5 virtual table, and synchronization triggers.

## 2. Current runtime dependencies

| Capability | Current implementation | Dependency / portability note |
|---|---|---|
| Website hosting and Functions | Cloudflare Pages project `diamondsite` | Pages-specific deployment/runtime; frontend can be hosted elsewhere, but Functions need a compatible replacement or migration. |
| Search API | `functions/api/search.js` | Runs as a Pages Function. Uses fetch, URL, Response, and optional D1 binding. |
| Public web/news results | DuckDuckGo HTML endpoint | External upstream dependency. Search may be partial or unavailable if this provider blocks or fails. |
| Supplemental web results | Wikipedia API | External upstream dependency, used when web results are sparse. |
| Image results | Wikimedia Commons API | External upstream dependency for image search. |
| First-party search index | Cloudflare D1 + SQLite FTS5 | Database is provider-managed. Schema is in Git; data export and restore procedures are not yet established. |
| Crawler | Cloudflare Worker `diamondsite-crawler-dev` | Worker runtime and Cron trigger are Cloudflare-specific. Crawler source is in `crawler/worker.js`. |
| Crawl schedule | Worker Cron, every 15 minutes in development | Must be recreated in a replacement scheduler. Production crawling remains disabled. |
| AI request gateway | Pages Function `functions/api/assistant.js` | Depends on a Pages Service Binding named `ASSISTANT`. |
| DiamondChat model execution | Development Worker `diamondsite-assistant-dev` | Uses Cloudflare Workers AI binding `AI` and model `@cf/zai-org/glm-4.7-flash`; model execution is provider-specific. |
| Source control | GitHub repository | External source-control dependency. Keep an independent Git clone or mirror as a recovery copy. |
| Domain and DNS | Current development/production hostname uses Cloudflare Pages | A future custom domain should be registered independently and DNS should be capable of pointing to a non-Cloudflare host. Current domain/DNS failover is not configured. |

## 3. Current data and recovery status

| Asset | Source of truth | Current recovery status |
|---|---|---|
| Application and crawler code | Git development branch | Versioned in Git; independent mirror/clone procedure still needed. |
| D1 schema | `crawler/schema.sql` | Re-creatable from source. |
| Indexed search pages | Development D1 database `diamondsite-dev` | No verified independent export/restore workflow yet. |
| Crawl queue and host policies | Development D1 database `diamondsite-dev` | No verified independent export/restore workflow yet. |
| Worker configuration and bindings | Cloudflare account configuration | Must be documented and recreated; secret values must never be committed to Git. |
| AI model/runtime configuration | Cloudflare Worker and Workers AI binding | Must be replaceable with a second model runtime. |
| DNS/domain settings | Registrar/DNS provider account | Independent failover has not been configured or tested. |

**Important:** A Git repository is not a backup of the live database, secrets, DNS configuration, or deployed runtime settings. A database schema is not a backup of its rows.

## 4. Portability principles

1. Keep business logic separate from Cloudflare-specific adapters wherever practical.
2. Keep the frontend deployable as static assets on more than one host.
3. Define provider-neutral interfaces for search storage, crawl scheduling, object storage, and AI inference.
4. Keep all database schema changes in versioned SQL migrations.
5. Export application data on a recurring schedule to storage outside the primary provider.
6. Keep secrets out of source control; maintain a secure, documented process to recreate them.
7. Pin and document runtime versions and dependencies.
8. Test restore and failover in a separate environment before relying on them.
9. Avoid relying on one DNS provider, one AI model provider, or one data-storage provider for the entire service.
10. Keep the primary and backup environments synchronized without allowing an untested backup to overwrite production data.

## 5. Recommended implementation sequence

### Step A: Inventory and portability boundaries
- Maintain this dependency map as services change.
- Record exact Worker names, bindings, schedules, database IDs, and deployment environments in a private operations record. Never store secret values there.
- Identify Cloudflare-specific APIs and bindings behind replaceable interfaces.

### Step B: Independent source and configuration recovery
- Maintain a local Git clone and a second source mirror.
- Create a sanitized infrastructure manifest with resource names, non-secret settings, deployment steps, and required bindings.
- Document how to recreate each development Worker, Pages Function, database schema, and scheduled task.

### Step C: Independent data backups
- Export D1 tables on a schedule to a separate storage provider or independently controlled server.
- Include `search_pages`, `crawl_queue`, `crawl_domains`, and `host_policies`.
- Verify checksums, retention, encryption, and restore into a clean test database.
- Rebuild FTS5 from restored `search_pages` data and validate result counts and sample searches.
- Keep backups outside the primary Cloudflare account and test that they can be retrieved without Cloudflare.

### Step D: Self-hosted development environment
- Choose hardware only after measuring real CPU, RAM, storage, network, and index-growth needs.
- Set up a Linux host, container runtime, reverse proxy, database, object storage, monitoring, and automated backups.
- Port and test the crawler, search API, and AI gateway in development before considering any live traffic.

### Step E: Disaster recovery and failover
- Operate the independent environment in parallel.
- Establish health checks and a documented manual failover procedure first.
- Add independent DNS control and test switching traffic.
- Define recovery point and recovery time targets before automating failover.
- Test provider-outage scenarios and restoration from independent backups.

## 6. Not yet done

- No physical server has been purchased or configured.
- No self-hosted production or backup runtime exists yet.
- No independent database backup has been verified.
- No second DNS provider or automatic failover is configured.
- No replacement scheduler, D1 adapter, or AI inference provider has been implemented.
- No disaster-recovery drill has been completed.
- No production setting or deployment has been changed by this portability phase.

## 7. Completion standard

DiamondSite should not be described as provider-independent until all critical services can be restored outside the primary provider, independent data backups have passed a restore test, and a failover drill demonstrates that visitors can still use core search when the primary hosting provider is unavailable.
