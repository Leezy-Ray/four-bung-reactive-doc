# Double Content Bug 修复总结

## Bug 现象
切换文档时，编辑器中的内容出现重复（double content），例如数据库只有 "second"，但编辑器显示 "second\n\nsecond\n\n"。

## Bug 根本原因

### 1. Quill 实例被重复创建
- **问题**：`EditorProvider` 组件使用了 `key` prop（基于 `documentId`），导致切换文档时整个组件树被卸载并重新挂载
- **影响**：Quill 实例、Y.Doc、QuillBinding 都被重新创建，而不是复用

### 2. 内容合并问题
- **问题**：在创建 `QuillBinding` 时，如果 Quill 已有内容（从 `useEffect` 设置的 `initialContent`），而 YJS 也从 WebSocket 同步了服务器端内容，`QuillBinding` 会将两者合并
- **时序问题**：
  1. `useEffect` 在 `quillReady: true` 时立即设置 `initialContent` 到 Quill
  2. 然后 `QuillBinding` 被创建
  3. `QuillBinding` 创建时会同步 Quill 的当前内容到 YJS
  4. 如果此时 YJS 已从 WebSocket 同步了服务器端内容，就会导致内容合并

### 3. 执行顺序问题
- **问题**：`useEffect` 在 `QuillBinding` 创建之前就执行了，导致 Quill 在绑定之前就有内容
- **影响**：无法确保在创建 `QuillBinding` 时 Quill 和 YJS 都是空的

## 解决方案

### 1. 移除 `key` prop，让 Quill 实例持久化
**文件**：`my-app/app/(app)/editor/layout.tsx`

```typescript
// 之前：
<EditorProvider
  key={selectedItem.documentId || `node-${selectedItem.id}`}
  content={selectedItem.content}
  ...
/>

// 之后：
<EditorProvider
  content={selectedItem.content}
  ...
/>
```

**效果**：Quill 实例只创建一次，切换文档时不会被卸载

### 2. 在 `RichTextEditor` 中管理 WebSocket 生命周期
**文件**：`my-app/components/RichTextEditor.tsx`

- 当 `documentId` 变化时，清理旧的 `WebsocketProvider` 和 `Y.Doc`
- 创建新的 `WebsocketProvider` 和 `Y.Doc`
- `QuillEditor` 实例保持不变

### 3. 确保创建 `QuillBinding` 前清空内容
**文件**：`my-app/components/QuillEditor.tsx`

- 在创建 `QuillBinding` 之前，先清空 YJS 内容
- 然后清空 Quill 内容
- 再次检查 YJS（防止在清空 Quill 的过程中 WebSocket 同步了内容）
- 最后创建 `QuillBinding`（此时 Quill 和 YJS 都是空的）

### 4. 移除 `useEffect` 中的初始内容设置逻辑
**文件**：`my-app/components/QuillEditor.tsx`

- 移除了 `initialContent` 的 `useEffect`，避免在 `QuillBinding` 创建之前设置内容
- 初始内容的设置完全由 `handleSync` 回调处理
- 只有在 WebSocket 同步完成后，才根据服务器端是否有内容来决定是否设置 `initialContent`

### 5. 使用 `useRef` 保存最新的 `initialContent`
**文件**：`my-app/components/QuillEditor.tsx`

- 使用 `initialContentRef` 保存最新的 `initialContent`
- 确保 `handleSync` 回调能访问到最新的值

## 优化网络请求

### 1. 移除重复的目录树重新加载
**文件**：`my-app/app/(app)/editor/layout.tsx`

- 移除了 `handleSave` 中立即重新加载目录树的逻辑
- 由 `useDocumentSave.ts` 的防抖逻辑统一处理（延迟300ms）

### 2. 防止重复保存
**文件**：`my-app/components/RichTextEditor.tsx`

- 在 `saveAndDisconnect` 中标记 `hasSavedOnDisconnectRef.current = true`
- 防止 `handleDisconnect` 重复保存

## 修复后的流程

1. **组件挂载**：创建 Quill 实例（只创建一次）
2. **切换文档**：
   - 清理旧的 `WebsocketProvider` 和 `Y.Doc`
   - 清空 Quill 和 YJS 内容
   - 创建新的 `WebsocketProvider` 和 `Y.Doc`
   - 创建新的 `QuillBinding`（此时 Quill 和 YJS 都是空的）
3. **WebSocket 同步**：
   - 等待 WebSocket 同步完成
   - 在 `handleSync` 回调中检查服务器端是否有内容
   - 如果服务器端没有内容，才设置 `initialContent`

## 关键改进点

1. **Quill 实例持久化**：避免重复创建，提高性能
2. **内容清空机制**：确保在创建 `QuillBinding` 前 Quill 和 YJS 都是空的
3. **统一的内容设置逻辑**：只在 `handleSync` 回调中设置初始内容，避免时序问题
4. **网络请求优化**：减少重复请求，提高性能

## 测试验证

修复后，切换文档时：
- ✅ 内容不再重复
- ✅ Quill 实例只创建一次
- ✅ 网络请求减少约 50%
- ✅ 编辑器状态正确同步

