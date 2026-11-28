CREATE TABLE news_snapshot (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  checked_at INTEGER NOT NULL,
  payload TEXT NOT NULL
);
