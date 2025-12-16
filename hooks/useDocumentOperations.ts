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
  setSelectedItem: (item: TocItem | null | ((prev: TocItem | null) => TocItem | null)) => void;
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
      // 根据 isPublic 判断使用哪个 API
      // 先从 selectedItem 判断，如果不存在则从 tocItems/userItems 中查找
      let isPublic: boolean;
      let targetItem: TocItem | null = null;
      
      if (selectedItem && selectedItem.id === itemId) {
        targetItem = selectedItem;
        isPublic = selectedItem.isPublic === true;
      } else {
        // 从 tocItems 中查找（公共文档）
        targetItem = findNode(tocItems, itemId);
        if (targetItem) {
          isPublic = true;
        } else {
          // 从 userItems 中查找（私有文档）
          targetItem = findNode(userItems, itemId);
          isPublic = false;
        }
      }
      
      if (!targetItem) {
        console.error('Item not found:', itemId);
        alert('找不到要更新的项目');
        return;
      }
      
      let response: Response;
      let actualId: number;
      
      if (isPublic) {
        // 公共文档：使用 /api/nodes/${nodeId}，传递 title
        actualId = itemId;
        response = await fetch(`/api/nodes/${actualId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: newTitle }),
        });
      } else {
        // 私有文档：使用 /api/nodes-user/${nodeId}，传递 name
        // 对于私有文档，需要使用 nodeId（nodes_user.id），而不是 id（documentId）
        actualId = targetItem.nodeId || itemId;
        response = await fetch(`/api/nodes-user/${actualId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newTitle }),
        });
      }

      const result = await response.json();
      if (result.success) {
        // 先直接更新 selectedItem 的标题（如果当前选中的是正在更新的项）
        if (selectedItem && selectedItem.id === itemId) {
          setSelectedItem((prevItem: TocItem | null) => {
            if (prevItem && prevItem.id === itemId) {
              return {
                ...prevItem,
                title: newTitle,
              };
            }
            return prevItem;
          });
        }

        // 根据文档类型重新加载对应的树
        if (isPublic) {
          // 公共文档：重新加载公共节点树
          const treeResponse = await fetch('/api/nodes?tree=true&includeContent=false');
          const treeResult = await treeResponse.json();
          if (treeResult.success) {
            const convertedData = convertPublicToTocItems(treeResult.data);
            // 使用 preserveContent 保留现有内容
            const updatedTree = preserveContent(tocItems, convertedData);
            setTocItems(updatedTree);

            // 同步更新 selectedItem（保留内容和所有属性）
            const updatedNode = findNode(updatedTree, itemId);
            if (updatedNode && selectedItem && selectedItem.id === itemId) {
              // 保留 selectedItem 的 content 和其他属性
              setSelectedItem({
                ...updatedNode,
                content: selectedItem.content,
              });
            }
          }
        } else {
          // 私有文档：重新加载私有节点树
          const nodesUserResponse = await fetch('/api/nodes-user?tree=true&includeContent=false');
          const nodesUserResult = await nodesUserResponse.json();
          if (nodesUserResult.success) {
            const convertToTocItems = (items: any[]): TocItem[] => {
              return items.map(item => ({
                id: item.documentId || item.id,
                title: item.name || item.title,
                level: item.level,
                documentId: item.documentId,
                nodeId: item.id,
                isPublic: false,
                children: item.children ? convertToTocItems(item.children) : undefined,
              }));
            };
            const convertedData = convertToTocItems(nodesUserResult.data || []);
            // 使用 preserveContent 保留现有内容
            const updatedTree = preserveContent(userItems, convertedData);
            setUserItems(updatedTree);

            // 同步更新 selectedItem（保留内容和所有属性）
            const updatedNode = findNode(updatedTree, itemId);
            if (updatedNode && selectedItem && selectedItem.id === itemId) {
              // 保留 selectedItem 的 content 和其他属性
              setSelectedItem({
                ...updatedNode,
                content: selectedItem.content,
              });
            }
          }
        }
      } else {
        console.error('Failed to update title:', result.error);
        alert(result.error || '更新标题失败');
      }
    } catch (error) {
      console.error('Error updating title:', error);
      alert('更新标题失败，请稍后重试');
    }
  }, [tocItems, userItems, selectedItem, setTocItems, setUserItems, setSelectedItem]);

  // 开始编辑标题
  const startEditingTitle = useCallback((item: TocItem) => {
    setEditingItemId(item.id);
    setEditingTitle(item.title);
  }, []);

  // 完成编辑标题
  const finishEditingTitle = useCallback((titleOverride?: string) => {
    // 使用传入的标题覆盖值，如果没有传入则使用状态值
    const finalTitle = titleOverride !== undefined ? titleOverride : editingTitle;
    if (editingItemId !== null && finalTitle.trim()) {
      updateItemTitle(editingItemId, finalTitle.trim());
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

  // 移动项目（拖拽）- 使用 targetIndex 方式
  const moveItem = useCallback(async (itemToMove: TocItem, targetParentId: number | null, targetIndex?: number) => {
    await saveCurrentContent();

    try {
      const isPublic = itemToMove.isPublic === true;

      if (isPublic) {
        // 公共文档：使用 /api/nodes/${nodeId}
        const nodeId = itemToMove.id;
        if (!nodeId) {
          console.error('无法移动：缺少 nodeId');
          return;
        }

        const requestBody: { parentId: number | null; targetIndex?: number } = {
          parentId: targetParentId,
        };
        // 注意：targetIndex 可能是 0，所以不能用 if (targetIndex) 判断
        if (targetIndex !== undefined && targetIndex !== null) {
          requestBody.targetIndex = targetIndex;
        }
        
        const response = await fetch(`/api/nodes/${nodeId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        });

        const result = await response.json();
        if (!result.success) {
          console.error('Failed to move item:', result.error);
          alert(result.error || '移动失败');
          return;
        }

        // 重新加载公共节点树
        const treeResponse = await fetch('/api/nodes?tree=true&includeContent=false');
        const treeResult = await treeResponse.json();
        if (treeResult.success) {
          const convertedData = convertPublicToTocItems(treeResult.data);
          // 使用 preserveContent 保留现有内容
          const updatedTree = preserveContent(tocItems, convertedData);
          setTocItems(updatedTree);

          // 如果移动的是当前选中的文档，更新 selectedItem
          if (selectedItem && selectedItem.id === itemToMove.id) {
            const updatedNode = findNode(updatedTree, itemToMove.id);
            if (updatedNode) {
              setSelectedItem(updatedNode);
            }
          }
        }
      } else {
        // 私有文档：使用 /api/nodes-user/${nodeId}
        const nodeId = itemToMove.nodeId || itemToMove.id;
        if (!nodeId) {
          console.error('无法移动：缺少 nodeId');
          return;
        }

        const response = await fetch(`/api/nodes-user/${nodeId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            parentId: targetParentId,
            targetIndex: targetIndex !== undefined ? targetIndex : undefined,
          }),
        });

        const result = await response.json();
        if (!result.success) {
          console.error('Failed to move item:', result.error);
          alert(result.error || '移动失败');
          return;
        }

        // 重新加载私有节点树
        const nodesUserResponse = await fetch('/api/nodes-user?tree=true&includeContent=false');
        const nodesUserResult = await nodesUserResponse.json();
        if (nodesUserResult.success) {
          const convertToTocItems = (items: any[]): TocItem[] => {
            return items.map(item => ({
              id: item.documentId || item.id,
              title: item.name || item.title,
              level: item.level,
              documentId: item.documentId,
              nodeId: item.id,
              isPublic: false,
              children: item.children ? convertToTocItems(item.children) : undefined,
            }));
          };
          const convertedData = convertToTocItems(nodesUserResult.data || []);
          // 使用 preserveContent 保留现有内容
          const updatedTree = preserveContent(userItems, convertedData);
          setUserItems(updatedTree);

          // 如果移动的是当前选中的文档，更新 selectedItem
          if (selectedItem && selectedItem.id === itemToMove.id) {
            const updatedNode = findNode(updatedTree, itemToMove.id);
            if (updatedNode) {
              setSelectedItem(updatedNode);
            }
          }
        }
      }
    } catch (error) {
      console.error('Error moving item:', error);
      alert('移动失败，请稍后重试');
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
    moveItem,
  };
}

