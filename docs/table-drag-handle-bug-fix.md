# 表格拖拽线功能修复说明

## 问题描述

在表格组件中，存在以下拖拽功能问题：

1. **左右拖拽线无法拖拽**：指标列和计算列之间的分隔线无法拖拽调整列宽
2. **高度拖拽线无法拖拽**：表格底部的高度调整手柄无法拖拽调整表格高度
3. **拖拽脱离鼠标指针**：拖拽时鼠标指针与拖拽线脱离，导致拖拽体验差
4. **改变高度导致组件重新渲染**：调整表格高度时会触发整个组件重新渲染，影响性能

## 问题根本原因分析

### 1. 左右拖拽线无法拖拽

**原因：**
- `MetricTableSection` 和 `FormulaTableSection` 组件的宽度是硬编码的
- `MetricTableSection` 固定为 `70%`，`FormulaTableSection` 固定为 `30%`
- 虽然 `setMetricColumnWidth` 更新了状态，但组件没有使用这个状态来设置宽度
- 导致拖拽时状态更新了，但 UI 没有响应

**代码问题：**
```typescript
// 修复前 - 硬编码宽度
<div style={{
  width: '70%',  // 硬编码，不会响应状态变化
  ...
}}>

<div style={{
  width: '30%',  // 硬编码，不会响应状态变化
  ...
}}>
```

### 2. 高度拖拽线无法拖拽 / 拖拽脱离鼠标指针

**原因：**
- 拖拽时从 `height` prop 读取初始高度
- 但 `height` prop 可能没有及时更新，导致计算错误
- 拖拽手柄的位置是相对于主容器的，如果容器高度在拖拽过程中改变，手柄位置也会改变

**代码问题：**
```typescript
// 修复前 - 从 prop 读取初始高度
const startHeight = parseInt(height.replace('px', '') || '400');
// height prop 可能没有及时更新，导致计算错误
```

### 3. 改变高度导致组件重新渲染

**原因：**
- `onHeightUpdate` 回调中使用了 `quill.deleteText` 和 `quill.insertEmbed` 来更新 TableBlot 的 value
- `quill.insertEmbed` 会触发 Blot 的 `attach` 方法
- `attach` 方法会调用 `renderTable`，导致整个组件重新渲染
- 在拖拽过程中频繁调用会导致性能问题

**代码问题：**
```typescript
// 修复前 - 使用 Quill format API 更新 value
quill.deleteText(blotIndex, 1, 'silent');
quill.insertEmbed(blotIndex, 'table', newValue, 'user');
// 这会触发 Blot 的 attach 方法，导致组件重新渲染
```

## 解决方案

### 1. 修复左右拖拽线

**方案：**
- 让 `MetricTableSection` 和 `FormulaTableSection` 组件接受 `width` prop
- 使用 `metricColumnWidth` 状态动态设置宽度
- 确保状态更新时 UI 能够响应

**修复代码：**
```typescript
// 修复后 - 使用状态动态设置宽度
interface MetricTableSectionProps {
  // ...
  width?: string;
}

const MetricTableSection = memo(({ ..., width = '70%' }: MetricTableSectionProps) => {
  return (
    <div style={{
      width: width,  // 使用 prop，响应状态变化
      ...
    }}>
```

```typescript
// 在父组件中传递动态宽度
<MetricTableSection
  ...
  width={`${metricColumnWidth}%`}
/>

<FormulaTableSection
  ...
  width={`${100 - metricColumnWidth}%`}
/>
```

### 2. 修复高度拖拽线

**方案：**
- 从 DOM 节点读取初始高度，而不是从 prop 读取
- 参考 `chart.ts` 的实现方式
- 确保拖拽计算基于实际 DOM 状态

**修复代码：**
```typescript
// 修复后 - 从 DOM 节点读取初始高度
const startY = e.clientY;
const currentHeightStr = tableDomNode.getAttribute('data-table-height') || 
                         tableDomNode.style.height || 
                         height;
const startHeight = parseInt(currentHeightStr.replace('px', '') || '400');
```

**优化：**
- 在拖拽过程中只更新 DOM，不调用 `onHeightUpdate`（避免频繁更新）
- 在拖拽结束时调用 `onHeightUpdate`，确保最终高度被保存

```typescript
const handleMouseMove = (e: MouseEvent) => {
  // 只更新 DOM，不调用 onHeightUpdate
  if (tableDomNode) {
    tableDomNode.setAttribute('data-table-height', newHeightStr);
    tableDomNode.style.height = newHeightStr;
    tableDomNode.style.minHeight = newHeightStr;
  }
  // 不调用 onHeightUpdate，避免频繁更新
};

const handleMouseUp = () => {
  // 拖拽结束时保存最终高度
  if (tableDomNode && onHeightUpdate) {
    const finalHeight = tableDomNode.getAttribute('data-table-height') || 
                       tableDomNode.style.height;
    if (finalHeight) {
      onHeightUpdate(finalHeight);
    }
  }
};
```

### 3. 避免组件重新渲染

**方案：**
- 只更新 DOM 属性，不通过 Quill 的 format API 更新 value
- 高度信息保存在 DOM 的 `data-table-height` 属性中
- `value()` 方法会从该属性读取，因此高度会被持久化
- 使用 `setTimeout` 延迟通知 Quill，避免频繁触发

**修复代码：**
```typescript
// 修复后 - 只更新 DOM 属性，不触发重新渲染
onHeightUpdate: (newHeight: string) => {
  // 更新 DOM 属性
  domNode.setAttribute('data-table-height', newHeight);
  domNode.style.height = newHeight;
  domNode.style.minHeight = newHeight;
  
  // 不通过 Quill 的 format API 更新 value，避免触发重新渲染
  // 高度信息已经保存在 DOM 属性中，下次加载时会从 DOM 属性读取
  
  // 延迟通知 Quill，避免在拖拽过程中频繁触发
  setTimeout(() => {
    if (quill && typeof (quill as any).update === 'function') {
      (quill as any).update('user');
    }
  }, 100);
},
```

**为什么这样可以持久化？**
- `TableBlot.value()` 方法会从 `data-table-height` 属性读取高度
- 即使不通过 Quill 的 format API 更新 value，高度信息也会在下次加载时恢复
- 因为 Quill 在序列化时会调用 `value()` 方法，该方法会读取 DOM 属性

### 4. 样式优化

**方案：**
- 拖拽线默认透明，鼠标悬停时显示
- 添加过渡效果，提升用户体验

**修复代码：**
```typescript
// 修复后 - 默认透明，悬停时显示
style={{
  width: '4px',
  backgroundColor: 'transparent',  // 默认透明
  cursor: 'col-resize',
  flexShrink: 0,
  position: 'relative',
  zIndex: 10,
  transition: 'background-color 0.2s',  // 添加过渡效果
}}
onMouseEnter={(e: React.MouseEvent<HTMLDivElement>) => {
  e.currentTarget.style.backgroundColor = '#3b82f6';  // 悬停时显示蓝色
}}
onMouseLeave={(e: React.MouseEvent<HTMLDivElement>) => {
  e.currentTarget.style.backgroundColor = 'transparent';  // 离开时恢复透明
}}
```

## 技术要点总结

### 1. React 状态更新与 UI 响应

- **问题**：状态更新了，但 UI 没有响应
- **原因**：组件使用了硬编码的值，没有绑定到状态
- **解决**：确保组件使用状态值，而不是硬编码值

### 2. DOM 状态 vs React 状态

- **问题**：从 React prop 读取的值可能不是最新的
- **原因**：React 状态更新是异步的，可能存在延迟
- **解决**：对于拖拽等需要实时响应的场景，直接从 DOM 读取状态更可靠

### 3. Quill Blot 的重新渲染机制

- **问题**：使用 Quill 的 format API 会触发重新渲染
- **原因**：`quill.insertEmbed` 会触发 Blot 的 `attach` 方法
- **解决**：只更新 DOM 属性，不通过 Quill API 更新 value，利用 `value()` 方法从 DOM 读取实现持久化

### 4. 性能优化

- **问题**：拖拽过程中频繁更新导致性能问题
- **原因**：每次 `mousemove` 都触发状态更新和重新渲染
- **解决**：
  - 拖拽过程中只更新 DOM
  - 拖拽结束时才更新状态和保存数据
  - 使用延迟通知，避免频繁触发

## 修复后的效果

1. ✅ **左右拖拽线正常工作**：可以拖拽调整指标列和计算列的宽度
2. ✅ **高度拖拽线正常工作**：可以拖拽调整表格高度，支持增加和减少
3. ✅ **拖拽流畅**：鼠标指针与拖拽线保持同步，不会脱离
4. ✅ **性能优化**：改变高度不会导致组件重新渲染
5. ✅ **高度持久化**：调整后的高度会被保存，下次加载时恢复
6. ✅ **用户体验提升**：拖拽线默认隐藏，鼠标悬停时显示，界面更简洁

## 相关文件

- `components/TableData.tsx`：表格组件，包含拖拽功能的实现
- `lib/quill/formats/table.ts`：TableBlot 实现，包含高度持久化逻辑
- `lib/quill/formats/chart.ts`：参考实现，提供了拖拽功能的参考

## 参考实现

本次修复参考了以下实现：
- `lib/quill/formats/chart.ts`：图表组件的拖拽实现
- `lib/quill/formats/image.ts`：图片组件的拖拽实现

这些组件都使用了类似的拖拽模式：
1. 从 DOM 节点读取初始值
2. 拖拽过程中只更新 DOM
3. 拖拽结束时保存最终值
4. 利用 DOM 属性实现持久化

