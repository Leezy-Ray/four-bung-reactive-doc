# 文件预览功能说明

## 📋 概述

项目使用纯前端方案实现 PDF 和 Word 文档的在线预览功能，无需额外的后端服务。

## ✨ 支持的文件格式

- **PDF**: `.pdf` 文件
- **Word**: `.doc`, `.docx` 文件

## 🛠️ 技术栈

- **PDF 预览**: `react-pdf` (基于 PDF.js)
- **DOCX 预览**: `docx-preview`

## 📦 依赖包

```bash
bun add react-pdf docx-preview
```

## 🎯 功能特性

1. **纯前端实现**: 无需部署额外的预览服务
2. **模态框预览**: 在页面内打开预览，无需跳转
3. **PDF 分页浏览**: 支持上一页/下一页导航
4. **响应式设计**: 适配不同屏幕尺寸
5. **按需加载**: 预览组件动态导入，减少初始包大小

## 📁 组件结构

```
components/
├── FileLink.tsx          # 文件链接组件（显示文件信息和预览/下载按钮）
├── FilePreviewModal.tsx  # 预览模态框组件
├── PDFViewer.tsx        # PDF 预览组件
└── DOCXViewer.tsx       # DOCX 预览组件
```

## 🔧 使用方法

### 在 FileLink 组件中使用

```tsx
import FileLink from '@/components/FileLink';

<FileLink
  id={fileId}
  url={fileUrl}
  fileName="example.pdf"
  fileSize={1024000}
  fileType="application/pdf"
/>
```

### 预览流程

1. 用户点击文件旁边的"预览"按钮
2. 系统判断文件类型（PDF 或 DOCX）
3. 打开预览模态框
4. 从 API 获取文件内容并渲染

## 🎨 预览界面

- **PDF**: 显示 PDF 页面，支持翻页
- **DOCX**: 将 DOCX 转换为 HTML 显示
- **模态框**: 全屏模态框，支持 ESC 键关闭

## ⚙️ API 端点

预览功能使用以下 API 端点：

```
GET /api/files/{id}?preview=true
```

返回文件内容，设置 `Content-Disposition: inline` 以允许浏览器预览。

## 🐛 故障排查

### PDF 无法显示

1. 检查 PDF.js worker 是否正确加载
2. 检查文件 URL 是否可访问
3. 查看浏览器控制台错误信息

### DOCX 预览失败

1. 确认文件格式为 DOCX（不是 DOC）
2. 检查文件内容是否完整
3. 查看浏览器控制台错误信息

### 样式问题

确保项目已配置 Tailwind CSS，预览组件使用了 Tailwind 类名。

## 📝 注意事项

1. **文件大小**: 大文件（>10MB）可能加载较慢
2. **浏览器兼容性**: 需要现代浏览器支持
3. **DOC 格式**: 仅支持 DOCX，不支持旧版 DOC 格式
4. **性能优化**: 预览组件使用动态导入，按需加载

## 🔄 未来扩展

可以扩展支持更多格式：
- Excel (`.xlsx`) - 可以使用 `exceljs` 或 `xlsx`
- PowerPoint (`.pptx`) - 可以使用 `pptxgenjs`
- 图片文件 - 可以直接使用 `<img>` 标签

## 📚 相关资源

- [react-pdf 文档](https://react-pdf.org/)
- [docx-preview 文档](https://www.npmjs.com/package/docx-preview)
- [PDF.js 文档](https://mozilla.github.io/pdf.js/)

