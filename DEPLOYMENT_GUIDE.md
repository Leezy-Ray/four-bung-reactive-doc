# 部署架构详解文档

本文档详细解释项目的部署架构、开发流程和各个组件的作用。

## 1. Docker 部署做了什么？

### 1.1 Docker 的作用

Docker 是一个**容器化平台**，它把你的应用和所有依赖打包成一个独立的"容器"，就像把应用装在一个轻量级的虚拟机里。

### 1.2 你的项目中的 Docker 部署流程

根据你的 `Dockerfile` 和 `docker-compose.yml`，Docker 做了以下事情：

#### **阶段 1: 多阶段构建（Multi-stage Build）**

```dockerfile
# 阶段 1: 依赖安装（deps）
FROM oven/bun:1 AS deps
COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile
```
- **作用**: 只安装依赖，不包含源代码
- **好处**: 如果依赖没变，可以复用这一层，加快构建速度

#### **阶段 2: 构建应用（builder）**
```dockerfile
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build
```
- **作用**: 
  - 复制依赖和源代码
  - 运行 `next build` 构建 Next.js 应用
  - 生成 `.next/standalone` 独立输出（只包含运行需要的文件）

#### **阶段 3: 生产运行（runner）**
```dockerfile
FROM base AS runner
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/node_modules ./node_modules
```
- **作用**: 
  - 只复制运行必需的文件（最小化镜像大小）
  - 创建非 root 用户（安全考虑）
  - 暴露 3000 端口

### 1.3 Docker Compose 的作用

`docker-compose.yml` 定义了**两个服务**：

1. **app 服务**（你的 Next.js 应用）
   - 构建并运行主应用
   - 映射端口：`127.0.0.1:3000:3000`（只允许本地访问）
   - 挂载数据卷：
     - `./public/uploads` → 上传文件持久化
     - `.next-cache` → 构建缓存
     - `./node_modules` → 供 IDE 使用

2. **websocket 服务**（YJS WebSocket 服务器）
   - 运行协作编辑的 WebSocket 服务器
   - 映射端口：`127.0.0.1:1234:1234`（只允许本地访问）

### 1.4 Docker 部署的优势

✅ **环境一致性**: 开发、测试、生产环境完全一致  
✅ **隔离性**: 应用之间互不影响  
✅ **可移植性**: 在任何支持 Docker 的机器上都能运行  
✅ **资源效率**: 比虚拟机更轻量，启动更快  
✅ **易于扩展**: 可以轻松启动多个实例

---

## 2. 代码同步和开发方式

### 2.1 为什么不在服务器上直接写代码？

**问题**：
- ❌ 服务器环境可能不稳定（网络中断、SSH 断开）
- ❌ 多人协作困难（容易冲突）
- ❌ 没有版本控制（代码丢失风险）
- ❌ 开发工具受限（IDE 功能受限）
- ❌ 安全性问题（直接在服务器上操作风险高）

### 2.2 推荐的开发方式

#### **方式 1: Git + 本地开发 + 服务器部署（推荐）**

```
本地电脑                    Git 仓库              服务器
  ┌─────┐                  ┌─────┐              ┌─────┐
  │开发 │ ──push──>        │GitHub│ ──pull──>  │部署 │
  │测试 │ <──pull──        │/GitLab│          │运行 │
  └─────┘                  └─────┘              └─────┘
```

**流程**：
1. **本地开发**: 在你的电脑上用 IDE 写代码
2. **提交到 Git**: `git add .` → `git commit` → `git push`
3. **服务器拉取**: SSH 到服务器，执行 `git pull`
4. **重新部署**: `docker-compose build && docker-compose up -d`

**优点**:
- ✅ 有完整的版本控制历史
- ✅ 可以回滚到任意版本
- ✅ 多人协作方便（分支、PR）
- ✅ 本地 IDE 功能完整

#### **方式 2: VS Code Remote SSH（适合小改动）**

使用 VS Code 的 Remote SSH 扩展：
- 在本地 VS Code 中直接编辑服务器上的文件
- 代码自动同步
- 适合快速修复小问题

**设置步骤**：
1. 安装 VS Code Remote SSH 扩展
2. 配置 SSH 连接
3. 打开远程文件夹
4. 像本地开发一样编辑代码

#### **方式 3: CI/CD 自动化部署（生产环境推荐）**

```
本地 push → GitHub Actions → 自动构建 → 自动部署到服务器
```

**优点**:
- ✅ 自动化，减少人工错误
- ✅ 可以自动运行测试
- ✅ 部署历史可追溯

### 2.3 当前项目的推荐流程

```bash
# 1. 本地开发
cd ~/my-app
# 修改代码...
git add .
git commit -m "feat: 添加新功能"
git push origin main

# 2. 服务器部署
ssh user@your-server
cd /var/www/my-app
git pull origin main
docker-compose build app
docker-compose up -d app
```

---

## 3. HTTP → HTTPS 转换详解

### 3.1 HTTP vs HTTPS

**HTTP (HyperText Transfer Protocol)**:
- 明文传输，数据可以被窃听
- 端口: 80

**HTTPS (HTTP Secure)**:
- HTTP + **TLS/SSL 加密**
- 数据加密传输，防止窃听和篡改
- 端口: 443
- 浏览器显示 🔒 锁图标

### 3.2 TLS/SSL 加密原理

```
客户端                   服务器
  │                        │
  │ 1. 请求 HTTPS          │
  │───────────────────────>│
  │                        │
  │ 2. 发送证书            │
  │<───────────────────────│
  │                        │
  │ 3. 验证证书            │
  │ 4. 生成会话密钥        │
  │───────────────────────>│
  │                        │
  │ 5. 加密通信开始        │
  │<═══════════════════════>│
```

### 3.3 CA 认证详解

**CA (Certificate Authority) 证书颁发机构**:
- 是一个**受信任的第三方机构**
- 负责验证网站身份并颁发 SSL 证书
- 浏览器内置了受信任的 CA 列表

**CA 认证流程**（以你的域名 `fourbungreactivedoc.top` 为例）：

```
1. 你向 CA 申请证书
   └─> "我是 fourbungreactivedoc.top 的拥有者"

2. CA 验证你的身份
   └─> 通过 DNS 记录验证（你需要在域名 DNS 中添加 TXT 记录）
   └─> 或者通过 HTTP 验证（在网站根目录放置验证文件）

3. CA 颁发证书
   └─> 包含：域名、公钥、CA 签名、有效期等

4. 你安装证书到服务器
   └─> Nginx 使用证书加密通信

5. 用户访问时
   └─> 浏览器检查证书
   └─> 验证 CA 签名（浏览器信任这个 CA）
   └─> 确认域名匹配
   └─> 显示 🔒，建立加密连接
```

### 3.4 你的项目中的 HTTPS 配置

#### **步骤 1: 使用 Let's Encrypt（免费 CA）申请证书**

Let's Encrypt 是一个**免费的 CA**，通过 Certbot 工具自动申请和续期。

```bash
# 安装 Certbot
sudo apt-get install certbot python3-certbot-nginx

# 申请证书（自动配置 Nginx）
sudo certbot --nginx -d fourbungreactivedoc.top
```

**Certbot 做了什么**：
1. 在 Nginx 配置中添加验证路径：`/.well-known/acme-challenge/`
2. Let's Encrypt 访问这个路径验证域名所有权
3. 验证通过后，下载证书到 `/etc/letsencrypt/live/fourbungreactivedoc.top/`
4. 自动修改 Nginx 配置，添加 SSL 配置

#### **步骤 2: Nginx SSL 配置**

查看你的 `/etc/nginx/sites-available/fourbungreactivedoc.top`:

```nginx
server {
    listen 443 ssl;  # HTTPS 端口
    ssl_certificate /etc/letsencrypt/live/fourbungreactivedoc.top/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fourbungreactivedoc.top/privkey.pem;
    
    # SSL 安全配置（由 Certbot 自动添加）
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
}
```

#### **步骤 3: HTTP 自动重定向到 HTTPS**

```nginx
server {
    listen 80;
    server_name fourbungreactivedoc.top;
    return 301 https://$host$request_uri;  # 301 永久重定向
}
```

**效果**: 用户访问 `http://fourbungreactivedoc.top` 会自动跳转到 `https://fourbungreactivedoc.top`

#### **步骤 4: 证书自动续期**

Let's Encrypt 证书有效期 90 天，需要定期续期：

```bash
# Certbot 会自动创建定时任务（cron job）
# 查看续期任务
sudo certbot renew --dry-run

# 手动续期
sudo certbot renew
```

### 3.5 证书文件说明

```
/etc/letsencrypt/live/fourbungreactivedoc.top/
├── cert.pem          # 证书（公钥）
├── chain.pem         # 中间证书链
├── fullchain.pem     # 完整证书链（cert + chain，Nginx 使用这个）
└── privkey.pem       # 私钥（必须保密！）
```

---

## 4. Nginx 是什么？用它做了什么？

### 4.1 Nginx 简介

**Nginx** 是一个高性能的 **Web 服务器**和**反向代理服务器**。

**主要功能**：
- 🌐 **Web 服务器**: 直接提供静态文件服务
- 🔄 **反向代理**: 转发请求到后端应用
- 🔒 **SSL 终端**: 处理 HTTPS 加密/解密
- ⚡ **负载均衡**: 分发请求到多个后端服务器
- 📦 **缓存**: 缓存静态资源，提高性能

### 4.2 你的项目中的 Nginx 配置

#### **架构图**:

```
互联网用户
    │
    │ HTTPS (443)
    ▼
┌─────────┐
│ Nginx   │  ← 反向代理 + SSL 终端
└─────────┘
    │
    ├─── HTTP (3000) ──> Docker 容器: Next.js 应用
    │
    └─── WebSocket (1234) ──> Docker 容器: WebSocket 服务器
```

#### **具体配置解析**:

**1. HTTPS 服务器（443 端口）**:
```nginx
server {
    listen 443 ssl;
    server_name fourbungreactivedoc.top;
    
    # SSL 证书配置
    ssl_certificate /etc/letsencrypt/live/.../fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/.../privkey.pem;
    
    # 代理到 Next.js 应用
    location / {
        proxy_pass http://localhost:3000;  # 转发到 Docker 容器
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;  # 告诉后端是 HTTPS
    }
    
    # WebSocket 代理（YJS 协作编辑）
    location /ws {
        proxy_pass http://localhost:1234;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 86400;  # 24 小时超时（长连接）
    }
}
```

**2. HTTP 服务器（80 端口）**:
```nginx
server {
    listen 80;
    server_name fourbungreactivedoc.top;
    
    # Let's Encrypt 验证路径
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    
    # 其他请求重定向到 HTTPS
    return 301 https://$host$request_uri;
}
```

### 4.3 Nginx 的作用总结

在你的项目中，Nginx 做了以下事情：

1. **SSL/TLS 终端**
   - 处理 HTTPS 加密/解密
   - 用户 ↔ Nginx: HTTPS（加密）
   - Nginx ↔ Docker: HTTP（内网，不需要加密）

2. **反向代理**
   - 将外部请求转发到内部 Docker 容器
   - 隐藏内部端口（3000, 1234）
   - 统一入口（只暴露 80/443）

3. **请求头转发**
   - 转发真实 IP (`X-Real-IP`)
   - 转发协议信息 (`X-Forwarded-Proto`)
   - 让后端知道是 HTTPS 请求

4. **WebSocket 支持**
   - 代理 WebSocket 连接
   - 保持长连接（24 小时）

5. **HTTP → HTTPS 重定向**
   - 自动将 HTTP 请求重定向到 HTTPS

---

## 5. 端口和消息通信

### 5.1 服务器开放的端口

根据 `netstat` 输出，你的服务器开放了以下端口：

| 端口 | 服务 | 访问方式 | 说明 |
|------|------|----------|------|
| **80** | Nginx | 公网 | HTTP，自动重定向到 HTTPS |
| **443** | Nginx | 公网 | HTTPS，主要入口 |
| **3000** | Next.js | 仅本地 | Docker 容器内，Nginx 代理访问 |
| **1234** | WebSocket | 仅本地 | Docker 容器内，Nginx 代理访问 |

### 5.2 端口映射说明

#### **Docker 端口映射**:

```yaml
# docker-compose.yml
ports:
  - "127.0.0.1:3000:3000"  # 主机:容器
  - "127.0.0.1:1234:1234"
```

**格式**: `主机IP:主机端口:容器端口`

- `127.0.0.1`: 只允许本地访问（安全）
- `0.0.0.0`: 允许所有 IP 访问（不推荐，除非必要）

**为什么只映射到 127.0.0.1？**
- ✅ 安全性：外部无法直接访问容器
- ✅ 统一入口：所有请求都通过 Nginx
- ✅ 便于管理：Nginx 可以统一处理 SSL、日志等

### 5.3 消息通信流程

#### **场景 1: 用户访问网页**

```
用户浏览器
    │
    │ HTTPS:443
    │ GET https://fourbungreactivedoc.top/editor
    ▼
┌─────────────────┐
│  Nginx (443)    │  ← SSL 解密
│  反向代理        │
└─────────────────┘
    │
    │ HTTP:3000 (内网，未加密)
    │ GET http://localhost:3000/editor
    ▼
┌─────────────────┐
│ Docker: my-app  │
│ Next.js (3000)  │  ← 处理请求，返回 HTML
└─────────────────┘
    │
    │ 响应 HTML
    ▼
┌─────────────────┐
│  Nginx          │  ← SSL 加密
└─────────────────┘
    │
    │ HTTPS:443
    ▼
用户浏览器（显示页面）
```

#### **场景 2: WebSocket 协作编辑**

```
用户浏览器
    │
    │ WSS:443 (WebSocket Secure)
    │ ws://fourbungreactivedoc.top/ws
    ▼
┌─────────────────┐
│  Nginx (443)    │  ← SSL 解密 WebSocket
│  WebSocket 代理  │
└─────────────────┘
    │
    │ WS:1234 (内网)
    │ ws://localhost:1234
    ▼
┌─────────────────┐
│ Docker:         │
│ websocket (1234)│  ← YJS WebSocket 服务器
│                 │    处理协作编辑消息
└─────────────────┘
```

#### **场景 3: API 请求**

```
用户浏览器
    │
    │ HTTPS:443
    │ POST https://fourbungreactivedoc.top/api/nodes
    │ Body: { title: "新文档" }
    ▼
┌─────────────────┐
│  Nginx (443)    │
└─────────────────┘
    │
    │ HTTP:3000
    │ POST http://localhost:3000/api/nodes
    ▼
┌─────────────────┐
│ Docker: my-app  │
│ Next.js API     │  ← 处理 API 请求
│                 │    查询数据库
│                 │    返回 JSON
└─────────────────┘
```

### 5.4 端口通信总结

**外部访问**:
- ✅ `80` → HTTP（自动重定向到 443）
- ✅ `443` → HTTPS（主要入口）

**内部通信**:
- ✅ `3000` → Next.js 应用（仅 Nginx 可访问）
- ✅ `1234` → WebSocket 服务器（仅 Nginx 可访问）

**安全设计**:
- 🔒 Docker 容器端口不对外暴露（127.0.0.1）
- 🔒 所有外部请求都经过 Nginx
- 🔒 Nginx 处理 SSL，后端不需要关心加密

---

## 总结

### 完整架构图

```
                    ┌─────────────────┐
                    │   互联网用户      │
                    └────────┬─────────┘
                             │
                    HTTPS:443 / HTTP:80
                             │
                    ┌────────▼─────────┐
                    │     Nginx        │
                    │  - SSL 终端      │
                    │  - 反向代理      │
                    │  - 负载均衡      │
                    └────────┬─────────┘
                             │
                ┌────────────┼────────────┐
                │                         │
        HTTP:3000 (内网)          WS:1234 (内网)
                │                         │
        ┌───────▼────────┐      ┌────────▼────────┐
        │  Docker: app   │      │ Docker: websocket│
        │  Next.js (3000)│      │  YJS Server(1234)│
        └────────────────┘      └─────────────────┘
                │
        ┌───────▼────────┐
        │  PostgreSQL    │
        │  数据库        │
        └────────────────┘
```

### 关键要点

1. **Docker**: 容器化应用，环境一致，易于部署
2. **Git**: 版本控制，代码同步，多人协作
3. **HTTPS**: TLS 加密 + CA 证书，保证安全
4. **Nginx**: 反向代理 + SSL 终端，统一入口
5. **端口**: 外部只暴露 80/443，内部通信通过内网端口

---

**希望这份文档能帮助你理解整个部署架构！** 🚀

