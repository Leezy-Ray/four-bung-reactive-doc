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
  fileUrl: varchar('file_url', { length: 500 }).notNull(), // 访问 URL（如 /api/files/1）
  fileSize: integer('file_size').notNull(), // 文件大小（字节）
  fileType: varchar('file_type', { length: 100 }), // MIME 类型（如 application/pdf）
  mimeType: varchar('mime_type', { length: 100 }), // MIME 类型的别名
  fileContent: text('file_content').notNull(), // 文件内容（Base64编码的二进制数据，存储在数据库中）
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

// 邮箱验证码表
export const emailVerificationCodes = pgTable('email_verification_codes', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull(),
  code: varchar('code', { length: 10 }).notNull(), // 验证码（6位数字）
  expiresAt: timestamp('expires_at').notNull(), // 过期时间（10分钟）
  used: boolean('used').notNull().default(false), // 是否已使用
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('email_verification_codes_email_idx').on(table.email),
  index('email_verification_codes_code_idx').on(table.code),
  index('email_verification_codes_expires_at_idx').on(table.expiresAt),
]);

// 用户目录表（nodes_user，用于存储用户专属的目录）
export const nodesUser = pgTable('nodes_user', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 200 }).notNull(), // 目录名称
  parentId: integer('parent_id'), // 父目录ID，null表示根目录
  ownerId: integer('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }), 
  // ownerId 必须存在，表示这是用户专属的目录
  documentId: integer('document_id').notNull().references(() => documentsPrivate.id, { onDelete: 'cascade' }),
  // documentId 关联到私有文档（必须，保证数据库一致性）
  
  // 目录路径（便于查询）
  path: varchar('path', { length: 500 }), // 完整路径，如 "我的文档/项目A"
  pathSegments: jsonb('path_segments'), // 路径段数组
  
  level: integer('level').notNull().default(1), // 层级深度
  sortOrder: integer('sort_order').notNull().default(0), // 排序顺序
  deletedAt: timestamp('deleted_at'), // 软删除时间戳，null 表示未删除
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('nodes_user_owner_id_idx').on(table.ownerId),
  index('nodes_user_parent_id_idx').on(table.parentId),
  index('nodes_user_path_idx').on(table.path),
  index('nodes_user_document_id_idx').on(table.documentId),
  index('nodes_user_deleted_at_idx').on(table.deletedAt),
  // 复合索引优化 (documentId, ownerId) 查询，用于权限检查
  index('nodes_user_document_owner_idx').on(table.documentId, table.ownerId),
  // 复合索引优化 (parentId, sortOrder) 查询，用于按顺序获取子节点
  index('nodes_user_parent_sort_idx').on(table.parentId, table.sortOrder),
  // 自引用外键约束
  foreignKey({
    columns: [table.parentId],
    foreignColumns: [table.id],
    name: 'nodes_user_parent_id_fk',
  }).onDelete('cascade'),
]);

// 公共文档表
export const documentsPublic = pgTable('documents_public', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 200 }), // 文档标题
  content: jsonb('content').notNull(), // Delta JSON 格式的内容
  searchText: text('search_text'), // 提取的纯文本，用于全文搜索
  deletedAt: timestamp('deleted_at'), // 软删除时间戳，null 表示未删除
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('documents_public_deleted_at_idx').on(table.deletedAt),
]);

// 私有文档表（用于存放用户私有文档，不包含 owner_id，通过 nodes_user.documentId 关联）
export const documentsPrivate = pgTable('documents_private', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 200 }), // 文档标题
  content: jsonb('content').notNull(), // Delta JSON 格式的内容
  searchText: text('search_text'), // 提取的纯文本，用于全文搜索
  deletedAt: timestamp('deleted_at'), // 软删除时间戳，null 表示未删除
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('documents_private_deleted_at_idx').on(table.deletedAt),
]);

// 文档权限表（仅用于公共文档的权限管理）
export const documentPermissions = pgTable('document_permissions', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull().references(() => documentsPublic.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  permission: varchar('permission', { length: 20 }).notNull(), // 'edit' | 'view'
  grantedBy: integer('granted_by').references(() => users.id), // 授权人（管理员）
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  unique().on(table.documentId, table.userId), // 每个用户对每个文档只有一种权限
  index('document_permissions_document_id_idx').on(table.documentId),
  index('document_permissions_user_id_idx').on(table.userId),
  // 复合索引优化 (documentId, userId) 查询，这是最常见的查询模式
  index('document_permissions_document_user_idx').on(table.documentId, table.userId),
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
  title: varchar('title', { length: 200 }), // 图表标题（metricId 对应的标题）
  
  // 通用字段
  fileName: varchar('file_name', { length: 255 }), // 原始文件名
  fileSize: integer('file_size'), // 文件大小（字节）
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('resources_type_idx').on(table.type),
]);

// 文档资源关联表（支持公共和私有文档）
export const documentResourcesPublic = pgTable('document_resources_public', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull().references(() => documentsPublic.id, { onDelete: 'cascade' }),
  resourceId: integer('resource_id').notNull().references(() => resources.id, { onDelete: 'cascade' }),
  positionInDelta: integer('position_in_delta'), // 在 Delta ops 中的索引位置
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('document_resources_public_document_id_idx').on(table.documentId),
  index('document_resources_public_resource_id_idx').on(table.resourceId),
  unique().on(table.documentId, table.resourceId),
]);

export const documentResourcesPrivate = pgTable('document_resources_private', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull().references(() => documentsPrivate.id, { onDelete: 'cascade' }),
  resourceId: integer('resource_id').notNull().references(() => resources.id, { onDelete: 'cascade' }),
  positionInDelta: integer('position_in_delta'), // 在 Delta ops 中的索引位置
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('document_resources_private_document_id_idx').on(table.documentId),
  index('document_resources_private_resource_id_idx').on(table.resourceId),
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
  documentId: integer('document_id').notNull().references(() => documentsPublic.id, { onDelete: 'cascade' }), // 关联到公共文档
  deletedAt: timestamp('deleted_at'), // 软删除时间戳，null 表示未删除
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('nodes_parent_id_idx').on(table.parentId),
  index('nodes_path_idx').on(table.path),
  // 添加 documentId 索引优化节点-文档关联查询
  index('nodes_document_id_idx').on(table.documentId),
  index('nodes_deleted_at_idx').on(table.deletedAt),
  // 复合索引优化 (parentId, sortOrder) 查询，用于按顺序获取子节点
  index('nodes_parent_sort_idx').on(table.parentId, table.sortOrder),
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
  ownedNodesUser: many(nodesUser, {
    relationName: 'nodesUserOwner',
  }),
  documentPermissions: many(documentPermissions, {
    relationName: 'permissionUser',
  }),
  grantedPermissions: many(documentPermissions, {
    relationName: 'permissionGranter',
  }),
}));

export const nodesUserRelations = relations(nodesUser, ({ one, many }) => ({
  owner: one(users, {
    fields: [nodesUser.ownerId],
    references: [users.id],
    relationName: 'nodesUserOwner',
  }),
  parent: one(nodesUser, {
    fields: [nodesUser.parentId],
    references: [nodesUser.id],
    relationName: 'parentToChildren',
  }),
  children: many(nodesUser, {
    relationName: 'parentToChildren',
  }),
  document: one(documentsPrivate, {
    fields: [nodesUser.documentId],
    references: [documentsPrivate.id],
  }),
}));

export const documentsPublicRelations = relations(documentsPublic, ({ many }) => ({
  documentResources: many(documentResourcesPublic),
  permissions: many(documentPermissions),
  nodes: many(nodes),
}));

export const documentsPrivateRelations = relations(documentsPrivate, ({ many }) => ({
  documentResources: many(documentResourcesPrivate),
  nodesUser: many(nodesUser),
}));

export const resourcesRelations = relations(resources, ({ many }) => ({
  documentResourcesPublic: many(documentResourcesPublic),
  documentResourcesPrivate: many(documentResourcesPrivate),
}));

export const documentResourcesPublicRelations = relations(documentResourcesPublic, ({ one }) => ({
  document: one(documentsPublic, {
    fields: [documentResourcesPublic.documentId],
    references: [documentsPublic.id],
  }),
  resource: one(resources, {
    fields: [documentResourcesPublic.resourceId],
    references: [resources.id],
  }),
}));

export const documentResourcesPrivateRelations = relations(documentResourcesPrivate, ({ one }) => ({
  document: one(documentsPrivate, {
    fields: [documentResourcesPrivate.documentId],
    references: [documentsPrivate.id],
  }),
  resource: one(resources, {
    fields: [documentResourcesPrivate.resourceId],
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
  document: one(documentsPublic, {
    fields: [nodes.documentId],
    references: [documentsPublic.id],
  }),
}));

export const documentPermissionsRelations = relations(documentPermissions, ({ one }) => ({
  document: one(documentsPublic, {
    fields: [documentPermissions.documentId],
    references: [documentsPublic.id],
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

// ========== 回收站表 ==========
export const trash = pgTable('trash', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull(), // 文档ID
  documentType: varchar('document_type', { length: 20 }).notNull(), // 'public' | 'private'
  nodeId: integer('node_id'), // 节点ID（nodes.id 或 nodesUser.id）
  nodeType: varchar('node_type', { length: 20 }), // 'public' | 'private'
  deletedBy: integer('deleted_by').notNull().references(() => users.id), // 删除者
  deletedAt: timestamp('deleted_at').defaultNow().notNull(), // 删除时间
  originalPath: varchar('original_path', { length: 500 }), // 原始路径（用于恢复）
  originalParentId: integer('original_parent_id'), // 原始父节点ID
  documentTitle: varchar('document_title', { length: 200 }), // 文档标题（快照）
}, (table) => [
  index('trash_document_id_idx').on(table.documentId),
  index('trash_deleted_by_idx').on(table.deletedBy),
  index('trash_deleted_at_idx').on(table.deletedAt),
  index('trash_document_type_idx').on(table.documentType),
  index('trash_node_id_idx').on(table.nodeId),
]);

export const trashRelations = relations(trash, ({ one }) => ({
  deletedByUser: one(users, {
    fields: [trash.deletedBy],
    references: [users.id],
  }),
}));

// ========== TypeScript 类型导出 ==========

export type DocumentPublic = typeof documentsPublic.$inferSelect;
export type NewDocumentPublic = typeof documentsPublic.$inferInsert;

export type DocumentPrivate = typeof documentsPrivate.$inferSelect;
export type NewDocumentPrivate = typeof documentsPrivate.$inferInsert;

export type DocumentPermission = typeof documentPermissions.$inferSelect;
export type NewDocumentPermission = typeof documentPermissions.$inferInsert;

export type Resource = typeof resources.$inferSelect;
export type NewResource = typeof resources.$inferInsert;

export type DocumentResourcePublic = typeof documentResourcesPublic.$inferSelect;
export type NewDocumentResourcePublic = typeof documentResourcesPublic.$inferInsert;

export type DocumentResourcePrivate = typeof documentResourcesPrivate.$inferSelect;
export type NewDocumentResourcePrivate = typeof documentResourcesPrivate.$inferInsert;

export type Node = typeof nodes.$inferSelect;
export type NewNode = typeof nodes.$inferInsert;

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type EmailVerificationCode = typeof emailVerificationCodes.$inferSelect;
export type NewEmailVerificationCode = typeof emailVerificationCodes.$inferInsert;

export type NodesUser = typeof nodesUser.$inferSelect;
export type NewNodesUser = typeof nodesUser.$inferInsert;

export type Trash = typeof trash.$inferSelect;
export type NewTrash = typeof trash.$inferInsert;