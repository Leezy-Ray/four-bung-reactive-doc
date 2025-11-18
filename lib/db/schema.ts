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

export type File = typeof files.$inferSelect;
export type NewFile = typeof files.$inferInsert;




// ========== 文件表 ==========
export const files = pgTable('files', {
  id: serial('id').primaryKey(),
  fileName: varchar('file_name', { length: 255 }).notNull(), // 原始文件名
  filePath: varchar('file_path', { length: 500 }).notNull(), // 服务器上的文件路径（相对于 public）
  fileUrl: varchar('file_url', { length: 500 }).notNull(), // 访问 URL（如 /uploads/xxx.pdf）
  fileSize: integer('file_size').notNull(), // 文件大小（字节）
  fileType: varchar('file_type', { length: 100 }), // MIME 类型（如 application/pdf）
  mimeType: varchar('mime_type', { length: 100 }), // MIME 类型的别名
  uploadedAt: timestamp('uploaded_at').defaultNow().notNull(), // 上传时间
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('files_file_name_idx').on(table.fileName),
  index('files_file_url_idx').on(table.fileUrl),
]);

// ========== 文档系统表 ==========

// ========== 用户和权限表 ==========

// 用户表
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  password: varchar('password', { length: 255 }), // bcrypt 加密，可选（访客用户可能没有密码）
  name: varchar('name', { length: 100 }),
  role: varchar('role', { length: 20 }).notNull().default('user'), // 'admin' | 'user'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('users_email_idx').on(table.email),
]);

// 文档表
export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  content: jsonb('content').notNull(), // Delta JSON 格式的内容
  ownerId: integer('owner_id').references(() => users.id, { onDelete: 'set null' }), // 文档所有者
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('documents_owner_id_idx').on(table.ownerId),
]);

// 文档权限表（方案B：编辑/查看两种权限）
export const documentPermissions = pgTable('document_permissions', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  permission: varchar('permission', { length: 20 }).notNull(), // 'edit' | 'view'
  grantedBy: integer('granted_by').references(() => users.id), // 授权人（管理员）
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  unique().on(table.documentId, table.userId), // 每个用户对每个文档只有一种权限
  index('document_permissions_document_id_idx').on(table.documentId),
  index('document_permissions_user_id_idx').on(table.userId),
]);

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
}, (table) => [
  index('resources_type_idx').on(table.type),
]);

// 文档资源关联表
export const documentResources = pgTable('document_resources', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  resourceId: integer('resource_id').notNull().references(() => resources.id, { onDelete: 'cascade' }),
  positionInDelta: integer('position_in_delta'), // 在 Delta ops 中的索引位置
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('document_resources_document_id_idx').on(table.documentId),
  index('document_resources_resource_id_idx').on(table.resourceId),
  unique().on(table.documentId, table.resourceId),
]);

// 节点表（统一存储为文件，所有节点都可以有子节点和内容）
export const nodes = pgTable('nodes', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 200 }).notNull(),
  parentId: integer('parent_id'), // 父节点ID，null表示根节点，使用外键约束
  level: integer('level').notNull().default(1), // 层级深度，从1开始
  sortOrder: integer('sort_order').notNull().default(0), // 排序顺序，同级节点按此字段排序
  path: varchar('path', { length: 500 }), // 完整路径，如 "介绍/配置环境"，自动生成
  pathSegments: jsonb('path_segments'), // 路径段数组，如 ["介绍", "配置环境"]，便于查询
  documentId: integer('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }), // 关联到 documents 表（每个节点必须有 document）
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('nodes_parent_id_idx').on(table.parentId),
  index('nodes_path_idx').on(table.path),
  // 移除了唯一约束，允许同一 parentId 下有相同的 title（只要 document_id 不同即可）
  // 自引用外键约束
  foreignKey({
    columns: [table.parentId],
    foreignColumns: [table.id],
    name: 'nodes_parent_id_fk',
  }).onDelete('cascade'),
]);

// ========== 关系定义 ==========

export const usersRelations = relations(users, ({ many }) => ({
  ownedDocuments: many(documents, {
    relationName: 'documentOwner',
  }),
  documentPermissions: many(documentPermissions, {
    relationName: 'permissionUser',
  }),
  grantedPermissions: many(documentPermissions, {
    relationName: 'permissionGranter',
  }),
}));

export const documentsRelations = relations(documents, ({ one, many }) => ({
  owner: one(users, {
    fields: [documents.ownerId],
    references: [users.id],
    relationName: 'documentOwner',
  }),
  node: one(nodes, {
    fields: [documents.id],
    references: [nodes.documentId],
  }),
  documentResources: many(documentResources),
  permissions: many(documentPermissions),
}));

export const documentPermissionsRelations = relations(documentPermissions, ({ one }) => ({
  document: one(documents, {
    fields: [documentPermissions.documentId],
    references: [documents.id],
  }),
  user: one(users, {
    fields: [documentPermissions.userId],
    references: [users.id],
    relationName: 'permissionUser',
  }),
  granter: one(users, {
    fields: [documentPermissions.grantedBy],
    references: [users.id],
    relationName: 'permissionGranter',
  }),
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

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type DocumentPermission = typeof documentPermissions.$inferSelect;
export type NewDocumentPermission = typeof documentPermissions.$inferInsert;