-- Гибридный RAG: векторный поиск + полнотекст (RRF), с изоляцией по организации.
CREATE INDEX IF NOT EXISTS "DocumentChunk_content_fts_idx"
ON "DocumentChunk"
USING gin (to_tsvector('russian', content));

CREATE OR REPLACE FUNCTION match_document_chunks_hybrid(
  query_embedding vector(768),
  query_text text,
  match_organization_id text,
  match_count int DEFAULT 4,
  match_threshold float DEFAULT 0
)
RETURNS TABLE (
  id text,
  "documentId" text,
  content text,
  similarity float
)
LANGUAGE sql
STABLE
AS $$
  WITH semantic AS (
    SELECT
      dc.id,
      dc."documentId",
      dc.content,
      (1 - (dc.embedding <=> query_embedding))::float AS cosine_similarity,
      ROW_NUMBER() OVER (ORDER BY dc.embedding <=> query_embedding) AS rank_ix
    FROM "DocumentChunk" dc
    INNER JOIN "Document" d ON d.id = dc."documentId"
    WHERE d."organizationId" = match_organization_id
      AND dc."organizationId" = match_organization_id
      AND dc.embedding IS NOT NULL
      AND 1 - (dc.embedding <=> query_embedding) >= match_threshold
    ORDER BY dc.embedding <=> query_embedding
    LIMIT 50
  ),
  keyword AS (
    SELECT
      dc.id,
      dc."documentId",
      dc.content,
      CASE
        WHEN dc.embedding IS NULL THEN 0::float
        ELSE (1 - (dc.embedding <=> query_embedding))::float
      END AS cosine_similarity,
      ROW_NUMBER() OVER (
        ORDER BY ts_rank_cd(
          to_tsvector('russian', dc.content),
          plainto_tsquery('russian', query_text)
        ) DESC
      ) AS rank_ix
    FROM "DocumentChunk" dc
    INNER JOIN "Document" d ON d.id = dc."documentId"
    WHERE d."organizationId" = match_organization_id
      AND dc."organizationId" = match_organization_id
      AND length(trim(query_text)) > 0
      AND plainto_tsquery('russian', query_text) <> ''::tsquery
      AND to_tsvector('russian', dc.content) @@ plainto_tsquery('russian', query_text)
    ORDER BY ts_rank_cd(
      to_tsvector('russian', dc.content),
      plainto_tsquery('russian', query_text)
    ) DESC
    LIMIT 50
  )
  SELECT
    COALESCE(s.id, k.id) AS id,
    COALESCE(s."documentId", k."documentId") AS "documentId",
    COALESCE(s.content, k.content) AS content,
    COALESCE(s.cosine_similarity, k.cosine_similarity, 0)::float AS similarity
  FROM semantic s
  FULL OUTER JOIN keyword k ON s.id = k.id
  ORDER BY
    COALESCE(1.0 / (50 + s.rank_ix), 0.0) +
    COALESCE(1.0 / (50 + k.rank_ix), 0.0) DESC
  LIMIT match_count;
$$;
