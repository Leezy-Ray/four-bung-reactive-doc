# 表格组件开发过程总结

## 一、开发需求

### 1.1 基础表格功能（功能1）

需要实现一个数据表格组件，具备以下功能：

- **数据展示**：从数据库读取指标数据，以表格形式展示
- **指标选择**：支持从数据库中检索和选择多个指标（与图表组件的指标选择逻辑一致）
- **时间范围配置**：
  - 支持快速选择：过去一周、过去一月
  - 支持自定义日期范围选择
- **表格布局**：
  - 日期在纵列（行）
  - 指标在横列（列）
  - 类似 Excel 的展示方式

### 1.2 公式计算功能（功能2）

在基础表格功能之上，增加公式计算能力：

- **自定义计算列**：用户可以创建自定义名称的计算列
- **公式支持**：
  - 支持单元格引用（如 `A1`, `B2`）
  - 支持列引用（如 `A`, `B`, `C`）
  - 支持数学运算符（`+`, `-`, `*`, `/`）
  - 支持函数（`SUM`, `AVG`, `MAX`, `MIN` 等）
- **交互方式**：参考无限易软件界面，通过点击单元格插入引用

## 二、开发过程

### 2.1 需求分析与技术选型（Plan 模式）

#### 2.1.1 AI 提问与回答

**AI 提问：**
- 表格组件库推荐
- 公式解析库选择
- 数据获取方式（API 设计）
- 与现有编辑器的集成方式

**技术选型结果：**

1. **表格组件库**：`@tanstack/react-table`
   - 原因：功能强大、灵活、支持排序等高级功能
   - 与项目使用的 React ECharts 保持一致的技术栈

2. **公式解析**：`mathjs`
   - 原因：支持表达式解析和计算，可以扩展自定义函数

3. **集成方式**：
   - 使用 Quill 自定义 Blot（参考 ChartBlot 实现）
   - 通过 `TableConfigDialog` 配置初始参数
   - 通过 `TableData` 组件渲染表格

#### 2.1.2 开发计划文档

AI 生成了完整的开发计划，包括：

- 组件架构设计
- API 接口设计
- 数据流设计
- 公式解析器设计
- 实现步骤清单

### 2.2 编码实现（Agent 模式）

根据计划文档，使用 Agent 模式进行编码实现，主要创建了以下文件：

#### 2.2.1 核心组件

1. **`components/TableConfigDialog.tsx`**
   - 功能：表格配置对话框
   - 职责：
     - 指标选择（使用 `SearchableMetricSelect`）
     - 日期范围选择（使用 Ant Design 的 `DatePicker`）
     - 配置验证和提交

2. **`components/TableData.tsx`**
   - 功能：表格数据展示组件
   - 职责：
     - 数据获取和展示
     - 公式列管理
     - 表格渲染（使用 `@tanstack/react-table`）
     - 公式计算

3. **`lib/quill/formats/table.ts`**
   - 功能：Quill 自定义 Blot
   - 职责：
     - 表格在编辑器中的嵌入
     - 与 Quill 的数据同步
     - 高度调整处理

4. **`lib/utils/formula-parser.ts`**
   - 功能：公式解析和计算
   - 职责：
     - 解析公式（单元格引用、列引用）
     - 验证公式语法
     - 计算公式值

#### 2.2.2 API 接口

创建了 `/api/table-data` 接口用于获取表格数据。

### 2.3 验证与调试

#### 2.3.1 第一版实现的问题

**问题1：表格一直闪烁**
- **原因**：Dialog 的打开/关闭逻辑导致组件频繁重新渲染
- **解决方案**：优化 Dialog 的状态管理，确保只在必要时更新

**问题2：功能流程不符合预期**
- **初始实现**：在配置对话框中选择指标、时间范围，同时配置公式
- **期望实现**：配置对话框只负责指标和时间范围，公式配置应在表格渲染后进行

**解决方案**：
- 将公式配置功能从 `TableConfigDialog` 移到 `TableData`
- `TableConfigDialog` 只负责初始配置
- `TableData` 提供“添加计算列”功能，支持在表格渲染后动态添加公式列

#### 2.3.2 关键 Bug 修复

**问题：添加计算列的输入框无法输入**

**原因分析**：
- Quill 编辑器会拦截所有输入事件
- 输入框的事件被 Quill 的事件处理器捕获，导致无法正常输入

**解决方案**：
参考 `SearchableMetricSelect` 的实现方式，使用事件捕获阶段阻止事件冒泡：

```typescript
// 在 document 上添加监听器（捕获阶段，最早处理）
document.addEventListener('mousedown', handleMouseDown, true);
document.addEventListener('focus', handleFocus, true);
document.addEventListener('input', handleInput, true);
document.addEventListener('keydown', handleKeyDown, true);
```

关键代码位置：
- ```117:171:components/TableData.tsx``` - 事件拦截逻辑
- ```584:634:components/TableData.tsx``` - 输入框事件处理

## 三、关键实现细节

### 3.1 组件架构

```
QuillEditor
  └── TableConfigDialog (配置对话框)
       └── 配置指标和时间范围
  └── TableBlot (Quill Blot)
       └── TableData (表格组件)
            ├── MetricTableSection (指标列表格)
            ├── FormulaTableSection (公式列表格)
            └── FormulaDialog (公式配置对话框)
```

### 3.2 数据流

1. **初始配置**：
   ```
   用户打开 TableConfigDialog 
   → 选择指标和时间范围 
   → 调用 onInsert 
   → QuillEditor 插入 TableBlot
   ```

2. **表格渲染**：
   ```
   TableBlot.renderTable() 
   → 创建 TableData 组件 
   → TableData 调用 /api/table-data 获取数据 
   → 使用 @tanstack/react-table 渲染表格
   ```

3. **公式计算**：
   ```
   用户点击"添加计算列" 
   → 打开 FormulaDialog 
   → 输入公式（支持点击单元格插入引用） 
   → 验证公式 
   → 添加到 formulaColumns 
   → TableData 重新计算所有行
   ```

### 3.3 公式解析机制

#### 3.3.1 支持的引用类型

1. **单元格引用**：`A1`, `B2`, `C3` 等
   - `A` 表示列（指标索引 0）
   - `1` 表示行（日期行索引，从 1 开始）

2. **列引用**：`A`, `B`, `C` 等
   - 引用整个列（当前行的该列值）

#### 3.3.2 公式解析流程

```typescript
// 1. 解析公式，提取引用
const { parsedFormula, metricIndices } = parseFormula(
  formulaCol.formula,
  metricIds.length,
  tableData.length
);

// 2. 准备数据
const values = metricIndices.map(idx => {
  const metric = fetchedMetrics[idx];
  return row[metric.columnKey];
});

// 3. 计算公式值
const calculatedValue = evaluateFormula(
  parsedFormula,
  values,
  currentRowData,
  rowIndex,
  allRowsData,
  fetchedMetrics
);
```

关键代码位置：
- ```218:257:components/TableData.tsx``` - 公式计算逻辑
- ```24:96:lib/utils/formula-parser.ts``` - 公式解析
- ```107:167:lib/utils/formula-parser.ts``` - 公式计算

### 3.4 表格布局特性

#### 3.4.1 双表格布局

- **指标列表格**（左侧）：显示日期列和所有指标列
- **公式列表格**（右侧）：显示所有计算列
- **可拖拽分隔线**：用户可以调整两部分的比例

关键代码位置：
- ```809:879:components/TableData.tsx``` - 双表格布局实现
- ```817:867:components/TableData.tsx``` - 可拖拽分隔线

#### 3.4.2 Excel 风格坐标

- **列坐标**：A, B, C, D...（显示在表头上方）
- **行坐标**：1, 2, 3, 4...（显示在左侧）

关键代码位置：
- ```1024:1088:components/TableData.tsx``` - 列坐标行
- ```1092:1110:components/TableData.tsx``` - 行坐标列

### 3.5 与 Quill 的集成

#### 3.5.1 Blot 实现

参考 `ChartBlot` 的实现方式：

```typescript
export class TableBlot extends BlockEmbed {
  static blotName = 'table';
  static tagName = 'div';
  static className = 'ql-table';
  
  // 创建和渲染
  static create(value: TableBlotValue) { ... }
  renderTable() { ... }
  
  // 数据同步
  static value(node: HTMLElement): TableBlotValue { ... }
  onConfigUpdate(config) { ... }
}
```

关键代码位置：
- ```21:100:lib/quill/formats/table.ts``` - Blot 定义
- ```244:378:lib/quill/formats/table.ts``` - 渲染逻辑

#### 3.5.2 高度调整

实现方式参考 `ChartBlot`：
- 使用 DOM 属性保存高度（`data-table-height`）
- 拖拽过程中只更新 DOM，不触发 Quill 更新
- 拖拽结束时保存高度到 Blot value

关键代码位置：
- ```882:969:components/TableData.tsx``` - 高度调整手柄
- ```282:299:lib/quill/formats/table.ts``` - 高度更新处理

### 3.6 事件处理与 Quill 冲突解决

#### 3.6.1 问题

Quill 编辑器会拦截所有输入事件，导致表格内的输入框无法正常工作。

#### 3.6.2 解决方案

1. **事件捕获阶段拦截**：
   - 在 `document` 上添加事件监听器（捕获阶段，`true`）
   - 检查事件目标是否为表格输入框
   - 如果是，调用 `stopPropagation()` 和 `stopImmediatePropagation()`

2. **输入框特殊处理**：
   - 在输入框的所有事件处理器中阻止冒泡
   - 使用 `onBlur` 检查焦点是否被 Quill 抢走
   - 如果被抢走，延迟恢复焦点

关键代码位置：
- ```117:171:components/TableData.tsx``` - 全局事件拦截
- ```584:634:components/TableData.tsx``` - 输入框事件处理

## 四、技术亮点

### 4.1 灵活的公式系统

- 支持单元格引用和列引用两种方式
- 支持数学运算和自定义函数
- 实时计算和验证

### 4.2 优秀的用户体验

- Excel 风格的坐标系统，直观易用
- 点击单元格插入引用，降低使用门槛
- 双表格布局，清晰区分指标和计算列
- 可调整列宽和表格高度

### 4.3 健壮的事件处理

- 解决了 Quill 编辑器与表格组件的事件冲突
- 确保输入框、对话框等交互元素正常工作

### 4.4 性能优化

- 使用 `memo` 优化子组件渲染
- 使用 `useMemo` 缓存计算结果
- 使用 `useRef` 稳定引用，避免不必要的重新计算

## 五、后续改进方向

### 5.1 功能增强

1. **更多公式函数**：支持更多 Excel 常用函数
2. **公式编辑**：支持编辑已添加的公式列
3. **数据导出**：支持导出为 Excel 或 CSV
4. **样式定制**：支持自定义表格样式

### 5.2 性能优化

1. **虚拟滚动**：对于大量数据的表格，使用虚拟滚动
2. **懒加载**：按需加载数据，减少初始加载时间
3. **缓存优化**：缓存计算结果，避免重复计算

### 5.3 用户体验

1. **快捷键支持**：支持 Excel 风格的快捷键
2. **拖拽排序**：支持拖拽调整列顺序
3. **筛选和搜索**：支持数据筛选和搜索

## 六、总结

本次开发采用 Plan + Agent 的模式，通过清晰的规划和完善的实现，成功创建了一个功能完整、用户体验良好的表格组件。在开发过程中遇到的主要挑战是 Quill 编辑器与表格组件的事件冲突问题，通过深入分析事件传播机制，采用事件捕获阶段拦截的方式完美解决。

该组件的实现充分参考了现有代码（如 `ChartBlot`、`SearchableMetricSelect`），保持了代码风格的一致性，同时引入了新的技术方案（如 `@tanstack/react-table`、`mathjs`），为项目的功能扩展提供了良好的基础。

