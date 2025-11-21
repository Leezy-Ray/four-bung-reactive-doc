import type { TocItem } from '@/types/editor';
import type { ContentDelta } from '@/types/content';

/**
 * 在树中查找指定ID的项
 */
export function findItemById(items: TocItem[], id: number): TocItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    if (item.children) {
      const found = findItemById(item.children, id);
      if (found) return found;
    }
  }
  return null;
}

/**
 * 在树中查找指定ID的节点
 */
export function findNode(items: TocItem[], id: number): TocItem | null {
  for (const node of items) {
    if (node.id === id) return node;
    if (node.children) {
      const found = findNode(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

/**
 * 在树中查找父项
 */
export function findParent(items: TocItem[], targetId: number): TocItem | undefined {
  for (const i of items) {
    if (i.children) {
      if (i.children.some(child => child.id === targetId)) {
        return i;
      }
      const found = findParent(i.children, targetId);
      if (found) return found;
    }
  }
  return undefined;
}

/**
 * 检查一个项是否在另一个项的子树中
 */
export function isItemInParent(parent: TocItem, fileId: number): boolean {
  if (parent.children) {
    return parent.children.some(child => {
      if (child.id === fileId) {
        return true;
      }
      if (child.children) {
        return isItemInParent(child, fileId);
      }
      return false;
    });
  }
  return false;
}

/**
 * 保留已加载的内容，更新树结构
 */
export function preserveContent(oldItems: TocItem[], newItems: TocItem[]): TocItem[] {
  return newItems.map(newItem => {
    const oldItem = findItemById(oldItems, newItem.id);
    if (oldItem && oldItem.content !== undefined) {
      return { ...newItem, content: oldItem.content };
    }
    if (newItem.children) {
      return { ...newItem, children: preserveContent(oldItems, newItem.children) };
    }
    return newItem;
  });
}

/**
 * 更新树中指定项的内容
 */
export function updateItemContent(items: TocItem[], itemId: number, content: ContentDelta | null): TocItem[] {
  return items.map(item => {
    if (item.id === itemId) {
      return {
        ...item,
        content
      };
    }
    if (item.children) {
      return {
        ...item,
        children: updateItemContent(item.children, itemId, content)
      };
    }
    return item;
  });
}

/**
 * 更新树结构，保留指定项的内容
 */
export function updateTreeStructure(items: TocItem[], itemId: number, selectedItem: TocItem | null): TocItem[] {
  return items.map(node => {
    // 如果当前选中的节点，保留其内容
    if (node.id === itemId && selectedItem && selectedItem.id === itemId) {
      return {
        ...node,
        content: selectedItem.content, // 保留原有内容
      };
    }
    if (node.children) {
      return {
        ...node,
        children: updateTreeStructure(node.children, itemId, selectedItem),
      };
    }
    return node;
  });
}

/**
 * 从树中删除指定项
 */
export function removeItemFromTree(items: TocItem[], itemToDelete: TocItem, parentItem?: TocItem): TocItem[] {
  return items
    .map(i => {
      if (i.children) {
        // 从子项中移除要删除的文档
        const filteredChildren = i.children.filter(child => child.id !== itemToDelete.id);
        if (filteredChildren.length !== i.children.length) {
          // 找到了要删除的项
          return {
            ...i,
            children: filteredChildren.length > 0 ? filteredChildren : undefined
          };
        }
        // 递归查找子项
        return {
          ...i,
          children: removeItemFromTree(i.children, itemToDelete, parentItem)
        };
      }
      return i;
    })
    .filter(i => {
      // 如果是根级别的项，检查是否是要删除的项
      if (!parentItem && i.id === itemToDelete.id) {
        return false;
      }
      return true;
    });
}

