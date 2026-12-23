CREATE INDEX IF NOT EXISTS idx_crawl_queue_due_datetime
ON crawl_queue(status, datetime(next_fetch_at), hostname, depth, id);
