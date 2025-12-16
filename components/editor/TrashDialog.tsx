'use client';

import React, { useState, useEffect } from 'react';

interface TrashItem {
  trash: {
    id: number;
    documentId: number;
    documentType: 'public' | 'private';
    nodeId: number | null;
    nodeType: 'public' | 'private' | null;
    deletedBy: number;
    deletedAt: Date | string;
    originalPath: string | null;
    originalParentId: number | null;
    documentTitle: string | null;
  };
  deletedByUser: {
    id: number;
    email: string;
    name: string | null;
  } | null;
  childCount: number;
  childTitles: string[];
}

interface TrashDialogProps {
  open: boolean;
  onClose: () => void;
  onRestore?: (documentType: 'public' | 'private') => void;
}

export function TrashDialog({ open, onClose, onRestore }: TrashDialogProps) {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'public' | 'private'>('all');
  const [restoringId, setRestoringId] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      fetchTrashItems();
    }
  }, [open, filter]);

  const fetchTrashItems = async () => {
    setLoading(true);
    try {
      const type = filter === 'all' ? undefined : filter;
      const url = type ? `/api/trash?type=${type}` : '/api/trash';
      const response = await fetch(url);
      const result = await response.json();
      
      if (result.success) {
        setItems(result.data);
      }
    } catch (error) {
      console.error('Error fetching trash items:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async (trashId: number) => {
    setRestoringId(trashId);
    try {
      const response = await fetch('/api/trash', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ trashId }),
      });
      
      const result = await response.json();
      
      if (result.success) {
        // 获取当前项的文档类型
        const currentItem = items.find(item => item.trash.id === trashId);
        const documentType = currentItem?.trash.documentType || 'public';
        
        // 刷新列表
        await fetchTrashItems();
        // 通知父组件，传递文档类型
        if (onRestore) {
          onRestore(documentType);
        }
      } else {
        alert('恢复失败：' + result.error);
      }
    } catch (error) {
      console.error('Error restoring document:', error);
      alert('恢复失败，请稍后重试');
    } finally {
      setRestoringId(null);
    }
  };

  const formatDate = (date: Date | string) => {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0  bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[80vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold">回收站</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6L6 18" />
              <path d="M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 筛选器 */}
        <div className="flex items-center space-x-4 p-4 border-b border-gray-200">
          <span className="text-sm font-medium text-gray-700">类型筛选：</span>
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              filter === 'all'
                ? 'bg-blue-500 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            全部
          </button>
          <button
            onClick={() => setFilter('public')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              filter === 'public'
                ? 'bg-blue-500 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            公有文档
          </button>
          <button
            onClick={() => setFilter('private')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              filter === 'private'
                ? 'bg-blue-500 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            私有文档
          </button>
        </div>

        {/* 内容区域 */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-gray-500">加载中...</div>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="64"
                height="64"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-gray-400 mb-4"
              >
                <path d="M3 6h18" />
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
              </svg>
              <p className="text-gray-500 text-lg">回收站为空</p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.trash.id}
                  className={`flex items-center justify-between p-4 border rounded-lg transition-colors ${
                    item.childCount > 0
                      ? 'border-orange-300 bg-orange-50 hover:bg-orange-100'
                      : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${
                          item.trash.documentType === 'public'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                      >
                        {item.trash.documentType === 'public' ? '公有' : '私有'}
                      </span>
                      <h3 className="font-medium text-gray-900">
                        {item.trash.documentTitle || '未命名文档'}
                      </h3>
                      {item.childCount > 0 && (
                        <span className="px-2 py-1 rounded text-xs font-medium bg-orange-200 text-orange-800 flex items-center space-x-1">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                            <polyline points="22 4 12 14.01 9 11.01" />
                          </svg>
                          <span>包含 {item.childCount} 个子文档</span>
                        </span>
                      )}
                    </div>
                    {item.trash.originalPath && (
                      <p className="text-sm text-gray-500 mb-1">
                        路径：{item.trash.originalPath}
                      </p>
                    )}
                    {item.childCount > 0 && (
                      <div className="text-sm text-orange-600 mb-1 font-medium">
                        <p className="mb-1">
                          ⚠️ 还原此文档将同时还原其下的 {item.childCount} 个子文档：
                        </p>
                        <ul className="list-disc list-inside ml-2 space-y-0.5">
                          {item.childTitles.map((title, index) => (
                            <li key={index} className="text-xs">
                              {title}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <p className="text-xs text-gray-400">
                      删除时间：{formatDate(item.trash.deletedAt)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRestore(item.trash.id)}
                    disabled={restoringId === item.trash.id}
                    className={`ml-4 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                      restoringId === item.trash.id
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : item.childCount > 0
                        ? 'bg-orange-500 hover:bg-orange-600 text-white'
                        : 'bg-green-500 hover:bg-green-600 text-white'
                    }`}
                    title={item.childCount > 0 ? `还原此文档及其 ${item.childCount} 个子文档` : '还原文档'}
                  >
                    {restoringId === item.trash.id ? '恢复中...' : '还原'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

