# 数据库设置与使用指南

## 目录结构
```
lib/db/
├── schema.ts       # 数据库表结构定义
├── queries.ts      # 数据库查询操作
├── utils.ts        # 数据库工具函数
├── migrate.ts      # 数据库迁移脚本
├── seed.ts         # 数据库种子脚本
└── README.md       # 本说明文件
```

## 技术栈
- **Drizzle ORM**: 类型安全的ORM
- **PostgreSQL**: 关系型数据库
- **dotenv**: 环境变量管理

## 设置步骤

### 1. 环境配置
复制 `.env.example` 文件并重命名为 `.env.local`，然后填写正确的数据库连接信息：
```bash
cp .env.example .env.local
```

### 2. 安装依赖
```bash
npm install
```

### 3. 生成迁移文件
```bash
npm run db:generate
```

### 4. 执行数据库迁移
```bash
npm run db:migrate
```

### 5. 初始化示例数据（可选）
```bash
npm run db:seed
```

## API路由

### 期货数据和因子名称API
- **GET /api/products**
  - 参数:
    - `type`: "futures" 或 "factors" (默认: "futures")
  - 示例:
    - `/api/products?type=futures` - 获取所有期货数据
    - `/api/products?type=factors` - 获取所有因子名称

- **POST /api/products**
  - 创建新的期货或因子
  - 参数:
    - `type`: "future" 或 "factor"
    - `data`: 对应的数据对象
  - 示例:
    ```json
    {
      "type": "future",
      "data": {
        "futureCode": "RB2310",
        "futureName": "螺纹钢2310"
      }
    }
    ```

### 因子值API
- **GET /api/factor-values**
  - 参数:
    - `factorName`: 因子名称 (必需)
    - `futureCodes`: 期货代码列表 (可选)
    - `startDate`: 开始日期 (可选)
    - `endDate`: 结束日期 (可选)
  - 示例:
    - `/api/factor-values?factorName=close_price&futureCodes=RB2310,RB2311`

- **POST /api/factor-values**
  - 创建因子值数据
  - 参数:
    - `factorName`: 因子名称
    - `futureCode`: 期货代码
    - `date`: 日期
    - `value`: 值
  - 或者批量创建:
    - `batchData`: 因子值数据数组

- **DELETE /api/factor-values**
  - 删除因子值数据
  - 参数:
    - `factorName`: 因子名称 (必需)
    - `futureCodes`: 期货代码列表 (必需)

## 表结构说明

### 期货数据表 (futureData)
- `id`: 主键 (serial)
- `futureCode`: 期货代码 (varchar, 唯一)
- `futureName`: 期货名称 (varchar)

### 因子名称表 (factorNames)
- `id`: 主键 (serial)
- `factorName`: 因子名称 (varchar, 唯一)
- `description`: 描述 (varchar)

### 因子值表 (factorValues)
- `id`: 主键 (serial)
- `factorId`: 因子ID (integer, 外键)
- `futureId`: 期货ID (integer, 外键)
- `date`: 日期 (date)
- `value`: 值 (numeric)

## 开发注意事项

1. 所有数据库操作都通过 `queries.ts` 文件中的函数进行
2. 表结构定义在 `schema.ts` 文件中
3. 使用 `utils.ts` 中的工具函数处理通用逻辑
4. 添加新表时需要:
   - 在 `schema.ts` 中定义表结构
   - 在 `queries.ts` 中添加相应的查询函数
   - 运行 `npm run db:generate` 生成新的迁移文件
   - 运行 `npm run db:migrate` 执行迁移