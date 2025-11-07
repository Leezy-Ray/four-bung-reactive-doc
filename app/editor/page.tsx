'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import RichTextEditor from '../../components/RichTextEditor';
import { useEditor } from './context';
import type { ContentDelta } from '@/types/content';
import { emptyDelta } from '@/types/content';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';

export default function EditorPage() {
  // 从 context 获取 content、onSave 和 editorRef
  const { content, onSave, editorRef: contextEditorRef } = useEditor();
  const localEditorRef = useRef<RichTextEditorHandle | null>(null);

  // 将 localEditorRef 同步到 context 的 editorRef
  useEffect(() => {
    if (contextEditorRef) {
      contextEditorRef.current = localEditorRef.current;
    }
  }, [contextEditorRef]);

  // 当内容改变时，更新编辑器内容
  useEffect(() => {
    if (localEditorRef.current && typeof localEditorRef.current.setContent === 'function') {
      // 如果 content 为 null 或 undefined，使用空 Delta
      const contentToSet = content || emptyDelta;
      localEditorRef.current.setContent(contentToSet);
    }
  }, [content]);

  // 获取内容的函数
  const handleSave = () => {
    if (localEditorRef.current && typeof localEditorRef.current.getContent === 'function' && onSave) {
      const currentContent: ContentDelta = localEditorRef.current.getContent();
      onSave(currentContent);
    }
  };

  return (
    <div style={{ height: '100%', minHeight: '400px' }} className="h-full flex flex-col">
      <div className="flex-1 border rounded-lg overflow-hidden">
        <RichTextEditor 
          ref={(element) => {
            if (element) {
              localEditorRef.current = element;
              // 同步到 context
              if (contextEditorRef) {
                contextEditorRef.current = element;
              }
            }
          }}
        />
      </div>
      <div className="mt-4 flex justify-end">
        <button 
          onClick={handleSave}
          className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md text-sm"
        >
          保存文档
        </button>
      </div>
    </div>
  );
}