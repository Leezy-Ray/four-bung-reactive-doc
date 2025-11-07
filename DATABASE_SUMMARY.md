# Next.js数据库集成项目总结

## 项目概述
本项目实现了Next.js应用程序与PostgreSQL数据库的完整集成，使用Drizzle ORM作为数据库访问层。项目基于用户提供的Python SQLAlchemy代码结构，转换为TypeScript实现。

## 已完成的工作

### 1. 数据库结构设计
- **期货数据表 (futureData)**: 存储期货合约信息
- **因子名称表 (factorNames)**: 存储因子定义
- **因子值表 (factorValues)**: 存储因子计算值，与前两个表关联

### 2. 核心文件实现

#### 数据库层文件 (`lib/db/`)
- `schema.ts`: 数据库表结构定义，包含三个核心表及其关系
- `queries.ts`: 所有数据库查询操作的封装函数
- `utils.ts`: 辅助函数，包括日期处理和批量操作
- `migrate.ts`: 数据库迁移脚本
- `seed.ts`: 数据库种子脚本，用于初始化示例数据
- `test.ts`: 数据库连接和基本操作测试脚本
- `README.md`: 详细的使用说明文档

#### API路由 (`app/api/`)
- `products/route.ts`: 处理期货数据和因子名称的CRUD操作
- `factor-values/route.ts`: 处理因子值数据的查询、创建和删除操作

#### 配置文件
- `drizzle.config.ts`: Drizzle ORM配置文件
- `.env.example`: 环境变量配置示例
- 更新了`package.json`，添加了数据库相关脚本

### 3. 前端实现
- 主页 (`app/page.tsx`): 项目介绍和导航页面
- 测试页面 (`app/test/page.tsx`): 用于验证API路由的前端页面
- 全局样式 (`app/globals.css`): 应用程序样式配置

### 4. bun脚本
- `db:generate`: 生成数据库迁移文件
- `db:migrate`: 执行数据库迁移
- `db:studio`: 启动Drizzle Studio可视化工具
- `db:seed`: 初始化示例数据
- `db:test`: 测试数据库连接和基本操作

## 数据库表结构

### FutureData (期货数据表)
| 字段名 | 类型 | 描述 |
|--------|------|------|
| id | serial | 主键 |
| futureCode | varchar | 期货代码 (唯一) |
| futureName | varchar | 期货名称 |

### FactorName (因子名称表)
| 字段名 | 类型 | 描述 |
|--------|------|------|
| id | serial | 主键 |
| factorName | varchar | 因子名称 (唯一) |
| description | varchar | 描述 |

### FactorValue (因子值表)
| 字段名 | 类型 | 描述 |
|--------|------|------|
| id | serial | 主键 |
| factorId | integer | 因子ID (外键) |
| futureId | integer | 期货ID (外键) |
| date | date | 日期 |
| value | numeric | 值 |

## API端点

### 期货数据和因子名称
- `GET /api/products?type=futures` - 获取所有期货数据
- `GET /api/products?type=factors` - 获取所有因子名称
- `POST /api/products` - 创建新的期货或因子

### 因子值
- `GET /api/factor-values?factorName=&futureCodes=&startDate=&endDate=` - 获取因子值数据
- `POST /api/factor-values` - 创建因子值数据
- `DELETE /api/factor-values?factorName=&futureCodes=` - 删除因子值数据

## 使用步骤

1. 复制 `.env.example` 到 `.env.local` 并配置数据库连接
2. 安装依赖: `bun install`
3. 生成迁移文件: `bun run db:generate`
4. 执行迁移: `bun run db:migrate`
5. (可选) 初始化示例数据: `bun run db:seed`
6. 启动开发服务器: `bun run dev`

## 技术栈
- Next.js 16
- TypeScript
- Drizzle ORM
- PostgreSQL
- Tailwind CSS

## 注意事项
1. 确保数据库连接信息正确配置
2. 在生产环境中保护好数据库凭证
3. 定期备份数据库
4. 根据实际需求调整表结构和API端点