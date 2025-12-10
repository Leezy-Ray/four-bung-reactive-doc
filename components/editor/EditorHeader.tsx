'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import type { Session } from 'next-auth';
import type { DocumentPermission } from '@/types/editor';
import { DocumentSearchDialog } from './DocumentSearchDialog';

interface EditorHeaderProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  selectedItemTitle: string | null;
  documentPermission: DocumentPermission;
  autoSaveEnabled: boolean;
  onToggleAutoSave: (enabled: boolean) => void;
  session: Session | null;
  onSelectDocument?: (documentId: number, isPublic: boolean, nodeId?: number) => void;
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
}: EditorHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);

  const handleSelectDocument = (documentId: number, isPublic: boolean, nodeId?: number) => {
    if (onSelectDocument) {
      onSelectDocument(documentId, isPublic, nodeId);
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
    </>
  );
}

