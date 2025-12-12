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
  const reloadNodesTimeoutRef = useRef<NodeJS.Timeout | null>(null); // 防抖定时器
  
  // 保存当前编辑的内容到数据库（静默保存，不显示通知）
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
            
            // 防抖重新加载 nodes（公共目录）和 nodes_user（我的文档）以同步更新
            // 清除之前的定时器
            if (reloadNodesTimeoutRef.current) {
              clearTimeout(reloadNodesTimeoutRef.current);
            }
            
            // 设置新的定时器，延迟 300ms 执行，避免频繁请求
            reloadNodesTimeoutRef.current = setTimeout(async () => {
              try {
                const nodesResponse = await fetch('/api/nodes?tree=true&includeContent=false');
                const nodesResult = await nodesResponse.json();
                if (nodesResult.success) {
                  // 使用 convertPublicToTocItems 确保 isPublic 属性正确设置
                  const { convertPublicToTocItems } = await import('@/hooks/useEditorData');
                  setTocItems(convertPublicToTocItems(nodesResult.data));
                } else {
                  console.warn('公共目录加载失败:', nodesResult.error);
                }

                const nodesUserResponse = await fetch('/api/nodes-user?tree=true');
                const nodesUserResult = await nodesUserResponse.json();
                if (nodesUserResult.success) {
                  setUserItems(nodesUserResult.data || []);
                } else {
                  console.warn('私有目录加载失败:', nodesUserResult.error);
                }
              } catch (error) {
                console.error('重新加载目录树时出错:', error);
              }
            }, 300);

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
    // 清除防抖定时器
    if (reloadNodesTimeoutRef.current) {
      clearTimeout(reloadNodesTimeoutRef.current);
      reloadNodesTimeoutRef.current = null;
    }
  }, [selectedItem?.id]);

  // 保存当前编辑的内容到数据库（带通知）
  const saveCurrentContent = useCallback(async () => {
    await saveCurrentContentSilently();
  }, [saveCurrentContentSilently]);

  // 自动保存功能：每2秒保存一次（缩短间隔以确保内容及时保存）
  useEffect(() => {
    if (!autoSaveEnabled || !selectedItem) {
      return;
    }

    const intervalId = setInterval(async () => {
      await saveCurrentContentSilently();
    }, 2000); // 每2秒保存一次（从5秒缩短到2秒）

    return () => {
      clearInterval(intervalId);
    };
  }, [autoSaveEnabled, selectedItem, saveCurrentContentSilently]);

  return { saveCurrentContent, saveCurrentContentSilently };
}

