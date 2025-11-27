'use client';

import React, { useState, useEffect } from 'react';
import type { TocItem } from '@/types/editor';
import { TocItemComponent } from './TocItem';
import { DragProvider, useDrag } from './DragContext';

interface EditorSidebarProps {
  isOpen: boolean;
  tocItems: TocItem[];
  userItems: TocItem[];
  selectedItem: TocItem | null;
  editingItemId: number | null;
  editingTitle: string;
  onCreateNewDoc: (parentId: number | null, isPublic: boolean) => void;
  onItemClick: (item: TocItem) => Promise<void>;
  onStartEditing: (item: TocItem) => void;
  onFinishEditing: () => void;
  onCancelEditing: () => void;
  onSetEditingTitle: (title: string) => void;
  onDeleteItem: (item: TocItem, parentItem?: TocItem) => void;
  onMoveItem?: (item: TocItem, targetParentId: number | null, targetIndex?: number) => void;
}

/**
 * 编辑器侧边栏组件
 */
export function EditorSidebar({
  isOpen,
  tocItems,
  userItems,
  selectedItem,
  editingItemId,
  editingTitle,
  onCreateNewDoc,
  onItemClick,
  onStartEditing,
  onFinishEditing,
  onCancelEditing,
  onSetEditingTitle,
  onDeleteItem,
  onMoveItem,
}: EditorSidebarProps) {
  if (!isOpen) return null;

  return (
    <DragProvider>
      <div className="h-full w-full bg-white border-r border-gray-200 flex flex-col overflow-x-hidden">
      <div className="p-4 border-b border-gray-200 flex-shrink-0">
        <h2 className="text-lg font-semibold mb-2">目录</h2>
      </div>
      <div className="flex-1 overflow-y-auto pl-4 pr-2 pt-4 pb-4 min-w-0">
        {/* 公共目录部分 */}
        <div className="mb-4 min-w-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">- 公共目录</span>
            <button
              onClick={() => {
                onCreateNewDoc(null, true);
              }}
              className="p-1.5 rounded hover:bg-blue-100 transition-colors flex items-center justify-center"
              title="新增公共文档"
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
          </div>

          <nav className="min-w-0">
            {/* 公共目录内容（使用 nodes 表） */}
            {tocItems.length > 0 && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation(); // 阻止事件冒泡
                  e.dataTransfer.dropEffect = 'move';
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation(); // 阻止事件冒泡
                  if (!onMoveItem) return;
                  
                  try {
                    const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                    const draggedItemId = data.id;
                    const draggedIsPublic = data.isPublic === true;
                    
                    // 公共目录区域只能接受公共文档
                    if (!draggedIsPublic) {
                      alert('不能将私有文档移动到公共目录');
                      return;
                    }
                    
                    // 在 tocItems 中查找被拖拽的项（公共文档）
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
                    
                    const draggedItem = findItem(tocItems, draggedItemId);
                    if (draggedItem && onMoveItem) {
                      // 移动到根目录：使用根节点的 id
                      const rootNodeId = tocItems[0]?.id;
                      onMoveItem(draggedItem, rootNodeId || null);
                    }
                  } catch (error) {
                    console.error('Error handling drop to root:', error);
                  }
                }}
                className="min-h-[100px] p-2 rounded border-2 border-dashed border-transparent hover:border-blue-300 transition-colors min-w-0"
              >
                {/* 不显示根节点本身，只显示根节点的子节点 */}
                {tocItems[0].children &&
                  tocItems[0].children.map(item => (
                    <TocItemComponent
                      key={item.id}
                      item={item}
                      depth={0}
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
          </nav>
        </div>

        {/* 私有目录部分 */}
        <div className="min-w-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">- 私有目录</span>
            <button
              onClick={() => {
                onCreateNewDoc(null, false);
              }}
              className="p-1.5 rounded hover:bg-blue-100 transition-colors flex items-center justify-center"
              title="新增私有文档"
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
          </div>

          <nav className="min-w-0">
            {/* 私有目录内容（使用 nodes_user 表，格式和 nodes 表一样） */}
            {userItems.length > 0 && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation(); // 阻止事件冒泡
                  e.dataTransfer.dropEffect = 'move';
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation(); // 阻止事件冒泡
                  if (!onMoveItem) return;
                  
                  try {
                    const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                    const draggedItemId = data.id;
                    
                    // 在 userItems 中查找被拖拽的项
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
                    
                    const draggedItem = findItem(userItems, draggedItemId);
                    if (draggedItem && onMoveItem) {
                      // 移动到根目录：使用根节点的 nodeId
                      const rootNodeId = userItems[0]?.nodeId || userItems[0]?.id;
                      onMoveItem(draggedItem, rootNodeId || null);
                    }
                  } catch (error) {
                    console.error('Error handling drop to root:', error);
                  }
                }}
                className="min-h-[100px] p-2 rounded border-2 border-dashed border-transparent hover:border-blue-300 transition-colors min-w-0"
              >
                {/* 不显示根节点本身，只显示根节点的子节点 */}
                {userItems[0].children &&
                  userItems[0].children.map(item => (
                    <TocItemComponent
                      key={item.id}
                      item={item}
                      depth={0}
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
          </nav>
        </div>
      </div>
      <DragPreview />
    </div>
    </DragProvider>
  );
}

// 拖拽预览组件（跟随鼠标）
function DragPreview() {
  const { dragState } = useDrag();
  const [position, setPosition] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!dragState.isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      setPosition({ x: e.clientX, y: e.clientY });
    };

    document.addEventListener('mousemove', handleMouseMove);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
    };
  }, [dragState.isDragging]);

  if (!dragState.isDragging || !dragState.draggedItem) return null;

  return (
    <div
      className="fixed pointer-events-none z-50 bg-white border border-gray-300 rounded shadow-lg px-3 py-2"
      style={{
        left: `${position.x + 10}px`,
        top: `${position.y + 10}px`,
        transform: 'translate(0, 0)',
      }}
    >
      <span className="text-sm">{dragState.draggedItem.title}</span>
    </div>
  );
}

