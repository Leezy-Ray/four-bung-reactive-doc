# Next.js 路由组权限管理详解

本文档详细讲解如何通过 Next.js 路由组实现权限管理，以及 `next.config.ts` 和 `proxy.ts` 的作用。

## 📁 目录结构

```
my-app/
├── app/
│   ├── (auth)/              # 认证相关路由组（不影响 URL）
│   │   ├── auth.ts          # NextAuth 配置
│   │   ├── actions.ts      # 登录/注册 Server Actions
│   │   ├── login/          # /login 页面
│   │   ├── register/       # /register 页面
│   │   └── api/auth/       # NextAuth API 路由
│   │
│   └── (app)/               # 应用主路由组（不影响 URL）
│       ├── editor/          # /editor 页面（需要登录）
│       ├── admin/           # /admin 页面（需要管理员权限）
│       └── api/             # API 路由（需要认证）
│
├── proxy.ts                 # Next.js 16 代理/中间件
└── next.config.ts           # Next.js 配置文件
```

---

## 🎯 一、Next.js 路由组（Route Groups）

### 1.1 什么是路由组？

路由组是 Next.js 13+ 的一个特性，允许你使用 `(文件夹名)` 来组织路由，**但不影响 URL 路径**。

**关键特点：**
- 括号 `()` 中的文件夹名**不会**出现在 URL 中
- 用于逻辑分组和组织代码
- 可以共享布局（layout.tsx）和加载状态

### 1.2 项目中的路由组设计

#### **`(auth)` 路由组** - 认证相关

```
app/(auth)/
├── auth.ts              # NextAuth 核心配置
├── actions.ts           # 登录/注册逻辑
├── login/page.tsx       # 实际 URL: /login
├── register/page.tsx    # 实际 URL: /register
└── api/auth/            # NextAuth API 路由
```

**作用：**
- 集中管理所有认证相关的代码
- 登录、注册、NextAuth 配置都在这里
- 便于维护和扩展

#### **`(app)` 路由组** - 应用主功能

```
app/(app)/
├── editor/              # 实际 URL: /editor
├── admin/               # 实际 URL: /admin
└── api/                 # API 路由
    ├── documents/       # /api/documents
    ├── nodes/           # /api/nodes
    └── permissions/     # /api/permissions
```

**作用：**
- 包含所有需要认证的功能
- 编辑器、管理后台、API 路由
- 统一进行权限检查

### 1.3 路由组如何实现权限管理？

#### **方式一：页面级权限检查（Layout/Page）**

**示例：管理员页面**

```typescript
// app/(app)/admin/permissions/layout.tsx
'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function PermissionsLayout({ children }) {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'loading') return;
    
    // 1. 检查是否登录
    if (!session?.user) {
      router.push('/login');
      return;
    }

    // 2. 检查是否是管理员
    if (session.user.role !== 'admin') {
      router.push('/editor');
      return;
    }
  }, [session, status, router]);

  // 3. 未授权时返回 null
  if (!session?.user || session.user.role !== 'admin') {
    return null;
  }

  return <div>{children}</div>;
}
```

**流程：**
1. 使用 `useSession()` 获取当前用户会话
2. 检查用户是否登录
3. 检查用户角色是否为 `admin`
4. 未授权时重定向或返回空内容

#### **方式二：API 路由权限检查**

**示例：文档 API**

```typescript
// app/(app)/api/documents/[id]/route.ts
import { auth } from '@/app/(auth)/auth';
import { canViewDocument, canEditDocument } from '@/lib/auth/permissions';

export async function GET(request, { params }) {
  // 1. 检查是否登录
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const documentId = parseInt(id);
  
  // 2. 检查文档查看权限
  if (!(await canViewDocument(documentId))) {
    return NextResponse.json(
      { error: 'Forbidden: No permission to view this document' },
      { status: 403 }
    );
  }

  // 3. 返回数据
  const document = await getDocumentById(documentId);
  return NextResponse.json({ success: true, data: document });
}
```

**权限检查层次：**
1. **认证检查**：用户是否登录（401 Unauthorized）
2. **授权检查**：用户是否有权限访问资源（403 Forbidden）
3. **资源级权限**：文档级别的 `edit`/`view` 权限

---

## ⚙️ 二、`next.config.ts` 的作用

### 2.1 配置文件位置和作用

```typescript
// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    proxy: true,  // 启用 Next.js 16 的 proxy 功能
  },
};

export default nextConfig;
```

### 2.2 关键配置说明

#### **`experimental.proxy: true`**

**作用：**
- 启用 Next.js 16 的新 `proxy` 功能
- 替代了旧版本的 `middleware.ts`（已弃用）
- 允许在请求到达页面/API 路由之前进行拦截和处理

**为什么需要？**
- Next.js 16 中 `middleware.ts` 被标记为弃用
- `proxy.ts` 是新的推荐方式
- 提供更好的性能和类型安全

**使用场景：**
- 路由保护（认证检查）
- 请求重定向
- 添加请求头
- 日志记录

---

## 🛡️ 三、`proxy.ts` 的作用

### 3.1 什么是 Proxy？

`proxy.ts` 是 Next.js 16 中用于拦截和处理请求的文件，类似于旧版本的 `middleware.ts`，但在请求处理链中更早执行。

### 3.2 项目中的 Proxy 实现

```typescript
// proxy.ts
import { type NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { guestRegex, isDevelopmentEnvironment } from "./lib/constants";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. 允许认证相关路由（必须放在最前面）
  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next();
  }

  // 2. 处理登录/注册页面
  if (pathname === "/login" || pathname === "/register") {
    const token = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET,
      secureCookie: !isDevelopmentEnvironment,
    });

    // 已登录用户访问登录页，重定向到编辑器
    const isGuest = guestRegex.test(token?.email ?? "");
    if (token && !isGuest) {
      return NextResponse.redirect(new URL("/editor", request.url));
    }

    return NextResponse.next();
  }

  // 3. 管理员路由保护
  if (pathname.startsWith("/admin")) {
    const token = await getToken({ /* ... */ });

    if (!token) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const isGuest = guestRegex.test(token?.email ?? "");
    if (isGuest) {
      return NextResponse.redirect(new URL("/editor", request.url));
    }

    return NextResponse.next();
  }

  // 4. 其他需要认证的路由
  const token = await getToken({ /* ... */ });

  if (!token) {
    // 未登录用户重定向到访客登录
    if (pathname.startsWith("/api/auth/guest")) {
      return NextResponse.next();
    }
    
    const redirectUrl = encodeURIComponent(request.url);
    return NextResponse.redirect(
      new URL(`/api/auth/guest?redirectUrl=${redirectUrl}`, request.url)
    );
  }

  return NextResponse.next();
}

// 5. 配置哪些路由需要经过 proxy
export const config = {
  matcher: [
    "/editor/:path*",
    "/admin/:path*",
    "/api/documents/:path*",
    "/api/nodes/:path*",
    "/login",
    "/register",
    // ... 其他需要保护的路由
  ],
};
```

### 3.3 Proxy 的执行流程

```
用户请求
    ↓
proxy.ts (拦截)
    ↓
检查路径
    ↓
├─ /api/auth/* → 直接通过（认证相关）
├─ /login, /register → 检查是否已登录
│   ├─ 已登录 → 重定向到 /editor
│   └─ 未登录 → 允许访问
├─ /admin/* → 检查管理员权限
│   ├─ 未登录 → 重定向到 /login
│   ├─ 访客 → 重定向到 /editor
│   └─ 管理员 → 允许访问
└─ 其他路由 → 检查登录状态
    ├─ 未登录 → 重定向到访客登录
    └─ 已登录 → 允许访问
    ↓
页面/API 路由（进一步权限检查）
```

### 3.4 Proxy 的权限检查层次

#### **第一层：Proxy 拦截（粗粒度）**

- ✅ 是否登录（有 token）
- ✅ 是否是访客用户
- ✅ 基本路由保护

**优点：**
- 在请求到达页面/API 之前就拦截
- 减少不必要的服务器资源消耗
- 快速重定向未授权用户

**限制：**
- 只能检查 JWT token 中的基本信息
- 无法访问数据库进行详细权限检查

#### **第二层：页面/API 路由检查（细粒度）**

- ✅ 用户角色（admin/user）
- ✅ 文档级权限（edit/view）
- ✅ 资源所有权

**示例：**

```typescript
// API 路由中的细粒度检查
const session = await auth();
if (!session?.user) {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

// 检查文档级权限
if (!(await canEditDocument(documentId))) {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}
```

---

## 🔐 四、完整的权限管理流程

### 4.1 用户登录流程

```
1. 用户访问 /login
   ↓
2. proxy.ts 检查
   - 未登录 → 允许访问登录页
   - 已登录 → 重定向到 /editor
   ↓
3. 用户提交登录表单
   ↓
4. actions.ts 处理登录
   - 验证邮箱密码
   - 调用 signIn("credentials")
   - 创建 JWT token
   ↓
5. 登录成功后
   - updateSession() 更新客户端 session
   - window.location.href = "/editor" 重定向
   ↓
6. 访问 /editor
   ↓
7. proxy.ts 检查
   - 有 token → 允许访问
   ↓
8. 页面加载，显示编辑器
```

### 4.2 文档权限检查流程

```
1. 用户请求 GET /api/documents/123
   ↓
2. proxy.ts 检查
   - 有 token → 允许通过
   ↓
3. API 路由处理
   ↓
4. 第一层：认证检查
   const session = await auth();
   if (!session?.user) return 401;
   ↓
5. 第二层：授权检查
   if (!(await canViewDocument(123))) return 403;
   ↓
6. 第三层：数据库查询
   - 检查是否是文档所有者
   - 检查 document_permissions 表
   - 返回权限结果
   ↓
7. 返回文档数据
```

### 4.3 管理员权限管理流程

```
1. 管理员访问 /admin/permissions
   ↓
2. proxy.ts 检查
   - 有 token → 允许通过
   ↓
3. Layout 组件检查（客户端）
   - useSession() 获取 session
   - 检查 role === 'admin'
   - 非管理员 → 重定向到 /editor
   ↓
4. 页面加载权限管理界面
   ↓
5. 管理员操作（授予/撤销权限）
   ↓
6. API 路由 /api/permissions
   - 检查是否是 admin
   - 更新 document_permissions 表
   ↓
7. 权限更新成功
```

---

## 📊 五、权限管理架构图

```
┌─────────────────────────────────────────────────────────┐
│                    用户请求                              │
└────────────────────┬────────────────────────────────────┘
                      │
                      ↓
┌─────────────────────────────────────────────────────────┐
│              proxy.ts (第一层：粗粒度检查)                │
│  • 检查 JWT token                                       │
│  • 检查基本登录状态                                     │
│  • 路由重定向                                           │
└────────────────────┬────────────────────────────────────┘
                      │
                      ↓
        ┌─────────────┴─────────────┐
        │                           │
        ↓                           ↓
┌───────────────┐         ┌──────────────────┐
│  页面路由     │         │   API 路由       │
│ (Layout/Page)│         │  (Route Handler) │
└───────┬───────┘         └────────┬─────────┘
        │                          │
        ↓                          ↓
┌─────────────────────────────────────────────────────────┐
│        第二层：细粒度权限检查                            │
│  • 角色检查 (admin/user)                                │
│  • 文档级权限 (edit/view)                               │
│  • 资源所有权                                           │
└────────────────────┬────────────────────────────────────┘
                      │
                      ↓
┌─────────────────────────────────────────────────────────┐
│              权限检查函数                                │
│  • canViewDocument()                                    │
│  • canEditDocument()                                    │
│  • isAdmin()                                            │
└────────────────────┬────────────────────────────────────┘
                      │
                      ↓
┌─────────────────────────────────────────────────────────┐
│              数据库查询                                  │
│  • users 表 (角色)                                      │
│  • documents 表 (所有者)                                │
│  • document_permissions 表 (权限)                       │
└─────────────────────────────────────────────────────────┘
```

---

## 🎓 六、最佳实践

### 6.1 路由组组织原则

1. **按功能分组**
   - `(auth)` - 认证相关
   - `(app)` - 应用功能
   - `(public)` - 公开页面（如果需要）

2. **共享布局**
   - 同一路由组内的页面可以共享 `layout.tsx`
   - 减少重复代码

3. **清晰的命名**
   - 使用有意义的括号名称
   - 避免嵌套过深

### 6.2 权限检查原则

1. **多层防护**
   - Proxy 层：快速拦截未授权请求
   - 页面/API 层：细粒度权限检查
   - 数据库层：最终权限验证

2. **最小权限原则**
   - 默认拒绝访问
   - 明确授权才能访问

3. **错误处理**
   - 401 Unauthorized：未登录
   - 403 Forbidden：无权限
   - 404 Not Found：资源不存在

### 6.3 性能优化

1. **Proxy 快速检查**
   - 只检查 JWT token
   - 不访问数据库
   - 快速重定向

2. **缓存权限结果**
   - 在 session 中缓存用户角色
   - 减少数据库查询

3. **按需加载**
   - 只在需要时检查权限
   - 避免不必要的权限检查

---

## 🔧 七、常见问题

### Q1: 为什么使用路由组而不是普通文件夹？

**A:** 路由组不影响 URL，但可以：
- 逻辑组织代码
- 共享布局和配置
- 更清晰的代码结构

### Q2: Proxy 和 API 路由中的权限检查有什么区别？

**A:**
- **Proxy**: 快速、粗粒度，只检查 JWT token
- **API 路由**: 详细、细粒度，可以查询数据库

### Q3: 如何添加新的受保护路由？

**A:** 在 `proxy.ts` 的 `config.matcher` 中添加路径：

```typescript
export const config = {
  matcher: [
    "/your-new-route/:path*",  // 添加这里
    // ...
  ],
};
```

### Q4: 如何实现更细粒度的权限控制？

**A:** 在 API 路由中使用权限检查函数：

```typescript
import { canEditDocument } from '@/lib/auth/permissions';

if (!(await canEditDocument(documentId))) {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}
```

---

## 📚 八、相关文件说明

### 核心文件

- **`app/(auth)/auth.ts`**: NextAuth 配置，定义认证提供者和回调
- **`app/(auth)/actions.ts`**: 登录/注册 Server Actions
- **`lib/auth/permissions.ts`**: 权限检查工具函数
- **`lib/db/queries.ts`**: 数据库查询，包括权限相关查询
- **`proxy.ts`**: 请求拦截和路由保护
- **`next.config.ts`**: Next.js 配置

### 数据库表

- **`users`**: 用户表，包含 `role` 字段（admin/user）
- **`documents`**: 文档表，包含 `ownerId` 字段
- **`document_permissions`**: 文档权限表，存储用户对文档的 edit/view 权限

---

## 🎯 总结

通过 Next.js 路由组实现权限管理的核心思路：

1. **路由组组织代码**：`(auth)` 和 `(app)` 分别管理认证和应用功能
2. **Proxy 拦截**：在请求到达页面/API 之前进行快速权限检查
3. **多层权限检查**：Proxy（粗粒度）+ 页面/API（细粒度）
4. **数据库权限表**：存储文档级权限，支持灵活的权限管理

这种架构既保证了安全性，又提供了良好的性能和可维护性。

