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
  NewNode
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

export async function getRootNodes() {
  return await db
    .select()
    .from(nodes)
    .where(isNull(nodes.parentId))
    .orderBy(asc(nodes.sortOrder));
}

export async function getChildrenNodes(parentId: number) {
  return await db
    .select()
    .from(nodes)
    .where(eq(nodes.parentId, parentId))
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

export async function deleteNode(id: number) {
  return await db.delete(nodes).where(eq(nodes.id, id)).returning();
}

// 递归获取节点树
export async function getNodeTree(parentId: number | null = null): Promise<any[]> {
  const items = await db
    .select({
      node: nodes,
      document: documents,
    })
    .from(nodes)
    .leftJoin(documents, eq(nodes.documentId, documents.id))
    .where(parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, parentId))
    .orderBy(asc(nodes.sortOrder));
  
  const result: any[] = [];
  for (const item of items) {
    const children = await getNodeTree(item.node.id);
    result.push({
      id: item.node.id,
      title: item.node.title,
      level: item.node.level,
      isDirectory: item.node.isDirectory,
      content: item.document?.content || null,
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