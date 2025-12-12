import type { ContentDelta } from '@/types/content';

/**
 * 从 Delta JSON 内容中提取所有文件ID
 * @param content - Quill Delta JSON 格式的内容
 * @returns 文件ID数组（已去重）
 */
export function extractFileIdsFromContent(content: ContentDelta): number[] {
  const fileIds: number[] = [];
  
  if (!content || !content.ops) {
    return fileIds;
  }
  
  for (const op of content.ops) {
    if (op.insert && typeof op.insert === 'object' && 'file' in op.insert) {
      const fileData = (op.insert as any).file;
      if (fileData?.id && typeof fileData.id === 'number') {
        fileIds.push(fileData.id);
      }
    }
  }
  
  // 去重并返回
  return [...new Set(fileIds)];
}

/**
 * 获取所有文档中使用的文件ID集合
 * 扫描 documents_public 和 documents_private 表
 * @returns 所有被引用的文件ID集合
 */
export async function getAllReferencedFileIds(): Promise<Set<number>> {
  const { db } = await import('@/lib/db/queries');
  const { documentsPublic, documentsPrivate } = await import('@/lib/db/schema');
  
  const referencedFileIds = new Set<number>();
  
  try {
    // 扫描公共文档
    const publicDocs = await db.select({ content: documentsPublic.content }).from(documentsPublic);
    for (const doc of publicDocs) {
      if (doc.content) {
        const fileIds = extractFileIdsFromContent(doc.content as ContentDelta);
        fileIds.forEach(id => referencedFileIds.add(id));
      }
    }
    
    // 扫描私有文档
    const privateDocs = await db.select({ content: documentsPrivate.content }).from(documentsPrivate);
    for (const doc of privateDocs) {
      if (doc.content) {
        const fileIds = extractFileIdsFromContent(doc.content as ContentDelta);
        fileIds.forEach(id => referencedFileIds.add(id));
      }
    }
  } catch (error) {
    console.error('[文件引用检查] 扫描文档时出错:', error);
    throw error;
  }
  
  return referencedFileIds;
}

