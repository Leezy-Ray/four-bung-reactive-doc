'use client';

import React from 'react';

interface DeleteConfirmDialogProps {
  show: boolean;
  itemTitle: string;
  hasChildren: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * 删除确认弹窗组件
 * 显示删除确认消息，样式与 SaveNotification 一致（无背景遮罩，浮动弹窗）
 */
export default function DeleteConfirmDialog({
  show,
  itemTitle,
  hasChildren,
  onConfirm,
  onCancel,
}: DeleteConfirmDialogProps) {
  if (!show) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center pointer-events-none" style={{ zIndex: 9999 }} onClick={onCancel}>
      {/* 居中的浮动弹窗 - 无背景遮罩 */}
      <div
        className="relative bg-white rounded-lg shadow-2xl p-6 max-w-md w-full mx-4 transform transition-all pointer-events-auto"
        style={{
          animation: 'fadeInScale 0.2s ease-out',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center mb-4">
          <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center mr-3">
            <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-red-800">删除文件</h3>
        </div>
        <p className="text-gray-700 mb-6 whitespace-pre-line">
          {hasChildren
            ? `确定要删除文件"${itemTitle}"及其所有子文件吗？\n\n此操作不可撤销。`
            : `确定要删除文件"${itemTitle}"吗？\n\n此操作不可撤销。`}
        </p>
        <div className="flex justify-end space-x-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-md text-gray-700 transition-colors"
          >
            取消
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 bg-red-500 hover:bg-red-600 rounded-md text-white transition-colors"
          >
            确认删除
          </button>
        </div>
      </div>
    </div>
  );
}


