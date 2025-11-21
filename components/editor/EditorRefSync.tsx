'use client';

import { useEffect } from 'react';
import { useEditor } from '@/app/(app)/editor/context';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';

interface EditorRefSyncProps {
  onRefReady: (ref: RichTextEditorHandle | null) => void;
}

/**
 * 用于同步 editorRef 的组件
 */
export function EditorRefSync({ onRefReady }: EditorRefSyncProps) {
  const { editorRef } = useEditor();

  useEffect(() => {
    if (editorRef) {
      onRefReady(editorRef.current);

      // 监听 editorRef 的变化
      const checkRef = () => {
        if (editorRef.current) {
          onRefReady(editorRef.current);
        }
      };

      // 定期检查（因为 ref 可能在稍后才设置）
      const interval = setInterval(checkRef, 100);
      return () => clearInterval(interval);
    }
  }, [editorRef, onRefReady]);

  return null;
}

