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
