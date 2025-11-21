import { useState, useCallback } from 'react';
import type { TocItem } from '@/types/editor';
import type { ContentDelta } from '@/types/content';
import { emptyDelta } from '@/types/content';
import { findNode, findParent, isItemInParent, removeItemFromTree, preserveContent, updateTreeStructure } from '@/lib/editor/tree-utils';
import { convertPublicToTocItems } from '@/hooks/useEditorData';

interface UseDocumentOperationsOptions {
  tocItems: TocItem[];
  userItems: TocItem[];
  selectedItem: TocItem | null;
  setTocItems: (items: TocItem[] | ((prev: TocItem[]) => TocItem[])) => void;
  setUserItems: (items: TocItem[] | ((prev: TocItem[]) => TocItem[])) => void;
  setSelectedItem: (item: TocItem | null) => void;
  saveCurrentContent: () => Promise<void>;
}

/**
 * Hook 用于处理文档操作（创建、更新、删除）
 */
export function useDocumentOperations({
  tocItems,
  userItems,
  selectedItem,
  setTocItems,
  setUserItems,
  setSelectedItem,
  saveCurrentContent,
}: UseDocumentOperationsOptions) {
  const [isCreating, setIsCreating] = useState(false);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>('');

  // 创建新文档（统一函数，接受 parentId 和 isPublic 两个参数）
  const createNewDoc = useCallback(async (parentId: number | null, isPublic: boolean = true) => {
    if (isCreating) {
      console.log('Already creating a document, please wait...');
      return;
    }

    setIsCreating(true);
    try {
      if (isPublic) {
        // 公共文档：使用 /api/nodes（会自动创建 documentsPublic 和 nodes）
        // 如果 parentId 为 null，找到根节点
        let actualParentId: number | null = parentId;
        if (parentId === null) {
          if (tocItems.length > 0) {
            actualParentId = tocItems[0].id;
          } else {
            console.error('Cannot create file: no root node found');
            return;
          }
        }

        const response = await fetch('/api/nodes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: '新文档',
            parentId: actualParentId,
            content: emptyDelta,
          }),
        });

        const result = await response.json();
        if (result.success) {
          // 重新加载公共节点树
          const treeResponse = await fetch('/api/nodes?tree=true&includeContent=false');
          const treeResult = await treeResponse.json();
          if (treeResult.success) {
            // 先转换为 TocItem 格式（设置 isPublic: true）
            const convertedData = convertPublicToTocItems(treeResult.data);
            const updatedTree = preserveContent(tocItems, convertedData);
            setTocItems(updatedTree);

            // 自动选中新创建的文档
            const newFile = findNode(updatedTree, result.data.id);
            if (newFile) {
              setSelectedItem(newFile);
            }
          }
        } else {
          console.error('Failed to create file:', result.error);
          alert(result.error || '创建文档失败');
        }
      } else {
        // 私有文档：使用事务在一个 API 调用中同时创建 documents_private 和 nodes_user
        // 这样确保数据一致性，如果任何一步失败，整个事务回滚

        // 确定父节点ID
        let actualParentId: number | null = parentId;
        if (parentId === null) {
          // 对于私有文档，需要找到根节点的 id（nodes_user.id）
          // userItems[0] 是根节点
          if (userItems.length > 0 && userItems[0].id) {
            actualParentId = userItems[0].id;
          } else {
            console.error('Cannot create file: no root node found');
            return;
          }
        }

        // 在一个事务中创建文档和节点（API 内部处理）
        const nodeResponse = await fetch('/api/nodes-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: '新文档',
            parentId: actualParentId,
            // 不传 documentId，让 API 自动创建文档（在事务中）
            content: emptyDelta, // 传入初始内容
            title: '新文档', // 文档标题
          }),
        });

        const nodeResult = await nodeResponse.json();
        if (nodeResult.success) {
          // 重新加载私有节点树
          const nodesUserResponse = await fetch('/api/nodes-user?tree=true&includeContent=false');
          const nodesUserResult = await nodesUserResponse.json();
          if (nodesUserResult.success) {
            const convertToTocItems = (items: any[]): TocItem[] => {
              return items.map(item => ({
                id: item.documentId || item.id,
                title: item.title,
                level: item.level,
                documentId: item.documentId,
                nodeId: item.id,
                isPublic: false,
                children: item.children ? convertToTocItems(item.children) : undefined,
              }));
            };
            setUserItems(convertToTocItems(nodesUserResult.data || []));
          }
        } else {
          console.error('Failed to create node:', nodeResult.error);
          alert(nodeResult.error || '创建文档失败');
        }
      }
    } catch (error) {
      console.error('Error creating document:', error);
      alert('创建文档失败');
    } finally {
      setIsCreating(false);
    }
  }, [isCreating, tocItems, userItems, setTocItems, setUserItems, setSelectedItem]);

  // 更新项目标题
  const updateItemTitle = useCallback(async (itemId: number, newTitle: string) => {
    try {
      const response = await fetch(`/api/nodes/${itemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTitle }),
      });

      const result = await response.json();
      if (result.success) {
        // 重新加载节点树以获取最新数据（轻量级，不包含内容）
        const treeResponse = await fetch('/api/nodes?tree=true&includeContent=false');
        const treeResult = await treeResponse.json();
        if (treeResult.success) {
          const updatedTree = updateTreeStructure(treeResult.data, itemId, selectedItem);
          setTocItems(updatedTree);

          // 同步更新 selectedItem（保留内容）
          const updatedNode = findNode(updatedTree, itemId);
          if (updatedNode && selectedItem && selectedItem.id === itemId) {
            setSelectedItem(updatedNode);
          }
        }
      } else {
        console.error('Failed to update title:', result.error);
        alert(result.error || '更新标题失败');
      }
    } catch (error) {
      console.error('Error updating title:', error);
    }
  }, [selectedItem, setTocItems, setSelectedItem]);

  // 开始编辑标题
  const startEditingTitle = useCallback((item: TocItem) => {
    setEditingItemId(item.id);
    setEditingTitle(item.title);
  }, []);

  // 完成编辑标题
  const finishEditingTitle = useCallback(() => {
    if (editingItemId !== null && editingTitle.trim()) {
      updateItemTitle(editingItemId, editingTitle.trim());
    }
    setEditingItemId(null);
    setEditingTitle('');
  }, [editingItemId, editingTitle, updateItemTitle]);

  // 取消编辑标题
  const cancelEditingTitle = useCallback(() => {
    setEditingItemId(null);
    setEditingTitle('');
  }, []);

  // 删除项目
  const deleteItem = useCallback(async (itemToDelete: TocItem, parentItem?: TocItem) => {
    await saveCurrentContent();

    try {
      // 根据 isPublic 判断使用哪个 API
      const isPublic = itemToDelete.isPublic === true; // 明确判断，只有 true 才是公共文档
      
      let response: Response;
      if (isPublic) {
        // 公共文档：使用 /api/nodes?id=${nodeId}
        response = await fetch(`/api/nodes?id=${itemToDelete.id}`, {
          method: 'DELETE',
        });
      } else {
        // 私有文档：使用 /api/nodes-user/${nodeId}
        // 注意：对于私有文档，需要使用 nodeId（nodes_user.id），而不是 id（documentId）
        const nodeId = itemToDelete.nodeId || itemToDelete.id;
        response = await fetch(`/api/nodes-user/${nodeId}`, {
          method: 'DELETE',
        });
      }

      const result = await response.json();
      if (!result.success) {
        console.error('Failed to delete node:', result.error);
        return;
      }
    } catch (error) {
      console.error('Error deleting node:', error);
      return;
    }

    // 更新本地状态：根据文档类型更新对应的树
    if (itemToDelete.isPublic === true) {
      // 公共文档：更新 tocItems
      const updatedItems = removeItemFromTree(tocItems, itemToDelete, parentItem);
      setTocItems(updatedItems);
    } else {
      // 私有文档：更新 userItems
      const updatedItems = removeItemFromTree(userItems, itemToDelete, parentItem);
      setUserItems(updatedItems);
    }

    // 如果删除的是当前选中的文档，清除选中状态
    if (selectedItem?.id === itemToDelete.id) {
      setSelectedItem(null);
    } else if (selectedItem) {
      // 检查选中的文档是否在被删除的文档下
      if (isItemInParent(itemToDelete, selectedItem.id)) {
        setSelectedItem(null);
      }
    }
  }, [tocItems, userItems, selectedItem, saveCurrentContent, setTocItems, setUserItems, setSelectedItem]);

  return {
    isCreating,
    editingItemId,
    editingTitle,
    setEditingTitle,
    createNewDoc,
    updateItemTitle,
    startEditingTitle,
    finishEditingTitle,
    cancelEditingTitle,
    deleteItem,
  };
}

