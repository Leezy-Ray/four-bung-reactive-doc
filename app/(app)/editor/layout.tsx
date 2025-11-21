'use client';

import React, { useState, useRef, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { EditorProvider } from './context';
import type { ContentDelta } from '@/types/content';
import { isContentEmpty } from '@/lib/editor/content-utils';
import type { TocItem, DeleteConfirmState } from '@/types/editor';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import { EditorRefSync } from '@/components/editor/EditorRefSync';
import { EditorSidebar } from '@/components/editor/EditorSidebar';
import { EditorHeader } from '@/components/editor/EditorHeader';
import { useEditorData } from '@/hooks/useEditorData';
import { useDocumentPermission } from '@/hooks/useDocumentPermission';
import { useDocumentSave } from '@/hooks/useDocumentSave';
import { useDocumentOperations } from '@/hooks/useDocumentOperations';
import { useItemContentLoader } from '@/hooks/useItemContentLoader';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';
import { updateItemContent } from '@/lib/editor/tree-utils';

export default function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [selectedItem, setSelectedItem] = useState<TocItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState>(null);
  const editorRefFromProvider = useRef<RichTextEditorHandle | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false);

  // 加载编辑器数据
  const { tocItems, setTocItems, userItems, setUserItems } = useEditorData(session?.user?.id);

  // 文档权限管理
  const documentPermission = useDocumentPermission(selectedItem?.documentId);

  // 文档保存逻辑
  const { saveCurrentContent, saveCurrentContentSilently } = useDocumentSave({
    selectedItem,
    editorRef: editorRefFromProvider,
    setSelectedItem,
    setTocItems,
    setUserItems,
    autoSaveEnabled,
  });

  // 文档操作（创建、更新、删除）
  const {
    editingItemId,
    editingTitle,
    setEditingTitle,
    createNewDoc,
    startEditingTitle,
    finishEditingTitle,
    cancelEditingTitle,
    deleteItem: handleDeleteItem,
  } = useDocumentOperations({
    tocItems,
    userItems,
    selectedItem,
    setTocItems,
    setUserItems,
    setSelectedItem,
    saveCurrentContent,
  });

  // 加载目录项内容
  const { loadItemContent } = useItemContentLoader({
    setTocItems,
    setUserItems,
    setSelectedItem,
    tocItems,
    userItems,
  });

  // 处理目录项点击
  const handleItemClick = useCallback(
    async (item: TocItem) => {
      // 切换前，先保存当前编辑的内容
      if (selectedItem && selectedItem.id !== item.id) {
        await saveCurrentContent();
      }

      // 加载内容（如果需要）
      await loadItemContent(item);
    },
    [selectedItem, saveCurrentContent, loadItemContent]
  );

  // 打开删除确认对话框
  const openDeleteConfirm = useCallback((item: TocItem, parentItem?: TocItem) => {
    setDeleteConfirm({ item, parentItem });
  }, []);

  // 关闭删除确认对话框
  const closeDeleteConfirm = useCallback(() => {
    setDeleteConfirm(null);
  }, []);

  // 删除项目（带确认）
  const deleteItem = useCallback(
    async (item: TocItem, parentItem?: TocItem) => {
      await handleDeleteItem(item, parentItem);
      setDeleteConfirm(null);
    },
    [handleDeleteItem]
  );

  // 处理保存（从 EditorProvider 的 onSave）
  const handleSave = useCallback(
    async (content: ContentDelta) => {
      if (!selectedItem) {
        throw new Error('没有选中的文档');
      }

      const isEmpty = isContentEmpty(content);
      const previousIsEmpty = isContentEmpty(selectedItem.content);

      // 如果内容为空，且之前也没有内容，不保存（避免清空已有内容）
      if (isEmpty && previousIsEmpty) {
        return;
      }

      // 保存到数据库
      if (selectedItem.documentId) {
        // 使用 documents API
        const response = await fetch(`/api/documents/${selectedItem.documentId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content }),
        });

        const result = await response.json();
        if (result.success) {
          // 更新 selectedItem
          setSelectedItem({
            ...selectedItem,
            content,
          });

          // 重新加载 nodes（公共目录）和 nodes_user（我的文档）
          const nodesResponse = await fetch('/api/nodes?tree=true&includeContent=false');
          const nodesResult = await nodesResponse.json();
          if (nodesResult.success) {
            // 使用 convertPublicToTocItems 确保 isPublic 属性正确设置
            const { convertPublicToTocItems } = await import('@/hooks/useEditorData');
            setTocItems(convertPublicToTocItems(nodesResult.data));
          }

          const nodesUserResponse = await fetch('/api/nodes-user?tree=true');
          const nodesUserResult = await nodesUserResponse.json();
          if (nodesUserResult.success) {
            setUserItems(nodesUserResult.data || []);
          }
        } else {
          throw new Error(result.error || '保存失败');
        }
      } else {
        // 使用 nodes API（公共目录）
        const response = await fetch(`/api/nodes/${selectedItem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content }),
        });

        const result = await response.json();
        if (result.success) {
          // 更新本地状态
          const updatedItems = updateItemContent(tocItems, selectedItem.id, content);
          setTocItems(updatedItems);

          // 同时更新 selectedItem
          setSelectedItem({
            ...selectedItem,
            content,
          });
        } else {
          throw new Error(result.error || '保存失败');
        }
      }
    },
    [selectedItem, setTocItems, setUserItems, tocItems]
  );

  return (
    <>
      {/* 删除确认对话框 */}
      <DeleteConfirmDialog
        show={!!deleteConfirm}
        itemTitle={deleteConfirm?.item.title || ''}
        hasChildren={!!(deleteConfirm?.item.children && deleteConfirm.item.children.length > 0)}
        onConfirm={() => {
          if (deleteConfirm) {
            deleteItem(deleteConfirm.item, deleteConfirm.parentItem);
          }
        }}
        onCancel={closeDeleteConfirm}
      />

      <div className="flex h-screen bg-gray-50">
        {/* Left Sidebar */}
        <EditorSidebar
          isOpen={isSidebarOpen}
          tocItems={tocItems}
          userItems={userItems}
          selectedItem={selectedItem}
          editingItemId={editingItemId}
          editingTitle={editingTitle}
          onCreateNewDoc={createNewDoc}
          onItemClick={handleItemClick}
          onStartEditing={startEditingTitle}
          onFinishEditing={finishEditingTitle}
          onCancelEditing={cancelEditingTitle}
          onSetEditingTitle={setEditingTitle}
          onDeleteItem={openDeleteConfirm}
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top Bar */}
          <EditorHeader
            isSidebarOpen={isSidebarOpen}
            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
            selectedItemTitle={selectedItem?.title || null}
            documentPermission={documentPermission}
            autoSaveEnabled={autoSaveEnabled}
            onToggleAutoSave={setAutoSaveEnabled}
            onSave={saveCurrentContent}
            session={session}
          />

          {/* Editor Content - takes remaining space */}
          <main className="flex-1 overflow-auto p-4">
            <div className="h-full bg-white rounded-lg shadow p-4">
              {selectedItem ? (
                <EditorProvider
                  key={selectedItem.id}
                  content={selectedItem.content}
                  documentPath={selectedItem.title}
                  documentId={selectedItem.documentId}
                  onSave={handleSave}
                >
                  <EditorRefSync
                    onRefReady={(ref) => {
                      editorRefFromProvider.current = ref;
                    }}
                  />
                  {children}
                </EditorProvider>
              ) : (
                <div className="h-full flex items-center justify-center text-gray-500">
                  <div className="text-center">
                    <p className="text-lg mb-2">📄</p>
                    <p>请选择一个文档进行编辑</p>
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
