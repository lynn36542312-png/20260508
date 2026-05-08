CREATE TABLE IF NOT EXISTS BrandFile (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER NOT NULL,
  filename TEXT NOT NULL,
  source_url TEXT,
  status TEXT DEFAULT 'uploaded',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_brandfile_brand_id ON BrandFile(brand_id);

CREATE TABLE IF NOT EXISTS KnowledgeSource (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER NOT NULL,
  type TEXT NOT NULL, -- 'file' | 'url'
  title TEXT,
  url TEXT,
  file_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ks_brand_id ON KnowledgeSource(brand_id);

CREATE TABLE IF NOT EXISTS KnowledgeChunk (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER,
  source_id INTEGER,
  file_id INTEGER,
  source_title TEXT,
  source_url TEXT,
  page_number INTEGER,
  chunk_text TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chunk_brand_id ON KnowledgeChunk(brand_id);
CREATE INDEX IF NOT EXISTS idx_chunk_source_id ON KnowledgeChunk(source_id);
