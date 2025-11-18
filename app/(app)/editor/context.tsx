'use client';

import React, { createContext, useContext, ReactNode, useRef, MutableRefObject } from 'react';
import type { ContentDelta } from '@/types/content';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';

interface EditorContextType {
  content?: ContentDelta | null;
  onSave?: (content: ContentDelta) => void;
  editorRef?: MutableRefObject<RichTextEditorHandle | null>;
  documentPath?: string; // 文档路径，例如 "介绍/配置环境" 或 "高级配置"
}

const EditorContext = createContext<EditorContextType | undefined>(undefined);

export function EditorProvider({
  children,
  content,
  onSave,
  documentPath,
}: {
  children: ReactNode;
  content?: ContentDelta | null;
  onSave?: (content: ContentDelta) => void;
  documentPath?: string;
}) {
  const editorRef = useRef<RichTextEditorHandle | null>(null);
  
  return (
    <EditorContext.Provider value={{ content, onSave, editorRef, documentPath }}>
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