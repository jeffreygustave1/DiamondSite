PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS crawl_domains (hostname TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)), added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS crawl_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, url TEXT NOT NULL UNIQUE, hostname TEXT NOT NULL, depth INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','fetching','indexed','skipped','failed')), attempts INTEGER NOT NULL DEFAULT 0, next_fetch_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(hostname) REFERENCES crawl_domains(hostname));
CREATE INDEX IF NOT EXISTS idx_crawl_queue_due ON crawl_queue(status,next_fetch_at,hostname);
CREATE INDEX IF NOT EXISTS idx_crawl_queue_due_datetime ON crawl_queue(status,datetime(next_fetch_at),hostname,depth,id);
CREATE TABLE IF NOT EXISTS host_policies (hostname TEXT PRIMARY KEY, robots_body TEXT, robots_checked_at TEXT, next_allowed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_fetch_at TEXT, FOREIGN KEY(hostname) REFERENCES crawl_domains(hostname));
CREATE TABLE IF NOT EXISTS search_pages (id INTEGER PRIMARY KEY AUTOINCREMENT, url TEXT NOT NULL UNIQUE, canonical_url TEXT NOT NULL UNIQUE, hostname TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', body_text TEXT NOT NULL DEFAULT '', language TEXT, http_status INTEGER NOT NULL, content_hash TEXT NOT NULL, fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(hostname) REFERENCES crawl_domains(hostname));
CREATE INDEX IF NOT EXISTS idx_search_pages_host ON search_pages(hostname);
CREATE INDEX IF NOT EXISTS idx_search_pages_fetched ON search_pages(fetched_at);
CREATE VIRTUAL TABLE IF NOT EXISTS search_pages_fts USING fts5(title,description,body_text,content='search_pages',content_rowid='id',tokenize='unicode61');
CREATE TRIGGER IF NOT EXISTS search_pages_ai AFTER INSERT ON search_pages BEGIN INSERT INTO search_pages_fts(rowid,title,description,body_text) VALUES(new.id,new.title,new.description,new.body_text); END;
CREATE TRIGGER IF NOT EXISTS search_pages_ad AFTER DELETE ON search_pages BEGIN INSERT INTO search_pages_fts(search_pages_fts,rowid,title,description,body_text) VALUES('delete',old.id,old.title,old.description,old.body_text); END;
CREATE TRIGGER IF NOT EXISTS search_pages_au AFTER UPDATE ON search_pages BEGIN INSERT INTO search_pages_fts(search_pages_fts,rowid,title,description,body_text) VALUES('delete',old.id,old.title,old.description,old.body_text); INSERT INTO search_pages_fts(rowid,title,description,body_text) VALUES(new.id,new.title,new.description,new.body_text); END;

CREATE TABLE IF NOT EXISTS search_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  image_url TEXT NOT NULL,
  page_url TEXT NOT NULL,
  hostname TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(image_url,page_url)
);
CREATE INDEX IF NOT EXISTS idx_search_assets_host ON search_assets(hostname);
CREATE INDEX IF NOT EXISTS idx_search_assets_page ON search_assets(page_url);

CREATE TABLE IF NOT EXISTS search_news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page_url TEXT NOT NULL UNIQUE,
  hostname TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  published_at TEXT,
  fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_search_news_date ON search_news(published_at);
CREATE VIRTUAL TABLE IF NOT EXISTS search_news_fts USING fts5(
  title, description,
  content='search_news',
  content_rowid='id',
  tokenize='unicode61'
);
CREATE TRIGGER IF NOT EXISTS search_news_ai AFTER INSERT ON search_news BEGIN
  INSERT INTO search_news_fts(rowid,title,description) VALUES(new.id,new.title,new.description);
END;
CREATE TRIGGER IF NOT EXISTS search_news_ad AFTER DELETE ON search_news BEGIN
  INSERT INTO search_news_fts(search_news_fts,rowid,title,description)
  VALUES('delete',old.id,old.title,old.description);
END;
CREATE TRIGGER IF NOT EXISTS search_news_au AFTER UPDATE ON search_news BEGIN
  INSERT INTO search_news_fts(search_news_fts,rowid,title,description)
  VALUES('delete',old.id,old.title,old.description);
  INSERT INTO search_news_fts(rowid,title,description) VALUES(new.id,new.title,new.description);
END;

CREATE TABLE IF NOT EXISTS rss_feeds (feed_url TEXT PRIMARY KEY, hostname TEXT NOT NULL, etag TEXT, last_modified TEXT, next_fetch_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_fetched_at TEXT, last_error TEXT, enabled INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS idx_rss_feeds_due ON rss_feeds(enabled,next_fetch_at,hostname);
CREATE TABLE IF NOT EXISTS rss_items (id INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT NOT NULL UNIQUE, page_url TEXT NOT NULL, feed_url TEXT NOT NULL, hostname TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', published_at TEXT, discovered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_rss_items_date ON rss_items(published_at);
CREATE VIRTUAL TABLE IF NOT EXISTS rss_items_fts USING fts5(title,description,content='rss_items',content_rowid='id',tokenize='unicode61');
CREATE TRIGGER IF NOT EXISTS rss_items_ai AFTER INSERT ON rss_items BEGIN INSERT INTO rss_items_fts(rowid,title,description) VALUES(new.id,new.title,new.description); END;
CREATE TRIGGER IF NOT EXISTS rss_items_ad AFTER DELETE ON rss_items BEGIN INSERT INTO rss_items_fts(rss_items_fts,rowid,title,description) VALUES('delete',old.id,old.title,old.description); END;
CREATE TRIGGER IF NOT EXISTS rss_items_au AFTER UPDATE ON rss_items BEGIN INSERT INTO rss_items_fts(rss_items_fts,rowid,title,description) VALUES('delete',old.id,old.title,old.description); INSERT INTO rss_items_fts(rowid,title,description) VALUES(new.id,new.title,new.description); END;
