'use client';

import React from 'react';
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
}: TocItemProps) {
  const hasChildren = item.children && item.children.length > 0;
  const isEditing = editingItemId === item.id;
  const isSelected = selectedItem?.id === item.id;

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

  return (
    <div className="ml-4">
      <div
        className={`group flex items-center justify-between px-2 py-1 rounded hover:bg-gray-100 cursor-pointer ${
          isSelected ? 'bg-blue-100' : ''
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
            />
          ))}
        </div>
      )}
    </div>
  );
}

