-- ========================================
-- 同步文档标题迁移脚本
-- ========================================
-- 此脚本用于同步以下表中的标题：
-- 1. 公共文档：将 nodes.title 同步到 documents_public.title
-- 2. 私有文档：将 nodes_user.name 同步到 documents_private.title
-- 
-- 注意：此脚本不会修改表结构，只更新数据
-- ========================================

-- ========== 1. 同步公共文档标题 ==========
-- 将 nodes.title 同步到对应的 documents_public.title
UPDATE documents_public
SET 
  title = nodes.title,
  updated_at = NOW()
FROM nodes
WHERE 
  documents_public.id = nodes.document_id
  AND nodes.title IS NOT NULL
  AND (documents_public.title IS NULL OR documents_public.title != nodes.title);

-- ========== 2. 同步私有文档标题 ==========
-- 将 nodes_user.name 同步到对应的 documents_private.title
UPDATE documents_private
SET 
  title = nodes_user.name,
  updated_at = NOW()
FROM nodes_user
WHERE 
  documents_private.id = nodes_user.document_id
  AND nodes_user.name IS NOT NULL
  AND (documents_private.title IS NULL OR documents_private.title != nodes_user.name);

-- ========== 3. 显示同步结果统计 ==========
-- 显示已同步的公共文档数量
DO $$
DECLARE
  public_synced_count INTEGER;
  private_synced_count INTEGER;
BEGIN
  -- 统计已同步的公共文档
  SELECT COUNT(*) INTO public_synced_count
  FROM nodes
  INNER JOIN documents_public ON nodes.document_id = documents_public.id
  WHERE nodes.title = documents_public.title;
  
  -- 统计已同步的私有文档
  SELECT COUNT(*) INTO private_synced_count
  FROM nodes_user
  INNER JOIN documents_private ON nodes_user.document_id = documents_private.id
  WHERE nodes_user.name = documents_private.title;
  
  RAISE NOTICE '同步完成！';
  RAISE NOTICE '公共文档已同步: %', public_synced_count;
  RAISE NOTICE '私有文档已同步: %', private_synced_count;
END $$;




