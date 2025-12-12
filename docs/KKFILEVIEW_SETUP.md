# kkFileView 文件预览服务配置指南

## 📋 概述

kkFileView 是一个开源的在线文件预览服务，支持多种文件格式的在线预览，包括：
- PDF
- Word (DOC, DOCX)
- Excel (XLS, XLSX)
- PowerPoint (PPT, PPTX)
- 文本文件 (TXT)
- 图片文件
- 等等

## 🚀 部署 kkFileView

### 方式一：使用 Docker（推荐）

#### 1. 拉取 kkFileView Docker 镜像

```bash
docker pull keking/kkfileview:latest
```

#### 2. 运行 kkFileView 容器

```bash
docker run -d \
  --name kkfileview \
  -p 8012:8012 \
  keking/kkfileview:latest
```

#### 3. 验证服务是否运行

访问 `http://localhost:8012`，如果看到 kkFileView 的欢迎页面，说明服务已成功启动。

### 方式二：使用 Docker Compose（推荐用于生产环境）

在项目的 `docker-compose.yml` 文件中添加 kkFileView 服务：

```yaml
services:
  # ... 其他服务 ...
  
  kkfileview:
    image: keking/kkfileview:latest
    container_name: kkfileview
    ports:
      - "8012:8012"
    restart: unless-stopped
    networks:
      - app-network
```

然后运行：

```bash
docker-compose up -d kkfileview
```

### 方式三：直接部署（Java 应用）

如果不想使用 Docker，可以下载 kkFileView 的 JAR 文件并直接运行：

```bash
# 下载最新版本的 kkFileView
wget https://github.com/kekingcn/kkFileView/releases/download/v4.1.0/kkFileView-4.1.0.tar.gz

# 解压
tar -xzf kkFileView-4.1.0.tar.gz
cd kkFileView-4.1.0

# 运行（需要 Java 8+）
java -jar kkFileView-4.1.0.jar
```

## ⚙️ 配置环境变量

### 开发环境

在 `.env.local` 文件中添加：

```env
# kkFileView 服务地址
NEXT_PUBLIC_KKFILEVIEW_URL=http://localhost:8012
```

### 生产环境

在 `.env.production` 文件中添加：

```env
# kkFileView 服务地址（根据实际部署情况修改）
NEXT_PUBLIC_KKFILEVIEW_URL=http://your-server-ip:8012
# 或者如果使用域名和 Nginx 反向代理：
# NEXT_PUBLIC_KKFILEVIEW_URL=https://fileview.yourdomain.com
```

**重要提示**：
- 环境变量必须以 `NEXT_PUBLIC_` 开头，才能在客户端组件中访问
- 修改环境变量后，需要重启 Next.js 应用

## 🔧 Nginx 反向代理配置（可选）

如果使用 Nginx 作为反向代理，可以配置一个子域名来访问 kkFileView：

```nginx
server {
    listen 80;
    server_name fileview.yourdomain.com;

    location / {
        proxy_pass http://localhost:8012;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # WebSocket 支持（如果需要）
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

然后更新环境变量：

```env
NEXT_PUBLIC_KKFILEVIEW_URL=https://fileview.yourdomain.com
```

## 📝 使用说明

### 预览文件

1. 在文档中上传 PDF、DOCX、DOC 等支持的文件
2. 点击文件旁边的"预览"按钮
3. 系统会自动调用 kkFileView 服务进行预览
4. 预览页面会在新窗口中打开

### 支持的文件格式

当前支持预览的文件格式：
- **PDF**: `.pdf`
- **Word**: `.doc`, `.docx`
- **Excel**: `.xls`, `.xlsx`
- **PowerPoint**: `.ppt`, `.pptx`
- **文本**: `.txt`

### 预览 URL 格式

预览 URL 的格式为：
```
http://kkfileview服务地址/onlinePreview?url=文件访问URL
```

其中文件访问 URL 为：
```
http://your-domain.com/api/files/{文件ID}?preview=true
```

## 🔍 故障排查

### 1. 预览页面无法打开

**问题**：点击预览按钮后，页面无法打开或显示错误。

**解决方案**：
- 检查 kkFileView 服务是否正常运行：访问 `http://kkfileview服务地址`
- 检查环境变量 `NEXT_PUBLIC_KKFILEVIEW_URL` 是否正确配置
- 检查文件访问 URL 是否可以被 kkFileView 访问（跨域问题）
- 查看浏览器控制台的错误信息

### 2. 预览显示"文件不存在"

**问题**：kkFileView 显示文件不存在或无法访问。

**解决方案**：
- 确保文件访问 URL 是完整的绝对 URL（包含协议和域名）
- 检查文件 API 端点 `/api/files/{id}?preview=true` 是否正常工作
- 确保 kkFileView 服务可以访问 Next.js 应用的 API 端点（网络连通性）

### 3. 预览页面显示空白

**问题**：预览页面打开但显示空白。

**解决方案**：
- 检查文件内容是否正确存储在数据库中
- 检查文件 API 返回的 Content-Type 是否正确
- 查看 kkFileView 服务的日志，查看是否有转换错误

### 4. 跨域问题

如果遇到跨域问题，需要在 Next.js API 路由中添加 CORS 头：

```typescript
// 在 app/(app)/api/files/[id]/route.ts 中添加
headers: {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}
```

## 📚 更多信息

- kkFileView 官方文档：https://kkfileview.keking.cn/
- kkFileView GitHub：https://github.com/kekingcn/kkFileView
- kkFileView Docker Hub：https://hub.docker.com/r/keking/kkfileview

## 🔐 安全注意事项

1. **内网部署**：建议将 kkFileView 部署在内网，只允许应用服务器访问
2. **访问控制**：如果必须公网访问，建议配置 Nginx 访问控制或防火墙规则
3. **HTTPS**：生产环境建议使用 HTTPS 加密传输
4. **文件访问控制**：确保文件预览 API 端点有适当的访问控制，防止未授权访问

