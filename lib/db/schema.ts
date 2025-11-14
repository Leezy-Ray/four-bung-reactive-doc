import { pgTable, serial, varchar, integer, date, numeric, text, jsonb, timestamp, boolean, index, unique, foreignKey } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// 期货数据表
export const futureData = pgTable('future_data', {
  id: serial('id').primaryKey(),
  futureCode: varchar('future_code', { length: 50 }).notNull().unique(),
  chineseName: varchar('chinese_name', { length: 100 }),
});

// 因子名称表
export const factorNames = pgTable('factor_names', {
  id: serial('id').primaryKey(),
  factorName: varchar('factor_name', { length: 100 }).notNull().unique(),
  description: varchar('description', { length: 100 }),
});

// 因子值表
export const factorValues = pgTable('factor_values', {
  id: serial('id').primaryKey(),
  factorId: integer('factor_id').notNull().references(() => factorNames.id),
  futureId: integer('future_id').notNull().references(() => futureData.id),
  date: date('date').notNull(),
  value: numeric('value').notNull(),
});

// 期货指标名称表
export const futureMetricName = pgTable('future_metric_name', {
  id: serial('id').primaryKey(),
  metricName: varchar('metric_name', { length: 100 }).notNull().unique(),
});

// TypeScript类型定义
export type FutureData = typeof futureData.$inferSelect;
export type NewFutureData = typeof futureData.$inferInsert;

export type FactorName = typeof factorNames.$inferSelect;
export type NewFactorName = typeof factorNames.$inferInsert;

export type FactorValue = typeof factorValues.$inferSelect;
export type NewFactorValue = typeof factorValues.$inferInsert;

export type FutureMetricName = typeof futureMetricName.$inferSelect;
export type NewFutureMetricName = typeof futureMetricName.$inferInsert;




// ========== 文档系统表 ==========

// 文档表
export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  content: jsonb('content').notNull(), // Delta JSON 格式的内容
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 资源表
export const resources = pgTable('resources', {
  id: serial('id').primaryKey(),
  type: varchar('type', { length: 20 }).notNull(), // 'image' | 'chart' | 'file'
  
  // 图片相关字段
  imageData: text('image_data'), // base64 编码的图片数据（当前使用）
  imagePath: varchar('image_path', { length: 500 }), // 图片文件路径（未来使用）
  imageMimeType: varchar('image_mime_type', { length: 50 }), // 图片MIME类型，如 'image/png'
  
  // 图表相关字段
  chartConfig: jsonb('chart_config'), // 图表配置：{ metricId, startYear, endYear, yAxisMin, yAxisMax }
  
  // 通用字段
  fileName: varchar('file_name', { length: 255 }), // 原始文件名
  fileSize: integer('file_size'), // 文件大小（字节）
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  typeIdx: index('resources_type_idx').on(table.type),
}));

// 文档资源关联表
export const documentResources = pgTable('document_resources', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  resourceId: integer('resource_id').notNull().references(() => resources.id, { onDelete: 'cascade' }),
  positionInDelta: integer('position_in_delta'), // 在 Delta ops 中的索引位置
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  documentIdIdx: index('document_resources_document_id_idx').on(table.documentId),
  resourceIdIdx: index('document_resources_resource_id_idx').on(table.resourceId),
  uniqueDocumentResource: unique().on(table.documentId, table.resourceId),
}));

// 节点表（统一存储目录和文档）
export const nodes = pgTable('nodes', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 200 }).notNull(),
  isDirectory: boolean('is_directory').notNull().default(false),
  parentId: integer('parent_id'), // 父节点ID，null表示根节点，使用外键约束
  level: integer('level').notNull().default(1), // 层级深度，从1开始
  sortOrder: integer('sort_order').notNull().default(0), // 排序顺序，同级节点按此字段排序
  path: varchar('path', { length: 500 }), // 完整路径，如 "介绍/配置环境"，自动生成
  pathSegments: jsonb('path_segments'), // 路径段数组，如 ["介绍", "配置环境"]，便于查询
  documentId: integer('document_id').references(() => documents.id, { onDelete: 'set null' }), // 关联到 documents 表
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  parentIdIdx: index('nodes_parent_id_idx').on(table.parentId),
  pathIdx: index('nodes_path_idx').on(table.path),
  isDirectoryIdx: index('nodes_is_directory_idx').on(table.isDirectory),
  uniqueParentTitle: unique().on(table.parentId, table.title),
  // 自引用外键约束
  parentIdFk: foreignKey({
    columns: [table.parentId],
    foreignColumns: [table.id],
    name: 'nodes_parent_id_fk',
  }).onDelete('cascade'),
}));

// ========== 关系定义 ==========

export const documentsRelations = relations(documents, ({ one, many }) => ({
  node: one(nodes, {
    fields: [documents.id],
    references: [nodes.documentId],
  }),
  documentResources: many(documentResources),
}));

export const resourcesRelations = relations(resources, ({ many }) => ({
  documentResources: many(documentResources),
}));

export const documentResourcesRelations = relations(documentResources, ({ one }) => ({
  document: one(documents, {
    fields: [documentResources.documentId],
    references: [documents.id],
  }),
  resource: one(resources, {
    fields: [documentResources.resourceId],
    references: [resources.id],
  }),
}));

export const nodesRelations = relations(nodes, ({ one, many }) => ({
  parent: one(nodes, {
    fields: [nodes.parentId],
    references: [nodes.id],
    relationName: 'parentToChildren',
  }),
  children: many(nodes, {
    relationName: 'parentToChildren',
  }),
  document: one(documents, {
    fields: [nodes.documentId],
    references: [documents.id],
  }),
}));

// ========== TypeScript 类型导出 ==========

export type Document = typeof documents.$inferSelect;
export type NewDocument = typeof documents.$inferInsert;

export type Resource = typeof resources.$inferSelect;
export type NewResource = typeof resources.$inferInsert;

export type DocumentResource = typeof documentResources.$inferSelect;
export type NewDocumentResource = typeof documentResources.$inferInsert;

export type Node = typeof nodes.$inferSelect;
export type NewNode = typeof nodes.$inferInsert;