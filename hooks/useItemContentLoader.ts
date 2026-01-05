import { useCallback } from 'react';
import type { TocItem } from '@/types/editor';
import type { ContentDelta } from '@/types/content';

interface UseItemContentLoaderOptions {
  setTocItems: (items: TocItem[] | ((prev: TocItem[]) => TocItem[])) => void;
  setUserItems: (items: TocItem[] | ((prev: TocItem[]) => TocItem[])) => void;
  setSelectedItem: (item: TocItem | null) => void;
  tocItems: TocItem[];
  userItems: TocItem[];
}

/**
 * Hook 用于加载目录项的内容
 */
export function useItemContentLoader({
  setTocItems,
  setUserItems,
  setSelectedItem,
  tocItems,
  userItems,
}: UseItemContentLoaderOptions) {
  const loadItemContent = useCallback(async (item: TocItem): Promise<{ success: boolean; error?: string; status?: number }> => {
    try {

      
      let response: Response;
      let result: any;

      // 根据 isPublic 判断使用哪个 API
      const isPrivate = item.isPublic !== true; // 只要不是明确标记为 true，就认为是私有文档
        
        if (isPrivate) {
          // 私有文档：使用 /api/documents/{documentId}
          const docId = item.documentId || item.id;
          if (!docId) {
            console.error('错误: 私有文档缺少 documentId:', item);
            return { success: false, error: '文档ID缺失' };
          }
          
          response = await fetch(`/api/documents/${docId}`);
          
          // 检查 HTTP 状态码
          if (!response.ok) {
            if (response.status === 403) {
              console.warn(`无权限访问文档 ${docId}`);
              // 设置一个标记无权限的 item
              const noPermissionItem: TocItem = {
                ...item,
                content: null,
              };
              setSelectedItem(noPermissionItem);
              return { success: false, error: '您没有权限访问此文档', status: 403 };
            } else if (response.status === 401) {
              return { success: false, error: '请先登录', status: 401 };
            }
          }
          
          result = await response.json();
          
          if (result.success && result.data) {
            const content: ContentDelta | null = result.data.content || null;
            const documentId: number = result.data.id;
            


            // 更新节点内容
            const updatedItem: TocItem = {
              ...item,
              content,
              documentId,
            };

            // 更新本地树结构（私有目录）
            const updateUserFolders = (items: TocItem[]): TocItem[] => {
              return items.map(i => {
                if (i.id === item.id) {
                  return updatedItem;
                }
                if (i.children) {
                  return {
                    ...i,
                    children: updateUserFolders(i.children),
                  };
                }
                return i;
              });
            };

            const updatedUserTree = updateUserFolders(userItems);
            setUserItems(updatedUserTree);

            // 从更新后的树中找到对应的项
            const findItemInTree = (items: TocItem[], id: number): TocItem | null => {
              for (const i of items) {
                if (i.id === id) return i;
                if (i.children) {
                  const found = findItemInTree(i.children, id);
                  if (found) return found;
                }
              }
              return null;
            };

            const foundItem = findItemInTree(updatedUserTree, item.id);
            if (foundItem) {
              setSelectedItem(foundItem);
            } else {
              console.error('错误: 在树中找不到项', item.id);
              setSelectedItem(updatedItem);
            }
            return { success: true };
          } else {
            // 改进错误信息
            const errorMsg = result.error || 'Unknown error';
            console.error(`[loadItemContent] Failed to load content for private document ${docId}:`, errorMsg);
            // 如果文档不存在，可能是数据不一致，但不阻止用户继续操作
            if (errorMsg.includes('not found') || errorMsg.includes('Document not found')) {
              console.warn(`[loadItemContent] Document ${docId} not found, this may indicate data inconsistency`);
            }
            return { success: false, error: errorMsg };
          }
        } else {
          // 公共文档：使用 /api/nodes/{nodeId}
          response = await fetch(`/api/nodes/${item.id}`);
          
          // 检查 HTTP 状态码
          if (!response.ok) {
            if (response.status === 403) {
              console.warn(`无权限访问节点 ${item.id}`);
              // 设置一个标记无权限的 item
              const noPermissionItem: TocItem = {
                ...item,
                content: null,
              };
              setSelectedItem(noPermissionItem);
              return { success: false, error: '您没有权限访问此文档', status: 403 };
            } else if (response.status === 401) {
              return { success: false, error: '请先登录', status: 401 };
            }
          }
          
          result = await response.json();
          
          if (result.success && result.data) {
            // getNodeById 已经返回了包含 document 的数据，直接使用
            const content: ContentDelta | null = result.data.document?.content || null;
            const documentId: number | undefined = result.data.documentId || result.data.document?.id;
            


            // 更新节点内容
            const updatedItem: TocItem = {
              ...item,
              content,
              documentId,
            };

            // 更新本地树结构
            const updateItems = (items: TocItem[]): TocItem[] => {
              return items.map(i => {
                if (i.id === item.id) {
                  return updatedItem;
                }
                if (i.children) {
                  return {
                    ...i,
                    children: updateItems(i.children),
                  };
                }
                return i;
              });
            };

            // 先更新 tocItems，然后从更新后的 tocItems 中找到对应的项
            const updatedTree = updateItems(tocItems);
            setTocItems(updatedTree);

            // 从更新后的树中找到对应的项，确保引用一致
            const findItemInTree = (items: TocItem[], id: number): TocItem | null => {
              for (const i of items) {
                if (i.id === id) return i;
                if (i.children) {
                  const found = findItemInTree(i.children, id);
                  if (found) return found;
                }
              }
              return null;
            };

            const foundItem = findItemInTree(updatedTree, item.id);
            if (foundItem) {
              setSelectedItem(foundItem);
            } else {
              console.error('错误: 在树中找不到项', item.id);
              setSelectedItem(updatedItem);
            }
            return { success: true };
          } else {
            console.error('错误: 加载内容失败:', result.error);
            return { success: false, error: result.error || '加载内容失败' };
          }
        }
      } catch (error) {
        console.error('异常: 加载文件内容失败:', error);
        // 如果加载失败，至少选中该文档（使用缓存的内容）
        setSelectedItem(item);
        return { success: false, error: '加载文件内容失败' };
      }
      
      return { success: false, error: '未知错误' };
  }, [tocItems, userItems, setTocItems, setUserItems, setSelectedItem]);

  return { loadItemContent };
}

