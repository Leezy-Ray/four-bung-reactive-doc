'use client';

import React, { useState } from 'react';
import type { TocItem } from '@/types/editor';
import type { ContentDelta } from '@/types/content';

interface TocItemProps {
  item: TocItem;
  depth: number;
  selectedItem: TocItem | null;
  editingItemId: number | null;
  editingTitle: string;
  tocItems: TocItem[];
  userItems: TocItem[];
  onItemClick: (item: TocItem) => Promise<void>;
  onStartEditing: (item: TocItem) => void;
  onFinishEditing: () => void;
  onCancelEditing: () => void;
  onSetEditingTitle: (title: string) => void;
  onCreateNewDoc: (parentId: number | null, isPublic: boolean) => void;
  onDeleteItem: (item: TocItem, parentItem?: TocItem) => void;
  onMoveItem?: (item: TocItem, targetParentId: number | null) => void;
}

/**
 * 目录项组件
 */
export function TocItemComponent({
  item,
  depth,
  selectedItem,
  editingItemId,
  editingTitle,
  tocItems,
  userItems,
  onItemClick,
  onStartEditing,
  onFinishEditing,
  onCancelEditing,
  onSetEditingTitle,
  onCreateNewDoc,
  onDeleteItem,
  onMoveItem,
}: TocItemProps) {
  const hasChildren = item.children && item.children.length > 0;
  const isEditing = editingItemId === item.id;
  const isSelected = selectedItem?.id === item.id;
  const [isDragging, setIsDragging] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  
  // 允许私有文档和公共文档拖拽
  const isPrivate = item.isPublic !== true;
  const canDrag = !isEditing && onMoveItem; // 只要不是编辑状态且有移动函数，就可以拖拽

  const handleItemClick = async () => {
    if (isEditing) return;
    await onItemClick(item);
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    // 查找父项（用于删除文档时定位）
    // 根据文档类型在对应的树中查找
    const findParent = (items: TocItem[], targetId: number): TocItem | undefined => {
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
    };

    // 根据 isPublic 判断在哪个树中查找父项
    const isPublic = item.isPublic === true;
    const searchTree = isPublic ? tocItems : userItems;
    const parent = findParent(searchTree, item.id);
    onDeleteItem(item, parent);
  };

  // 拖拽处理函数
  const handleDragStart = (e: React.DragEvent) => {
    if (!canDrag) {
      e.preventDefault();
      return;
    }
    setIsDragging(true);
    e.dataTransfer.effectAllowed = 'move';
    // 保存拖拽项的信息，包括 isPublic
    e.dataTransfer.setData('text/plain', JSON.stringify({ 
      id: item.id, 
      nodeId: item.nodeId,
      isPublic: item.isPublic === true,
    }));
    // 设置拖拽图标
    if (e.dataTransfer.setDragImage) {
      const dragImage = document.createElement('div');
      dragImage.textContent = item.title;
      dragImage.style.position = 'absolute';
      dragImage.style.top = '-1000px';
      document.body.appendChild(dragImage);
      e.dataTransfer.setDragImage(dragImage, 0, 0);
      setTimeout(() => document.body.removeChild(dragImage), 0);
    }
  };

  const handleDragEnd = () => {
    setIsDragging(false);
    setDragOver(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!canDrag || !onMoveItem) return;
    e.preventDefault();
    e.stopPropagation(); // 阻止事件冒泡
    e.dataTransfer.dropEffect = 'move';
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation(); // 阻止事件冒泡，避免触发父元素的 drop 事件
    setDragOver(false);
    
    if (!canDrag || !onMoveItem) return;

    try {
      const data = JSON.parse(e.dataTransfer.getData('text/plain'));
      const draggedItemId = data.id;
      const draggedIsPublic = data.isPublic === true;

      // 不能拖到自己
      if (draggedItemId === item.id) {
        return;
      }

      // 检查类型是否匹配（公共文档只能移动到公共目录，私有文档只能移动到私有目录）
      const targetIsPublic = item.isPublic === true;
      if (draggedIsPublic !== targetIsPublic) {
        alert(draggedIsPublic ? '不能将公共文档移动到私有目录' : '不能将私有文档移动到公共目录');
        return;
      }

      // 检查目标节点是否是被拖拽节点的子节点（防止循环）
      // 正确的检查：如果目标节点是被拖拽节点的子节点（直接或间接），则不能移动
      // 因为这样会形成循环：draggedNode -> ... -> targetNode -> draggedNode
      const findItem = (items: TocItem[], id: number): TocItem | null => {
        for (const i of items) {
          if (i.id === id) return i;
          if (i.children) {
            const found = findItem(i.children, id);
            if (found) return found;
          }
        }
        return null;
      };
      
      const draggedItem = targetIsPublic 
        ? findItem(tocItems, draggedItemId)
        : findItem(userItems, draggedItemId);
      
      if (!draggedItem) {
        console.error('Could not find dragged item:', draggedItemId);
        return;
      }
      
      // 检查目标节点是否是被拖拽节点的子节点（通过遍历被拖拽节点的子节点）
      const isTargetDescendantOfDragged = (dragged: TocItem, targetId: number): boolean => {
        if (dragged.id === targetId) return true;
        if (dragged.children) {
          return dragged.children.some(child => isTargetDescendantOfDragged(child, targetId));
        }
        return false;
      };
      
      // 如果目标节点是被拖拽节点的子节点，则不能移动（会形成循环）
      if (isTargetDescendantOfDragged(draggedItem, item.id)) {
        alert('不能将目录移动到自己的子目录中');
        return;
      }

      // 执行移动：移动到当前目录下
      // 根据目标项的类型确定 parentId
      let targetParentId: number | null;
      if (targetIsPublic) {
        // 公共文档：使用 item.id（nodes.id）
        targetParentId = item.id;
      } else {
        // 私有文档：使用 item.nodeId（nodes_user.id）
        targetParentId = item.nodeId || item.id;
      }

      if (draggedItem && onMoveItem) {
        onMoveItem(draggedItem, targetParentId);
      } else {
        console.error('Could not find dragged item:', draggedItemId);
      }
    } catch (error) {
      console.error('Error handling drop:', error);
    }
  };

  return (
    <div className="ml-4">
      <div
        draggable={!!canDrag}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group flex items-center justify-between px-2 py-1 rounded hover:bg-gray-100 cursor-pointer transition-all ${
          isSelected ? 'bg-blue-100' : ''
        } ${
          isDragging ? 'opacity-50 scale-95' : ''
        } ${
          dragOver ? 'bg-blue-200 border-2 border-blue-400 border-dashed' : ''
        } ${
          canDrag ? 'cursor-move' : ''
        }`}
        onClick={handleItemClick}
      >
        {isEditing ? (
          <input
            type="text"
            value={editingTitle}
            onChange={(e) => onSetEditingTitle(e.target.value)}
            onBlur={onFinishEditing}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onFinishEditing();
              } else if (e.key === 'Escape') {
                onCancelEditing();
              }
            }}
            autoFocus
            className="flex-1 px-2 py-1 border border-blue-500 rounded text-sm"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <>
            <span
              className={`${
                depth === 0 ? 'font-medium' : depth === 1 ? 'font-normal' : ''
              } flex items-center gap-1`}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onStartEditing(item);
              }}
            >
              <span>📄</span>
              {item.title}
            </span>
            <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  // 根据 isPublic 判断传递正确的 parentId
                  // 公共文档：使用 item.id（nodes.id），isPublic === true
                  // 私有文档：使用 item.nodeId（nodes_user.id），isPublic === false
                  // 使用明确的布尔值判断，避免 undefined 导致的错误
                  const isPublic = item.isPublic === true; // 明确判断，只有 true 才是公共文档
                  const parentId = isPublic ? item.id : (item.nodeId || item.id);
                  onCreateNewDoc(parentId, isPublic);
                }}
                className="p-1.5 rounded hover:bg-blue-100 transition-colors flex items-center justify-center"
                title="新增文档"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-blue-600"
                >
                  <path d="M12 5v14" />
                  <path d="M5 12h14" />
                </svg>
              </button>
              <button
                onClick={handleDelete}
                className="p-1.5 rounded hover:bg-red-100 transition-colors flex items-center justify-center"
                title="删除此文档"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-red-600"
                >
                  <path d="M18 6L6 18" />
                  <path d="M6 6l12 12" />
                </svg>
              </button>
            </div>
          </>
        )}
      </div>

      {hasChildren && (
        <div className="ml-2 border-l border-gray-200">
          {item.children?.map(child => (
            <TocItemComponent
              key={child.id}
              item={child}
              depth={depth + 1}
              selectedItem={selectedItem}
              editingItemId={editingItemId}
              editingTitle={editingTitle}
              tocItems={tocItems}
              userItems={userItems}
              onItemClick={onItemClick}
              onStartEditing={onStartEditing}
              onFinishEditing={onFinishEditing}
              onCancelEditing={onCancelEditing}
              onSetEditingTitle={onSetEditingTitle}
              onCreateNewDoc={onCreateNewDoc}
              onDeleteItem={onDeleteItem}
              onMoveItem={onMoveItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}

