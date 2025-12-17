'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import type { Session } from 'next-auth';
import type { DocumentPermission } from '@/types/editor';
import { DocumentSearchDialog } from './DocumentSearchDialog';
import { TrashDialog } from './TrashDialog';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';
interface EditorHeaderProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  selectedItemTitle: string | null;
  documentPermission: DocumentPermission;
  autoSaveEnabled: boolean;
  onToggleAutoSave: (enabled: boolean) => void;
  session: Session | null;
  onSelectDocument?: (documentId: number, isPublic: boolean, nodeId?: number) => void;
  onReloadTree?: (documentType: 'public' | 'private') => void;
  editorRef?: React.RefObject<RichTextEditorHandle | null>;
}

/**
 * 编辑器顶部栏组件
 */
export function EditorHeader({
  isSidebarOpen,
  onToggleSidebar,
  selectedItemTitle,
  documentPermission,
  session,
  onSelectDocument,
  onReloadTree,
}: EditorHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);

  const handleSelectDocument = (documentId: number, isPublic: boolean, nodeId?: number) => {
    if (onSelectDocument) {
      onSelectDocument(documentId, isPublic, nodeId);
    }
  };

  // 处理撤销操作 - 直接模拟 Ctrl+Z (Windows/Linux) 或 Cmd+Z (Mac) 键盘事件
  const handleUndo = () => {
    try {
      // 查找 Quill 编辑器容器
      const quillEditor = document.querySelector('.ql-editor') as HTMLElement;
      
      // 如果找到了编辑器，先聚焦到编辑器，然后触发撤销事件
      if (quillEditor) {
        quillEditor.focus();
        // 等待一小段时间确保聚焦完成后再触发事件
        setTimeout(() => {
          triggerUndoEvent(quillEditor);
        }, 10);
      } else {
        // 如果没找到编辑器，使用当前活动元素
        const targetElement = document.activeElement || document.body;
        triggerUndoEvent(targetElement as HTMLElement);
      }
    } catch (error) {
      // 静默处理错误
    }
  };

  // 触发撤销事件的辅助函数
  const triggerUndoEvent = (targetElement: HTMLElement) => {
    try {
      // 检测是否为 Mac 系统
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      
      // 创建并触发撤销键盘事件
      const eventOptions = {
        key: 'z',
        code: 'KeyZ',
        ctrlKey: !isMac, // Windows/Linux 使用 Ctrl
        metaKey: isMac,  // Mac 使用 Cmd
        bubbles: true,
        cancelable: true,
        shiftKey: false,
        altKey: false,
      };
      
      const event = new KeyboardEvent('keydown', eventOptions);
      targetElement.dispatchEvent(event);
    } catch (error) {
      // 静默处理错误
    }
  };

  // 处理复制页面内容
  const handleCopyContent = async () => {
    try {
      // 通过全局 Quill 实例获取内容（最可靠的方法）
      const { getGlobalQuillInstance } = await import('@/lib/quill/utils/quill-instance');
      const quillInstance = getGlobalQuillInstance();
      
      if (!quillInstance || typeof quillInstance.getContents !== 'function') {
        return;
      }

      const delta = quillInstance.getContents();
      if (!delta || !delta.ops || delta.ops.length === 0) {
        return;
      }

      // 转换为 ContentDelta 格式
      const content = {
        ops: delta.ops.map((op: any) => ({
          insert: op.insert,
          attributes: op.attributes,
        })),
      };

      const deltaJson = JSON.stringify(content, null, 2);

      // 使用现代 Clipboard API
      await navigator.clipboard.writeText(deltaJson);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch {
      // 静默处理错误
    }
  };

  return (
    <>
      <header className="bg-white border-b border-gray-200 p-4 flex items-center justify-between">
        <div className="flex items-center">
          <button
            onClick={onToggleSidebar}
            className="mr-4 p-2 rounded-md hover:bg-gray-100 transition-colors flex items-center justify-center"
            title={isSidebarOpen ? '隐藏目录' : '显示目录'}
          >
            {isSidebarOpen ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-gray-700"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-gray-700"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            )}
          </button>
          <h1 className="text-xl font-bold">
            {selectedItemTitle || '文档编辑器'}
          </h1>

          {/* 权限状态显示 */}
          {selectedItemTitle && documentPermission !== null && (
            <div className="ml-4 flex items-center">
              <span
                className={`px-3 py-1 rounded-md text-sm font-medium ${
                  documentPermission === 'edit'
                    ? 'bg-green-100 text-green-800'
                    : documentPermission === 'view'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-gray-100 text-gray-800'
                }`}
              >
                {documentPermission === 'edit'
                  ? '编辑权限'
                  : documentPermission === 'view'
                    ? '查看权限'
                    : '无权限'}
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center space-x-4">
          {/* 撤销按钮 */}
          <button
            onClick={handleUndo}
            className={`flex items-center space-x-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              documentPermission === 'view' || documentPermission === 'none'
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-gray-500 hover:bg-gray-600 text-white'
            }`}
            title="撤销 (Ctrl+Z)"
            disabled={documentPermission === 'view' || documentPermission === 'none'}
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
            >
              <path d="M3 7v6h6" />
              <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
            </svg>
            <span>撤销</span>
          </button>
          {/* 搜索按钮 */}
          <button
            onClick={() => setSearchOpen(true)}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm font-medium transition-colors"
            title="搜索文档 (Ctrl+K)"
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
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <span>搜索</span>
          </button>
          {/* 复制按钮 */}
          <button
            onClick={handleCopyContent}
            className={`flex items-center space-x-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              copySuccess
                ? 'bg-green-500 hover:bg-green-600 text-white'
                : 'bg-indigo-500 hover:bg-indigo-600 text-white'
            }`}
            title="复制页面内容 (JSON Delta)"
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
            >
              {copySuccess ? (
                <>
                  <path d="M20 6L9 17l-5-5" />
                </>
              ) : (
                <>
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </>
              )}
            </svg>
            <span>{copySuccess ? '已复制' : '复制'}</span>
          </button>
          {/* 回收站按钮 */}
          <button
            onClick={() => setTrashOpen(true)}
            className="flex items-center space-x-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-md text-sm font-medium transition-colors"
            title="回收站"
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
            >
              <path d="M3 6h18" />
              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
            </svg>
            <span>回收站</span>
          </button>
        {/* 自动保存开关
        <div className="flex items-center space-x-2">
          <label className="flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={autoSaveEnabled}
              onChange={(e) => onToggleAutoSave(e.target.checked)}
              className="sr-only"
            />
            <div
              className={`relative w-11 h-6 rounded-full transition-colors ${
                autoSaveEnabled ? 'bg-blue-500' : 'bg-gray-300'
              }`}
            >
              <div
                className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                  autoSaveEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </div>
            <span className="ml-2 text-sm text-gray-700">
              自动保存 {autoSaveEnabled && '(每5秒)'}
            </span>
          </label>
        </div> */}

        {/* 管理员权限管理链接 */}
        {session?.user?.role === 'admin' && (
          <Link
            href="/admin/permissions"
            className="bg-purple-500 hover:bg-purple-600 text-white px-4 py-2 rounded-md text-sm font-medium"
          >
            权限管理
          </Link>
        )}

        <span className="text-sm text-gray-500">{session?.user?.email}</span>
       
          <button
            onClick={() => signOut({ callbackUrl: '/login' })}
            className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded-md text-sm"
          >
            退出登录
          </button>
        </div>
      </header>

      {/* 搜索对话框 */}
      <DocumentSearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectDocument={handleSelectDocument}
      />
      {/* 回收站对话框 */}
      <TrashDialog
        open={trashOpen}
        onClose={() => setTrashOpen(false)}
        onRestore={(documentType) => {
          // 根据文档类型刷新对应的目录树
          if (onReloadTree) {
            onReloadTree(documentType);
          }
        }}
      />
    </>
  );
}

