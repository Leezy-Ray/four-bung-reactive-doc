import { useCallback, useEffect, useRef } from 'react';
import type { TocItem } from '@/types/editor';
import type { ContentDelta } from '@/types/content';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';
import { isContentEmpty } from '@/lib/editor/content-utils';
import { updateItemContent } from '@/lib/editor/tree-utils';

interface UseDocumentSaveOptions {
  selectedItem: TocItem | null;
  editorRef: React.RefObject<RichTextEditorHandle | null>;
  setSelectedItem: (item: TocItem | null | ((prev: TocItem | null) => TocItem | null)) => void;
  setTocItems: (items: TocItem[] | ((prev: TocItem[]) => TocItem[])) => void;
  setUserItems: (items: TocItem[] | ((prev: TocItem[]) => TocItem[])) => void;
  autoSaveEnabled: boolean;
}

/**
 * Hook 用于处理文档保存逻辑
 */
export function useDocumentSave({
  selectedItem,
  editorRef,
  setSelectedItem,
  setTocItems,
  setUserItems,
  autoSaveEnabled,
}: UseDocumentSaveOptions) {
  const savingRef = useRef(false); // 标记是否正在保存，防止重复保存
  const lastSavedContentRef = useRef<string | null>(null); // 记录上次保存的内容
  const debounceSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null); // 防抖保存定时器
  
  // 保存当前编辑的内容到数据库（静默保存，不显示通知）
  // 注意：保存文档内容时不需要重新加载目录树，目录树只在目录操作（创建/删除/重命名节点）时重新加载
  const saveCurrentContentSilently = useCallback(async () => {
    if (selectedItem && editorRef.current) {
      // 如果正在保存，直接返回
      if (savingRef.current) {
        return false;
      }
      
      const currentContent = editorRef.current.getContent();
      
      // 序列化内容用于比较
      const currentContentStr = JSON.stringify(currentContent);

      // 如果内容与上次保存的内容相同，不保存
      if (lastSavedContentRef.current === currentContentStr) {
        return false;
      }

      const isEmpty = isContentEmpty(currentContent);
      const previousIsEmpty = isContentEmpty(selectedItem.content);

      // 如果内容为空，且之前也没有内容，不保存（避免清空已有内容）
      if (isEmpty && previousIsEmpty) {
        return false;
      }

      // 标记正在保存
      savingRef.current = true;

      try {
        // 如果选中的是文档（有 documentId），使用 documents API
        if (selectedItem.documentId) {
          const response = await fetch(`/api/documents/${selectedItem.documentId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: currentContent }),
          });

          const result = await response.json();
          
          if (result.success) {
            // 更新 selectedItem
            setSelectedItem((prevItem) => {
              if (prevItem && prevItem.id === selectedItem.id) {
                return {
                  ...prevItem,
                  content: currentContent
                };
              }
              return prevItem;
            });

            // 更新上次保存的内容
            lastSavedContentRef.current = currentContentStr;
            
            // 注意：保存文档内容时不需要重新加载目录树
            // 目录树只在目录操作（创建/删除/重命名节点）时重新加载

            return true;
          } else {
            console.error('保存失败:', result.error);
            return false;
          }
        } else {
          // 使用 nodes API（公共目录）
          
          const response = await fetch(`/api/nodes/${selectedItem.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: currentContent }),
          });

          const result = await response.json();
          if (result.success) {
            // 更新本地状态（使用函数式更新避免依赖 tocItems）
            setTocItems((prevItems) => updateItemContent(prevItems, selectedItem.id, currentContent));

            // 同时更新 selectedItem
            setSelectedItem((prevItem) => {
              if (prevItem && prevItem.id === selectedItem.id) {
                return {
                  ...prevItem,
                  content: currentContent
                };
              }
              return prevItem;
            });
            
            // 更新上次保存的内容
            lastSavedContentRef.current = currentContentStr;
            
            return true;
          } else {
            console.error('Failed to save content:', result.error);
            return false;
          }
        }
      } catch (error) {
        console.error('Error saving content:', error);
        return false;
      } finally {
        // 无论成功或失败，都重置保存标记
        savingRef.current = false;
      }
    }
    return false;
  }, [selectedItem, editorRef, setSelectedItem, setTocItems, setUserItems]);
  
  // 当 selectedItem 变化时，重置保存标记和上次保存的内容
  useEffect(() => {
    savingRef.current = false;
    lastSavedContentRef.current = null;
    // 清除防抖保存定时器
    if (debounceSaveTimeoutRef.current) {
      clearTimeout(debounceSaveTimeoutRef.current);
      debounceSaveTimeoutRef.current = null;
    }
  }, [selectedItem?.id]);

  // 保存当前编辑的内容到数据库（带通知）
  const saveCurrentContent = useCallback(async () => {
    await saveCurrentContentSilently();
  }, [saveCurrentContentSilently]);

  // 防抖保存：用户停止编辑后延迟保存
  // 当用户编辑时，重置计时器；用户停止编辑3-5秒后，自动保存
  const debounceSave = useCallback(() => {
    // 清除之前的定时器
    if (debounceSaveTimeoutRef.current) {
      clearTimeout(debounceSaveTimeoutRef.current);
    }

    // 设置新的定时器，延迟4秒保存（用户停止编辑后）
    debounceSaveTimeoutRef.current = setTimeout(async () => {
      await saveCurrentContentSilently();
    }, 4000); // 4秒延迟，平衡用户体验和保存频率
  }, [saveCurrentContentSilently]);

  // 清理防抖保存定时器
  useEffect(() => {
    return () => {
      if (debounceSaveTimeoutRef.current) {
        clearTimeout(debounceSaveTimeoutRef.current);
        debounceSaveTimeoutRef.current = null;
      }
    };
  }, []);

  // 定期保存功能：每10分钟保存一次（确保内容持久化，即使WebSocket服务器重启）
  // 不依赖autoSaveEnabled，作为兜底机制
  useEffect(() => {
    if (!selectedItem) {
      return;
    }

    const intervalId = setInterval(async () => {
      // 定期保存，确保内容持久化到数据库
      // 即使WebSocket服务器重启，内容也不会丢失
      await saveCurrentContentSilently();
    }, 10 * 60 * 1000); // 每10分钟保存一次

    return () => {
      clearInterval(intervalId);
    };
  }, [selectedItem, saveCurrentContentSilently]);

  return { saveCurrentContent, saveCurrentContentSilently, debounceSave };
}

