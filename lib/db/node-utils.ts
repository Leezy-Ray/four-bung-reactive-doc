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

/**
 * 移动节点到新父节点
 * @param nodeId 要移动的节点ID
 * @param newParentId 新父节点ID（null 表示移动到根目录）
 * @param userId 用户ID（用于权限检查）
 */
export async function moveNode(
  nodeId: number,
  newParentId: number | null,
  userId: number
) {
  const { getNodeById } = await import('./queries');
  const { canEditDocument } = await import('@/lib/auth/permissions');
  const { documentsPublic } = await import('./schema');
  
  // 先进行权限检查（在事务外）
  // 1. 获取要移动的节点
  const node = await getNodeById(nodeId);
  if (!node) {
    throw new Error('节点不存在');
  }

  // 2. 检查源节点的编辑权限
  if (node.documentId && !(await canEditDocument(node.documentId))) {
    throw new Error('没有权限移动此节点：缺少源节点的编辑权限');
  }

  // 3. 检查不能移动到自己的子节点中（防止循环引用）
  if (newParentId !== null) {
    const newParent = await getNodeById(newParentId);
    if (!newParent) {
      throw new Error('目标父节点不存在');
    }

    // 检查新父节点是否是当前节点的子节点（通过遍历父节点链）
    // 从新父节点开始，向上遍历父节点链，如果遇到当前节点，说明新父节点是当前节点的子节点
    let currentParentId: number | null = newParent.parentId;
    while (currentParentId !== null) {
      if (currentParentId === nodeId) {
        // 新父节点是当前节点的子节点，禁止移动
        throw new Error('不能将节点移动到自己的子节点中');
      }
      // 继续向上查找
      const parentNode = await getNodeById(currentParentId);
      if (!parentNode) {
        break; // 如果找不到父节点，停止遍历
      }
      currentParentId = parentNode.parentId;
    }

    // 4. 检查目标节点的编辑权限
    if (newParent.documentId && !(await canEditDocument(newParent.documentId))) {
      throw new Error('没有权限移动到此节点：缺少目标节点的编辑权限');
    }
  }

  // 使用事务确保移动操作的原子性
  await db.transaction(async (tx) => {
    // 5. 计算新的层级和排序顺序
    let newLevel = 1;
    let newSortOrder = 0;

    if (newParentId !== null) {
      // 在事务中查询新父节点
      const newParentResult = await tx
        .select()
        .from(nodes)
        .where(eq(nodes.id, newParentId))
        .limit(1);
      
      if (newParentResult.length > 0) {
        newLevel = newParentResult[0].level + 1;
        // 获取新父节点下的最大排序顺序（在事务中查询）
        const childrenResult = await tx
          .select()
          .from(nodes)
          .where(eq(nodes.parentId, newParentId))
          .orderBy(asc(nodes.sortOrder));
        newSortOrder = childrenResult.length === 0 ? 0 : childrenResult[childrenResult.length - 1].sortOrder + 1;
      }
    } else {
      // 移动到根目录
      newLevel = 1;
      const rootChildrenResult = await tx
        .select()
        .from(nodes)
        .where(isNull(nodes.parentId))
        .orderBy(asc(nodes.sortOrder));
      newSortOrder = rootChildrenResult.length === 0 ? 0 : rootChildrenResult[rootChildrenResult.length - 1].sortOrder + 1;
    }

    // 6. 更新节点的 parentId、level 和 sortOrder
    await tx
      .update(nodes)
      .set({
        parentId: newParentId,
        level: newLevel,
        sortOrder: newSortOrder,
        updatedAt: new Date(),
      })
      .where(eq(nodes.id, nodeId));
  });

  // 7. 更新节点路径（会自动递归更新所有子节点，在事务外执行）
  await updateNodePath(nodeId);
}

