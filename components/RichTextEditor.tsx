'use client';

import dynamic from 'next/dynamic';
import { forwardRef, useState } from 'react';

// 使用 dynamic 导入，完全禁用 SSR
const RichTextEditorCore = dynamic(
  () => import('./RichTextEditorCore'),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-gray-500">加载编辑器...</div>
      </div>
    ),
  }
);

// 重新导出类型
export type { RichTextEditorHandle } from './RichTextEditorCore';
import type { RichTextEditorHandle } from './RichTextEditorCore';

interface RichTextEditorProps {
  defaultEditMode?: boolean; // 默认编辑模式，true 为编辑模式，false 为查看模式
  onModeChange?: (isEditMode: boolean) => void; // 模式变化回调
}

// 包装组件，使用 dynamic 导入的 Core
const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  ({ defaultEditMode = true, onModeChange }, ref) => {
    const [isEditMode, setIsEditMode] = useState(defaultEditMode);

    const handleModeChange = (newIsEditMode: boolean) => {
      setIsEditMode(newIsEditMode);
      onModeChange?.(newIsEditMode);
    };

    return <RichTextEditorCore ref={ref} />;
  }
);

RichTextEditor.displayName = 'RichTextEditor';
export default RichTextEditor;
