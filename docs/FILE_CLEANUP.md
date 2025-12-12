# 文件清理功能说明

## 📋 概述

文件清理功能用于自动清理数据库中未被任何文档引用的文件，确保数据库和实际使用的一致性。

## 🔧 工作原理

1. **扫描文档**：扫描 `documents_public` 和 `documents_private` 表，提取所有文档中引用的文件ID
2. **对比文件**：获取 `files` 表中的所有文件ID
3. **找出未使用文件**：对比两者，找出未被任何文档引用的文件
4. **删除文件**：删除这些未使用的文件记录（文件内容存储在数据库中，删除记录即可）

## ⏰ 自动执行

### 定时任务配置

- **执行频率**：每周一次
- **执行时间**：凌晨 4:00-4:59 之间随机选择
- **执行星期**：随机选择一周中的某一天
- **时区**：Asia/Shanghai（中国时区）

### 启动方式

定时任务会在 Next.js 服务器启动时自动启动（通过 `instrumentation.ts`）。

启动日志示例：
```
========================================
[文件清理调度器] 启动定时任务
[文件清理调度器] 执行时间: 每周三 凌晨4:34
[文件清理调度器] 时间范围: 凌晨4:00-4:59（随机选择）
[文件清理调度器] Cron表达式: 34 4 * * 3
========================================
[文件清理调度器] ✅ 定时任务已启动
```

## 🛠️ 手动执行

### 方式一：使用 npm 脚本

```bash
bun run files:cleanup
```

### 方式二：直接运行脚本

```bash
bun run scripts/cleanup-unused-files.ts
```

### 方式三：通过 API 端点

```bash
# 需要先登录获取 session
curl -X POST http://localhost:3000/api/files/cleanup \
  -H "Cookie: your-session-cookie"
```

## 📊 执行结果示例

```
========================================
[文件清理] 开始清理未使用的文件...
[文件清理] 开始时间: 2025-01-15T04:34:00.000Z
========================================
[文件清理] 步骤1: 扫描所有文档，提取文件引用...
[文件清理] 找到 15 个被引用的文件ID
[文件清理] 步骤2: 获取数据库中所有文件...
[文件清理] 数据库中总共有 20 个文件
[文件清理] 步骤3: 对比文件引用，找出未使用的文件...
[文件清理] 找到 5 个未使用的文件:
  1. ID: 3, 文件名: old-document.pdf, 大小: 2.34MB, 上传时间: 2025-01-10T10:00:00.000Z
  2. ID: 7, 文件名: test.docx, 大小: 0.15MB, 上传时间: 2025-01-12T14:30:00.000Z
  ...
[文件清理] 步骤4: 删除未使用的文件...
========================================
[文件清理] ✅ 清理完成
[文件清理] 总文件数: 20
[文件清理] 被引用文件数: 15
[文件清理] 删除文件数: 5
[文件清理] 释放空间: 3.45MB
[文件清理] 执行时间: 1234ms
[文件清理] 删除的文件ID: [3, 7, 12, 18, 19]
========================================
```

## 🔍 文件引用检测

文件引用通过解析文档的 Delta JSON 内容来检测：

```typescript
// 文档内容中的文件引用格式
{
  "ops": [
    {
      "insert": {
        "file": {
          "id": 42,
          "url": "/api/files/42",
          "fileName": "example.pdf",
          "fileSize": 123456,
          "fileType": "application/pdf"
        }
      }
    }
  ]
}
```

脚本会提取所有 `insert.file.id` 字段作为文件引用。

## ⚙️ 配置说明

### 修改执行时间

编辑 `lib/cron/file-cleanup-scheduler.ts` 中的 `generateRandomSchedule()` 函数：

```typescript
function generateRandomSchedule(): string {
  const dayOfWeek = Math.floor(Math.random() * 7); // 0-6，0是周日
  const hour = 4; // 小时（0-23）
  const minute = Math.floor(Math.random() * 60); // 分钟（0-59）
  return `${minute} ${hour} * * ${dayOfWeek}`;
}
```

### 禁用定时任务

如果不想自动执行定时任务，可以：

1. **删除或注释 `instrumentation.ts` 中的启动代码**
2. **设置环境变量**：在 `instrumentation.ts` 中添加环境变量检查

```typescript
if (process.env.DISABLE_FILE_CLEANUP !== 'true') {
  startFileCleanupScheduler();
}
```

## 📝 注意事项

1. **数据安全**：清理脚本会永久删除文件记录，请确保已备份重要数据
2. **执行时间**：定时任务在服务器启动时初始化，重启服务器会重新生成随机时间
3. **多实例部署**：如果有多个服务器实例，每个实例都会独立执行清理（通过随机时间避免冲突）
4. **性能影响**：清理过程会扫描所有文档，对于大量文档可能需要一些时间

## 🐛 故障排查

### 定时任务未启动

1. 检查 `next.config.ts` 中是否启用了 `experimental.instrumentationHook`
2. 检查服务器日志，查看是否有启动错误
3. 确认 `instrumentation.ts` 文件存在且正确

### 清理失败

1. 检查数据库连接是否正常
2. 检查是否有足够的数据库权限
3. 查看详细错误日志

### 文件被误删

1. 检查文档内容是否正确保存
2. 检查文件引用格式是否正确
3. 手动运行清理脚本查看详细信息

## 📚 相关文件

- `lib/utils/file-reference.ts` - 文件引用工具函数
- `scripts/cleanup-unused-files.ts` - 清理脚本
- `lib/cron/file-cleanup-scheduler.ts` - 定时任务调度器
- `instrumentation.ts` - Next.js 启动钩子
- `app/(app)/api/files/cleanup/route.ts` - 手动清理 API 端点

