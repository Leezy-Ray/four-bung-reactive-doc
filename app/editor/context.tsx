'use client';

import { createContext, useContext, ReactNode, useRef, MutableRefObject } from 'react';
import type { ContentDelta } from '@/types/content';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';

interface EditorContextType {
  content?: ContentDelta | null;
  onSave?: (content: ContentDelta) => void;
  editorRef?: MutableRefObject<RichTextEditorHandle | null>;
}

const EditorContext = createContext<EditorContextType | undefined>(undefined);

export function EditorProvider({
  children,
  content,
  onSave,
}: {
  children: ReactNode;
  content?: ContentDelta | null;
  onSave?: (content: ContentDelta) => void;
}) {
  const editorRef = useRef<RichTextEditorHandle | null>(null);
  
  return (
    <EditorContext.Provider value={{ content, onSave, editorRef }}>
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