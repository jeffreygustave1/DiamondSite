# Independent licensed metadata discovery catalog (isolated native artifact)
This is a corpus growth tool, not an activated production search endpoint or an
internet-wide crawler. It imports only allowed public catalog metadata from
operator-downloaded files into a new private SQLite FTS5 database. It stores no
queries, private URLs, account data, book content, abstracts, media, or author
fields; sources are not crawled. Catalog links are fixed by provider and ID.
The original web crawler protection remains untouched.

Sources:
- [GeoNames bulk gazetteer](https://www.geonames.org/export/), [CC BY 4.0 extract notice](https://download.geonames.org/export/dump/readme.txt).
  Allowlisted country extracts; only place name, broad public feature class,
  country and provider ID, not coordinates, alternate names or personal details.
  Official file snapshots must be refreshed and superseded, including deletions.
  Attribution is included with individual result snippets.
- [Project Gutenberg catalog feed](https://www.gutenberg.org/cache/epub/feeds/),
  [catalog data public-domain permission](https://dev.gutenberg.org/policy/robot_access.html).
  Only text catalog metadata, not ebook or audiovisual files. No direct robot
  scraping of the website. The result is a catalog link, not copyright clearance
  for a work or its download.

Run with Python 3.12+, SQLite FTS5 and explicit downloaded archives:
  python3 catalog.py build /private/new-catalog.sqlite pg_catalog.csv.gz HT.zip FR.zip CA.zip GB.zip
  python3 catalog.py search /private/new-catalog.sqlite 'ocean' --page 2

Build checks source schemas, unique provider IDs/URLs, transfer and inflation
limits (32 MiB compressed, 160 MiB declared inflated), 180 second build,
1,000,000 row ceiling, 512 MiB database limit and atomic no-overwrite output.
Only committed rows count. For production, add a signed operator source manifest,
freshness/deletion review, isolated catalog worker and an authorization-aware
merge with the original relevance and publisher-diversity path. Catalog result
counts are *exact matches in that particular local catalog*, not web-wide
results. At two seconds, return unknown/partial rather than invent a count.
Never market a million total catalog records as a million matches for every
query. Source diversity, freshness, removal and relevance must pass before live
aggregation. No production D1 writes, paid provider or API request loops.

The additional source registry supports NASA and Roblox Creator Hub public
XML URL sitemaps. Both hosts' robots policies were reviewed. The importer
uses public URLs and slug-derived labels only, never fetches any listed page,
rejects account/private, numeric URL query parameters, provider mismatch,
non-English localized duplicates and unsafe XML. It names each source and
does not claim a page description was scraped.

`merge.py` verifies physical private source shards have no cross-shard URL
overlap at startup, then combines exact per-catalog FTS match counts within a
bounded visible candidate window with round-robin publisher diversity. More
matching records than that window is explicitly marked `windowLimited`.
`serve.py` provides a local-only anonymous read API at
`127.0.0.1:<port>/api/discovery/search?q=...`. It does not accept cookies or
authorization or external origins. The original native web results remain a
separate section, with exact duplicate display URLs removed from supplemental
metadata links. No production listener or public relay is enabled here.

Static browser discovery path: a local small proof (`static_probe.py`) computes
hash-bucketed postings and compressed document blocks without publishing files.
The 11,364-record NASA/Roblox proof measured 256 term buckets / 526,646 B and
89 document buckets / 305,632 B (gzip). The specific Roblox Luau query matched
48 links exactly and would fetch about 23 KB postings + 6 KB document blocks
for 20 display records. This is a size proof, not a browser ranking implementation.
Cloudflare's [official Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
are 20,000 assets per Free site and 25 MiB per asset. The 1.2M corpus would need
separately measured posting term distributions, adaptive buckets/chunk sizes,
unique source merges, a browser decoder and ranking evaluation before any upload.
Avoid posting full query strings to a new gateway; static asset access patterns
may still reveal likely searched terms to the hosting network, even with hashed
bucket IDs. Do not promise anonymous traffic from this proof or activate an
unreviewed relay, add paid infrastructure, or replace original web search.
