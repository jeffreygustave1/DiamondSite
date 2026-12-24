# DiamondSite

DiamondSite is a privacy-conscious search interface designed to make public information easier to discover and reduce dependence on a single provider.

## Current MVP

- Responsive homepage with Web, News, and Images categories.\n- Copilot-style DiamondChat AI side panel in the top-right header.
- Web results from DuckDuckGo HTML search, with Wikipedia search results added when web results are sparse.
- News results requested from DuckDuckGo's news search view.
- Image discovery through the Wikimedia Commons API.
- Server-side Cloudflare Pages Functions at `/api/search` and `/api/assistant`.
- Bounded query/result sizes, provider timeouts, and graceful handling of upstream failures.
- No account is required, and the application does not intentionally persist search queries.

## Important limitation

This MVP is **not** an independent, full-web search index. Web and news discovery currently depend on third-party public sources. Wikipedia is an additional source for web queries, and Wikimedia Commons provides image results. If an upstream provider is unavailable, that category may return partial or no results.

## Roadmap to independence

A genuinely independent search engine needs its own crawler and index. A later phase would require:

1. A crawl scheduler and respectful crawler that follows robots.txt and rate limits.
2. URL canonicalization, duplicate detection, and content extraction.
3. A searchable index and storage strategy with resource limits.
4. Ranking, freshness signals, and safe handling of spam and malicious pages.
5. Monitoring and fallback behavior for the crawler and index itself.

That infrastructure is not included in this first foundation.

## DiamondChat AI panel\n\nThe top-right DiamondChat AI panel posts to `/api/assistant` and is designed to use the same Workers AI model family as the DIAMOND workspace. The preview Pages environment still needs a Workers AI binding named `AI`; until configured, the endpoint returns a clear unavailable response. Assistant prompts are not intentionally persisted.\n\n## Cloudflare Pages

The project is connected to the `jeffreygustave1/DiamondSite` GitHub repository as the Cloudflare Pages project `diamondsite` at [diamondsite.pages.dev](https://diamondsite.pages.dev). The production branch is `main`; preview deployments are enabled for branches, while automatic production deployments are disabled.

Use the repository root as the build output directory with no build command. The `functions/` directory provides the `/api/search` endpoint.

No production deployment, paid service, or external account configuration is included in this repository change.

## DiamondChat preview architecture

The development preview calls the dedicated `diamondsite-assistant-dev` Worker through a Pages Service Binding named `ASSISTANT`. The Worker uses a Workers AI binding named `AI`; it is not exposed through a public workers.dev hostname. The Pages service binding is configured for preview only. Production remains unbound until separately approved.

## Infrastructure portability

See [docs/PORTABILITY.md](docs/PORTABILITY.md) for the current provider-dependency inventory, recovery status, and staged plan for self-hosting and disaster recovery. This is a planning document; independent backups and failover are not yet operational.

## Shared assistant controls

The common composer GIF, screen-sharing control labels, and styling load from `https://diamondchat.pages.dev/diamond-ai-controls.js`. Update that shared asset rather than forking these controls per product. Browser tab capture still requires the browser's own source picker; live observation needs no additional DIAMOND-specific confirmation after the member selects a tab.
