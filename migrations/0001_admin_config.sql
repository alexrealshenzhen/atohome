CREATE TABLE site_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0,
  github TEXT,
  cloudflare TEXT,
  active_operation TEXT
);
INSERT INTO site_config (id) VALUES (1);

CREATE TABLE publish_operations (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  baseline TEXT NOT NULL,
  message TEXT NOT NULL,
  manifest TEXT NOT NULL,
  blobs TEXT NOT NULL DEFAULT '{}',
  state TEXT NOT NULL DEFAULT 'ready',
  candidate TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  lease_id TEXT,
  created_at TEXT NOT NULL
);
