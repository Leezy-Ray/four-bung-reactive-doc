import { db } from './queries';
import { nodes } from './schema';
import { eq, isNull, asc } from 'drizzle-orm';

/**
 * 根据节点ID生成完整路径
 */
export async function generateNodePath(nodeId: number): Promise<string> {
  const pathSegments: string[] = [];
  let currentNodeId: number | null = nodeId;
  
  while (currentNodeId !== null) {
    const node = await db.select().from(nodes).where(eq(nodes.id, currentNodeId)).limit(1);
    if (node.length === 0) break;
    
    pathSegments.unshift(node[0].title);
    currentNodeId = node[0].parentId;
  }
  
  return pathSegments.join('/');
}

/**
 * 更新节点路径（当父节点或标题改变时调用）
 * 递归更新所有子节点的路径
 */
export async function updateNodePath(nodeId: number) {
  try {
    const path = await generateNodePath(nodeId);
    // 处理空路径的情况（根节点）
    const pathSegments = path ? path.split('/').filter(s => s.length > 0) : [];
    const level = pathSegments.length || 1; // 至少是 1（根节点）
    
    await db
      .update(nodes)
      .set({
        path: path || null,
        pathSegments: pathSegments.length > 0 ? pathSegments : null,
        level,
        updatedAt: new Date(),
      })
      .where(eq(nodes.id, nodeId));
    
    // 递归更新所有子节点的路径
    const children = await db.select().from(nodes).where(eq(nodes.parentId, nodeId));
    for (const child of children) {
      await updateNodePath(child.id);
    }
  } catch (error) {
    console.error(`Error updating path for node ${nodeId}:`, error);
    throw error;
  }
}

/**
 * 获取节点的最大排序顺序（用于新节点）
 */
export async function getMaxSortOrder(parentId: number | null): Promise<number> {
  const result = await db
    .select()
    .from(nodes)
    .where(parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, parentId))
    .orderBy(asc(nodes.sortOrder));
  
  if (result.length === 0) return 0;
  return result[result.length - 1].sortOrder + 1;
}

