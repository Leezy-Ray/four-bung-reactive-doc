'use client';

import React from 'react';
import type { TocItem } from '@/types/editor';
import { TocItemComponent } from './TocItem';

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
}: EditorSidebarProps) {
  if (!isOpen) return null;

  return (
    <div className="h-full w-full bg-white border-r border-gray-200 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-gray-200 flex-shrink-0">
        <h2 className="text-lg font-semibold mb-2">目录</h2>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {/* 公共目录部分 */}
        <div className="mb-4">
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

          <nav>
            {/* 公共目录内容（使用 nodes 表） */}
            {tocItems.length > 0 && (
              <div>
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
                    />
                  ))}
              </div>
            )}
          </nav>
        </div>

        {/* 私有目录部分 */}
        <div>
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

          <nav>
            {/* 私有目录内容（使用 nodes_user 表，格式和 nodes 表一样） */}
            {userItems.length > 0 && (
              <div>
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
                    />
                  ))}
              </div>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}

