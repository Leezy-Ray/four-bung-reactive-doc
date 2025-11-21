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
  const loadItemContent = useCallback(async (item: TocItem) => {
    // 如果文档没有内容（content 为 undefined），尝试加载内容
    if (item.content === undefined) {
      try {
        let response: Response;
        let result: any;

        // 根据 isPublic 判断使用哪个 API
        if (item.isPublic === false) {
          // 私有文档：使用 /api/documents/{documentId}
          const docId = item.documentId || item.id;
          response = await fetch(`/api/documents/${docId}`);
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
              console.error(`[loadItemContent] Failed to find item ${item.id} in updated user tree`);
              setSelectedItem(updatedItem);
            }
            return;
          } else {
            console.error(`[loadItemContent] Failed to load content for private document ${item.documentId}:`, result.error);
          }
        } else {
          // 公共文档：使用 /api/nodes/{nodeId}
          response = await fetch(`/api/nodes/${item.id}`);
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
              console.error(`[loadItemContent] Failed to find item ${item.id} in updated tree`);
              setSelectedItem(updatedItem);
            }
            return;
          } else {
            console.error(`[loadItemContent] Failed to load content for node ${item.id}:`, result.error);
          }
        }
      } catch (error) {
        console.error(`[loadItemContent] Error loading file content for node ${item.id}:`, error);
      }
    }

    // 如果文档已经有内容，直接选中该文档
    setSelectedItem(item);
  }, [tocItems, userItems, setTocItems, setUserItems, setSelectedItem]);

  return { loadItemContent };
}

