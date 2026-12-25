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

## Full static prototype and release preparation

Measured private static build of three zero-overlap source shards:
1,198,908 unique records; 2,710 files, 27,495,134 gzip payload bytes plus
30,699-byte manifest, largest asset 138,896 bytes. Delta-varint postings are
gzip-compressed; each browser search loads bounded hashed token buckets and
document blocks, not the whole catalog. Plain static paths never contain the
raw query; asset access can still reveal likely search terms to the hosting
network. No cookies, referrers or external request origin are needed for the
catalog. InPrivate is excluded. Unsupported browsers or failed/partial static
loads leave the existing ordinary web results untouched.

The exact source and artifact are separate: **do not put SQLite, source
archives, complete static corpus, checksums of private user files or keys into
public Git**. The checked artifact manifest hash is
`26cd9958bf31b538314b65f7e22420f7cde8fface65aeca51e295a070956f0ee`;
the sorted per-file SHA256 list digest is
`6b46bdd6e3feb21b8a80803efa63b84e0d0a02b2954d26e4495ef46731c60ff0`.
Use `package-release.sh REPO COMMIT PRIVATE_ARTIFACT CHECKSUM_LIST NEW_STAGE`
to produce a fresh package (public/ assets and original functions/). This step
is local, not a deployment. A reviewed production step would then use the
existing authorized DiamondSite Pages project deploy mechanism and its exact
current production branch/Functions bindings; validate project and branch
before upload, don't create a paid project or change D1. A native build must
package only these exact assets. Validate all 2,710 hash receipts, original
production identity and Community Chat sessions, Christmas assets, and actual
public web + catalog browser results before declaring live. Roll back to the
current prior production deployment on failed verification. No production
upload performed. Source snapshots must be refreshed and removal/takedown
requests honored; the catalog is licensed public metadata not a whole-Web
index or a promise of a million matches per arbitrary search.

Testing: actual Chromium desktop and simulated 390×844 4G verified lazy
opt-in, exact counts, original web first, publisher/source labels, next-page
uniqueness, no raw query/cookies/referrers on static assets, and no panel overflow.
Desktop Roblox Luau 126,013 bytes / 338 ms; simulated-mobile Haiti 542,360
bytes / 3.23 s at 90 ms latency, 10 Mbps. These are local isolated tests, not
physical network or production measurements.
