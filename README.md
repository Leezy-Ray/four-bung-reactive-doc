# 文档编辑器系统 - 开发与使用指南

一个基于 Next.js 的富文本文档编辑器系统，支持目录树管理、动态图表、数据表格、多列布局、文件附件、实时协作等功能。

## 📋 目录

- [功能概述](#功能概述)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [项目结构](#项目结构)
- [核心功能使用指南](#核心功能使用指南)
  - [编辑器基础操作](#编辑器基础操作)
  - [目录树管理](#目录树管理)
  - [插入图表](#插入图表)
  - [插入数据表格](#插入数据表格)
  - [插入多列布局](#插入多列布局)
  - [文件上传与附件](#文件上传与附件)
- [开发指南](#开发指南)
  - [添加新的 Quill Blot](#添加新的-quill-blot)
  - [添加新的 API 路由](#添加新的-api-路由)
  - [添加新的数据库表](#添加新的数据库表)
  - [添加新的 Hook](#添加新的-hook)
- [数据库设计](#数据库设计)
- [权限系统](#权限系统)
- [部署指南](#部署指南)
- [常用命令](#常用命令)
- [常见问题](#常见问题)

---

## 🎯 功能概述

### 已实现功能

| 功能 | 描述 | 相关组件/文件 |
|------|------|--------------|
| **富文本编辑** | 基于 Quill 的所见即所得编辑器 | `QuillEditor.tsx`, `RichTextEditor.tsx` |
| **实时协作** | 基于 YJS + WebSocket 的多人实时编辑 | `RichTextEditor.tsx`, `y-websocket` |
| **目录树管理** | 支持公共目录和私有目录的树形管理 | `EditorSidebar.tsx`, `TocItem.tsx` |
| **动态图表** | 基于 ECharts 的可交互图表，支持数据源绑定 | `ChartData.tsx`, `lib/quill/formats/chart.ts` |
| **数据表格** | 动态数据表格，支持公式列计算 | `TableData.tsx`, `lib/quill/formats/table.ts` |
| **多列布局** | 支持在文档中插入多列布局 | `MultiColumnLayout.tsx`, `lib/quill/formats/multi-column.ts` |
| **文件附件** | 支持上传和预览 PDF、Office 文档等 | `FileUploadDialog.tsx`, `FilePreviewModal.tsx` |
| **用户认证** | 基于 NextAuth 的邮箱验证码登录 | `app/(auth)/` |
| **权限控制** | 支持文档级别的查看/编辑权限管理 | `lib/auth/permissions.ts` |
| **回收站** | 支持软删除和恢复 | `TrashDialog.tsx`, `trash` 表 |
| **文档搜索** | 支持全文搜索文档内容 | `DocumentSearchDialog.tsx` |

---

## 🛠 技术栈

- **框架**: Next.js 16 (App Router)
- **语言**: TypeScript
- **数据库**: PostgreSQL + Drizzle ORM
- **富文本编辑器**: Quill 2.0
- **实时协作**: YJS + y-websocket
- **图表库**: ECharts + echarts-for-react
- **表格库**: TanStack Table
- **UI组件**: Ant Design 6
- **样式**: Tailwind CSS 4
- **认证**: NextAuth v5
- **包管理**: Bun

---

## 🚀 快速开始

### 1. 环境要求

- Node.js 18+ 或 Bun 1.0+
- PostgreSQL 15+
- 推荐使用 Bun 作为包管理器

### 2. 安装依赖

```bash
bun install
```

### 3. 配置环境变量

创建 `.env.local` 文件：

```env
# 数据库连接
DATABASE_URL=postgresql://user:password@localhost:5432/dbname

# NextAuth 配置
AUTH_SECRET=your-secret-key-here  # 运行 openssl rand -base64 32 生成
AUTH_URL=http://localhost:3000

# WebSocket 配置（实时协作）
NEXT_PUBLIC_WS_HOST=localhost
NEXT_PUBLIC_WS_PORT=1234

# 邮件配置（验证码登录）
EMAIL_HOST=smtp.example.com
EMAIL_PORT=465
EMAIL_USER=your-email@example.com
EMAIL_PASSWORD=your-email-password
EMAIL_FROM=noreply@example.com
```

### 4. 数据库初始化

```bash
# 生成迁移文件
bun run db:generate

# 执行迁移
bun run db:migrate

# 创建管理员账户
bun run db:create-admin

# 可选：查看数据库
bun run db:studio
```

### 5. 启动开发服务器

```bash
# 方式 1: 只启动 Next.js（无实时协作）
bun run dev

# 方式 2: 同时启动 Next.js 和 WebSocket 服务器（支持实时协作）
bun run dev:test
```

访问 http://localhost:3000

---

## 📁 项目结构

```
my-app/
├── app/                          # Next.js App Router
│   ├── (app)/                    # 应用路由组
│   │   ├── admin/                # 管理后台
│   │   │   └── permissions/      # 权限管理页面
│   │   ├── api/                  # API 路由
│   │   │   ├── nodes/            # 公共目录 API
│   │   │   ├── nodes-user/       # 私有目录 API
│   │   │   ├── documents/        # 文档内容 API
│   │   │   ├── chart-data/       # 图表数据 API
│   │   │   ├── table-data/       # 表格数据 API
│   │   │   ├── files/            # 文件上传/下载 API
│   │   │   ├── permissions/      # 权限管理 API
│   │   │   ├── search/           # 搜索 API
│   │   │   └── trash/            # 回收站 API
│   │   └── editor/               # 编辑器页面
│   │       ├── layout.tsx        # 编辑器布局（侧边栏 + 主区域）
│   │       ├── page.tsx          # 编辑器主页面
│   │       └── context.tsx       # 编辑器上下文
│   ├── (auth)/                   # 认证路由组
│   │   ├── auth.ts               # NextAuth 配置
│   │   ├── login/                # 登录页面
│   │   └── register/             # 注册页面
│   └── globals.css               # 全局样式
│
├── components/                    # React 组件
│   ├── editor/                   # 编辑器相关组件
│   │   ├── EditorSidebar.tsx     # 侧边栏（目录树）
│   │   ├── EditorHeader.tsx      # 顶部工具栏
│   │   ├── TocItem.tsx           # 目录项组件
│   │   └── TrashDialog.tsx       # 回收站对话框
│   ├── chart/                    # 图表相关组件
│   │   ├── ChartContainer.tsx    # 图表容器
│   │   └── ChartEditDialog.tsx   # 图表编辑对话框
│   ├── RichTextEditor.tsx        # 富文本编辑器（YJS 集成）
│   ├── QuillEditor.tsx           # Quill 编辑器核心
│   ├── ChartData.tsx             # 图表数据组件
│   ├── TableData.tsx             # 表格数据组件
│   ├── MultiColumnLayout.tsx     # 多列布局组件
│   ├── ChartConfigDialog.tsx     # 图表配置对话框
│   ├── TableConfigDialog.tsx     # 表格配置对话框
│   ├── FileUploadDialog.tsx      # 文件上传对话框
│   ├── FilePreviewModal.tsx      # 文件预览模态框
│   ├── PDFViewer.tsx             # PDF 预览器
│   ├── ExcelViewer.tsx           # Excel 预览器
│   └── DOCXViewer.tsx            # Word 预览器
│
├── hooks/                        # 自定义 Hooks
│   ├── useEditorData.ts          # 编辑器数据加载
│   ├── useDocumentSave.ts        # 文档保存逻辑
│   ├── useDocumentPermission.ts  # 文档权限检查
│   ├── useDocumentOperations.ts  # 文档操作（创建/删除/移动）
│   ├── useChartData.ts           # 图表数据获取（SWR）
│   ├── useTableData.ts           # 表格数据获取（SWR）
│   └── useItemContentLoader.ts   # 目录项内容加载
│
├── lib/                          # 工具库
│   ├── db/                       # 数据库相关
│   │   ├── schema.ts             # 数据库表结构定义
│   │   ├── queries.ts            # 数据库查询函数
│   │   ├── node-utils.ts         # 节点工具函数
│   │   └── migrate.ts            # 数据库迁移脚本
│   ├── quill/                    # Quill 自定义格式
│   │   ├── formats/
│   │   │   ├── chart.ts          # 图表 Blot
│   │   │   ├── table.ts          # 表格 Blot
│   │   │   ├── multi-column.ts   # 多列布局 Blot
│   │   │   ├── file.ts           # 文件附件 Blot
│   │   │   └── image.ts          # 图片 Blot
│   │   └── utils/
│   │       └── quill-instance.ts # Quill 实例管理
│   ├── auth/
│   │   └── permissions.ts        # 权限检查工具
│   └── utils/
│       ├── formula-parser.ts     # 公式解析器
│       └── file-reference.ts     # 文件引用工具
│
├── types/                        # TypeScript 类型定义
│   ├── content.ts                # 内容类型（Delta JSON）
│   ├── editor.ts                 # 编辑器类型
│   └── chart.ts                  # 图表类型
│
└── drizzle/                      # 数据库迁移文件
```

---

## 📖 核心功能使用指南

### 编辑器基础操作

#### 访问编辑器

1. 登录系统后，访问 `/editor` 进入编辑器
2. 左侧为目录树，右侧为编辑区域
3. 点击目录项即可打开对应文档进行编辑

#### 文本格式化

编辑器支持以下格式化操作：

- **标题**: 选中文本后点击工具栏的标题按钮（H1-H4）
- **粗体/斜体/下划线**: 使用工具栏按钮或快捷键 Ctrl+B/I/U
- **列表**: 有序列表和无序列表
- **对齐**: 左对齐、居中、右对齐、两端对齐
- **链接**: 选中文本后插入链接

#### 斜杠命令

在编辑器中输入 `/` 可以触发斜杠命令菜单，快速插入：
- 图表
- 表格
- 多列布局
- 文件附件

### 目录树管理

#### 目录结构

系统支持两种目录：

1. **公共目录** (`nodes` 表)
   - 所有用户可见
   - 通过权限控制访问
   - 适合团队共享文档

2. **私有目录** (`nodes_user` 表)
   - 仅创建者可见
   - 每个用户独立的文档空间
   - 自动创建"我的文档"根节点

#### 目录操作

| 操作 | 方法 |
|------|------|
| 新建文档 | 点击 "+" 按钮或右键菜单 |
| 重命名 | 双击文档名或右键菜单 |
| 拖拽排序 | 拖拽目录项到目标位置 |
| 删除 | 右键菜单选择删除（移入回收站） |
| 恢复 | 打开回收站对话框，选择恢复 |

### 插入图表

#### 配置图表

1. 在编辑器中输入 `/chart` 或点击工具栏图表按钮
2. 在配置对话框中选择：
   - **数据指标**: 选择要展示的数据源
   - **时间范围**: 设置开始和结束年份
   - **Y轴范围**: 可选，设置Y轴最小/最大值
3. 点击确定插入图表

#### 图表交互

- **调整大小**: 拖拽图表底部边缘
- **编辑配置**: 点击图表上的设置按钮
- **查看数据**: 鼠标悬停显示 Tooltip
- **删除**: 点击图表上的删除按钮

#### 图表数据结构

图表配置保存在 Delta JSON 中：

```typescript
{
  insert: {
    chart: {
      metricId: 1,           // 数据指标 ID
      startYear: '2021',     // 开始年份
      endYear: '2025',       // 结束年份
      yAxisMin: 0,           // Y轴最小值（可选）
      yAxisMax: 100,         // Y轴最大值（可选）
      height: '400px',       // 图表高度
    }
  }
}
```

### 插入数据表格

#### 配置表格

1. 在编辑器中输入 `/table` 或点击工具栏表格按钮
2. 在配置对话框中选择：
   - **数据指标**: 选择多个要展示的指标
   - **日期范围**: 设置开始和结束日期
3. 点击确定插入表格

#### 表格功能

- **排序**: 点击列头可排序
- **调整大小**: 拖拽表格底部边缘
- **添加公式列**: 点击 "+" 按钮添加计算列

#### 公式列

表格支持添加自定义公式列，语法：

```
column_name = 公式表达式
```

公式示例：
- `A - B`：计算两列差值
- `A / B * 100`：计算百分比
- `(A + B) / 2`：计算平均值

公式支持的操作符：`+`, `-`, `*`, `/`, `(`, `)`

### 插入多列布局

#### 配置布局

1. 在编辑器中输入 `/columns` 或点击工具栏布局按钮
2. 选择列数（2-4列）和行数
3. 点击确定插入布局

#### 布局操作

- 每个单元格可以独立插入图表或图片
- 点击单元格显示插入选项
- 支持调整整体高度

### 文件上传与附件

#### 上传文件

1. 在编辑器中输入 `/file` 或点击工具栏附件按钮
2. 选择文件或拖拽到上传区域
3. 支持的格式：PDF、Word、Excel、图片等

#### 文件预览

点击已插入的文件附件，可以预览：
- **PDF**: 内置 PDF 阅读器
- **Word (.docx)**: 在线预览
- **Excel (.xlsx)**: 表格预览
- **图片**: 图片查看器

---

## 🔧 开发指南

### 添加新的 Quill Blot

Quill Blot 是自定义的嵌入式组件，用于在编辑器中渲染复杂内容。

#### 步骤 1: 创建 Blot 文件

在 `lib/quill/formats/` 下创建新文件，例如 `my-component.ts`：

```typescript
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import Quill from 'quill';
import MyComponent from '@/components/MyComponent';
import { getGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';

const BlockEmbed = Quill.import('blots/block/embed') as any;

// 定义 Blot 值类型
export type MyBlotValue = {
  config: string;
  height?: string;
};

export class MyBlot extends BlockEmbed {
  static blotName = 'myComponent';  // 唯一名称
  static tagName = 'div';
  static className = 'ql-my-component';
  
  private static isRegistered = false;
  private reactRoot: Root | null = null;

  // 创建 DOM 节点
  static create(value: MyBlotValue) {
    const node = document.createElement(this.tagName);
    node.setAttribute('data-config', value.config);
    node.setAttribute('data-height', value.height || '200px');
    node.classList.add(this.className);
    node.style.height = value.height || '200px';
    return node;
  }

  // 从 DOM 读取值
  static value(node: HTMLElement): MyBlotValue {
    return {
      config: node.getAttribute('data-config') || '',
      height: node.getAttribute('data-height') || '200px',
    };
  }

  // 挂载时渲染 React 组件
  attach() {
    super.attach();
    this.renderComponent();
  }

  renderComponent() {
    const domNode = this.domNode as HTMLElement;
    const value = (this.constructor as typeof MyBlot).value(domNode);
    const quill = getGlobalQuillInstance();
    
    const element = React.createElement(MyComponent, {
      config: value.config,
      height: value.height,
      onUpdate: (newConfig) => {
        // 更新 DOM 属性
        domNode.setAttribute('data-config', newConfig);
        // 触发 Quill 内容变更
        if (quill && typeof (quill as any).update === 'function') {
          (quill as any).update('user');
        }
      },
      onDelete: () => {
        if (!quill) return;
        const blot = (quill as any).scroll.find(domNode, true);
        if (blot) {
          const index = blot.offset((quill as any).scroll);
          quill.deleteText(index, 1, 'user');
        }
      },
    });
    
    if (!this.reactRoot) {
      this.reactRoot = createRoot(domNode);
    }
    this.reactRoot.render(element);
  }

  // 卸载时清理
  detach() {
    if (this.reactRoot) {
      const root = this.reactRoot;
      this.reactRoot = null;
      setTimeout(() => root.unmount());
    }
    super.detach();
  }

  // 注册 Blot
  static register() {
    if (MyBlot.isRegistered) return;
    MyBlot.isRegistered = true;
    try {
      Quill.register(MyBlot, true);
    } catch (e: any) {
      if (!e?.message?.includes('already registered')) {
        console.error('MyBlot registration failed:', e);
      }
    }
  }
}
```

#### 步骤 2: 在 QuillEditor 中注册

在 `components/QuillEditor.tsx` 的初始化代码中添加：

```typescript
import { MyBlot } from '@/lib/quill/formats/my-component';

// 在 Quill 初始化之前注册
MyBlot.register();
```

#### 步骤 3: 添加插入逻辑

```typescript
// 在需要插入的地方调用
const quill = getGlobalQuillInstance();
const range = quill.getSelection();
const index = range ? range.index : quill.getLength();

quill.insertEmbed(index, 'myComponent', {
  config: 'initial-config',
  height: '300px',
}, 'user');
```

### 添加新的 API 路由

#### 步骤 1: 创建路由文件

在 `app/(app)/api/` 下创建新的路由，例如 `app/(app)/api/my-feature/route.ts`：

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { db } from '@/lib/db/queries';

// GET 请求
export async function GET(request: NextRequest) {
  try {
    // 认证检查
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 获取查询参数
    const searchParams = request.nextUrl.searchParams;
    const id = searchParams.get('id');

    // 业务逻辑
    const data = await getMyData(id);

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error('Error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

// POST 请求
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    
    // 验证请求体
    if (!body.requiredField) {
      return NextResponse.json(
        { success: false, error: 'Missing required field' },
        { status: 400 }
      );
    }

    // 业务逻辑
    const result = await createMyData(body);

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    console.error('Error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
```

#### 步骤 2: 添加查询函数

在 `lib/db/queries.ts` 中添加：

```typescript
export async function getMyData(id: string | null) {
  if (id) {
    return await db.select().from(myTable).where(eq(myTable.id, parseInt(id)));
  }
  return await db.select().from(myTable);
}

export async function createMyData(data: NewMyData) {
  return await db.insert(myTable).values(data).returning();
}
```

### 添加新的数据库表

#### 步骤 1: 在 schema.ts 中定义表

```typescript
// lib/db/schema.ts
export const myTable = pgTable('my_table', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 200 }).notNull(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  data: jsonb('data'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('my_table_user_id_idx').on(table.userId),
  index('my_table_name_idx').on(table.name),
]);

// 定义关系
export const myTableRelations = relations(myTable, ({ one }) => ({
  user: one(users, {
    fields: [myTable.userId],
    references: [users.id],
  }),
}));

// 导出类型
export type MyTable = typeof myTable.$inferSelect;
export type NewMyTable = typeof myTable.$inferInsert;
```

#### 步骤 2: 生成并执行迁移

```bash
# 生成迁移文件
bun run db:generate

# 执行迁移
bun run db:migrate
```

### 添加新的 Hook

#### 数据获取 Hook（使用 SWR）

```typescript
// hooks/useMyData.ts
import useSWR from 'swr';

const fetcher = (url: string) => fetch(url).then(res => res.json());

interface UseMyDataOptions {
  id: number;
  enabled?: boolean;
}

export function useMyData({ id, enabled = true }: UseMyDataOptions) {
  const { data, error, isLoading, mutate } = useSWR(
    enabled ? `/api/my-feature?id=${id}` : null,
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 5000,
    }
  );

  return {
    data: data?.data,
    loading: isLoading,
    error: error || (data?.success === false ? data.error : null),
    refresh: mutate,
  };
}
```

#### 状态管理 Hook

```typescript
// hooks/useMyState.ts
import { useState, useCallback } from 'react';

export function useMyState(initialValue: string) {
  const [value, setValue] = useState(initialValue);
  const [loading, setLoading] = useState(false);

  const updateValue = useCallback(async (newValue: string) => {
    setLoading(true);
    try {
      const response = await fetch('/api/my-feature', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: newValue }),
      });
      const result = await response.json();
      if (result.success) {
        setValue(newValue);
      }
      return result;
    } finally {
      setLoading(false);
    }
  }, []);

  return { value, loading, updateValue };
}
```

---

## 🗄 数据库设计

### 核心表结构

#### 用户相关

| 表名 | 描述 |
|------|------|
| `users` | 用户信息（邮箱、密码、角色） |
| `email_verification_codes` | 邮箱验证码（登录/注册） |

#### 文档相关

| 表名 | 描述 |
|------|------|
| `nodes` | 公共目录节点（树形结构） |
| `nodes_user` | 私有目录节点（每用户独立） |
| `documents_public` | 公共文档内容 |
| `documents_private` | 私有文档内容 |
| `document_permissions` | 公共文档权限（用户-文档-权限） |
| `trash` | 回收站（软删除记录） |

#### 资源相关

| 表名 | 描述 |
|------|------|
| `resources` | 资源（图片、图表配置） |
| `files` | 上传的文件（Base64 存储） |
| `document_resources_public` | 公共文档-资源关联 |
| `document_resources_private` | 私有文档-资源关联 |

#### 数据相关

| 表名 | 描述 |
|------|------|
| `future_data` | 期货数据 |
| `factor_names` | 因子名称 |
| `factor_values` | 因子值 |
| `future_metric_name` | 期货指标名称 |

### 表关系图

```
users
  ├─→ nodes_user (ownerId)
  │     └─→ documents_private (documentId)
  │           └─→ document_resources_private
  │                 └─→ resources
  ├─→ document_permissions (userId)
  └─→ trash (deletedBy)

nodes
  └─→ documents_public (documentId)
        ├─→ document_permissions
        └─→ document_resources_public
              └─→ resources
```

---

## 🔐 权限系统

### 权限类型

| 权限 | 描述 |
|------|------|
| `edit` | 可以查看和编辑文档 |
| `view` | 只能查看文档 |
| `none` | 无权限访问 |

### 权限检查流程

```typescript
// 1. 检查是否是管理员（admin 拥有所有权限）
if (session.user.role === 'admin') return 'edit';

// 2. 检查 document_permissions 表
const permission = await getDocumentPermission(documentId, userId);
if (permission) return permission.permission; // 'edit' 或 'view'

// 3. 无权限
return 'none';
```

### 在代码中使用

```typescript
import { canEditDocument, canViewDocument, isAdmin } from '@/lib/auth/permissions';

// 检查编辑权限
if (await canEditDocument(documentId)) {
  // 允许编辑
}

// 检查查看权限
if (await canViewDocument(documentId)) {
  // 允许查看
}

// 检查管理员
if (await isAdmin()) {
  // 管理员操作
}
```

---

## 🚀 部署指南

### 使用 Docker 部署

#### 1. 构建镜像

```bash
docker-compose build
```

#### 2. 配置环境变量

创建 `.env.production` 文件：

```env
DATABASE_URL=postgresql://user:password@host:5432/dbname
AUTH_SECRET=your-production-secret
AUTH_URL=https://yourdomain.com
NEXT_PUBLIC_WS_HOST=yourdomain.com
NEXT_PUBLIC_WS_PORT=443
```

#### 3. 启动服务

```bash
docker-compose up -d
```

#### 4. 执行数据库迁移

```bash
docker-compose exec app bun run db:migrate
```

### Nginx 配置

```nginx
server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    # Next.js 应用
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket
    location /ws {
        proxy_pass http://localhost:1234;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 86400;
    }
}
```

---

## 📝 常用命令

### 开发命令

```bash
# 启动开发服务器
bun run dev

# 启动开发服务器 + WebSocket
bun run dev:test

# 代码检查
bun run lint

# 构建生产版本
bun run build

# 启动生产服务器
bun run start
```

### 数据库命令

```bash
# 生成迁移文件
bun run db:generate

# 执行迁移
bun run db:migrate

# 可视化数据库
bun run db:studio

# 创建管理员
bun run db:create-admin

# 创建测试用户
bun run db:create-users

# 初始化用户文件夹
bun run db:init-folders

# 修复孤立文档
bun run db:fix-orphaned

# 更新搜索文本
bun run db:update-search-text
```

### 维护命令

```bash
# 清理未使用的文件
bun run files:cleanup
```

---

## ❓ 常见问题

### Q: 编辑器加载慢或卡顿？

**A:** 可能的原因和解决方案：
1. **WebSocket 连接问题**: 检查 `NEXT_PUBLIC_WS_HOST` 和 `NEXT_PUBLIC_WS_PORT` 配置
2. **大量图表/表格**: 图表和表格会独立请求数据，可以考虑启用数据缓存
3. **网络问题**: 检查服务器网络连接

### Q: 图表/表格不显示数据？

**A:** 检查：
1. 数据库中是否有对应的指标数据
2. API 是否正常响应（查看浏览器控制台）
3. 日期范围是否正确

### Q: 如何添加新的数据指标？

**A:**
1. 在 `future_metric_name` 表中添加指标
2. 在 `factor_values` 表中添加对应的数据
3. 指标会自动出现在图表/表格配置对话框中

### Q: 权限不生效？

**A:** 检查：
1. 用户是否已登录
2. `document_permissions` 表中是否有对应记录
3. 管理员用户拥有所有权限

### Q: 数据库迁移失败？

**A:**
1. 检查 `DATABASE_URL` 配置
2. 确保数据库用户有足够权限
3. 查看迁移文件内容是否有语法错误
4. 如需回滚，手动修改数据库或删除迁移文件后重新生成

---

## 📚 相关资源

- [Next.js 文档](https://nextjs.org/docs)
- [Drizzle ORM 文档](https://orm.drizzle.team/docs/overview)
- [Quill 文档](https://quilljs.com/docs/)
- [ECharts 文档](https://echarts.apache.org/zh/index.html)
- [TanStack Table 文档](https://tanstack.com/table/latest)
- [YJS 文档](https://docs.yjs.dev/)

---

**Happy Coding! 🚀**
