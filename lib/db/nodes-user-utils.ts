/**
 * 用户目录管理工具函数（nodes_user 表）
 * 用于处理用户专属目录的创建、查询等操作
 * 注意：nodes_user 表不需要权限管理，只有所有者可以访问
 */

import { db } from './queries';
import { nodesUser, type NodesUser } from './schema';
import { eq, and, isNull, sql, asc, gte, ne } from 'drizzle-orm';
import { deleteDocument } from './queries';

/**
 * 为用户创建默认的"我的文档"根目录
 * @param userId 用户ID
 * @returns 创建的目录对象
 */
export async function createUserDefaultRoot(userId: number): Promise<NodesUser> {
  // 使用事务确保 document 和 node 的创建是原子性的
  const result = await db.transaction(async (tx) => {
    // 1. 创建根节点对应的私有文档（根节点也需要有 documentId，但前端不渲染）
    const { documentsPrivate } = await import('./schema');
    const { emptyDelta } = await import('@/types/content');
    
    const [rootDocument] = await tx.insert(documentsPrivate).values({
      title: '我的文档',
      content: emptyDelta,
    }).returning();
    
    if (!rootDocument || !rootDocument.id) {
      throw new Error('Failed to create root document: invalid result');
    }

    // 2. 创建根目录节点，关联到刚创建的文档
    const [myDocumentsFolder] = await tx.insert(nodesUser).values({
      name: '我的文档',
      ownerId: userId,
      parentId: null, // 根目录
      level: 1,
      sortOrder: 0,
      path: '我的文档',
      pathSegments: ['我的文档'],
      documentId: rootDocument.id, // 关联到私有文档
    }).returning();

    return myDocumentsFolder;
  });

  return result;
}

/**
 * 获取用户的所有目录（扁平列表）
 * @param userId 用户ID
 * @returns 目录列表（按 level, sortOrder 排序）
 */
export async function getUserFolders(userId: number) {
  return await db.select()
    .from(nodesUser)
    .where(and(eq(nodesUser.ownerId, userId), isNull(nodesUser.deletedAt)))
    .orderBy(asc(nodesUser.level), asc(nodesUser.sortOrder), asc(nodesUser.createdAt));
}

/**
 * 构建目录树（根据 parent_id, level, sort_order）
 * @param userId 用户ID
 * @param parentId 父目录ID（null 表示根目录）
 * @returns 目录树
 */
export async function getFolderTree(
  userId: number,
  parentId: number | null = null
): Promise<(NodesUser & { children?: NodesUser[] })[]> {
  const conditions = [];
  
  // 父目录条件
  if (parentId) {
    conditions.push(eq(nodesUser.parentId, parentId));
  } else {
    conditions.push(isNull(nodesUser.parentId));
  }

  // 所有者条件（必须是当前用户）
  conditions.push(eq(nodesUser.ownerId, userId));

  const folderList = await db.select()
    .from(nodesUser)
    .where(and(...conditions, isNull(nodesUser.deletedAt)))
    .orderBy(asc(nodesUser.sortOrder), asc(nodesUser.createdAt));

  // 递归获取子目录
  const folderTree = await Promise.all(
    folderList.map(async (folder) => {
      const children = await getFolderTree(userId, folder.id);
      return { 
        ...folder, 
        children: children.length > 0 ? children : undefined 
      };
    })
  );

  return folderTree;
}

/**
 * 递归获取用户目录树结构（不包含文档内容，轻量级，格式和 nodes 表一样）
 * 优化版本：一次性查询所有节点，在内存中构建树结构，避免 N+1 查询问题
 * @param userId 用户ID
 * @param parentId 父目录ID，null表示根目录
 * @returns 目录树结构（格式和 getNodeTreeStructure 一样）
 */
export async function getUserFolderTreeStructure(
  userId: number,
  parentId: number | null = null
): Promise<any[]> {
  // 一次性查询所有属于该用户的未删除节点（避免递归查询）
  const allNodes = await db
    .select({
      id: nodesUser.id,
      title: nodesUser.name, // nodes_user 使用 name 字段，但返回时使用 title
      level: nodesUser.level,
      parentId: nodesUser.parentId,
      documentId: nodesUser.documentId,
      sortOrder: nodesUser.sortOrder,
    })
    .from(nodesUser)
    .where(and(
      eq(nodesUser.ownerId, userId),
      isNull(nodesUser.deletedAt)
    ))
    .orderBy(asc(nodesUser.sortOrder));
  
  // 在内存中构建树结构
  const nodeMap = new Map<number, any>();
  const rootNodes: any[] = [];
  
  // 第一遍：创建所有节点的映射
  allNodes.forEach(node => {
    nodeMap.set(node.id, {
      id: node.id,
      title: node.title,
      level: node.level,
      documentId: node.documentId,
      children: [],
    });
  });
  
  // 第二遍：构建父子关系
  allNodes.forEach(node => {
    const nodeObj = nodeMap.get(node.id)!;
    if (node.parentId === null) {
      rootNodes.push(nodeObj);
    } else {
      const parent = nodeMap.get(node.parentId);
      if (parent) {
        parent.children.push(nodeObj);
      }
    }
  });
  
  // 如果指定了 parentId，返回该节点的子节点树
  if (parentId !== null) {
    const targetNode = nodeMap.get(parentId);
    return targetNode ? targetNode.children : [];
  }
  
  // 清理空的 children 数组
  const cleanTree = (nodes: any[]): any[] => {
    return nodes.map(node => ({
      ...node,
      children: node.children.length > 0 ? cleanTree(node.children) : undefined,
    }));
  };
  
  return cleanTree(rootNodes);
}


/**
 * 获取节点的最大排序顺序（用于新节点）
 * @param parentId 父节点ID，null表示根节点
 * @param ownerId 所有者ID（必须）
 * @param tx 可选的事务对象，如果提供则使用事务查询
 */
export async function getMaxSortOrderForNodesUser(
  parentId: number | null, 
  ownerId: number,
  tx?: typeof db
): Promise<number> {
  const conditions = [];
  
  if (parentId === null) {
    conditions.push(isNull(nodesUser.parentId));
  } else {
    conditions.push(eq(nodesUser.parentId, parentId));
  }
  
  conditions.push(eq(nodesUser.ownerId, ownerId));
  
  const queryBuilder = (tx || db)
    .select()
    .from(nodesUser)
    .where(and(...conditions))
    .orderBy(asc(nodesUser.sortOrder));
  
  const result = await queryBuilder;
  
  if (result.length === 0) return 0;
  return result[result.length - 1].sortOrder + 1;
}

/**
 * 创建子目录（必须关联文档，保证数据库一致性）
 * @param parentId 父目录ID（null 表示根目录）
 * @param name 目录名称
 * @param ownerId 所有者ID（必须）
 * @param documentId 可选的文档ID，如果不提供则创建一个新文档
 * @returns 创建的目录对象
 */
export async function createFolder(
  parentId: number | null,
  name: string,
  ownerId: number,
  documentId?: number
): Promise<NodesUser> {
  // 使用事务确保文档和节点的创建是原子性的
  const result = await db.transaction(async (tx) => {
    // 如果没有提供 documentId，创建一个新文档
    let actualDocumentId: number;
    if (documentId) {
      actualDocumentId = documentId;
    } else {
      const { documentsPrivate } = await import('./schema');
      const { emptyDelta } = await import('@/types/content');
      
      const [newDocument] = await tx.insert(documentsPrivate).values({
        title: name,
        content: emptyDelta,
      }).returning();
      
      if (!newDocument?.id) {
        throw new Error('Failed to create document');
      }
      actualDocumentId = newDocument.id;
    }

    // 计算路径和层级
    let level = 1;
    let path = name;
    let pathSegments: string[] = [name];

    if (parentId) {
      const parent = await tx.select()
        .from(nodesUser)
        .where(eq(nodesUser.id, parentId))
        .limit(1);

      if (parent.length > 0) {
        level = parent[0].level + 1;
        const parentPath = parent[0].path || '';
        path = parentPath ? `${parentPath}/${name}` : name;
        pathSegments = [...(parent[0].pathSegments as string[] || []), name];
      }
    }

    // 创建节点，关联到文档
    const [newFolder] = await tx.insert(nodesUser).values({
      name,
      parentId,
      ownerId,
      level,
      path,
      pathSegments,
      sortOrder: 0, // 默认排序
      documentId: actualDocumentId, // 关联到文档
    }).returning();

    return newFolder;
  });

  return result;
}

/**
 * 软删除目录（移动到回收站）
 * @param folderId 目录ID
 * @param userId 用户ID（删除者）
 */
export async function deleteFolder(folderId: number, userId: number) {
  // 使用事务确保删除操作的原子性
  await db.transaction(async (tx) => {
    // 1. 获取要删除的节点信息（未删除的）
    const folder = await tx.select()
      .from(nodesUser)
      .where(and(eq(nodesUser.id, folderId), isNull(nodesUser.deletedAt)))
      .limit(1);

    if (folder.length === 0) {
      throw new Error('目录不存在');
    }

    const now = new Date();
    const folderPath = folder[0].path || '';

    // 2. 使用路径匹配批量软删除所有子节点（优化性能）
    // 先删除所有子节点（路径以 folderPath + '/' 开头的节点）
    if (folderPath) {
      await tx.update(nodesUser)
        .set({ deletedAt: now })
        .where(and(
          sql`${nodesUser.path} LIKE ${folderPath + '/%'}`,
          eq(nodesUser.ownerId, userId),
          isNull(nodesUser.deletedAt)
        ));
    }

    // 3. 软删除当前节点
    await tx.update(nodesUser)
      .set({ deletedAt: now })
      .where(eq(nodesUser.id, folderId));

    // 4. 记录到回收站（只记录当前节点，子节点会在恢复时自动恢复）
    const documentId = folder[0].documentId;
    const { trash } = await import('./schema');
    const { documentsPrivate } = await import('./schema');
    
    // 获取文档标题
    const [doc] = await tx.select()
      .from(documentsPrivate)
      .where(eq(documentsPrivate.id, documentId))
      .limit(1);
    
    const documentTitle = doc?.title || null;
    
    // 记录到回收站
    await tx.insert(trash).values({
      documentId: documentId,
      documentType: 'private',
      nodeId: folderId,
      nodeType: 'private',
      deletedBy: userId,
      deletedAt: now,
      originalPath: folderPath || null,
      originalParentId: folder[0].parentId,
      documentTitle: documentTitle,
    });
  });
}

/**
 * 重命名目录
 * @param folderId 目录ID
 * @param newName 新名称
 * @param userId 用户ID（保留参数以保持接口一致性，但不进行权限检查）
 */
export async function renameFolder(
  folderId: number,
  newName: string,
  userId: number
) {
  const folder = await db.select()
    .from(nodesUser)
    .where(eq(nodesUser.id, folderId))
    .limit(1);

  if (folder.length === 0) {
    throw new Error('目录不存在');
  }

  // 私有目录不做权限管理，移除权限检查

  // 更新路径
  const oldPath = folder[0].path || '';
  const pathSegments = folder[0].pathSegments as string[] || [];
  const newPathSegments = [...pathSegments.slice(0, -1), newName];
  const newPath = newPathSegments.join('/');

  await db.update(nodesUser)
    .set({
      name: newName,
      path: newPath,
      pathSegments: newPathSegments,
      updatedAt: sql`now()`,
    })
    .where(eq(nodesUser.id, folderId));

  // 同步更新关联的 documents_private 表的标题
  if (folder[0].documentId) {
    const { documentsPrivate } = await import('./schema');
    await db.update(documentsPrivate)
      .set({
        title: newName,
        updatedAt: sql`now()`,
      })
      .where(eq(documentsPrivate.id, folder[0].documentId));
  }

  // 更新所有子目录的路径（需要递归更新）
  if (oldPath) {
    // 获取所有子目录
    const childFolders = await db.select()
      .from(nodesUser)
      .where(sql`${nodesUser.path} LIKE ${oldPath + '/%'}`);

    // 逐个更新子目录路径
    for (const child of childFolders) {
      const oldChildPath = child.path || '';
      const oldChildSegments = child.pathSegments as string[] || [];
      const newChildSegments = [...newPathSegments, ...oldChildSegments.slice(pathSegments.length)];
      const newChildPath = newChildSegments.join('/');

      await db.update(nodesUser)
        .set({
          path: newChildPath,
          pathSegments: newChildSegments,
          updatedAt: sql`now()`,
        })
        .where(eq(nodesUser.id, child.id));
    }
  }
}

/**
 * 移动目录到新父目录
 * @param folderId 要移动的目录ID
 * @param newParentId 新父目录ID（null 表示移动到根目录）
 * @param userId 用户ID（保留参数以保持接口一致性，但不进行权限检查）
 * @param insertBeforeId 可选：插入到指定节点之前（用于在两个文档之间插入）
 */
export async function moveFolder(
  folderId: number,
  newParentId: number | null,
  userId: number,
  targetIndex?: number
) {
  // 使用事务确保移动操作的原子性
  await db.transaction(async (tx) => {
    // 1. 获取要移动的目录
    const folder = await tx.select()
      .from(nodesUser)
      .where(eq(nodesUser.id, folderId))
      .limit(1);

    if (folder.length === 0) {
      throw new Error('目录不存在');
    }

    // 私有目录不做权限管理，移除权限检查

    // 2. 检查不能移动到自己的子目录中（防止循环引用）
    if (newParentId !== null) {
      const newParent = await tx.select()
        .from(nodesUser)
        .where(eq(nodesUser.id, newParentId))
        .limit(1);

      if (newParent.length === 0) {
        throw new Error('目标父目录不存在');
      }

      // 检查新父目录是否是当前目录的子目录（通过遍历父节点链）
      // 从新父目录开始，向上遍历父节点链，如果遇到当前目录，说明新父目录是当前目录的子目录
      let currentParentId: number | null = newParent[0].parentId;
      while (currentParentId !== null) {
        if (currentParentId === folderId) {
          // 新父目录是当前目录的子目录，禁止移动
          throw new Error('不能将目录移动到自己的子目录中');
        }
        // 继续向上查找
        const parentFolder = await tx.select()
          .from(nodesUser)
          .where(eq(nodesUser.id, currentParentId))
          .limit(1);
        if (parentFolder.length === 0) {
          break; // 如果找不到父目录，停止遍历
        }
        currentParentId = parentFolder[0].parentId;
      }
    }

    // 3. 计算新的层级和路径
    let newLevel = 1;
    let newPath = folder[0].name;
    let newPathSegments: string[] = [folder[0].name];

    if (newParentId !== null) {
      const newParent = await tx.select()
        .from(nodesUser)
        .where(eq(nodesUser.id, newParentId))
        .limit(1);

      if (newParent.length > 0) {
        newLevel = newParent[0].level + 1;
        const parentPath = newParent[0].path || '';
        newPath = parentPath ? `${parentPath}/${folder[0].name}` : folder[0].name;
        newPathSegments = [...(newParent[0].pathSegments as string[] || []), folder[0].name];
      }
    } else {
      // 移动到根目录
      newPath = folder[0].name;
      newPathSegments = [folder[0].name];
    }

    // 3.5. 使用 targetIndex 方式重新分配排序顺序
    const siblingsQuery = newParentId === null 
      ? tx.select().from(nodesUser).where(and(isNull(nodesUser.parentId), eq(nodesUser.ownerId, userId)))
      : tx.select().from(nodesUser).where(and(eq(nodesUser.parentId, newParentId), eq(nodesUser.ownerId, userId)));
    
    const allSiblings = await siblingsQuery.orderBy(asc(nodesUser.sortOrder));
    // 排除当前节点（如果它已经在同级列表中）
    const siblingsWithoutCurrent = allSiblings.filter(s => s.id !== folderId);

    let newSortOrder = 0;
    if (targetIndex !== undefined) {
      // 在目标位置插入当前节点，然后重新分配所有节点的 sort_order（步长 10）
      const finalSiblings = [...siblingsWithoutCurrent];
      finalSiblings.splice(targetIndex, 0, folder[0]);
      
      // 重新分配所有节点的 sort_order（包括当前节点）
      for (let i = 0; i < finalSiblings.length; i++) {
        const sibling = finalSiblings[i];
        const newSort = i * 10;
        
        if (sibling.id === folderId) {
          // 当前节点，稍后一起更新
          newSortOrder = newSort;
        } else {
          // 其他节点，立即更新
          await tx
            .update(nodesUser)
            .set({
              sortOrder: newSort,
              updatedAt: sql`now()`,
            })
            .where(eq(nodesUser.id, sibling.id));
        }
      }
    } else {
      // 默认：添加到末尾
      newSortOrder = siblingsWithoutCurrent.length * 10;
    }

    // 4. 更新目录的 parentId、level、path 和 sortOrder
    await tx.update(nodesUser)
      .set({
        parentId: newParentId,
        level: newLevel,
        path: newPath,
        pathSegments: newPathSegments,
        sortOrder: newSortOrder,
        updatedAt: sql`now()`,
      })
      .where(eq(nodesUser.id, folderId));

    // 5. 更新所有子目录的路径（递归更新）
    const oldPath = folder[0].path || '';
    if (oldPath) {
      // 获取所有子目录
      const childFolders = await tx.select()
        .from(nodesUser)
        .where(sql`${nodesUser.path} LIKE ${oldPath + '/%'}`);

      // 逐个更新子目录路径
      for (const child of childFolders) {
        const oldChildPath = child.path || '';
        const oldChildSegments = child.pathSegments as string[] || [];
        
        // 计算新的路径段：新路径段 + 旧路径段中超出旧父路径的部分
        const oldPathSegments = folder[0].pathSegments as string[] || [];
        const relativeSegments = oldChildSegments.slice(oldPathSegments.length);
        const newChildSegments = [...newPathSegments, ...relativeSegments];
        const newChildPath = newChildSegments.join('/');
        
        // 计算新的层级：新层级 + 相对层级差
        const oldChildLevel = child.level;
        const oldParentLevel = folder[0].level;
        const levelDiff = oldChildLevel - oldParentLevel;
        const newChildLevel = newLevel + levelDiff;

        await tx.update(nodesUser)
          .set({
            path: newChildPath,
            pathSegments: newChildSegments,
            level: newChildLevel,
            updatedAt: sql`now()`,
          })
          .where(eq(nodesUser.id, child.id));
      }
    }
  });
}

