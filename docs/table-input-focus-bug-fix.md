# 表格输入框焦点丢失问题修复说明

## 问题描述

在表格组件的"添加计算列"对话框中，当用户在"列名"输入框中输入字符时，会出现以下问题：
1. **光标位置飘离**：每次输入一个字符后，光标会移动到输入框的最开始位置
2. **输入框闪烁**：输入框会短暂失去焦点，然后又重新获得焦点，导致视觉上的闪烁

## 问题根本原因

### 1. 事件传播机制

浏览器的事件传播分为三个阶段：
1. **捕获阶段（Capture Phase）**：事件从 `window` → `document` → ... → 目标元素的父元素
2. **目标阶段（Target Phase）**：事件到达目标元素
3. **冒泡阶段（Bubble Phase）**：事件从目标元素 → ... → `document` → `window`

### 2. Quill 编辑器的事件处理

Quill 编辑器在初始化时会在多个层级上添加事件监听器：
- 在 `document` 或 `window` 上添加捕获阶段的键盘事件监听器
- 在编辑器根元素（`.ql-editor`）上添加事件监听器
- 这些监听器会处理所有键盘事件，包括输入框中的输入

### 3. TableBlot 的事件处理

`TableBlot` 是嵌入在 Quill 编辑器中的自定义 Blot，它会在 `domNode` 上添加事件监听器：
- 最初使用**冒泡阶段**（`false`）监听 `keydown` 事件
- 虽然检查了是否是输入框，但此时 Quill 的事件处理器可能已经处理了事件

### 4. React 合成事件

React 使用合成事件系统，将原生事件包装成 `SyntheticEvent`：
- React 事件处理器在**冒泡阶段**执行
- 这意味着 React 的 `onKeyDown` 会在原生事件处理之后执行
- 如果 Quill 在捕获阶段已经处理了事件并抢走了焦点，React 事件处理器可能无法阻止

### 5. 焦点丢失的流程

```
用户输入字符
  ↓
1. 键盘事件在捕获阶段传播
  ↓
2. Quill 的事件监听器（捕获阶段）处理事件
  ↓
3. Quill 检测到键盘输入，尝试将焦点转移到编辑器
  ↓
4. 输入框触发 onBlur 事件
  ↓
5. 焦点被转移到 Quill 编辑器的 .ql-editor 元素
  ↓
6. 输入框失去焦点，光标位置丢失
  ↓
7. 某些恢复机制尝试恢复焦点，导致闪烁
```

## 为什么 MultiColumnConfigDialog 不会出现这个问题？

`MultiColumnConfigDialog` 使用了正确的策略：

1. **在 window 上添加捕获阶段的事件监听器**
   ```typescript
   window.addEventListener('keydown', handleWindowKeyDown, true); // true = 捕获阶段
   ```

2. **在 Quill 之前拦截事件**
   - 捕获阶段的事件监听器会在目标阶段之前执行
   - 如果事件来自对话框内的输入框，立即阻止事件传播
   - 使用 `stopPropagation()` 和 `stopImmediatePropagation()` 完全阻止事件传播

3. **精确的事件目标检查**
   ```typescript
   const isColumnsInput = target === columnsInput;
   const isRowsInput = target === rowsInput;
   const isInDialog = dialog?.contains(target);
   ```

## 关键问题：事件监听器的执行顺序

### 为什么我们的监听器能在 Quill 之前执行？

这是一个非常重要的问题。虽然组件初始化顺序是 Quill 先于 TableData，但事件监听器的执行顺序并不完全取决于组件初始化顺序，而是取决于：

1. **事件监听器的注册位置**（DOM 层级）
2. **事件监听器的注册时机**（注册顺序）
3. **事件监听器的事件阶段**（捕获/冒泡）

### Quill 的事件监听器注册方式

通过代码分析，Quill 编辑器的事件监听器注册方式如下：

1. **Quill 主要在编辑器根元素（`.ql-editor`）上注册事件监听器**
   - Quill 不会在 `document` 或 `window` 上注册全局的捕获阶段事件监听器
   - Quill 的事件监听器主要注册在编辑器容器元素上

2. **Quill 的事件处理主要在冒泡阶段**
   - Quill 使用默认的事件处理方式（冒泡阶段）
   - 这意味着 Quill 的事件处理器会在事件到达目标元素后，在冒泡阶段执行

3. **我们的实现优势**
   - 我们在 `document` 上注册了**捕获阶段**的事件监听器
   - 捕获阶段的事件监听器会在事件到达目标元素**之前**执行
   - 即使 Quill 在更深的 DOM 层级上注册了监听器，我们的监听器也会先执行

### 事件传播路径示例

```
用户点击输入框
  ↓
事件捕获阶段（从外到内）：
  window (没有监听器)
    ↓
  document (我们的监听器 - 捕获阶段) ← 在这里拦截！
    ↓
  html
    ↓
  body
    ↓
  .ql-editor (Quill 的监听器 - 如果有，但通常在冒泡阶段)
    ↓
  table-container
    ↓
  input (目标元素)
  ↓
事件目标阶段：
  input 处理事件
  ↓
事件冒泡阶段（从内到外）：
  input
    ↓
  table-container
    ↓
  .ql-editor (Quill 的监听器 - 冒泡阶段) ← 如果事件没有被阻止，会在这里执行
    ↓
  body
    ↓
  document
    ↓
  window
```

### 为什么 stopImmediatePropagation() 很重要？

即使我们的监听器在捕获阶段先执行，如果 Quill 在同一个元素（`document`）上也注册了捕获阶段的监听器，那么：

1. **同一元素上的捕获阶段监听器按注册顺序的逆序执行**
   - 如果 Quill 先注册，我们的后注册，那么我们的会先执行
   - 如果我们的先注册，Quill 的后注册，那么 Quill 的会先执行

2. **`stopImmediatePropagation()` 的作用**
   - 阻止同一元素上的其他监听器执行
   - 即使 Quill 后来注册了监听器，也会被阻止
   - 这确保了我们的监听器能够完全控制事件

### 实际验证

从我们的调试日志中可以看到：
- 我们的 `handleWindowKeyDown` 在捕获阶段被调用（`eventPhase: 1`）
- 事件被成功拦截，`stopImmediatePropagation()` 阻止了后续监听器
- Quill 的事件处理器没有被触发（从日志中可以看到，TableBlot 的 `handleKeyDown` 没有被调用）

这证明了：
1. Quill 没有在 `document` 上注册捕获阶段的全局事件监听器
2. 我们的实现确实在 Quill 之前拦截了事件
3. `stopImmediatePropagation()` 成功阻止了事件传播

## 解决方案

### 方案演进过程

#### 尝试 1：在输入框上使用 React 事件处理器
- **问题**：React 事件在冒泡阶段执行，无法在 Quill 之前拦截
- **结果**：失败

#### 尝试 2：在 window 上添加捕获阶段的事件监听器
- **问题**：只处理了 `keydown` 事件，没有处理 `focus` 事件
- **结果**：部分成功，但仍有焦点丢失问题

#### 最终方案：在 document 上添加捕获阶段的多事件监听器（参考 SearchableMetricSelect）

### 最终实现

```typescript
useEffect(() => {
  if (!showFormulaDialog) return;

  const formulaNameInput = formulaNameInputRef.current;
  const formulaInput = formulaInputRef.current;

  if (!formulaNameInput && !formulaInput) return;

  // 使用捕获阶段来确保在 Quill 之前处理事件
  const handleMouseDown = (e: MouseEvent) => {
    const target = e.target as Node;
    if (target === formulaNameInput || target === formulaInput) {
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  };

  const handleFocus = (e: FocusEvent) => {
    if (e.target === formulaNameInput || e.target === formulaInput) {
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  };

  const handleInput = (e: Event) => {
    if (e.target === formulaNameInput || e.target === formulaInput) {
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.target === formulaNameInput || e.target === formulaInput) {
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  };

  // 在 document 上添加监听器（捕获阶段，最早处理）
  document.addEventListener('mousedown', handleMouseDown, true);
  document.addEventListener('focus', handleFocus, true);
  document.addEventListener('input', handleInput, true);
  document.addEventListener('keydown', handleKeyDown, true);
  document.addEventListener('keyup', handleKeyDown, true);

  return () => {
    document.removeEventListener('mousedown', handleMouseDown, true);
    document.removeEventListener('focus', handleFocus, true);
    document.removeEventListener('input', handleInput, true);
    document.removeEventListener('keydown', handleKeyDown, true);
    document.removeEventListener('keyup', handleKeyDown, true);
  };
}, [showFormulaDialog]);
```

### 关键点

1. **使用捕获阶段（`true`）**
   - 确保在 Quill 的事件处理器之前执行
   - 在事件到达目标元素之前拦截

2. **处理多种事件类型**
   - `keydown`/`keyup`：阻止键盘事件传播
   - `focus`：阻止焦点事件传播，防止 Quill 抢走焦点
   - `input`：阻止输入事件传播
   - `mousedown`：阻止鼠标事件传播

3. **精确的事件目标检查**
   - 只对输入框本身的事件进行拦截
   - 使用 `===` 严格比较，确保只拦截目标输入框

4. **完全阻止事件传播**
   - `stopPropagation()`：阻止事件继续传播
   - `stopImmediatePropagation()`：阻止同一元素上的其他监听器执行

## 事件处理顺序对比

### 修复前（错误的事件处理顺序）

```
用户输入字符
  ↓
事件捕获阶段（从外到内）：
  window
    ↓
  document (没有我们的监听器)
    ↓
  html
    ↓
  body
    ↓
  .ql-editor (Quill 可能在这里有监听器)
    ↓
  table-container
    ↓
  input (目标元素)
  ↓
事件目标阶段：
  input 处理输入
  ↓
事件冒泡阶段（从内到外）：
  input
    ↓
  table-container
    ↓
  .ql-editor (Quill 的事件监听器 - 冒泡阶段)
    ↓
  Quill 检测到键盘输入，尝试将焦点转移到编辑器
    ↓
  body
    ↓
  document
    ↓
  window
  ↓
结果：Quill 抢走焦点 → 输入框失去焦点 → 光标位置丢失
```

### 修复后（正确的事件处理顺序）

```
用户输入字符
  ↓
事件捕获阶段（从外到内）：
  window
    ↓
  document (我们的监听器 - 捕获阶段) ← 在这里拦截！
    ↓
  stopImmediatePropagation() → 阻止后续监听器执行
    ↓
  stopPropagation() → 阻止事件继续传播
    ↓
  html (事件已被阻止，不会到达这里)
    ↓
  ... (事件已被阻止，不会到达这里)
    ↓
  input (事件已被阻止，但输入框仍能正常处理输入)
  ↓
结果：输入框正常处理输入，焦点保持，Quill 无法干扰
```

### 关键区别

1. **修复前**：
   - 没有在 `document` 上注册捕获阶段的监听器
   - 事件正常传播到 Quill 的监听器
   - Quill 在冒泡阶段处理事件并抢走焦点

2. **修复后**：
   - 在 `document` 上注册捕获阶段的监听器
   - 在事件到达 Quill 之前就拦截并阻止传播
   - Quill 无法处理事件，焦点保持

## 技术要点总结

1. **事件捕获 vs 事件冒泡**
   - 捕获阶段：从外到内，适合拦截和阻止事件
   - 冒泡阶段：从内到外，适合响应和处理事件

2. **事件传播的阻止**
   - `stopPropagation()`：阻止事件继续传播到父元素
   - `stopImmediatePropagation()`：阻止同一元素上的其他监听器执行
   - 两者结合使用，可以完全阻止事件被其他监听器处理

3. **原生事件 vs React 合成事件**
   - 原生事件监听器可以更早地拦截事件
   - React 合成事件在原生事件之后处理
   - 对于需要与第三方库（如 Quill）交互的场景，原生事件监听器更可靠

4. **焦点管理**
   - 焦点事件（`focus`/`blur`）也会在事件传播链中传播
   - 需要在捕获阶段拦截焦点事件，防止焦点被抢走

## 最佳实践

1. **在 Quill 编辑器中使用输入框时**：
   - 始终在 `document` 或 `window` 上添加捕获阶段的事件监听器
   - 处理所有相关的事件类型（`keydown`、`focus`、`input`、`mousedown`）
   - 使用 `stopImmediatePropagation()` 完全阻止事件传播

2. **事件监听器的清理**：
   - 在 `useEffect` 的清理函数中移除所有事件监听器
   - 防止内存泄漏和意外的事件处理

3. **参考现有实现**：
   - `SearchableMetricSelect` 和 `MultiColumnConfigDialog` 都使用了类似的策略
   - 这些组件已经在生产环境中验证过，可以作为参考

## 相关文件

- `components/TableData.tsx`：表格组件，包含修复后的实现
- `components/SearchableMetricSelect.tsx`：参考实现
- `components/MultiColumnConfigDialog.tsx`：参考实现
- `lib/quill/formats/table.ts`：TableBlot 实现

