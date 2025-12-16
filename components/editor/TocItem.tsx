'use client';

import React, { useState, useEffect, useRef } from 'react';
import type { TocItem } from '@/types/editor';
import type { ContentDelta } from '@/types/content';
import { useDrag } from './DragContext';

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
  onFinishEditing: (titleOverride?: string) => void;
  onCancelEditing: () => void;
  onSetEditingTitle: (title: string) => void;
  onCreateNewDoc: (parentId: number | null, isPublic: boolean) => void;
  onDeleteItem: (item: TocItem, parentItem?: TocItem) => void;
  onMoveItem?: (item: TocItem, targetParentId: number | null, targetIndex?: number) => void;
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
  const itemRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isEnterKeyRef = useRef(false); // 标记是否按了 Enter 键
  const { dragState, startDrag, setTargetItem, endDrag, updateDragPosition } = useDrag();
  
  // 使用原生事件监听器处理键盘事件
  useEffect(() => {
    const input = inputRef.current;
    if (!input || !isEditing) return;
    
    const handleNativeKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && e.target === input) {
        const currentValue = (e.target as HTMLInputElement).value;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        isEnterKeyRef.current = true;
        // 直接从输入框获取当前值，避免状态更新延迟问题
        onFinishEditing(currentValue);
      }
    };
    
    // 使用捕获阶段确保在其他监听器之前处理
    input.addEventListener('keydown', handleNativeKeyDown, true);
    
    return () => {
      input.removeEventListener('keydown', handleNativeKeyDown, true);
    };
  }, [isEditing, item.id, onFinishEditing]);
  const dragStateRef = useRef(dragState);
  const dragOffsetRef = useRef<{ x: number; y: number } | null>(null);
  const mouseDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const clickHandledRef = useRef(false); // 标记点击是否已被处理，防止重复调用
  
  // 保持 dragStateRef 与 dragState 同步
  useEffect(() => {
    dragStateRef.current = dragState;
  }, [dragState]);
  
  // 组件卸载时恢复文本选择
  useEffect(() => {
    return () => {
      document.body.style.userSelect = '';
      document.body.style.webkitUserSelect = '';
      (document.body.style as any).msUserSelect = '';
    };
  }, []);
  
  // 允许私有文档和公共文档拖拽
  const isPrivate = item.isPublic !== true;
  const canDrag = !isEditing && !!onMoveItem;
  
  // 检查是否是当前拖拽的目标
  const isDragTarget = dragState.targetItem?.id === item.id;
  const insertPosition = isDragTarget ? dragState.insertPosition : null;
  const isBeingDragged = dragState.draggedItem?.id === item.id;
  
  // 使用 dragState 中的 dragPosition
  const dragPosition = isBeingDragged ? dragState.dragPosition : null;

  const handleItemClick = async () => {
    if (isEditing) return;
    await onItemClick(item);
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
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

    const isPublic = item.isPublic === true;
    const searchTree = isPublic ? tocItems : userItems;
    const parent = findParent(searchTree, item.id);
    onDeleteItem(item, parent);
  };

  // mousedown 处理
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!canDrag || e.button !== 0) {
      return; // 只处理左键
    }
    
    // 重置点击处理标记
    clickHandledRef.current = false;
    
    // 记录鼠标按下位置，用于区分点击和拖拽
    mouseDownPosRef.current = {
      x: e.clientX,
      y: e.clientY,
    };
    isDraggingRef.current = false;
    
    const rect = itemRef.current?.getBoundingClientRect();
    if (!rect) {
      console.error('[TocItem] No rect found');
      return;
    }
    
    const offset = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    
    dragOffsetRef.current = offset;
    
    // 添加全局 mousemove 和 mouseup 监听
    const handleMouseMove = (e: MouseEvent) => {
      // 检查是否移动了足够距离（5px）才开始拖拽
      if (mouseDownPosRef.current && !isDraggingRef.current) {
        const distance = Math.sqrt(
          Math.pow(e.clientX - mouseDownPosRef.current.x, 2) +
          Math.pow(e.clientY - mouseDownPosRef.current.y, 2)
        );
        
        if (distance < 5) {
          // 移动距离太小，不开始拖拽
          return;
        }
        
        // 移动距离足够，开始拖拽
        isDraggingRef.current = true;
        e.preventDefault();
        e.stopPropagation(); // 阻止事件冒泡，避免触发点击
        
        // 禁用文本选择，防止拖拽时选中文本
        document.body.style.userSelect = 'none';
        document.body.style.webkitUserSelect = 'none';
        (document.body.style as any).msUserSelect = 'none';
        
        startDrag(item, offset);
        
        // 立即设置初始位置，让元素脱离文档流
        const initialX = e.clientX - offset.x;
        const initialY = e.clientY - offset.y;
        updateDragPosition(initialX, initialY);
      }
      
      // 如果已经开始拖拽，继续处理拖拽逻辑
      if (!isDraggingRef.current) {
        return;
      }
      
      // 如果正在拖拽，阻止默认行为和事件冒泡
      e.preventDefault();
      e.stopPropagation();
      
      // 防止文本选择
      if (window.getSelection) {
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
        }
      }
      // 使用 ref 访问最新的状态
      const currentDragState = dragStateRef.current;

      

      // 更新拖拽位置（用于固定定位，让元素跟随鼠标）
      if (dragOffsetRef.current && currentDragState.draggedItem?.id === item.id) {
        const fixedX = e.clientX - dragOffsetRef.current.x;
        const fixedY = e.clientY - dragOffsetRef.current.y;
        updateDragPosition(fixedX, fixedY);
      }
      
      // 查找鼠标下的元素
      const elementBelow = document.elementFromPoint(e.clientX, e.clientY);
      if (!elementBelow) {

        setTargetItem(null, null);
        return;
      }
      
      // 向上查找最近的 TocItem 元素
      let tocItemElement: HTMLElement | null = null;
      let tocItemId: number | null = null;
      let current: HTMLElement | null = elementBelow as HTMLElement;
      
      // 首先尝试从当前元素获取
      if (current && current.dataset && current.dataset.tocItemId) {
        tocItemId = parseInt(current.dataset.tocItemId);
        tocItemElement = current;
      } else {
        // 向上查找
        while (current) {
          if (current.dataset.tocItemId) {
            tocItemId = parseInt(current.dataset.tocItemId);
            tocItemElement = current;
            break;
          }
          current = current.parentElement;
        }
      }
      
      // 如果还是找不到，尝试查找附近的元素（可能是插入指示器区域）
      if (!tocItemElement) {
        // 查找所有带有 data-toc-item-id 的元素，找到距离鼠标最近的一个
        const allTocItems = document.querySelectorAll('[data-toc-item-id]');
        let closestElement: HTMLElement | null = null;
        let closestDistance = Infinity;
        
        for (let i = 0; i < allTocItems.length; i++) {
          const htmlEl = allTocItems[i] as HTMLElement;
          const rect = htmlEl.getBoundingClientRect();
          const centerY = rect.top + rect.height / 2;
          const distance = Math.abs(e.clientY - centerY);
          
          if (distance < closestDistance) {
            closestDistance = distance;
            closestElement = htmlEl;
          }
        }
        
        if (closestElement !== null && closestDistance < 50) { // 50px 范围内
          const itemId = closestElement.getAttribute('data-toc-item-id');
          if (itemId) {
            tocItemId = parseInt(itemId);
            tocItemElement = closestElement;
          }
        }
      }
      
      if (tocItemElement && tocItemId) {
        const targetItem = findItemInTree(tocItemId);
        
        if (targetItem && targetItem.id !== currentDragState.draggedItem?.id) {
          // 计算插入位置
          const rect = tocItemElement.getBoundingClientRect();
          const mouseY = e.clientY;
          const itemTop = rect.top;
          const itemHeight = rect.height;
          const itemThird = itemHeight / 3;
          const topThird = itemTop + itemThird;
          const bottomThird = itemTop + itemThird * 2;
          
          let position: 'before' | 'inside' | 'after' = 'inside';
          if (mouseY < topThird) {
            position = 'before';
          } else if (mouseY > bottomThird) {
            position = 'after';
          }
          
          setTargetItem(targetItem, position);
        } else {
          setTargetItem(null, null);
        }
      } else {
        setTargetItem(null, null);
      }
    };
    
    const handleMouseUp = (e: MouseEvent) => {
      // 清理事件监听器
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      
      // 恢复文本选择
      document.body.style.userSelect = '';
      document.body.style.webkitUserSelect = '';
      (document.body.style as any).msUserSelect = '';
      
      // 如果只是点击（没有拖拽），触发点击事件
      if (!isDraggingRef.current) {
        // 清理引用
        mouseDownPosRef.current = null;
        // 标记点击已被处理，防止 onClick 事件再次触发
        clickHandledRef.current = true;
        // 阻止事件冒泡，避免触发其他点击事件
        e.stopPropagation();
        e.preventDefault();
        // 直接调用点击处理函数
        if (!isEditing) {
          onItemClick(item);
        }
        // 延迟重置标记，确保 onClick 事件不会触发
        setTimeout(() => {
          clickHandledRef.current = false;
        }, 100);
        return;
      }
      
      // 如果正在拖拽，阻止点击事件
      e.preventDefault();
      e.stopPropagation();
      
      // 执行放置操作 - 使用最新的状态
      const finalDragState = dragStateRef.current;
      
      if (!finalDragState.draggedItem) {
        console.warn('[TocItem] No draggedItem in finalDragState');
        endDrag();
        return;
      }
      
      if (!finalDragState.targetItem) {
        console.warn('[TocItem] No targetItem in finalDragState, canceling drag');
        endDrag();
        return;
      }
      
      if (!finalDragState.insertPosition) {
        console.warn('[TocItem] No insertPosition in finalDragState, canceling drag');
        endDrag();
        return;
      }
      
      if (!onMoveItem) {
        console.warn('[TocItem] No onMoveItem callback');
        endDrag();
        return;
      }
      
      if (finalDragState.draggedItem && finalDragState.targetItem && finalDragState.insertPosition && onMoveItem) {
        const draggedItem = finalDragState.draggedItem;
        const targetItem = finalDragState.targetItem;
        const position = finalDragState.insertPosition;
        
        // 检查类型是否匹配
        const draggedIsPublic = draggedItem.isPublic === true;
        const targetIsPublic = targetItem.isPublic === true;
        
        if (draggedIsPublic !== targetIsPublic) {
          alert(draggedIsPublic ? '不能将公共文档移动到私有目录' : '不能将私有文档移动到公共目录');
          endDrag();
          return;
        }
        
        // 检查循环引用
        if (isDescendantOf(draggedItem, targetItem.id)) {
          alert('不能将目录移动到自己的子目录中');
          endDrag();
          return;
        }
        
        // 执行移动 - 使用 targetIndex 方式
        const parent = findParentInTree(targetItem.id);
        const targetParentId = targetIsPublic 
          ? (parent?.id || (tocItems[0]?.id || null))
          : (parent?.nodeId || parent?.id || (userItems[0]?.id || null));
        
        // 获取目标父节点下的所有兄弟节点（排除被拖动的节点）
        const siblings = findSiblingsInTree(targetItem.id);
        const siblingsWithoutDragged = siblings.filter(s => s.id !== draggedItem.id);
        
        let targetIndex: number | undefined;
        if (position === 'before') {
          // 插入到目标之前
          const targetIndexInSiblings = siblingsWithoutDragged.findIndex(s => s.id === targetItem.id);
          targetIndex = targetIndexInSiblings >= 0 ? targetIndexInSiblings : siblingsWithoutDragged.length;
        } else if (position === 'after') {
          // 插入到目标之后
          const targetIndexInSiblings = siblingsWithoutDragged.findIndex(s => s.id === targetItem.id);
          targetIndex = targetIndexInSiblings >= 0 ? targetIndexInSiblings + 1 : siblingsWithoutDragged.length;
        } else {
          // inside: 移动到目标下，作为第一个子节点
          const actualTargetParentId = targetIsPublic ? targetItem.id : (targetItem.nodeId || targetItem.id);
          onMoveItem(draggedItem, actualTargetParentId, 0);
          endDrag();
          return;
        }
        
        // 确保 targetIndex 被正确设置
        if (targetIndex === undefined) {
          console.error('[TocItem] ERROR: targetIndex is undefined!', {
            position,
            targetItem,
            siblingsWithoutDragged,
          });
          endDrag();
          return;
        }
        
        // 确保 targetIndex 是数字类型
        const finalTargetIndex = typeof targetIndex === 'number' ? targetIndex : undefined;
        if (finalTargetIndex === undefined) {
          console.error('[TocItem] CRITICAL ERROR: targetIndex is not a number!', {
            targetIndex,
            targetIndexType: typeof targetIndex,
            position,
          });
          endDrag();
          return;
        }
        
        onMoveItem(draggedItem, targetParentId, finalTargetIndex);
      }
      
      endDrag();
      // 清理引用
      mouseDownPosRef.current = null;
      isDraggingRef.current = false;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // 辅助函数：在树中查找项目
  const findItemInTree = (id: number): TocItem | null => {
    const findItem = (items: TocItem[]): TocItem | null => {
      for (const i of items) {
        if (i.id === id) return i;
        if (i.children) {
          const found = findItem(i.children);
          if (found) return found;
        }
      }
      return null;
    };
    
    const isPublic = item.isPublic === true;
    const searchTree = isPublic ? tocItems : userItems;
    return findItem(searchTree);
  };

  // 辅助函数：查找父节点
  const findParentInTree = (targetId: number): TocItem | null => {
    const findParent = (items: TocItem[]): TocItem | null => {
      for (const i of items) {
        if (i.children) {
          if (i.children.some(child => child.id === targetId)) {
            return i;
          }
          const found = findParent(i.children);
          if (found) return found;
        }
      }
      return null;
    };
    
    const isPublic = item.isPublic === true;
    const searchTree = isPublic ? tocItems : userItems;
    return findParent(searchTree);
  };

  // 辅助函数：查找兄弟节点
  const findSiblingsInTree = (targetId: number): TocItem[] => {
    const findSiblings = (items: TocItem[]): TocItem[] => {
      for (const i of items) {
        if (i.children) {
          if (i.children.some(child => child.id === targetId)) {
            return i.children;
          }
          const result = findSiblings(i.children);
          if (result.length > 0) return result;
        }
      }
      return [];
    };
    
    const isPublic = item.isPublic === true;
    const searchTree = isPublic ? tocItems : userItems;
    return findSiblings(searchTree);
  };

  // 辅助函数：检查是否是子节点
  const isDescendantOf = (parent: TocItem, childId: number): boolean => {
    if (parent.id === childId) return true;
    if (parent.children) {
      return parent.children.some(child => isDescendantOf(child, childId));
    }
    return false;
  };

  return (
    <div className="ml-4 min-w-0 -mr-2 relative" data-toc-item-id={item.id}>
      {/* 插入指示器（在文档上方）- 使用绝对定位，不占用文档流空间 */}
      {insertPosition === 'before' && (
        <div 
          className="absolute left-0 right-0 h-0.5 bg-blue-500 rounded-full z-10 pointer-events-none" 
          data-toc-item-id={item.id}
          style={{
            top: '-2px', // 在元素上方
          }}
        />
      )}
      
      {/* 拖拽占位符（原位置留空，显示虚线框） */}
      {isBeingDragged && (
        <div className="h-8 opacity-40 border-2 border-dashed border-gray-400 rounded mx-2 my-1 bg-gray-50 flex items-center pl-2 pointer-events-none">
          <span className="text-gray-400 text-sm">{item.title}</span>
        </div>
      )}
      
      <div
        ref={itemRef}
        data-toc-item-id={item.id}
        onMouseDown={handleMouseDown}
        className={`group flex items-center justify-between pl-2 pr-2 py-1 rounded hover:bg-gray-100 cursor-pointer transition-colors overflow-hidden min-w-0 ${
          isSelected ? 'bg-blue-100' : ''
        } ${
          isBeingDragged ? 'opacity-0' : 'relative'
        } ${
          insertPosition === 'before' || insertPosition === 'after' ? 'opacity-70' : ''
        } ${
          canDrag ? 'cursor-move' : ''
        }`}
        style={{
          // 被拖动时脱离文档流（使用 fixed 定位）
          ...(isBeingDragged && dragPosition ? {
            position: 'fixed',
            left: `${dragPosition.x}px`,
            top: `${dragPosition.y}px`,
            zIndex: 1000,
            width: itemRef.current?.offsetWidth || 'auto',
            opacity: 0.9,
            pointerEvents: 'none',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          } : isBeingDragged ? {
            // 如果还没有 dragPosition，先隐藏
            position: 'absolute',
            opacity: 0,
            pointerEvents: 'none',
          } : {}),
          // 只使用颜色变化，不改变布局（避免 layout，只触发 paint）
          backgroundColor: insertPosition === 'inside' 
            ? 'rgb(191, 219, 254)' // bg-blue-200
            : undefined,
          outline: insertPosition === 'inside' 
            ? '2px solid rgb(59, 130, 246)' // border-blue-500
            : undefined,
          outlineOffset: insertPosition === 'inside' ? '-2px' : undefined,
        }}
        onClick={(e) => {
          // 如果点击已被 handleMouseUp 处理，或者正在拖拽，不触发点击事件
          if (clickHandledRef.current || isDraggingRef.current) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          handleItemClick();
        }}
      >
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            value={editingTitle}
            onChange={(e) => {
              onSetEditingTitle(e.target.value);
            }}
            onBlur={(e) => {
              const currentValue = e.target.value;
              // 如果按了 Enter 键，不执行 blur 处理（因为已经在 onKeyDown 中处理了）
              if (isEnterKeyRef.current) {
                isEnterKeyRef.current = false;
                return;
              }
              // 直接从输入框获取当前值，避免状态更新延迟问题
              onFinishEditing(currentValue);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const currentValue = (e.target as HTMLInputElement).value;
                e.preventDefault(); // 阻止默认行为（防止表单提交）
                e.stopPropagation(); // 阻止事件冒泡
                isEnterKeyRef.current = true; // 标记按了 Enter 键
                // 直接从输入框获取当前值，避免状态更新延迟问题
                onFinishEditing(currentValue);
              } else if (e.key === 'Escape') {
                e.preventDefault(); // 阻止默认行为
                e.stopPropagation(); // 阻止事件冒泡
                onCancelEditing();
              }
            }}
            onKeyPress={(e) => {
              if (e.key === 'Enter') {
                const currentValue = (e.target as HTMLInputElement).value;
                e.preventDefault();
                e.stopPropagation();
                isEnterKeyRef.current = true;
                // 直接从输入框获取当前值，避免状态更新延迟问题
                onFinishEditing(currentValue);
              }
            }}
            autoFocus
            className="flex-1 px-2 py-1 border border-blue-500 rounded text-sm"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          />
        ) : (
          <>
            <span
              className={`${
                depth === 0 ? 'font-medium' : depth === 1 ? 'font-normal' : ''
              } flex items-center gap-1 flex-1 min-w-0 overflow-hidden`}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onStartEditing(item);
              }}
            >
              <span className="shrink-0">📄</span>
              <span className="truncate">{item.title}</span>
            </span>
            <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const isPublic = item.isPublic === true;
                  const parentId = isPublic ? item.id : (item.nodeId || item.id);
                  onCreateNewDoc(parentId, isPublic);
                }}
                onMouseDown={(e) => e.stopPropagation()}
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
                onMouseDown={(e) => e.stopPropagation()}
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
      
      {/* 插入指示器（在文档下方）- 使用绝对定位，不占用文档流空间 */}
      {insertPosition === 'after' && (
        <div 
          className="absolute left-0 right-0 h-0.5 bg-blue-500 rounded-full z-10 pointer-events-none" 
          data-toc-item-id={item.id}
          style={{
            bottom: '-2px', // 在元素下方
          }}
        />
      )}

      {hasChildren && (
        <div className="ml-2 border-l border-gray-200 min-w-0">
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
