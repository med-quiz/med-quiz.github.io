-- Keep the public import's replay check and per-source counts indexed.
CREATE INDEX IF NOT EXISTS zk_rag_source_page
ON zk_rag_chunks(src_type, src_id, page);
