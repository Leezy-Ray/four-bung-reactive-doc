import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { asc, eq, and, inArray, gte, lte, isNull, desc, sql } from "drizzle-orm";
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
  documentsPublic,
  documentsPrivate,
  resources,
  documentResourcesPublic,
  documentResourcesPrivate,
  nodes,
  nodesUser,
  emailVerificationCodes,
  DocumentPublic,
  NewDocumentPublic,
  DocumentPrivate,
  NewDocumentPrivate,
  Resource,
  NewResource,
  DocumentResourcePublic,
  NewDocumentResourcePublic,
  EmailVerificationCode,
  NewEmailVerificationCode,
  DocumentResourcePrivate,
  NewDocumentResourcePrivate,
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
  trash,
  Trash,
  NewTrash,
} from "@/lib/db/schema";
import dotenv from "dotenv";
import { SQL } from "drizzle-orm";

// 加载环境变量（仅在开发环境或环境变量未设置时）
// 生产环境中，Docker 会通过 env_file 注入环境变量
if (!process.env.DATABASE_URL) {
  dotenv.config({
    path: process.env.NODE_ENV === "production" ? ".env.production" : ".env.local",
  });
}

// 创建数据库连接
const client = postgres(process.env.DATABASE_URL!);
export const db = drizzle(client);

// 导出表定义供事务使用
export { documentsPublic, documentsPrivate, nodes, files };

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

// 文档操作（支持公共和私有文档）
export async function getDocumentById(id: number, isPublic?: boolean) {
  // 如果没有指定 isPublic，并行查询两个表以提高性能
  if (isPublic === undefined) {
    const [publicDoc, privateDoc] = await Promise.all([
      db.select()
        .from(documentsPublic)
        .where(and(eq(documentsPublic.id, id), isNull(documentsPublic.deletedAt)))
        .limit(1),
      db.select()
        .from(documentsPrivate)
        .where(and(eq(documentsPrivate.id, id), isNull(documentsPrivate.deletedAt)))
        .limit(1)
    ]);
    
    if (publicDoc.length > 0) {
      return { data: publicDoc, isPublic: true };
    }
    if (privateDoc.length > 0) {
      return { data: privateDoc, isPublic: false };
    }
    return { data: [], isPublic: undefined };
  }
  
  if (isPublic) {
    const result = await db.select()
      .from(documentsPublic)
      .where(and(eq(documentsPublic.id, id), isNull(documentsPublic.deletedAt)))
      .limit(1);
    return { data: result, isPublic: true };
  } else {
    const result = await db.select()
      .from(documentsPrivate)
      .where(and(eq(documentsPrivate.id, id), isNull(documentsPrivate.deletedAt)))
      .limit(1);
    return { data: result, isPublic: false };
  }
}

export async function createDocument(data: NewDocumentPublic | NewDocumentPrivate, isPublic: boolean) {
  // 如果 content 存在，自动提取 searchText
  const documentData = { ...data };
  if (documentData.content) {
    const { extractTextFromDelta } = require('@/types/content');
    documentData.searchText = extractTextFromDelta(documentData.content as any);
  }
  
  if (isPublic) {
    return await db.insert(documentsPublic).values(documentData as NewDocumentPublic).returning();
  } else {
    return await db.insert(documentsPrivate).values(documentData as NewDocumentPrivate).returning();
  }
}

/**
 * 从 Delta JSON 中提取图表信息并更新 resources 表的 title 字段
 */
async function syncChartTitlesFromContent(documentId: number, content: any, isPublic: boolean) {
  if (!content || !content.ops) return;
  
  // 提取所有图表配置
  const chartConfigs: Array<{ metricId: number | string; config: any }> = [];
  
  for (const op of content.ops) {
    if (op.insert && typeof op.insert === 'object' && op.insert.chart) {
      const chartConfig = op.insert.chart;
      if (chartConfig.metricId) {
        chartConfigs.push({
          metricId: chartConfig.metricId,
          config: chartConfig,
        });
      }
    }
    // 也检查 multiColumn 中的图表
    if (op.insert && typeof op.insert === 'object' && op.insert.multiColumn) {
      const multiColumn = op.insert.multiColumn;
      if (multiColumn.items && Array.isArray(multiColumn.items)) {
        for (const item of multiColumn.items) {
          if (item.type === 'chart' && item.value && item.value.metricId) {
            chartConfigs.push({
              metricId: item.value.metricId,
              config: item.value,
            });
          }
        }
      }
    }
  }
  
  // 为每个图表创建或更新资源记录
  for (const { metricId, config } of chartConfigs) {
    try {
      // 查询 metric_name
      const metricIdNum = typeof metricId === 'string' ? parseInt(metricId) : metricId;
      if (isNaN(metricIdNum)) continue;
      
      // 使用原始 SQL 查询 future_metric_mapping 表
      // drizzle 的 execute 返回数组格式
      const metricResult = await db.execute<{ metric_name: string }>(sql`
        SELECT metric_name 
        FROM future_metric_mapping 
        WHERE id = ${metricIdNum}
        LIMIT 1
      `);
      
      // drizzle execute 返回的是数组
      const metricName = Array.isArray(metricResult) && metricResult.length > 0 
        ? metricResult[0].metric_name 
        : null;
      if (!metricName) continue;
      
      // 查找或创建资源记录
      // 首先尝试查找现有的资源（通过 chart_config 匹配）
      const existingResources = await db
        .select()
        .from(resources)
        .where(
          and(
            eq(resources.type, 'chart'),
            sql`${resources.chartConfig}->>'metricId' = ${String(metricIdNum)}`
          )
        )
        .limit(1);
      
      if (existingResources.length > 0) {
        // 更新现有资源的 title
        await updateResource(existingResources[0].id, { 
          title: metricName,
          chartConfig: config,
        });
        
        // 确保文档资源关联存在
        const docResources = isPublic
          ? await db.select().from(documentResourcesPublic).where(
              and(
                eq(documentResourcesPublic.documentId, documentId),
                eq(documentResourcesPublic.resourceId, existingResources[0].id)
              )
            )
          : await db.select().from(documentResourcesPrivate).where(
              and(
                eq(documentResourcesPrivate.documentId, documentId),
                eq(documentResourcesPrivate.resourceId, existingResources[0].id)
              )
            );
        
        if (docResources.length === 0) {
          await createDocumentResource({
            documentId,
            resourceId: existingResources[0].id,
            positionInDelta: null,
          }, isPublic);
        }
      } else {
        // 创建新资源
        const newResource = await createResource({
          type: 'chart',
          chartConfig: config,
          title: metricName,
        });
        
        // 创建文档资源关联
        await createDocumentResource({
          documentId,
          resourceId: newResource[0].id,
          positionInDelta: null,
        }, isPublic);
      }
    } catch (error) {
      console.error(`Error syncing chart title for metricId ${metricId}:`, error);
      // 继续处理其他图表，不中断整个流程
    }
  }
}

export async function updateDocument(id: number, data: Partial<NewDocumentPublic | NewDocumentPrivate>, isPublic?: boolean) {
  // 如果没有指定 isPublic，先查找文档类型
  if (isPublic === undefined) {
    const docResult = await getDocumentById(id);
    if (docResult.data.length === 0) {
      throw new Error('Document not found');
    }
    isPublic = docResult.isPublic!;
  }
  
  // 如果 content 存在，自动提取 searchText
  const updateData = { ...data };
  if (updateData.content) {
    const { extractTextFromDelta } = require('@/types/content');
    updateData.searchText = extractTextFromDelta(updateData.content as any);
    
    // 同步图表标题
    await syncChartTitlesFromContent(id, updateData.content, isPublic);
  }
  
  if (isPublic) {
    return await db.update(documentsPublic).set({ ...updateData, updatedAt: new Date() }).where(eq(documentsPublic.id, id)).returning();
  } else {
    return await db.update(documentsPrivate).set({ ...updateData, updatedAt: new Date() }).where(eq(documentsPrivate.id, id)).returning();
  }
}

/**
 * 软删除文档（移动到回收站）
 * @param id 文档ID
 * @param deletedBy 删除者用户ID
 * @param nodeId 节点ID（可选）
 * @param nodeType 节点类型（可选）
 * @param originalPath 原始路径（可选）
 * @param originalParentId 原始父节点ID（可选）
 * @param isPublic 文档类型（可选，如果不提供会自动检测）
 */
export async function deleteDocument(
  id: number, 
  deletedBy: number,
  nodeId?: number,
  nodeType?: 'public' | 'private',
  originalPath?: string,
  originalParentId?: number | null,
  isPublic?: boolean
) {
  // // 如果没有指定 isPublic，先查找文档类型
  // if (isPublic === undefined) {
  //   const docResult = await getDocumentById(id);
  //   if (docResult.data.length === 0) {
  //     throw new Error('Document not found');
  //   }
  //   isPublic = docResult.isPublic!;
  // }
  
  const now = new Date();
  let documentTitle: string | null = null;
  
  // 获取文档标题
  if (isPublic) {
    const doc = await db.select().from(documentsPublic).where(eq(documentsPublic.id, id)).limit(1);
    if (doc.length > 0) {
      documentTitle = doc[0].title || null;
    }
    // 软删除公共文档
    await db.update(documentsPublic)
      .set({ deletedAt: now })
      .where(eq(documentsPublic.id, id));
  } else {
    const doc = await db.select().from(documentsPrivate).where(eq(documentsPrivate.id, id)).limit(1);
    if (doc.length > 0) {
      documentTitle = doc[0].title || null;
    }
    // 软删除私有文档
    await db.update(documentsPrivate)
      .set({ deletedAt: now })
      .where(eq(documentsPrivate.id, id));
  }
  
  // 记录到回收站
  await db.insert(trash).values({
    documentId: id,
    documentType: isPublic ? 'public' : 'private',
    nodeId: nodeId || null,
    nodeType: nodeType || null,
    deletedBy,
    deletedAt: now,
    originalPath: originalPath || null,
    originalParentId: originalParentId || null,
    documentTitle: documentTitle || null,
  });
  
  return { success: true };
}

// 节点操作
export async function getNodeById(id: number) {
  const result = await db
    .select({
      node: nodes,
      document: documentsPublic,
    })
    .from(nodes)
    .leftJoin(documentsPublic, eq(nodes.documentId, documentsPublic.id))
    .where(and(eq(nodes.id, id), isNull(nodes.deletedAt), isNull(documentsPublic.deletedAt)))
    .limit(1);
  
  if (result.length === 0) return null;
  
  return {
    ...result[0].node,
    document: result[0].document,
  };
}

// 通过 documentId 查找 nodeId（用于公共文档）
export async function getNodeByDocumentId(documentId: number) {
  const result = await db
    .select({
      node: nodes,
      document: documentsPublic,
    })
    .from(nodes)
    .leftJoin(documentsPublic, eq(nodes.documentId, documentsPublic.id))
    .where(eq(nodes.documentId, documentId))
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
  // 公共目录节点（nodes 表关联 documentsPublic，不需要 ownerId 过滤）
  return await db
    .select()
    .from(nodes)
    .where(and(isNull(nodes.parentId), isNull(nodes.deletedAt)))
    .orderBy(asc(nodes.sortOrder));
}

/**
 * 获取子节点（只返回属于指定用户的节点）
 * @param parentId 父节点ID
 * @param userId 用户ID，如果提供则只返回属于该用户的节点
 */
export async function getChildrenNodes(parentId: number, userId?: number) {
  // 公共目录节点（nodes 表关联 documentsPublic，不需要 ownerId 过滤）
  return await db
    .select()
    .from(nodes)
    .where(and(eq(nodes.parentId, parentId), isNull(nodes.deletedAt)))
    .orderBy(asc(nodes.sortOrder));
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

/**
 * 软删除节点（移动到回收站）
 * 优化版本：使用路径匹配批量删除子节点，只更新 nodes 表的 deletedAt
 * @param id 节点ID
 * @param deletedBy 删除者用户ID
 */
export async function deleteNode(id: number, deletedBy: number) {
  return await db.transaction(async (tx) => {
    // 先检查节点是否存在且未删除
    const node = await tx.select()
      .from(nodes)
      .where(and(eq(nodes.id, id), isNull(nodes.deletedAt)))
      .limit(1);
    
    if (node.length === 0) {
      return [];
    }
    
    const now = new Date();
    const nodePath = node[0].path || '';
    
    // 使用路径匹配批量软删除所有子节点（优化性能）
    // 先删除所有子节点（路径以 nodePath + '/' 开头的节点）
    if (nodePath) {
      await tx.update(nodes)
        .set({ deletedAt: now })
        .where(and(
          sql`${nodes.path} LIKE ${nodePath + '/%'}`,
          isNull(nodes.deletedAt)
        ));
    }
    
    // 软删除当前节点
    await tx.update(nodes)
      .set({ deletedAt: now })
      .where(eq(nodes.id, id));
    
    // 记录到回收站（只记录当前节点，子节点会在恢复时自动恢复）
    const { trash } = await import('./schema');
    const { documentsPublic } = await import('./schema');
    
    // 获取文档标题
    const [doc] = await tx.select()
      .from(documentsPublic)
      .where(eq(documentsPublic.id, node[0].documentId))
      .limit(1);
    
    const documentTitle = doc?.title || null;
    
    // 记录到回收站
    await tx.insert(trash).values({
      documentId: node[0].documentId,
      documentType: 'public',
      nodeId: id,
      nodeType: 'public',
      deletedBy: deletedBy,
      deletedAt: now,
      originalPath: nodePath || null,
      originalParentId: node[0].parentId,
      documentTitle: documentTitle,
    });
    
    return [node[0]];
  });
}

/**
 * 递归获取节点树（包含文档内容）
 * 优化版本：一次性查询所有节点，在内存中构建树结构，避免 N+1 查询问题
 * @param parentId 父节点ID，null表示根节点
 * @param userId 用户ID，如果提供则只返回属于该用户的节点
 */
export async function getNodeTree(parentId: number | null = null, userId?: number): Promise<any[]> {
  // 一次性查询所有节点和文档（避免递归查询），过滤已删除的
  const allItems = await db
    .select({
      node: nodes,
      document: documentsPublic,
    })
    .from(nodes)
    .leftJoin(documentsPublic, eq(nodes.documentId, documentsPublic.id))
    .where(and(isNull(nodes.deletedAt), isNull(documentsPublic.deletedAt)))
    .orderBy(asc(nodes.sortOrder));
  
  // 在内存中构建树结构
  const nodeMap = new Map<number, any>();
  const rootNodes: any[] = [];
  
  // 第一遍：创建所有节点的映射
  allItems.forEach(item => {
    nodeMap.set(item.node.id, {
      id: item.node.id,
      title: item.node.title,
      level: item.node.level,
      parentId: item.node.parentId,
      content: item.document?.content || null,
      children: [],
    });
  });
  
  // 第二遍：构建父子关系
  allItems.forEach(item => {
    const nodeObj = nodeMap.get(item.node.id)!;
    if (item.node.parentId === null) {
      rootNodes.push(nodeObj);
    } else {
      const parent = nodeMap.get(item.node.parentId);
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
 * 递归获取节点树结构（不包含文档内容，轻量级）
 * 优化版本：一次性查询所有节点，在内存中构建树结构，避免 N+1 查询问题
 * @param parentId 父节点ID，null表示根节点
 * @param userId 用户ID，如果提供则只返回属于该用户的节点
 */
export async function getNodeTreeStructure(parentId: number | null = null, userId?: number): Promise<any[]> {
  // 一次性查询所有节点（避免递归查询），过滤已删除的
  const allNodes = await db
    .select({
      id: nodes.id,
      title: nodes.title,
      level: nodes.level,
      parentId: nodes.parentId,
      documentId: nodes.documentId,
      sortOrder: nodes.sortOrder,
    })
    .from(nodes)
    .where(isNull(nodes.deletedAt))
    .orderBy(asc(nodes.sortOrder));
  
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
      content: node.documentId ? undefined : null, // 有 documentId 时设为 undefined（表示可能有内容），没有时为 null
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

// 文档资源关联操作（支持公共和私有文档）
export async function getDocumentResources(documentId: number, isPublic: boolean) {
  if (isPublic) {
    return await db
      .select({
        documentResource: documentResourcesPublic,
        resource: resources,
      })
      .from(documentResourcesPublic)
      .innerJoin(resources, eq(documentResourcesPublic.resourceId, resources.id))
      .where(eq(documentResourcesPublic.documentId, documentId));
  } else {
    return await db
      .select({
        documentResource: documentResourcesPrivate,
        resource: resources,
      })
      .from(documentResourcesPrivate)
      .innerJoin(resources, eq(documentResourcesPrivate.resourceId, resources.id))
      .where(eq(documentResourcesPrivate.documentId, documentId));
  }
}

export async function createDocumentResource(data: NewDocumentResourcePublic | NewDocumentResourcePrivate, isPublic: boolean) {
  if (isPublic) {
    return await db.insert(documentResourcesPublic).values(data as NewDocumentResourcePublic).returning();
  } else {
    return await db.insert(documentResourcesPrivate).values(data as NewDocumentResourcePrivate).returning();
  }
}

export async function deleteDocumentResource(id: number, isPublic: boolean) {
  if (isPublic) {
    return await db.delete(documentResourcesPublic).where(eq(documentResourcesPublic.id, id)).returning();
  } else {
    return await db.delete(documentResourcesPrivate).where(eq(documentResourcesPrivate.id, id)).returning();
  }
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
  // 获取所有公共文档
  const publicDocsRaw = await db
    .select({
      id: documentsPublic.id,
      createdAt: documentsPublic.createdAt,
      updatedAt: documentsPublic.updatedAt,
    })
    .from(documentsPublic)
    .orderBy(desc(documentsPublic.updatedAt));
  
  // 获取所有私有文档
  const privateDocsRaw = await db
    .select({
      id: documentsPrivate.id,
      createdAt: documentsPrivate.createdAt,
      updatedAt: documentsPrivate.updatedAt,
    })
    .from(documentsPrivate)
    .orderBy(desc(documentsPrivate.updatedAt));
  
  // 添加 isPublic 标记并合并
  const publicDocs = publicDocsRaw.map(doc => ({ ...doc, isPublic: true as const }));
  const privateDocs = privateDocsRaw.map(doc => ({ ...doc, isPublic: false as const }));
  
  // 合并并排序
  return [...publicDocs, ...privateDocs].sort((a, b) => {
    const dateA = a.updatedAt instanceof Date ? a.updatedAt : new Date(a.updatedAt);
    const dateB = b.updatedAt instanceof Date ? b.updatedAt : new Date(b.updatedAt);
    return dateB.getTime() - dateA.getTime();
  });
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

// ========== 邮箱验证码相关操作 ==========

// 生成6位数字验证码
function generateVerificationCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// 创建验证码
export async function createVerificationCode(email: string): Promise<string> {
  // 删除该邮箱的旧验证码
  await db
    .delete(emailVerificationCodes)
    .where(eq(emailVerificationCodes.email, email));

  // 生成新验证码
  const code = generateVerificationCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10分钟后过期

  await db.insert(emailVerificationCodes).values({
    email,
    code,
    expiresAt,
    used: false,
  });

  return code;
}

// 验证验证码
export async function verifyCode(
  email: string,
  code: string
): Promise<boolean> {
  const now = new Date();
  
  const [verificationCode] = await db
    .select()
    .from(emailVerificationCodes)
    .where(
      and(
        eq(emailVerificationCodes.email, email),
        eq(emailVerificationCodes.code, code),
        eq(emailVerificationCodes.used, false),
        gte(emailVerificationCodes.expiresAt, now)
      )
    )
    .limit(1);

  if (!verificationCode) {
    return false;
  }

  // 标记验证码为已使用
  await db
    .update(emailVerificationCodes)
    .set({ used: true })
    .where(eq(emailVerificationCodes.id, verificationCode.id));

  return true;
}

// 清理过期的验证码（可选，用于定期清理）
export async function cleanupExpiredCodes(): Promise<void> {
  const now = new Date();
  await db
    .delete(emailVerificationCodes)
    .where(lte(emailVerificationCodes.expiresAt, now));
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

/**
 * 优化版本：一次性查询文档类型和权限信息，减少数据库往返
 */
export async function isDocumentOwner(
  documentId: number,
  userId: number,
  isPublic?: boolean
): Promise<boolean> {
  // 如果没有指定 isPublic，先查找文档类型
  if (isPublic === undefined) {
    const docResult = await getDocumentById(documentId);
    if (docResult.data.length === 0) {
      return false;
    }
    isPublic = docResult.isPublic!;
  }
  
  // 公共文档没有 ownerId，需要通过权限表检查
  if (isPublic) {
    // 检查是否有编辑权限
    const permission = await getDocumentPermission(documentId, userId);
    return permission === 'edit';
  } else {
    // 私有文档通过 nodes_user 表的 ownerId 检查
    const [nodeUser] = await db
      .select()
      .from(nodesUser)
      .where(
        and(
          eq(nodesUser.documentId, documentId),
          eq(nodesUser.ownerId, userId)
        )
      )
      .limit(1);
    
    return !!nodeUser;
  }
}

/**
 * 优化版本：一次性获取文档权限信息（包括文档类型和权限）
 * 减少数据库查询次数
 */
export async function getDocumentPermissionOptimized(
  documentId: number,
  userId: number
): Promise<{ permission: "edit" | "view" | "none"; isPublic: boolean }> {
  // 并行查询文档类型和权限信息
  const [publicDoc, privateDoc, permission] = await Promise.all([
    db.select().from(documentsPublic).where(eq(documentsPublic.id, documentId)).limit(1),
    db.select().from(documentsPrivate).where(eq(documentsPrivate.id, documentId)).limit(1),
    db
      .select()
      .from(documentPermissions)
      .where(
        and(
          eq(documentPermissions.documentId, documentId),
          eq(documentPermissions.userId, userId)
        )
      )
      .limit(1),
  ]);
  
  const isPublic = publicDoc.length > 0;
  
  // 如果是公共文档，检查权限表
  if (isPublic) {
    if (permission.length > 0) {
      return { permission: permission[0].permission as "edit" | "view", isPublic: true };
    }
    return { permission: "none", isPublic: true };
  }
  
  // 如果是私有文档，检查是否是所有者
  if (privateDoc.length > 0) {
    const [nodeUser] = await db
      .select()
      .from(nodesUser)
      .where(
        and(
          eq(nodesUser.documentId, documentId),
          eq(nodesUser.ownerId, userId)
        )
      )
      .limit(1);
    
    if (nodeUser) {
      return { permission: "edit", isPublic: false };
    }
  }
  
  return { permission: "none", isPublic: false };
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

// ========== 回收站相关操作 ==========

/**
 * 获取用户的回收站列表
 * @param userId 用户ID
 * @param documentType 文档类型（'public' | 'private' | undefined 表示全部）
 */
export async function getTrashItems(userId: number, documentType?: 'public' | 'private') {
  const conditions = [eq(trash.deletedBy, userId)];
  
  if (documentType) {
    conditions.push(eq(trash.documentType, documentType));
  }
  
  const items = await db
    .select({
      trash: trash,
      deletedByUser: users,
    })
    .from(trash)
    .leftJoin(users, eq(trash.deletedBy, users.id))
    .where(and(...conditions))
    .orderBy(desc(trash.deletedAt));
  
  // 为每个项目查询子文档数量和标题（使用路径匹配查询所有已删除的子节点）
  const itemsWithChildren = await Promise.all(
    items.map(async (item) => {
      let childCount = 0;
      let childTitles: string[] = [];
      
      // 使用路径匹配查询所有子节点（更准确且性能更好）
      if (item.trash.nodeId && item.trash.originalPath) {
        if (item.trash.documentType === 'public') {
          // 查询所有路径以 originalPath + '/' 开头的已删除节点（直接使用节点表的 title 字段）
          const childNodes = await db
            .select({
              id: nodes.id,
              title: nodes.title,
            })
            .from(nodes)
            .where(and(
              sql`${nodes.path} LIKE ${item.trash.originalPath + '/%'}`,
              sql`${nodes.deletedAt} IS NOT NULL`
            ));
          
          childCount = childNodes.length;
          childTitles = childNodes.map(node => node.title || '未命名文档');
        } else if (item.trash.documentType === 'private') {
          // 查询所有路径以 originalPath + '/' 开头的已删除节点（直接使用节点表的 name 字段）
          // 需要过滤 ownerId，确保只查询属于当前用户的节点
          const childNodes = await db
            .select({
              id: nodesUser.id,
              name: nodesUser.name,
            })
            .from(nodesUser)
            .where(and(
              sql`${nodesUser.path} LIKE ${item.trash.originalPath + '/%'}`,
              sql`${nodesUser.deletedAt} IS NOT NULL`,
              eq(nodesUser.ownerId, userId) // 只查询属于当前用户的节点
            ));
          
          childCount = childNodes.length;
          childTitles = childNodes.map(node => node.name || '未命名文档');
        }
      }
      
      return {
        ...item,
        childCount,
        childTitles,
      };
    })
  );
  
  return itemsWithChildren;
}

/**
 * 恢复文档（从回收站）
 * 优化版本：使用路径匹配批量恢复所有子节点
 * @param trashId 回收站记录ID
 * @param userId 用户ID（用于权限验证）
 */
export async function restoreDocument(trashId: number, userId: number) {
  return await db.transaction(async (tx) => {
    // 1. 获取回收站记录
    const trashRecord = await tx.select()
      .from(trash)
      .where(and(eq(trash.id, trashId), eq(trash.deletedBy, userId)))
      .limit(1);
    
    if (trashRecord.length === 0) {
      throw new Error('回收站记录不存在或无权恢复');
    }
    
    const record = trashRecord[0];
    
    // 2. 恢复文档（清除 deletedAt）
    if (record.documentType === 'public') {
      await tx.update(documentsPublic)
        .set({ deletedAt: null })
        .where(eq(documentsPublic.id, record.documentId));
      
      // 恢复节点及其所有子节点（使用路径匹配批量恢复）
      if (record.nodeId && record.originalPath) {
        // 先恢复所有子节点（路径以 originalPath + '/' 开头的节点）
        await tx.update(nodes)
          .set({ deletedAt: null })
          .where(and(
            sql`${nodes.path} LIKE ${record.originalPath + '/%'}`,
            sql`${nodes.deletedAt} IS NOT NULL`
          ));
        
        // 恢复当前节点
        await tx.update(nodes)
          .set({ deletedAt: null, parentId: record.originalParentId })
          .where(eq(nodes.id, record.nodeId));
      } else if (record.nodeId) {
        // 如果没有路径，只恢复当前节点
        await tx.update(nodes)
          .set({ deletedAt: null, parentId: record.originalParentId })
          .where(eq(nodes.id, record.nodeId));
      }
    } else {
      await tx.update(documentsPrivate)
        .set({ deletedAt: null })
        .where(eq(documentsPrivate.id, record.documentId));
      
      // 恢复节点及其所有子节点（使用路径匹配批量恢复）
      if (record.nodeId && record.originalPath) {
        // 先恢复所有子节点（路径以 originalPath + '/' 开头的节点）
        await tx.update(nodesUser)
          .set({ deletedAt: null })
          .where(and(
            sql`${nodesUser.path} LIKE ${record.originalPath + '/%'}`,
            sql`${nodesUser.deletedAt} IS NOT NULL`
          ));
        
        // 恢复当前节点
        await tx.update(nodesUser)
          .set({ deletedAt: null, parentId: record.originalParentId })
          .where(eq(nodesUser.id, record.nodeId));
      } else if (record.nodeId) {
        // 如果没有路径，只恢复当前节点
        await tx.update(nodesUser)
          .set({ deletedAt: null, parentId: record.originalParentId })
          .where(eq(nodesUser.id, record.nodeId));
      }
    }
    
    // 3. 删除回收站记录
    await tx.delete(trash).where(eq(trash.id, trashId));
    
    return { success: true };
  });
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
  // 检查是否已经存在"我的文档"根目录（nodes_user 表）
  const existingFolders = await db
    .select()
    .from(nodesUser)
    .where(
      and(
        isNull(nodesUser.parentId),
        eq(nodesUser.ownerId, userId),
        eq(nodesUser.name, '我的文档')
      )
    )
    .limit(1);
  
  if (existingFolders.length > 0) {
    return existingFolders[0];
  }
  
  // 如果不存在，创建"我的文档"根目录（使用 nodes-user-utils）
  const { createUserDefaultRoot } = await import('@/lib/db/nodes-user-utils');
  return await createUserDefaultRoot(userId);
}

/**
 * 获取用户的"我的文档"根节点ID
 * @param userId 用户ID
 * @returns 节点ID，如果不存在则返回null
 */
export async function getUserMyDocumentsNodeId(userId: number): Promise<number | null> {
  // 从 nodes_user 表获取"我的文档"根目录ID
  const result = await db
    .select({
      folderId: nodesUser.id,
    })
    .from(nodesUser)
    .where(
      and(
        isNull(nodesUser.parentId),
        eq(nodesUser.ownerId, userId),
        eq(nodesUser.name, '我的文档')
      )
    )
    .limit(1);
  
  return result.length > 0 ? result[0].folderId : null;
}