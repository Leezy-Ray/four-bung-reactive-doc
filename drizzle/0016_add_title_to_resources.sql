-- 添加 title 字段到 resources 表
ALTER TABLE "resources" ADD COLUMN IF NOT EXISTS "title" varchar(200);

-- 为 title 创建 GIN 全文搜索索引（用于图表标题搜索）
CREATE INDEX IF NOT EXISTS "idx_resources_title_gin" 
ON "resources" 
USING GIN (to_tsvector('simple', COALESCE("title", '')));

-- 更新现有图表的 title 字段（通过 future_metric_mapping 表获取 metric_name）
-- 注意：这需要 future_metric_mapping 表存在
UPDATE "resources" 
SET "title" = (
  SELECT metric_name 
  FROM future_metric_mapping 
  WHERE future_metric_mapping.id = CAST("resources"."chart_config"->>'metricId' AS INTEGER)
)
WHERE "resources"."type" = 'chart' 
  AND "resources"."chart_config"->>'metricId' IS NOT NULL
  AND "resources"."title" IS NULL;

