# 文档编辑器系统 - 开发文档

一个基于 Next.js 的富文本文档编辑器系统，支持目录树管理、图表插入、多列布局等功能。

## 📋 目录

- [项目概述](#项目概述)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [快速开始](#快速开始)
- [数据库设计](#数据库设计)
- [开发指南](#开发指南)
  - [添加新的 API 路由](#添加新的-api-路由)
  - [创建新的组件](#创建新的组件)
  - [扩展富文本编辑器功能](#扩展富文本编辑器功能)
  - [添加新的数据库表](#添加新的数据库表)
  - [添加新的资源类型](#添加新的资源类型)
- [API 文档](#api-文档)
- [组件文档](#组件文档)
- [常见问题](#常见问题)

## 🎯 项目概述

本项目是一个功能完整的文档编辑和管理系统，主要特性包括：

- **富文本编辑**：基于 Quill 的富文本编辑器，支持格式化、图片、列表等
- **目录树管理**：支持多级目录和文档的树形结构管理
- **图表功能**：支持插入动态图表（基于 ECharts）
- **多列布局**：支持在文档中插入多列布局
- **资源管理**：统一的资源管理系统（图片、图表等）
- **数据库持久化**：所有数据保存到 PostgreSQL 数据库

## 🛠 技术栈

- **框架**: Next.js 16 (App Router)
- **语言**: TypeScript
- **数据库**: PostgreSQL
- **ORM**: Drizzle ORM
- **富文本编辑器**: Quill
- **图表库**: ECharts + echarts-for-react
- **样式**: Tailwind CSS 4
- **包管理**: Bun

## 📁 项目结构

```
my-app/
├── app/                          # Next.js App Router
│   ├── api/                      # API 路由
│   │   ├── nodes/                # 节点（目录/文档）API
│   │   ├── documents/            # 文档内容 API
│   │   └── chart-data/           # 图表数据 API
│   ├── editor/                   # 编辑器页面
│   │   ├── layout.tsx           # 编辑器布局（目录树 + 编辑器）
│   │   ├── page.tsx              # 编辑器主页面
│   │   └── context.tsx           # 编辑器上下文
│   └── globals.css              # 全局样式
│
├── components/                    # React 组件
│   ├── RichTextEditor.tsx        # 富文本编辑器（包装组件）
│   ├── RichTextEditorCore.tsx    # 富文本编辑器核心
│   ├── ChartConfigDialog.tsx     # 图表配置对话框
│   ├── MultiColumnConfigDialog.tsx # 多列布局配置对话框
│   ├── SaveNotification.tsx       # 保存通知弹窗
│   └── ...                       # 其他组件
│
├── lib/                          # 工具库
│   ├── db/                       # 数据库相关
│   │   ├── schema.ts             # 数据库表结构定义
│   │   ├── queries.ts            # 数据库查询函数
│   │   ├── node-utils.ts         # 节点工具函数
│   │   └── migrate.ts            # 数据库迁移脚本
│   └── quill/                    # Quill 相关
│       ├── formats/              # 自定义格式（Chart, MultiColumn）
│       └── utils/                # Quill 工具函数
│
├── types/                        # TypeScript 类型定义
│   └── content.ts                # 内容类型（Delta JSON）
│
└── drizzle/                      # 数据库迁移文件
```

## 🚀 快速开始

### 1. 环境要求

- Node.js 18+ 或 Bun
- PostgreSQL 数据库
- Bun 包管理器（推荐）

### 2. 安装依赖

```bash
bun install
```

### 3. 配置环境变量

创建 `.env.local` 文件：

```env
DATABASE_URL=postgresql://user:password@localhost:5432/dbname
```

### 4. 数据库迁移

```bash
# 生成迁移文件
bun run db:generate

# 执行迁移
bun run db:migrate

# 可视化数据库（可选）
bun run db:studio
```

### 5. 启动开发服务器

```bash
bun run dev
```

访问 http://localhost:3000

## 🗄 数据库设计

### 核心表结构

#### 1. `documents` - 文档表
存储文档的 Delta JSON 内容。

```typescript
{
  id: number;
  content: jsonb;        // Delta JSON 格式的内容
  createdAt: timestamp;
  updatedAt: timestamp;
}
```

#### 2. `nodes` - 节点表（目录和文档）
统一存储目录和文档节点，支持树形结构。

```typescript
{
  id: number;
  title: string;         // 节点标题
  isDirectory: boolean; // 是否为目录
  parentId: number | null; // 父节点ID（自引用）
  level: number;        // 层级深度
  sortOrder: number;    // 排序顺序
  path: string;         // 完整路径（如 "介绍/配置环境"）
  pathSegments: jsonb;  // 路径段数组
  documentId: number | null; // 关联的文档ID（仅文档节点有值）
  createdAt: timestamp;
  updatedAt: timestamp;
}
```

#### 3. `resources` - 资源表
存储图片、图表等资源。

```typescript
{
  id: number;
  type: 'image' | 'chart' | 'file';
  imageData: text;      // base64 编码（当前使用）
  imagePath: string;   // 文件路径（未来使用）
  imageMimeType: string;
  chartConfig: jsonb;   // 图表配置
  fileName: string;
  fileSize: number;
  createdAt: timestamp;
}
```

#### 4. `document_resources` - 文档资源关联表
多对多关系，记录文档引用的资源。

```typescript
{
  id: number;
  documentId: number;
  resourceId: number;
  positionInDelta: number; // 在 Delta ops 中的位置
  createdAt: timestamp;
}
```

### 表关系

- `nodes` → `documents` (多对一，通过 `documentId`)
- `nodes` → `nodes` (自引用，通过 `parentId`，树形结构)
- `documents` ↔ `resources` (多对多，通过 `document_resources`)

## 📖 开发指南

### 添加新的 API 路由

#### 步骤 1: 创建路由文件

在 `app/api/` 下创建新的路由文件，例如 `app/api/my-feature/route.ts`：

```typescript
import { NextRequest, NextResponse } from 'next/server';

// GET 请求
export async function GET(request: NextRequest) {
  try {
    // 处理逻辑
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error message' },
      { status: 500 }
    );
  }
}

// POST 请求
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    // 处理逻辑
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error message' },
      { status: 500 }
    );
  }
}
```

#### 步骤 2: 添加查询函数（如需要）

在 `lib/db/queries.ts` 中添加数据库查询函数：

```typescript
export async function getMyFeature() {
  return await db.select().from(myTable);
}

export async function createMyFeature(data: NewMyFeature) {
  return await db.insert(myTable).values(data).returning();
}
```

#### 步骤 3: 在前端调用

```typescript
const response = await fetch('/api/my-feature', {
  method: 'GET',
  // 或 POST
  // method: 'POST',
  // headers: { 'Content-Type': 'application/json' },
  // body: JSON.stringify({ data }),
});
const result = await response.json();
```

### 创建新的组件

#### 步骤 1: 创建组件文件

在 `components/` 目录下创建新组件，例如 `components/MyComponent.tsx`：

```typescript
'use client';

interface MyComponentProps {
  title: string;
  onAction?: () => void;
}

export default function MyComponent({ title, onAction }: MyComponentProps) {
  return (
    <div className="p-4 bg-white rounded-lg shadow">
      <h2>{title}</h2>
      {onAction && (
        <button onClick={onAction} className="mt-2 px-4 py-2 bg-blue-500 text-white rounded">
          操作
        </button>
      )}
    </div>
  );
}
```

#### 步骤 2: 使用组件

```typescript
import MyComponent from '@/components/MyComponent';

export default function MyPage() {
  return (
    <MyComponent 
      title="我的组件"
      onAction={() => console.log('Action!')}
    />
  );
}
```

### 扩展富文本编辑器功能

#### 添加新的自定义格式（Blot）

1. **创建 Blot 文件**

在 `lib/quill/formats/` 下创建新文件，例如 `lib/quill/formats/my-format.ts`：

```typescript
import Quill from 'quill';

const BlockEmbed = Quill.import('blots/block/embed');

export class MyFormatBlot extends BlockEmbed {
  static blotName = 'myFormat';
  static tagName = 'div';
  static className = 'ql-my-format';

  static create(value: any) {
    const node = super.create();
    node.setAttribute('data-value', JSON.stringify(value));
    return node;
  }

  static value(node: HTMLElement) {
    return JSON.parse(node.getAttribute('data-value') || '{}');
  }
}

// 注册 Blot
MyFormatBlot.register = function() {
  if (!this.isRegistered) {
    Quill.register(this, true);
    this.isRegistered = true;
  }
};

export default MyFormatBlot;
```

2. **在 RichTextEditorCore 中注册**

在 `components/RichTextEditorCore.tsx` 中：

```typescript
import { MyFormatBlot } from '@/lib/quill/formats/my-format';

// 在 initializeQuill 函数中
MyFormatBlot.register();
```

3. **添加工具栏按钮（可选）**

创建工具栏按钮组件，参考 `components/ChartToolbarButton.tsx`

### 添加新的数据库表

#### 步骤 1: 在 schema.ts 中定义表

```typescript
// lib/db/schema.ts
export const myTable = pgTable('my_table', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 200 }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  nameIdx: index('my_table_name_idx').on(table.name),
}));

// 导出类型
export type MyTable = typeof myTable.$inferSelect;
export type NewMyTable = typeof myTable.$inferInsert;
```

#### 步骤 2: 生成迁移文件

```bash
bun run db:generate
```

#### 步骤 3: 执行迁移

```bash
bun run db:migrate
```

#### 步骤 4: 添加查询函数

在 `lib/db/queries.ts` 中添加：

```typescript
export async function getMyTable() {
  return await db.select().from(myTable);
}

export async function createMyTable(data: NewMyTable) {
  return await db.insert(myTable).values(data).returning();
}
```

### 添加新的资源类型

#### 步骤 1: 更新 schema.ts

在 `resources` 表中添加新字段（如需要）：

```typescript
export const resources = pgTable('resources', {
  // ... 现有字段
  myResourceType: jsonb('my_resource_type'), // 新资源类型的数据
});
```

#### 步骤 2: 更新类型定义

在 `lib/db/schema.ts` 中更新 `Resource` 类型，或在查询时处理新字段。

#### 步骤 3: 在文档中使用

在 Delta JSON 中引用资源：

```typescript
{
  ops: [
    { insert: '文本内容\n' },
    { insert: { myResource: resourceId } }, // 引用资源ID
    { insert: '\n' }
  ]
}
```

#### 步骤 4: 创建资源管理组件

创建组件来管理和显示新资源类型，参考 `components/ChartData.tsx`

## 📡 API 文档

### 节点 API (`/api/nodes`)

#### GET `/api/nodes`
获取节点列表或树形结构。

**查询参数：**
- `parentId`: 父节点ID（可选）
- `tree`: `true` 返回完整树形结构

**示例：**
```typescript
// 获取根节点
fetch('/api/nodes')

// 获取指定父节点的子节点
fetch('/api/nodes?parentId=1')

// 获取完整树形结构
fetch('/api/nodes?tree=true')
```

#### POST `/api/nodes`
创建新节点（目录或文档）。

**请求体：**
```typescript
{
  title: string;
  isDirectory: boolean;
  parentId?: number | null;
  content?: ContentDelta; // 仅文档节点需要
}
```

#### PUT `/api/nodes/[id]`
更新节点。

**请求体：**
```typescript
{
  title?: string;
  content?: ContentDelta; // 仅文档节点
}
```

#### DELETE `/api/nodes/[id]`
删除节点（级联删除子节点）。

### 文档 API (`/api/documents/[id]`)

#### GET `/api/documents/[id]`
获取文档内容。

#### PUT `/api/documents/[id]`
更新文档内容。

**请求体：**
```typescript
{
  content: ContentDelta;
}
```

#### DELETE `/api/documents/[id]`
删除文档。

## 🧩 组件文档

### RichTextEditor

富文本编辑器组件，基于 Quill。

**使用示例：**
```typescript
import RichTextEditor from '@/components/RichTextEditor';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';

const editorRef = useRef<RichTextEditorHandle>(null);

<RichTextEditor ref={editorRef} />

// 获取内容
const content = editorRef.current?.getContent();

// 设置内容
editorRef.current?.setContent(delta);
```

### SaveNotification

保存通知弹窗组件。

**Props：**
- `show: boolean` - 是否显示
- `success: boolean` - 是否成功
- `message: string` - 消息内容
- `onClose: () => void` - 关闭回调

**使用示例：**
```typescript
import SaveNotification from '@/components/SaveNotification';

<SaveNotification
  show={showNotification}
  success={isSuccess}
  message="保存成功"
  onClose={() => setShowNotification(false)}
/>
```

### ChartConfigDialog

图表配置对话框。

**Props：**
- `open: boolean`
- `onClose: () => void`
- `onInsert: (config) => void`
- `quillInstance?: Quill`
- `position?: { x: number; y: number }`

### MultiColumnConfigDialog

多列布局配置对话框。

**Props：**
- `open: boolean`
- `onClose: () => void`
- `onInsert: (config) => void`
- `quillInstance?: Quill`
- `position?: { x: number; y: number }`

## 🔧 数据库操作

### 常用命令

```bash
# 生成迁移文件（修改 schema.ts 后）
bun run db:generate

# 执行迁移
bun run db:migrate

# 可视化数据库
bun run db:studio

# 初始化示例数据
bun run db:seed

# 测试数据库连接
bun run db:test
```

### 节点路径管理

节点路径通过 `lib/db/node-utils.ts` 中的工具函数自动管理：

- `generateNodePath(nodeId)`: 生成节点完整路径
- `updateNodePath(nodeId)`: 更新节点路径（递归更新子节点）
- `getMaxSortOrder(parentId)`: 获取最大排序顺序

**注意**：当节点标题或父节点改变时，会自动更新路径。

## 🎨 样式指南

项目使用 Tailwind CSS 4，遵循以下约定：

- **颜色**：
  - 成功：`green-500`, `green-600`
  - 错误：`red-500`, `red-600`
  - 主要操作：`blue-500`, `blue-600`
  - 次要操作：`gray-500`, `gray-600`

- **间距**：使用 Tailwind 的间距系统（`p-4`, `m-2`, `gap-2` 等）

- **圆角**：`rounded`, `rounded-lg`, `rounded-md`

- **阴影**：`shadow`, `shadow-md`, `shadow-xl`, `shadow-2xl`

## ❓ 常见问题

### Q: 如何添加新的自定义格式到编辑器？

A: 参考 [扩展富文本编辑器功能](#扩展富文本编辑器功能) 部分，创建新的 Blot 类并注册。

### Q: 如何修改节点路径生成逻辑？

A: 修改 `lib/db/node-utils.ts` 中的 `generateNodePath` 函数。

### Q: 如何添加新的资源类型？

A: 参考 [添加新的资源类型](#添加新的资源类型) 部分。

### Q: 数据库迁移失败怎么办？

A: 
1. 检查数据库连接配置
2. 查看迁移文件中的 SQL 语句
3. 手动修复数据库或回滚迁移
4. 重新生成迁移文件

### Q: 如何调试 API 路由？

A: 
1. 查看服务器控制台日志
2. 使用浏览器开发者工具的 Network 标签
3. 在 API 路由中添加 `console.log` 调试

### Q: 如何优化性能？

A: 
1. 使用数据库索引（在 schema.ts 中定义）
2. 实现分页查询
3. 使用 React.memo 优化组件渲染
4. 懒加载大型组件

## 📝 开发最佳实践

1. **类型安全**：始终使用 TypeScript 类型，避免使用 `any`
2. **错误处理**：所有 API 路由都应该有 try-catch 错误处理
3. **代码复用**：将通用逻辑提取到工具函数中
4. **组件拆分**：保持组件小而专注，单一职责
5. **数据库事务**：对于需要原子性的操作，使用数据库事务
6. **路径管理**：节点路径应该通过工具函数自动管理，不要手动设置
7. **资源清理**：及时清理未使用的资源，避免数据库膨胀

## 🔄 版本控制

- 使用 Git 进行版本控制
- 提交前运行 `bun run lint` 检查代码
- 数据库迁移文件应该提交到版本控制
- 不要提交 `.env.local` 文件

## 📚 相关资源

- [Next.js 文档](https://nextjs.org/docs)
- [Drizzle ORM 文档](https://orm.drizzle.team/docs/overview)
- [Quill 文档](https://quilljs.com/docs/)
- [Tailwind CSS 文档](https://tailwindcss.com/docs)
- [ECharts 文档](https://echarts.apache.org/zh/index.html)

## 🤝 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

## 📄 许可证

[添加你的许可证信息]

---

**Happy Coding! 🚀**
