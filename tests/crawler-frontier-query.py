#!/usr/bin/env python3
"""Verify the DiamondSite crawler frontier query avoids correlated full-queue scans."""
from pathlib import Path
import re
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORKER = (ROOT / "crawler" / "worker.js").read_text()
MIGRATION = (ROOT / "crawler" / "migrations" / "0002_crawl_queue_due_datetime_index.sql").read_text()
SCHEMA = (ROOT / "crawler" / "schema.sql").read_text()
MATCH = re.search(r"const CRAWL_BATCH_QUERY = `([\s\S]*?)`;", WORKER)
if not MATCH:
    raise RuntimeError("Worker must declare CRAWL_BATCH_QUERY as a template literal.")
QUERY = MATCH.group(1).strip()

class CrawlerFrontierQueryTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript("""
          CREATE TABLE crawl_domains (
            hostname TEXT PRIMARY KEY,
            enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1))
          );
          CREATE TABLE crawl_queue (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            url TEXT NOT NULL UNIQUE,
            hostname TEXT NOT NULL,
            depth INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'queued',
            next_fetch_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX idx_crawl_queue_due ON crawl_queue(status,next_fetch_at,hostname);
        """)
        self.db.executescript(MIGRATION)
        self.db.executescript(MIGRATION)  # idempotent for safe retries

    def tearDown(self):
        self.db.close()

    def test_schema_and_migration_declare_the_same_expression_index(self):
        index_sql = "idx_crawl_queue_due_datetime ON crawl_queue(status,datetime(next_fetch_at),hostname,depth,id)"
        normalized = re.sub(r"\s+", "", index_sql).lower()
        self.assertIn(normalized, re.sub(r"\s+", "", SCHEMA).lower())
        self.assertIn(normalized, re.sub(r"\s+", "", MIGRATION).lower())

    def test_query_uses_due_index_and_has_no_correlated_subquery(self):
        plan = [row[3].upper() for row in self.db.execute("EXPLAIN QUERY PLAN " + QUERY, (6,))]
        self.assertTrue(any("IDX_CRAWL_QUEUE_DUE_DATETIME" in row for row in plan), plan)
        self.assertFalse(any("CORRELATED SCALAR SUBQUERY" in row for row in plan), plan)

    def test_returns_one_due_item_per_enabled_host_in_priority_order(self):
        self.db.executemany(
            "INSERT INTO crawl_domains(hostname,enabled) VALUES(?,?)",
            [("a.example", 1), ("b.example", 1), ("disabled.example", 0), ("deep.example", 1)],
        )
        self.db.executemany(
            "INSERT INTO crawl_queue(url,hostname,depth,status,next_fetch_at) VALUES(?,?,?,?,?)",
            [
                ("https://a.example/future-shallow", "a.example", 0, "queued", "2999-01-01 00:00:00"),
                ("https://a.example/docs/due", "a.example", 2, "queued", "2000-01-01 00:00:00"),
                ("https://a.example/ordinary-due", "a.example", 3, "queued", "2000-01-01 00:00:00"),
                ("https://b.example/wiki/due", "b.example", 0, "queued", "2000-01-01 00:00:00"),
                ("https://disabled.example/due", "disabled.example", 0, "queued", "2000-01-01 00:00:00"),
                ("https://deep.example/too-deep", "deep.example", 5, "queued", "2000-01-01 00:00:00"),
                ("https://deep.example/not-queued", "deep.example", 0, "fetching", "2000-01-01 00:00:00"),
            ],
        )
        rows = self.db.execute(QUERY, (6,)).fetchall()
        self.assertEqual([(row[1], row[2], row[3]) for row in rows], [
            ("https://b.example/wiki/due", "b.example", 0),
            ("https://a.example/docs/due", "a.example", 2),
        ])
        self.assertEqual(len({row[2] for row in rows}), len(rows))

if __name__ == "__main__":
    unittest.main(verbosity=2)
