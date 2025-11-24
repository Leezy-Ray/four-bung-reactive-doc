# 文档编辑器系统 - 开发文档

一个基于 Next.js 的富文本文档编辑器系统，支持目录树管理、图表插入、多列布局等功能。

## 📋 目录

- [项目概述](#项目概述)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [快速开始](#快速开始)
- [开发工作流](#开发工作流)
  - [本地开发流程](#本地开发流程)
  - [代码提交和同步](#代码提交和同步)
  - [数据库迁移](#数据库迁移)
- [部署指南](#部署指南)
  - [部署架构](#部署架构)
  - [环境配置](#环境配置)
  - [服务器部署步骤](#服务器部署步骤)
  - [部署后更新](#部署后更新)
  - [故障排查](#故障排查)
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

### 6. 下一步

- 📖 阅读 [开发工作流](#开发工作流) 了解如何开发和提交代码
- 🚀 阅读 [部署指南](#部署指南) 了解如何部署到生产环境
- 📚 查看 [开发指南](#开发指南) 了解如何扩展功能

## 🔄 开发工作流

### 本地开发流程

#### 1. 克隆项目（首次）

```bash
git clone <your-repo-url>
cd my-app
bun install
```

#### 2. 配置本地环境

创建 `.env.local` 文件：

```env
# 数据库连接（本地开发）
DATABASE_URL=postgresql://user:password@localhost:5432/dbname

# NextAuth 配置
AUTH_SECRET=your-secret-key-here
AUTH_URL=http://localhost:3000

# WebSocket 配置（本地开发）
NEXT_PUBLIC_WS_HOST=localhost
NEXT_PUBLIC_WS_PORT=1234
```

#### 3. 启动开发服务器

```bash
# 方式 1: 只启动 Next.js（推荐）
bun run dev

# 方式 2: 同时启动 Next.js 和 WebSocket 服务器（协作编辑需要）
bun run dev:test
```

#### 4. 开发时注意事项

- ✅ **代码修改**: 修改代码后，Next.js 会自动热重载
- ✅ **数据库变更**: 修改 `lib/db/schema.ts` 后，需要生成并执行迁移
- ✅ **环境变量**: 修改 `.env.local` 后需要重启开发服务器
- ✅ **类型检查**: IDE 会自动进行 TypeScript 类型检查

### 代码提交和同步

#### 推荐的 Git 工作流

```bash
# 1. 创建功能分支
git checkout -b feature/my-new-feature

# 2. 开发并测试
# ... 编写代码 ...

# 3. 检查代码质量
bun run lint

# 4. 提交代码
git add .
git commit -m "feat: 添加新功能描述"

# 5. 推送到远程仓库
git push origin feature/my-new-feature

# 6. 创建 Pull Request（在 GitHub/GitLab 上）
# 7. 代码审查通过后合并到主分支
```

#### 提交信息规范

使用 [Conventional Commits](https://www.conventionalcommits.org/) 规范：

- `feat:` 新功能
- `fix:` 修复 bug
- `docs:` 文档更新
- `style:` 代码格式调整（不影响功能）
- `refactor:` 代码重构
- `perf:` 性能优化
- `test:` 测试相关
- `chore:` 构建/工具相关

示例：
```bash
git commit -m "feat: 添加用户头像上传功能"
git commit -m "fix: 修复文档保存时的并发问题"
git commit -m "docs: 更新 API 文档"
```

### 数据库迁移

#### 开发时的迁移流程

```bash
# 1. 修改 lib/db/schema.ts
# 例如：添加新字段、新表等

# 2. 生成迁移文件
bun run db:generate
# 这会在 drizzle/ 目录下生成新的迁移文件

# 3. 在本地测试迁移
bun run db:migrate

# 4. 验证迁移结果
bun run db:studio  # 可视化查看数据库

# 5. 提交迁移文件到 Git
git add drizzle/
git commit -m "feat: 添加用户表迁移"
```

#### ⚠️ 重要提示

- ✅ **迁移文件必须提交**: `drizzle/` 目录下的迁移文件需要提交到 Git
- ✅ **不要手动修改迁移文件**: 迁移文件由 Drizzle 自动生成
- ✅ **生产环境迁移**: 部署到服务器后需要执行 `bun run db:migrate`

## 🚀 部署指南

### 部署架构

项目使用 **Docker + Docker Compose + Nginx** 进行生产部署：

```
互联网用户
    │
    │ HTTPS (443)
    ▼
┌─────────┐
│ Nginx   │  ← 反向代理 + SSL 终端
└─────────┘
    │
    ├─── HTTP (3000) ──> Docker: Next.js 应用
    │
    └─── WebSocket (1234) ──> Docker: WebSocket 服务器
```

**关键组件**:
- **Docker**: 容器化应用，确保环境一致性
- **Docker Compose**: 管理多个服务（app + websocket）
- **Nginx**: 反向代理、SSL 终端、负载均衡
- **Let's Encrypt**: 免费 SSL 证书

### 环境配置

#### 服务器环境要求

- Linux 服务器（Ubuntu/Debian 推荐）
- Docker & Docker Compose 已安装
- Nginx 已安装
- PostgreSQL 数据库（可在同一服务器或远程）
- 域名已解析到服务器 IP

#### 生产环境变量配置

在服务器上创建 `.env.production` 文件：

```env
# 数据库连接（生产环境）
DATABASE_URL=postgresql://user:password@host:5432/dbname

# NextAuth 配置
AUTH_SECRET=your-production-secret-key-here
AUTH_URL=https://yourdomain.com

# WebSocket 配置（生产环境）
WS_HOST=yourdomain.com
WS_PORT=443
NEXT_PUBLIC_WS_HOST=yourdomain.com
NEXT_PUBLIC_WS_PORT=443

# 其他配置
NODE_ENV=production
```

**⚠️ 安全提示**:
- `.env.production` 文件**不要提交到 Git**
- 使用强密码和随机生成的 `AUTH_SECRET`
- 定期轮换密钥

### 服务器部署步骤

#### 首次部署

##### 1. 准备服务器环境

```bash
# SSH 连接到服务器
ssh user@your-server-ip

# 安装 Docker（如果未安装）
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# 安装 Docker Compose（如果未安装）
sudo apt-get update
sudo apt-get install docker-compose-plugin

# 安装 Nginx（如果未安装）
sudo apt-get install nginx
```

##### 2. 克隆项目到服务器

```bash
cd /var/www
git clone <your-repo-url> my-app
cd my-app
```

##### 3. 配置环境变量

```bash
# 创建生产环境变量文件
cp env.production.template .env.production
nano .env.production  # 编辑并填入实际值
```

##### 4. 配置 Nginx

创建 Nginx 配置文件 `/etc/nginx/sites-available/yourdomain.com`:

```nginx
# HTTP 服务器 - 重定向到 HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name yourdomain.com;

    # Let's Encrypt 验证路径
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    # 其他请求重定向到 HTTPS
    location / {
        return 301 https://$host$request_uri;
    }
}

# HTTPS 服务器
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name yourdomain.com;

    # SSL 证书（Certbot 会自动配置）
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    # 代理到 Next.js 应用
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket 代理
    location /ws {
        proxy_pass http://localhost:1234;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
        proxy_send_timeout 86400;
    }
}
```

启用配置：

```bash
sudo ln -s /etc/nginx/sites-available/yourdomain.com /etc/nginx/sites-enabled/
sudo nginx -t  # 测试配置
sudo systemctl reload nginx
```

##### 5. 申请 SSL 证书

```bash
# 安装 Certbot
sudo apt-get install certbot python3-certbot-nginx

# 申请证书（自动配置 Nginx）
sudo certbot --nginx -d yourdomain.com

# 测试自动续期
sudo certbot renew --dry-run
```

##### 6. 构建并启动 Docker 容器

```bash
cd /var/www/my-app

# 构建镜像
docker-compose build

# 启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f app
```

##### 7. 执行数据库迁移

```bash
# 进入容器执行迁移
docker-compose exec app bun run db:migrate

# 或者如果服务器本地有 Bun
cd /var/www/my-app
bun run db:migrate
```

##### 8. 初始化数据（可选）

```bash
# 创建管理员账户
docker-compose exec app bun run db:create-admin

# 初始化用户文件夹
docker-compose exec app bun run db:init-folders
```

#### 验证部署

```bash
# 检查容器状态
docker-compose ps

# 检查 Nginx 状态
sudo systemctl status nginx

# 检查端口监听
sudo netstat -tlnp | grep -E ":(80|443|3000|1234)"

# 访问网站
curl -I https://yourdomain.com
```

### 部署后更新

#### 标准更新流程

```bash
# 1. SSH 连接到服务器
ssh user@your-server-ip

# 2. 进入项目目录
cd /var/www/my-app

# 3. 拉取最新代码
git pull origin main  # 或你的主分支名

# 4. 如果有数据库迁移，先执行迁移
docker-compose exec app bun run db:migrate

# 5. 重新构建并重启容器
docker-compose build app
docker-compose up -d app

# 6. 查看日志确认启动成功
docker-compose logs -f app
```

#### 快速更新脚本

项目已包含部署脚本 `deploy.sh`，可以直接使用：

```bash
# 确保脚本有执行权限
chmod +x deploy.sh

# 执行部署
./deploy.sh
```

脚本会自动执行以下操作：
1. ✅ 拉取最新代码（如果使用 Git）
2. ✅ 构建 Docker 镜像
3. ✅ 执行数据库迁移
4. ✅ 重启服务
5. ✅ 检查服务状态

**注意**: 首次使用前需要：
- 确保 `.env.production` 文件已配置
- 确保 Docker 和 Docker Compose 已安装
- 确保有足够的权限执行 Docker 命令

### 故障排查

#### 容器无法启动

```bash
# 查看容器日志
docker-compose logs app

# 查看容器状态
docker-compose ps

# 进入容器调试
docker-compose exec app sh
```

#### 数据库连接失败

```bash
# 检查环境变量
docker-compose exec app env | grep DATABASE_URL

# 测试数据库连接
docker-compose exec app bun run db:test
```

#### Nginx 502 Bad Gateway

```bash
# 检查 Nginx 错误日志
sudo tail -f /var/log/nginx/error.log

# 检查容器是否运行
docker-compose ps

# 检查端口是否监听
sudo netstat -tlnp | grep 3000
```

#### SSL 证书问题

```bash
# 检查证书状态
sudo certbot certificates

# 手动续期
sudo certbot renew

# 检查证书文件
ls -la /etc/letsencrypt/live/yourdomain.com/
```

#### 查看实时日志

```bash
# 应用日志
docker-compose logs -f app

# WebSocket 日志
docker-compose logs -f websocket

# Nginx 访问日志
sudo tail -f /var/log/nginx/access.log

# Nginx 错误日志
sudo tail -f /var/log/nginx/error.log
```

### 常用部署命令

```bash
# 启动所有服务
docker-compose up -d

# 停止所有服务
docker-compose down

# 重启服务
docker-compose restart app

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f [service-name]

# 进入容器
docker-compose exec app sh

# 重新构建镜像
docker-compose build [service-name]

# 清理未使用的镜像和容器
docker system prune -a
```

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

### Q: 如何部署到生产环境？

A: 参考 [部署指南](#部署指南) 章节，包含完整的部署步骤和配置说明。

### Q: 部署后如何更新代码？

A: 
1. 在本地开发并提交到 Git
2. 服务器上执行 `git pull`
3. 执行数据库迁移（如有）
4. 重新构建并重启容器：`docker-compose build app && docker-compose up -d app`

### Q: 如何查看生产环境的日志？

A: 
```bash
# 应用日志
docker-compose logs -f app

# Nginx 日志
sudo tail -f /var/log/nginx/error.log
```

### Q: SSL 证书如何自动续期？

A: Certbot 会自动创建定时任务，证书到期前会自动续期。可以手动测试：
```bash
sudo certbot renew --dry-run
```

### Q: 如何备份数据库？

A: 
```bash
# 导出数据库
pg_dump -h localhost -U user -d dbname > backup.sql

# 恢复数据库
psql -h localhost -U user -d dbname < backup.sql
```

## 📝 开发最佳实践

1. **类型安全**：始终使用 TypeScript 类型，避免使用 `any`
2. **错误处理**：所有 API 路由都应该有 try-catch 错误处理
3. **代码复用**：将通用逻辑提取到工具函数中
4. **组件拆分**：保持组件小而专注，单一职责
5. **数据库事务**：对于需要原子性的操作，使用数据库事务
6. **路径管理**：节点路径应该通过工具函数自动管理，不要手动设置
7. **资源清理**：及时清理未使用的资源，避免数据库膨胀

## 🔄 版本控制

### Git 工作流

- ✅ 使用 Git 进行版本控制
- ✅ 提交前运行 `bun run lint` 检查代码
- ✅ 数据库迁移文件应该提交到版本控制（`drizzle/` 目录）
- ✅ 使用有意义的提交信息（遵循 Conventional Commits）
- ❌ **不要提交** `.env.local` 或 `.env.production` 文件
- ❌ **不要提交** `node_modules/` 目录
- ❌ **不要提交** `.next/` 构建目录

### .gitignore 文件

确保 `.gitignore` 包含：

```
# 环境变量
.env.local
.env.production
.env*.local

# 依赖
node_modules/

# 构建输出
.next/
out/
dist/

# 日志
*.log
npm-debug.log*

# 数据库
*.db
*.sqlite

# IDE
.vscode/
.idea/
*.swp
*.swo

# OS
.DS_Store
Thumbs.db
```

### 分支策略（推荐）

- `main` / `master`: 生产环境分支，始终保持稳定
- `develop`: 开发分支，用于集成新功能
- `feature/*`: 功能分支，从 `develop` 创建
- `hotfix/*`: 紧急修复分支，从 `main` 创建

## 📚 相关资源

### 技术文档

- [Next.js 文档](https://nextjs.org/docs)
- [Drizzle ORM 文档](https://orm.drizzle.team/docs/overview)
- [Quill 文档](https://quilljs.com/docs/)
- [Tailwind CSS 文档](https://tailwindcss.com/docs)
- [ECharts 文档](https://echarts.apache.org/zh/index.html)

### 部署相关

- [Docker 文档](https://docs.docker.com/)
- [Docker Compose 文档](https://docs.docker.com/compose/)
- [Nginx 文档](https://nginx.org/en/docs/)
- [Let's Encrypt 文档](https://letsencrypt.org/docs/)
- [Certbot 文档](https://certbot.eff.org/docs/)

### 项目文档

- [部署架构详解](./DEPLOYMENT_GUIDE.md) - 详细的部署架构说明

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
