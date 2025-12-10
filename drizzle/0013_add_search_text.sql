-- 添加 search_text 字段到 documents_public 表
ALTER TABLE "documents_public" ADD COLUMN IF NOT EXISTS "search_text" text;

-- 添加 search_text 字段到 documents_private 表
ALTER TABLE "documents_private" ADD COLUMN IF NOT EXISTS "search_text" text;

-- 创建 PostgreSQL 函数：从 Delta JSON 中提取文本
CREATE OR REPLACE FUNCTION extract_text_from_delta(delta jsonb) 
RETURNS text AS $$
  SELECT string_agg(
    CASE 
      WHEN op->>'insert' IS NOT NULL AND jsonb_typeof(op->'insert') = 'string' 
      THEN op->>'insert' 
      ELSE '' 
    END, 
    ''
  )
  FROM jsonb_array_elements(delta->'ops') AS op;
$$ LANGUAGE sql IMMUTABLE;

-- 为 search_text 创建 GIN 全文搜索索引（公共文档）
CREATE INDEX IF NOT EXISTS "idx_documents_public_search_text_gin" 
ON "documents_public" 
USING GIN (to_tsvector('simple', COALESCE("search_text", '')));

-- 为 search_text 创建 GIN 全文搜索索引（私有文档）
CREATE INDEX IF NOT EXISTS "idx_documents_private_search_text_gin" 
ON "documents_private" 
USING GIN (to_tsvector('simple', COALESCE("search_text", '')));

-- 为 title 创建 GIN 全文搜索索引（公共文档，用于标题搜索）
CREATE INDEX IF NOT EXISTS "idx_documents_public_title_gin" 
ON "documents_public" 
USING GIN (to_tsvector('simple', COALESCE("title", '')));

-- 为 title 创建 GIN 全文搜索索引（私有文档，用于标题搜索）
CREATE INDEX IF NOT EXISTS "idx_documents_private_title_gin" 
ON "documents_private" 
USING GIN (to_tsvector('simple', COALESCE("title", '')));

-- 更新现有文档的 search_text（可选，用于迁移现有数据）
-- 注意：这可能需要一些时间，取决于数据量
-- UPDATE "documents_public" SET "search_text" = extract_text_from_delta("content") WHERE "search_text" IS NULL;
-- UPDATE "documents_private" SET "search_text" = extract_text_from_delta("content") WHERE "search_text" IS NULL;

