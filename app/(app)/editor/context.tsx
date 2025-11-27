'use client';

import React, { createContext, useContext, ReactNode, useRef, MutableRefObject } from 'react';
import type { ContentDelta } from '@/types/content';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';

interface EditorContextType {
  content?: ContentDelta | null;
  onSave?: (content: ContentDelta) => void | Promise<void>;
  editorRef?: MutableRefObject<RichTextEditorHandle | null>;
  documentPath?: string; // 文档路径，例如 "介绍/配置环境" 或 "高级配置"
  documentId?: number; // 文档ID，用于 YJS 协同编辑的房间名
  readonly?: boolean; // 是否只读模式
}

const EditorContext = createContext<EditorContextType | undefined>(undefined);

export function EditorProvider({
  children,
  content,
  onSave,
  documentPath,
  documentId,
  readonly = false,
}: {
  children: ReactNode;
  content?: ContentDelta | null;
  onSave?: (content: ContentDelta) => void;
  documentPath?: string;
  documentId?: number;
  readonly?: boolean;
}) {
  const editorRef = useRef<RichTextEditorHandle | null>(null);
  
  return (
    <EditorContext.Provider value={{ content, onSave, editorRef, documentPath, documentId, readonly }}>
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