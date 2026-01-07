'use client';

import React, { createContext, useContext, ReactNode, useRef, MutableRefObject } from 'react';
import type { ContentDelta } from '@/types/content';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';

interface EditorContextType {
  content?: ContentDelta | null;
  onSave?: (content: ContentDelta) => void | Promise<void>;
  onTextChange?: () => void; // 文本变化回调，用于触发防抖保存
  editorRef?: MutableRefObject<RichTextEditorHandle | null>;
  documentPath?: string; // 文档路径，例如 "介绍/配置环境" 或 "高级配置"
  documentId?: number; // 文档ID，用于 YJS 协同编辑的房间名
  itemId?: number; // 节点ID（当没有 documentId 时使用，用于保存到 /api/nodes/${itemId}）
  readonly?: boolean; // 是否只读模式
}

const EditorContext = createContext<EditorContextType | undefined>(undefined);

export function EditorProvider({
  children,
  content,
  onSave,
  onTextChange,
  documentPath,
  documentId,
  itemId,
  readonly = false,
}: {
  children: ReactNode;
  content?: ContentDelta | null;
  onSave?: (content: ContentDelta) => void;
  onTextChange?: () => void;
  documentPath?: string;
  documentId?: number;
  itemId?: number;
  readonly?: boolean;
}) {
  const editorRef = useRef<RichTextEditorHandle | null>(null);
  
  return (
    <EditorContext.Provider value={{ content, onSave, onTextChange, editorRef, documentPath, documentId, itemId, readonly }}>
      {children}
    </EditorContext.Provider>
  );
}

export function useEditor() {
  const context = useContext(EditorContext);
  if (context === undefined) {
    throw new Error('useEditor must be used within an EditorProvider');
  }
  return context;
}