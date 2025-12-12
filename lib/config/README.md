# 文件存储配置

## 快速开始

### 1. 配置环境变量

在项目根目录的 `.env.local` 文件中添加：

```bash
# 统一服务器存储路径（开发和生产都使用此路径）
FILE_STORAGE_PATH=/path/to/server/uploads

# 文件访问URL（可选）
FILE_STORAGE_BASE_URL=/uploads
```

### 2. 重启开发服务器

配置后需要重启开发服务器才能生效：

```bash
bun run dev
```

## 配置说明

### FILE_STORAGE_PATH

文件存储的绝对路径。如果设置此变量，**开发模式和生产模式都会使用此路径**。

**示例：**
- Windows: `FILE_STORAGE_PATH=D:\server\uploads`
- Linux: `FILE_STORAGE_PATH=/var/www/uploads`
- 网络路径（Windows）: `FILE_STORAGE_PATH=\\192.168.1.100\uploads`
- 网络路径（Linux）: `FILE_STORAGE_PATH=/mnt/server/uploads`

### FILE_STORAGE_BASE_URL

文件访问的基础URL。用于生成文件的访问链接。

**默认值：** `/uploads`

**示例：**
- 默认: `FILE_STORAGE_BASE_URL=/uploads`
- CDN: `FILE_STORAGE_BASE_URL=https://cdn.example.com/uploads`

## 使用场景

### 场景1：开发和生产使用同一服务器

```bash
# .env.local (开发环境)
FILE_STORAGE_PATH=/var/www/uploads

# .env.production (生产环境)
FILE_STORAGE_PATH=/var/www/uploads
```

### 场景2：开发使用网络共享

```bash
# .env.local
FILE_STORAGE_PATH=\\dev-server\uploads
```

### 场景3：使用默认路径（项目内）

不设置 `FILE_STORAGE_PATH`，文件将存储在 `项目目录/public/uploads`

## 验证配置

上传一个文件后，检查日志输出：

```
[Upload API] 存储配置: {
  storagePath: '/var/www/uploads',
  baseUrl: '/uploads',
  isCustomPath: true
}
```

## 故障排查

### 问题1：权限错误

**错误：** `EACCES: permission denied`

**解决：** 确保Next.js进程有读写配置路径的权限

```bash
# Linux/Mac
sudo chown -R $USER:$USER /var/www/uploads
sudo chmod -R 755 /var/www/uploads
```

### 问题2：路径不存在

**解决：** 系统会自动创建路径，如果失败请检查父目录权限

### 问题3：网络路径无法访问

**解决：** 
- 确保网络连接正常
- 检查网络路径是否正确挂载
- 确保有访问网络路径的权限

