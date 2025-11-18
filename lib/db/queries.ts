import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { asc, eq, and, inArray, gte, lte, isNull, desc } from "drizzle-orm";
import {
  futureData,
  factorNames,
  factorValues,
  futureMetricName,
  FutureData,
  NewFutureData,
  FactorName,
  NewFactorName,
  FactorValue,
  NewFactorValue,
  FutureMetricName,
  NewFutureMetricName,
  documents,
  resources,
  documentResources,
  nodes,
  Document,
  NewDocument,
  Resource,
  NewResource,
  DocumentResource,
  NewDocumentResource,
  Node,
  NewNode,
  users,
  User,
  NewUser,
  documentPermissions,
  DocumentPermission,
  NewDocumentPermission,
  files,
  File,
  NewFile,
} from "@/lib/db/schema";
import dotenv from "dotenv";
import { SQL } from "drizzle-orm";

// 加载环境变量
dotenv.config({
  path: ".env.local",
});

// 创建数据库连接
const client = postgres(process.env.DATABASE_URL!);
export const db = drizzle(client);

// 导出表定义供事务使用
export { documents, nodes, files };

// 期货数据表操作
export async function getAllFutureData() {
  return await db.select().from(futureData).orderBy(asc(futureData.futureCode));
}

export async function getFutureDataByCode(futureCode: string) {
  return await db.select().from(futureData).where(eq(futureData.futureCode, futureCode));
}

export async function createFutureData(data: NewFutureData) {
  return await db.insert(futureData).values(data).returning();
}

export async function updateFutureData(id: number, data: Partial<NewFutureData>) {
  return await db.update(futureData).set(data).where(eq(futureData.id, id)).returning();
}

export async function deleteFutureData(id: number) {
  return await db.delete(futureData).where(eq(futureData.id, id)).returning();
}

// 因子名称表操作
export async function getAllFactorNames() {
  return await db.select().from(factorNames).orderBy(asc(factorNames.factorName));
}

export async function getFactorNameByName(factorName: string) {
  return await db.select().from(factorNames).where(eq(factorNames.factorName, factorName));
}

export async function createFactorName(data: NewFactorName) {
  return await db.insert(factorNames).values(data).returning();
}

export async function updateFactorName(id: number, data: Partial<NewFactorName>) {
  return await db.update(factorNames).set(data).where(eq(factorNames.id, id)).returning();
}

export async function deleteFactorName(id: number) {
  return await db.delete(factorNames).where(eq(factorNames.id, id)).returning();
}

// 因子值表操作
export async function getFactorValuesByFactorAndFutures(
  factorName: string,
  futureCodes?: string[],
  startDate?: Date,
  endDate?: Date
) {
  // 构建查询条件
  const conditions: SQL[] = [];

  // 添加因子名称条件
  conditions.push(eq(factorNames.factorName, factorName));

  // 添加期货代码条件
  if (futureCodes && futureCodes.length > 0) {
    conditions.push(inArray(futureData.futureCode, futureCodes));
  }

  // 添加日期范围条件
  if (startDate) {
    conditions.push(gte(factorValues.date, startDate.toISOString().split('T')[0]));
  }

  if (endDate) {
    conditions.push(lte(factorValues.date, endDate.toISOString().split('T')[0]));
  }

  // 执行查询
  return await db.select({
    date: factorValues.date,
    futureCode: futureData.futureCode,
    chineseName: futureData.chineseName,
    factorName: factorNames.factorName,
    value: factorValues.value
  })
    .from(factorValues)
    .innerJoin(factorNames, eq(factorValues.factorId, factorNames.id))
    .innerJoin(futureData, eq(factorValues.futureId, futureData.id))
    .where(and(...conditions))
    .orderBy(factorValues.date);
}

export async function createFactorValue(data: NewFactorValue) {
  return await db.insert(factorValues).values(data).returning();
}

export async function batchCreateOrUpdateFactorValues(values: NewFactorValue[]) {
  // 这里简化处理，实际应用中可能需要更复杂的批量更新逻辑
  return await db.insert(factorValues).values(values).onConflictDoNothing().returning();
}

export async function deleteFactorValuesByFactorAndFutures(factorName: string, futureCodes: string[]) {
  // 先获取因子ID
  const factor = await db.select({ id: factorNames.id })
    .from(factorNames)
    .where(eq(factorNames.factorName, factorName))
    .limit(1);

  if (factor.length === 0) {
    throw new Error(`Factor ${factorName} not found`);
  }

  // 获取期货ID列表
  const futures = await db.select({ id: futureData.id })
    .from(futureData)
    .where(inArray(futureData.futureCode, futureCodes));

  const futureIds = futures.map(f => f.id);

  // 删除符合条件的因子值
  return await db.delete(factorValues)
    .where(and(
      eq(factorValues.factorId, factor[0].id),
      inArray(factorValues.futureId, futureIds)
    ))
    .returning();
}

// 初始化数据函数
export async function initializeFutureData() {
  const futureList = {
    'TA': '精对苯二甲酸',
    'PX': '对二甲苯',
    'EG': '乙二醇',
    'PF': '短纤',
    'PR': '瓶片',
    'PP': '聚丙烯',
    'L': '聚乙烯',
    'V': '氯聚乙烯',
    'SH': '烧碱',
    'EB': '苯乙烯',
    'MA': '甲醇',
    'UR': '尿素',
    'BU': '沥青',
    'FG': '玻璃',
    'SA': '纯碱'
  };

  for (const [code, name] of Object.entries(futureList)) {
    // 检查是否已存在
    const existing = await getFutureDataByCode(code);
    if (existing.length === 0) {
      await createFutureData({
        futureCode: code,
        chineseName: name
      });
    }
  }
}

export async function initializeFactorNames() {
  const factorList = {
    'warrant': '仓单因子',
    'basis': '基差因子',
    'calendar_spread': '月差因子'
  };

  for (const [code, name] of Object.entries(factorList)) {
    // 检查是否已存在
    const existing = await getFactorNameByName(code);
    if (existing.length === 0) {
      await createFactorName({
        factorName: code,
        description: name
      });
    }
  }
}

// 期货指标名称表操作
export async function getAllFutureMetricNames() {
  return await db.select({
    id: futureMetricName.id,
    metricName: futureMetricName.metricName
  }).from(futureMetricName).orderBy(asc(futureMetricName.metricName));
}

export async function getFutureMetricNameById(id: number) {
  return await db.select({
    id: futureMetricName.id,
    metricName: futureMetricName.metricName
  }).from(futureMetricName).where(eq(futureMetricName.id, id));
}

export async function createFutureMetricName(data: NewFutureMetricName) {
  return await db.insert(futureMetricName).values(data).returning();
}

export async function updateFutureMetricName(id: number, data: Partial<NewFutureMetricName>) {
  return await db.update(futureMetricName).set(data).where(eq(futureMetricName.id, id)).returning();
}

export async function deleteFutureMetricName(id: number) {
  return await db.delete(futureMetricName).where(eq(futureMetricName.id, id)).returning();
}

// ========== 文档系统查询函数 ==========

// 文档操作
export async function getDocumentById(id: number) {
  return await db.select().from(documents).where(eq(documents.id, id)).limit(1);
}

export async function createDocument(data: NewDocument) {
  return await db.insert(documents).values(data).returning();
}

export async function updateDocument(id: number, data: Partial<NewDocument>) {
  return await db.update(documents).set({ ...data, updatedAt: new Date() }).where(eq(documents.id, id)).returning();
}

export async function deleteDocument(id: number) {
  return await db.delete(documents).where(eq(documents.id, id)).returning();
}

// 节点操作
export async function getNodeById(id: number) {
  const result = await db
    .select({
      node: nodes,
      document: documents,
    })
    .from(nodes)
    .leftJoin(documents, eq(nodes.documentId, documents.id))
    .where(eq(nodes.id, id))
    .limit(1);
  
  if (result.length === 0) return null;
  
  return {
    ...result[0].node,
    document: result[0].document,
  };
}

export async function getParentLevelByNodeId(nodeId: number) {
  return await db
    .select({
      level: nodes.level,
    })
    .from(nodes)
    .where(eq(nodes.id, nodeId))
    .limit(1);
}

/**
 * 获取根节点（只返回属于指定用户的节点）
 * @param userId 用户ID，如果提供则只返回该用户的节点
 */
export async function getRootNodes(userId?: number) {
  if (userId) {
    // 只返回属于该用户的根节点（通过文档的 ownerId 过滤）
    return await db
      .select({
        id: nodes.id,
        title: nodes.title,
        parentId: nodes.parentId,
        level: nodes.level,
        sortOrder: nodes.sortOrder,
        path: nodes.path,
        pathSegments: nodes.pathSegments,
        documentId: nodes.documentId,
        createdAt: nodes.createdAt,
        updatedAt: nodes.updatedAt,
      })
      .from(nodes)
      .innerJoin(documents, eq(nodes.documentId, documents.id))
      .where(
        and(
          isNull(nodes.parentId),
          eq(documents.ownerId, userId)
        )
      )
      .orderBy(asc(nodes.sortOrder));
  } else {
    // 如果没有提供 userId，返回所有根节点（向后兼容）
    return await db
      .select()
      .from(nodes)
      .where(isNull(nodes.parentId))
      .orderBy(asc(nodes.sortOrder));
  }
}

/**
 * 获取子节点（只返回属于指定用户的节点）
 * @param parentId 父节点ID
 * @param userId 用户ID，如果提供则只返回属于该用户的节点
 */
export async function getChildrenNodes(parentId: number, userId?: number) {
  if (userId) {
    // 只返回属于该用户的子节点
    return await db
      .select({
        id: nodes.id,
        title: nodes.title,
        parentId: nodes.parentId,
        level: nodes.level,
        sortOrder: nodes.sortOrder,
        path: nodes.path,
        pathSegments: nodes.pathSegments,
        documentId: nodes.documentId,
        createdAt: nodes.createdAt,
        updatedAt: nodes.updatedAt,
      })
      .from(nodes)
      .innerJoin(documents, eq(nodes.documentId, documents.id))
      .where(
        and(
          eq(nodes.parentId, parentId),
          eq(documents.ownerId, userId)
        )
      )
      .orderBy(asc(nodes.sortOrder));
  } else {
    // 如果没有提供 userId，返回所有子节点（向后兼容）
    return await db
      .select()
      .from(nodes)
      .where(eq(nodes.parentId, parentId))
      .orderBy(asc(nodes.sortOrder));
  }
}

export async function getNodeByPath(path: string) {
  return await db.select().from(nodes).where(eq(nodes.path, path)).limit(1);
}

export async function createNode(data: NewNode) {
  return await db.insert(nodes).values(data).returning();
}

export async function updateNode(id: number, data: Partial<NewNode>) {
  return await db.update(nodes).set({ ...data, updatedAt: new Date() }).where(eq(nodes.id, id)).returning();
}

export async function deleteNode(id: number) {
  // 先检查节点是否存在
  const node = await db.select().from(nodes).where(eq(nodes.id, id)).limit(1);
  
  if (node.length === 0) {
    return [];
  }
  
  // 递归获取所有子节点（包括子节点的子节点）
  const getAllDescendantIds = async (parentId: number): Promise<number[]> => {
    const children = await db
      .select({ id: nodes.id })
      .from(nodes)
      .where(eq(nodes.parentId, parentId));
    
    let allIds: number[] = [];
    for (const child of children) {
      allIds.push(child.id);
      // 递归获取子节点的子节点
      const grandChildren = await getAllDescendantIds(child.id);
      allIds = allIds.concat(grandChildren);
    }
    return allIds;
  };
  
  // 获取所有需要删除的节点 ID（包括当前节点和所有子节点）
  const descendantIds = await getAllDescendantIds(id);
  const allNodeIds = [id, ...descendantIds];
  
  // 获取所有需要删除的节点的 documentId
  const nodesToDelete = await db
    .select({ documentId: nodes.documentId })
    .from(nodes)
    .where(inArray(nodes.id, allNodeIds));
  
  // 删除所有关联的文档
  const documentIds = nodesToDelete
    .map(n => n.documentId)
    .filter((id): id is number => id !== null);
  
  if (documentIds.length > 0) {
    await db.delete(documents).where(inArray(documents.id, documentIds));
  }
  
  // 删除节点（级联删除会自动处理子节点，但我们已经显式删除了文档）
  return await db.delete(nodes).where(eq(nodes.id, id)).returning();
}

/**
 * 递归获取节点树（包含文档内容）
 * @param parentId 父节点ID，null表示根节点
 * @param userId 用户ID，如果提供则只返回属于该用户的节点
 */
export async function getNodeTree(parentId: number | null = null, userId?: number): Promise<any[]> {
  let items;
  
  if (userId) {
    // 只返回属于该用户的节点
    items = await db
      .select({
        node: nodes,
        document: documents,
      })
      .from(nodes)
      .innerJoin(documents, eq(nodes.documentId, documents.id))
      .where(
        and(
          parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, parentId),
          eq(documents.ownerId, userId)
        )
      )
      .orderBy(asc(nodes.sortOrder));
  } else {
    // 如果没有提供 userId，返回所有节点（向后兼容）
    items = await db
      .select({
        node: nodes,
        document: documents,
      })
      .from(nodes)
      .leftJoin(documents, eq(nodes.documentId, documents.id))
      .where(parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, parentId))
      .orderBy(asc(nodes.sortOrder));
  }
  
  const result: any[] = [];
  for (const item of items) {
    const children = await getNodeTree(item.node.id, userId);
    result.push({
      id: item.node.id,
      title: item.node.title,
      level: item.node.level,
      content: item.document?.content || null,
      children: children.length > 0 ? children : undefined,
    });
  }
  return result;
}

/**
 * 递归获取节点树结构（不包含文档内容，轻量级）
 * @param parentId 父节点ID，null表示根节点
 * @param userId 用户ID，如果提供则只返回属于该用户的节点
 */
export async function getNodeTreeStructure(parentId: number | null = null, userId?: number): Promise<any[]> {
  let items;
  
  if (userId) {
    // 只返回属于该用户的节点
    items = await db
      .select({
        id: nodes.id,
        title: nodes.title,
        level: nodes.level,
        parentId: nodes.parentId,
        documentId: nodes.documentId,
      })
      .from(nodes)
      .innerJoin(documents, eq(nodes.documentId, documents.id))
      .where(
        and(
          parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, parentId),
          eq(documents.ownerId, userId)
        )
      )
      .orderBy(asc(nodes.sortOrder));
  } else {
    // 如果没有提供 userId，返回所有节点（向后兼容）
    items = await db
      .select({
        id: nodes.id,
        title: nodes.title,
        level: nodes.level,
        parentId: nodes.parentId,
        documentId: nodes.documentId,
      })
      .from(nodes)
      .where(parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, parentId))
      .orderBy(asc(nodes.sortOrder));
  }
  
  const result: any[] = [];
  for (const item of items) {
    const children = await getNodeTreeStructure(item.id, userId);
    result.push({
      id: item.id,
      title: item.title,
      level: item.level,
      documentId: item.documentId, // 包含 documentId
      content: item.documentId ? undefined : null, // 有 documentId 时设为 undefined（表示可能有内容），没有时为 null
      children: children.length > 0 ? children : undefined,
    });
  }
  return result;
}

// 资源操作
export async function getResourceById(id: number) {
  return await db.select().from(resources).where(eq(resources.id, id)).limit(1);
}

export async function createResource(data: NewResource) {
  return await db.insert(resources).values(data).returning();
}

export async function updateResource(id: number, data: Partial<NewResource>) {
  return await db.update(resources).set(data).where(eq(resources.id, id)).returning();
}

export async function deleteResource(id: number) {
  return await db.delete(resources).where(eq(resources.id, id)).returning();
}

// 文档资源关联操作
export async function getDocumentResources(documentId: number) {
  return await db
    .select({
      documentResource: documentResources,
      resource: resources,
    })
    .from(documentResources)
    .innerJoin(resources, eq(documentResources.resourceId, resources.id))
    .where(eq(documentResources.documentId, documentId));
}

export async function createDocumentResource(data: NewDocumentResource) {
  return await db.insert(documentResources).values(data).returning();
}

export async function deleteDocumentResource(id: number) {
  return await db.delete(documentResources).where(eq(documentResources.id, id)).returning();
}

// ========== 用户相关操作 ==========

export async function getUser(email: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return user || null;
}

export async function getUserById(id: number): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user || null;
}

export async function getAllUsers() {
  return await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.createdAt));
}

export async function getAllDocuments() {
  return await db
    .select({
      id: documents.id,
      ownerId: documents.ownerId,
      createdAt: documents.createdAt,
      updatedAt: documents.updatedAt,
    })
    .from(documents)
    .orderBy(desc(documents.updatedAt));
}

export async function createUser(email: string, password: string, name?: string, role: "user" | "admin" = "user") {
  const { generateHashedPassword } = await import("./utils");
  const hashedPassword = await generateHashedPassword(password);
  
  const [newUser] = await db
    .insert(users)
    .values({
      email,
      password: hashedPassword,
      name: name || null,
      role,
    })
    .returning();
  
  return newUser;
}

export async function createGuestUser() {
  const { generateHashedPassword } = await import("./utils");
  const { generateId } = await import("ai");
  
  const email = `guest-${Date.now()}`;
  const dummyPassword = generateId();
  const hashedPassword = await generateHashedPassword(dummyPassword);
  
  const [guestUser] = await db
    .insert(users)
    .values({
      email,
      password: hashedPassword,
      role: "user",
    })
    .returning();
  
  return guestUser;
}

// ========== 权限相关操作 ==========

export async function getDocumentPermission(
  documentId: number,
  userId: number
): Promise<"edit" | "view" | null> {
  const [permission] = await db
    .select()
    .from(documentPermissions)
    .where(
      and(
        eq(documentPermissions.documentId, documentId),
        eq(documentPermissions.userId, userId)
      )
    )
    .limit(1);
  
  return (permission?.permission as "edit" | "view") || null;
}

export async function isDocumentOwner(
  documentId: number,
  userId: number
): Promise<boolean> {
  const [document] = await db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.id, documentId),
        eq(documents.ownerId, userId)
      )
    )
    .limit(1);
  
  return !!document;
}

export async function grantDocumentPermission({
  documentId,
  userId,
  permission,
  grantedBy,
}: {
  documentId: number;
  userId: number;
  permission: "edit" | "view";
  grantedBy: number;
}) {
  const [result] = await db
    .insert(documentPermissions)
    .values({
      documentId,
      userId,
      permission,
      grantedBy,
    })
    .onConflictDoUpdate({
      target: [documentPermissions.documentId, documentPermissions.userId],
      set: {
        permission,
        grantedBy,
      },
    })
    .returning();
  
  return result;
}

export async function revokeDocumentPermission(
  documentId: number,
  userId: number
) {
  return await db
    .delete(documentPermissions)
    .where(
      and(
        eq(documentPermissions.documentId, documentId),
        eq(documentPermissions.userId, userId)
      )
    )
    .returning();
}

export async function getDocumentPermissions(documentId: number) {
  return await db
    .select({
      permission: documentPermissions,
      user: users,
    })
    .from(documentPermissions)
    .innerJoin(users, eq(documentPermissions.userId, users.id))
    .where(eq(documentPermissions.documentId, documentId));
}

/**
 * 获取节点的所有子节点（包括子节点的子节点）的 documentId
 * @param nodeId 节点 ID
 * @returns 所有子节点的 documentId 数组（包括当前节点的 documentId）
 */
export async function getAllDescendantDocumentIds(nodeId: number): Promise<number[]> {
  // 递归获取所有子节点 ID
  const getAllDescendantIds = async (parentId: number): Promise<number[]> => {
    const children = await db
      .select({ id: nodes.id })
      .from(nodes)
      .where(eq(nodes.parentId, parentId));
    
    let allIds: number[] = [];
    for (const child of children) {
      allIds.push(child.id);
      // 递归获取子节点的子节点
      const grandChildren = await getAllDescendantIds(child.id);
      allIds = allIds.concat(grandChildren);
    }
    return allIds;
  };
  
  // 获取当前节点和所有子节点的 ID
  const descendantIds = await getAllDescendantIds(nodeId);
  const allNodeIds = [nodeId, ...descendantIds];
  
  // 获取所有这些节点的 documentId
  const nodesWithDocs = await db
    .select({ documentId: nodes.documentId })
    .from(nodes)
    .where(inArray(nodes.id, allNodeIds));
  
  // 过滤掉 null 值并返回
  return nodesWithDocs
    .map(n => n.documentId)
    .filter((id): id is number => id !== null);
}

/**
 * 确保用户有"我的文档"根节点，如果不存在则创建
 * @param userId 用户ID
 * @returns 用户的"我的文档"根节点
 */
export async function ensureUserMyDocumentsNode(userId: number) {
  // 首先查找用户是否已经有"我的文档"根节点
  // 通过查找：parentId 为 null，且关联的文档的 ownerId 是该用户，且 title 为"我的文档"
  const existingNodes = await db
    .select({
      node: nodes,
      document: documents,
    })
    .from(nodes)
    .leftJoin(documents, eq(nodes.documentId, documents.id))
    .where(
      and(
        isNull(nodes.parentId),
        eq(documents.ownerId, userId),
        eq(nodes.title, '我的文档')
      )
    )
    .limit(1);
  
  if (existingNodes.length > 0 && existingNodes[0].node) {
    return existingNodes[0].node;
  }
  
  // 如果不存在，创建"我的文档"根节点
  const { emptyDelta } = await import('@/types/content');
  
  // 使用事务确保 document 和 node 的创建是原子性的
  const result = await db.transaction(async (tx) => {
    // 1. 创建文档（设置所有者为当前用户）
    const [document] = await tx
      .insert(documents)
      .values({
        content: emptyDelta,
        ownerId: userId,
      })
      .returning();
    
    if (!document || !document.id) {
      throw new Error('Failed to create document for "我的文档"');
    }
    
    // 2. 创建根节点
    const [node] = await tx
      .insert(nodes)
      .values({
        title: '我的文档',
        parentId: null,
        level: 1,
        sortOrder: 0,
        documentId: document.id,
        path: '我的文档',
        pathSegments: ['我的文档'],
      })
      .returning();
    
    if (!node) {
      throw new Error('Failed to create "我的文档" node');
    }
    
    return node;
  });
  
  return result;
}

/**
 * 获取用户的"我的文档"根节点ID
 * @param userId 用户ID
 * @returns 节点ID，如果不存在则返回null
 */
export async function getUserMyDocumentsNodeId(userId: number): Promise<number | null> {
  const result = await db
    .select({
      nodeId: nodes.id,
    })
    .from(nodes)
    .leftJoin(documents, eq(nodes.documentId, documents.id))
    .where(
      and(
        isNull(nodes.parentId),
        eq(documents.ownerId, userId),
        eq(nodes.title, '我的文档')
      )
    )
    .limit(1);
  
  return result.length > 0 ? result[0].nodeId : null;
}