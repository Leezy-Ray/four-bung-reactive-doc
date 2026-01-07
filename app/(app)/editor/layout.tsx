'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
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

const SIDEBAR_MIN_WIDTH = 200; // 最小宽度（像素）
const SIDEBAR_DEFAULT_WIDTH = 320; // 默认宽度（像素）

export default function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const [selectedItem, setSelectedItem] = useState<TocItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState>(null);
  const editorRefFromProvider = useRef<RichTextEditorHandle | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false); // 默认关闭自动保存，使用防抖保存策略
  const [loadError, setLoadError] = useState<{ message: string; status?: number } | null>(null);

  // 加载编辑器数据
  const { tocItems, setTocItems, userItems, setUserItems, error: dataError, loading: dataLoading } = useEditorData(session?.user?.id);

  // 文档权限管理
  const documentPermission = useDocumentPermission(selectedItem?.documentId);

  // 文档保存逻辑
  const { saveCurrentContent, saveCurrentContentSilently, debounceSave } = useDocumentSave({
    selectedItem,
    editorRef: editorRefFromProvider,
    setSelectedItem,
    setTocItems,
    setUserItems,
    autoSaveEnabled,
  });

  // 文档操作（创建、更新、删除、移动）
  const {
    editingItemId,
    editingTitle,
    setEditingTitle,
    createNewDoc,
    startEditingTitle,
    finishEditingTitle,
    cancelEditingTitle,
    deleteItem: handleDeleteItem,
    moveItem: handleMoveItem,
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
      // 如果点击的是当前选中的文档，不执行任何操作
      // 同时检查 id 和 documentId，因为搜索选择的文档可能 id 不同但 documentId 相同
      if (selectedItem) {
        if (selectedItem.id === item.id) {
          return;
        }
        // 如果 documentId 相同，也认为是同一个文档
        if (selectedItem.documentId && item.documentId && 
            selectedItem.documentId === item.documentId) {
          return;
        }
      }

      // 如果切换文档，需要先保存并断开旧的 WebSocket 连接
      if (selectedItem && selectedItem.id !== item.id && editorRefFromProvider.current) {
        try {
          // 检查是否有 saveAndDisconnect 方法
          if ('saveAndDisconnect' in editorRefFromProvider.current && 
              typeof (editorRefFromProvider.current as any).saveAndDisconnect === 'function') {
            // 保存并断开旧的 WebSocket 连接（等待保存完成）
            await (editorRefFromProvider.current as any).saveAndDisconnect();
          } else {
            // 如果没有 saveAndDisconnect 方法，只保存内容
            await saveCurrentContent();
            // 等待保存完成
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        } catch (error) {
          console.error('切换文档时保存失败:', error);
          // 即使保存失败，也继续切换文档，但记录错误
        }
      }

      // 等待一小段时间，确保旧的连接完全断开
      await new Promise(resolve => setTimeout(resolve, 200));

      // 清除之前的加载错误
      setLoadError(null);

      // 加载新文档内容（这会触发新的 WebSocket 连接）
      const result = await loadItemContent(item);
      
      // 处理加载错误
      if (!result.success && result.error) {
        setLoadError({ message: result.error, status: result.status });
      }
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

      // 检查权限：如果是查看权限，不允许保存
      if (selectedItem.documentId && documentPermission === 'view') {
        console.warn('只有查看权限，不允许保存');
        return; // 静默返回，不抛出错误
      }

      const isEmpty = isContentEmpty(content);
      const previousIsEmpty = isContentEmpty(selectedItem.content);

      // 如果内容为空，且之前也没有内容，不保存（避免清空已有内容）
      if (isEmpty && previousIsEmpty) {
        return;
      }

      // 保存到数据库
      if (selectedItem.documentId) {
        const timestamp = new Date().toISOString();
        const logPrefix = `[SAVE_DOC] [${timestamp}]`;
        const contentStr = JSON.stringify(content);
        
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

          // 优化：移除立即重新加载目录树，因为 useDocumentSave 已经有防抖的重新加载逻辑
          // 这样可以避免重复请求，减少网络开销
          // 目录树会在 useDocumentSave 的防抖逻辑中自动更新（延迟300ms）
        } else {
          console.error(`${logPrefix} 保存失败:`, result.error);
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
    [selectedItem, setTocItems, setUserItems, tocItems, documentPermission]
  );

  // 高亮图表（根据 metricId）- 使用 CSS 动画，直接通过 DOM 查找
  const highlightChartByMetricId = useCallback((metricId: number) => {
    // 直接通过 DOM 查找图表元素，不依赖 Quill 实例
    const findAndHighlightChart = (retries = 0, maxRetries = 50) => {
      // 在整个文档中查找图表元素（不依赖 Quill 实例）
      const chartElements = document.querySelectorAll(
        `[data-chart-metric-id="${metricId}"]`
      );
      
      if (chartElements.length === 0) {
        if (retries < maxRetries) {
          setTimeout(() => findAndHighlightChart(retries + 1, maxRetries), 200);
        } else {
          console.warn(`未找到 metricId 为 ${metricId} 的图表`);
        }
        return;
      }
      
      // 定位到第一个匹配的图表
      const targetChart = chartElements[0] as HTMLElement;
      
      // 平滑滚动到图表位置
      targetChart.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'nearest',
      });
      
      // 等待滚动完成后添加高亮类
      setTimeout(() => {
        // 保存原始样式
        const originalStyle = targetChart.getAttribute('style') || '';
        
        // 添加高亮 CSS 类
        targetChart.classList.add('highlight-chart');
        
        // 同时添加内联样式作为备选（确保样式生效）
        targetChart.setAttribute('style', `${originalStyle}; border: 2px solid rgba(59, 130, 246, 0.5) !important; border-radius: 8px !important; background-color: rgba(59, 130, 246, 0.1) !important; box-shadow: 0 0 20px rgba(59, 130, 246, 0.3) !important;`);
        
        // 2 秒后移除高亮类并恢复原始样式
        setTimeout(() => {
          targetChart.classList.remove('highlight-chart');
          // 恢复原始样式
          if (originalStyle) {
            targetChart.setAttribute('style', originalStyle);
          } else {
            targetChart.removeAttribute('style');
          }
        }, 2000);
      }, 300);
    };
    
    // 开始查找并高亮
    findAndHighlightChart();
  }, []);

  // 处理拖拽开始
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  // 处理拖拽
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;

      const newWidth = e.clientX;
      if (newWidth >= SIDEBAR_MIN_WIDTH) {
        setSidebarWidth(newWidth);
      } else {
        setSidebarWidth(SIDEBAR_MIN_WIDTH);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing]);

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
        {isSidebarOpen && (
          <>
            <div
              ref={sidebarRef}
              style={{ width: `${sidebarWidth}px`, minWidth: `${SIDEBAR_MIN_WIDTH}px` }}
              className="relative shrink-0 h-full overflow-x-hidden"
            >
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
                onMoveItem={handleMoveItem}
                onCancelEditing={cancelEditingTitle}
                onSetEditingTitle={setEditingTitle}
                onDeleteItem={openDeleteConfirm}
              />
            </div>
            {/* 拖拽分隔条 */}
            <div
              onMouseDown={handleMouseDown}
              className={`w-1 h-full bg-gray-300 hover:bg-blue-500 cursor-col-resize shrink-0 transition-colors ${
                isResizing ? 'bg-blue-500' : ''
              }`}
              style={{ touchAction: 'none' }}
            />
          </>
        )}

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
            session={session}
            onReloadTree={async (documentType: 'public' | 'private') => {
              try {
                if (documentType === 'public') {
                  // 重新加载公共目录
                  const nodesResponse = await fetch('/api/nodes?tree=true&includeContent=false');
                  const nodesResult = await nodesResponse.json();
                  if (nodesResult.success) {
                    const { convertPublicToTocItems } = await import('@/hooks/useEditorData');
                    setTocItems(convertPublicToTocItems(nodesResult.data));
                  }
                } else {
                  // 重新加载私有目录
                  const nodesUserResponse = await fetch('/api/nodes-user?tree=true&includeContent=false');
                  const nodesUserResult = await nodesUserResponse.json();
                  if (nodesUserResult.success) {
                    const { convertToTocItems } = await import('@/hooks/useEditorData');
                    setUserItems(convertToTocItems(nodesUserResult.data || []));
                  }
                }
              } catch (error) {
                console.error('Error reloading tree:', error);
              }
            }}
            onSelectDocument={async (documentId, isPublic, metricId) => {
              // 防止重复加载：如果当前选中的文档就是目标文档，直接返回
              if (selectedItem && selectedItem.documentId === documentId) {
                // 检查是否是公共文档
                if (isPublic && selectedItem.isPublic === true) {
                  // 即使文档相同，如果有 metricId，也需要定位图表
                  if (metricId) {
                    setTimeout(() => {
                      highlightChartByMetricId(metricId);
                    }, 500);
                  }
                  return;
                }
                // 检查是否是私有文档
                if (!isPublic && selectedItem.isPublic !== true) {
                  // 即使文档相同，如果有 metricId，也需要定位图表
                  if (metricId) {
                    setTimeout(() => {
                      highlightChartByMetricId(metricId);
                    }, 500);
                  }
                  return;
                }
              }

              // 根据 documentId 和 isPublic 查找对应的 TocItem
              const findItemByDocumentId = (items: TocItem[]): TocItem | null => {
                for (const item of items) {
                  if (item.documentId === documentId) {
                    // 检查是否是公共文档
                    if (isPublic && item.isPublic === true) {
                      return item;
                    }
                    // 检查是否是私有文档
                    if (!isPublic && item.isPublic !== true) {
                      return item;
                    }
                  }
                  if (item.children) {
                    const found = findItemByDocumentId(item.children);
                    if (found) return found;
                  }
                }
                return null;
              };

              // 在公共文档和私有文档中查找
              const foundItem = findItemByDocumentId(tocItems) || findItemByDocumentId(userItems);
              
              if (foundItem) {
                // 如果找到了，使用 handleItemClick 来加载（它会处理保存和断开连接）
                await handleItemClick(foundItem);
                // 如果有 metricId，在文档加载后定位并高亮图表
                if (metricId) {
                  setTimeout(() => {
                    highlightChartByMetricId(metricId);
                  }, 1000); // 等待文档加载完成
                }
              } else {
                // 如果没找到，创建一个临时的 TocItem 来加载文档
                // 对于公共文档，需要通过 documentId 查找 nodeId
                let tempItemId = documentId;
                if (isPublic) {
                  // 对于公共文档，需要通过 documentId 查找 nodeId
                  try {
                    const nodeResponse = await fetch(`/api/nodes/${documentId}`);
                    const nodeResult = await nodeResponse.json();
                    if (nodeResult.success && nodeResult.data && nodeResult.data.id) {
                      tempItemId = nodeResult.data.id; // 使用 nodeId
                    }
                  } catch (e) {
                    console.warn('Failed to find nodeId by documentId, using documentId as id:', e);
                  }
                }
                
                const tempItem: TocItem = {
                  id: tempItemId,
                  title: '加载中...',
                  level: 1,
                  documentId,
                  isPublic: isPublic ? true : undefined,
                };
                // 使用 handleItemClick 来加载（它会处理保存和断开连接）
                await handleItemClick(tempItem);
                // 如果有 metricId，在文档加载后定位并高亮图表
                if (metricId) {
                  setTimeout(() => {
                    highlightChartByMetricId(metricId);
                  }, 1000); // 等待文档加载完成
                }
              }
            }}
          />

          {/* Editor Content - takes remaining space */}
          <main className="flex-1 overflow-auto p-4">
            <div className="h-full bg-white rounded-lg shadow p-4">
              {/* 显示数据加载错误 */}
              {dataError && dataError.status === 403 && (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center max-w-md">
                    <p className="text-6xl mb-6">🔒</p>
                    <p className="text-2xl font-semibold text-gray-800 mb-3">无权限访问</p>
                    <p className="text-gray-500 mb-4">{dataError.message}</p>
                    <p className="text-sm text-gray-400">请联系管理员获取访问权限</p>
                  </div>
                </div>
              )}
              {dataError && dataError.status === 401 && (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center max-w-md">
                    <p className="text-6xl mb-6">🔑</p>
                    <p className="text-2xl font-semibold text-gray-800 mb-3">请先登录</p>
                    <p className="text-gray-500 mb-4">您需要登录才能访问此内容</p>
                    <a 
                      href="/login" 
                      className="inline-block px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                    >
                      去登录
                    </a>
                  </div>
                </div>
              )}
              {dataError && dataError.status !== 403 && dataError.status !== 401 && (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center max-w-md">
                    <p className="text-6xl mb-6">⚠️</p>
                    <p className="text-2xl font-semibold text-gray-800 mb-3">加载失败</p>
                    <p className="text-gray-500 mb-4">{dataError.message}</p>
                    <button 
                      onClick={() => window.location.reload()}
                      className="inline-block px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                    >
                      重新加载
                    </button>
                  </div>
                </div>
              )}
              {/* 显示文档加载权限错误（点击单个文档时的 403） */}
              {!dataError && loadError && loadError.status === 403 && (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center max-w-md">
                    <p className="text-6xl mb-6">🔒</p>
                    <p className="text-2xl font-semibold text-gray-800 mb-3">无权限访问</p>
                    <p className="text-gray-500 mb-4">{loadError.message}</p>
                    <p className="text-sm text-gray-400">请联系管理员获取访问权限</p>
                  </div>
                </div>
              )}
              {!dataError && loadError && loadError.status === 401 && (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center max-w-md">
                    <p className="text-6xl mb-6">🔑</p>
                    <p className="text-2xl font-semibold text-gray-800 mb-3">请先登录</p>
                    <p className="text-gray-500 mb-4">{loadError.message}</p>
                    <a 
                      href="/login" 
                      className="inline-block px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                    >
                      去登录
                    </a>
                  </div>
                </div>
              )}
              {/* 正常内容显示 */}
              {!dataError && !loadError && selectedItem ? (
                // 检查权限：只有对于有 documentId 的文档才进行权限检查
                selectedItem.documentId && documentPermission === 'none' ? (
                  // 有 documentId 但无权限，显示无权限提示
                  <div className="h-full flex items-center justify-center text-gray-500">
                    <div className="text-center">
                      <p className="text-4xl mb-4">🔒</p>
                      <p className="text-xl font-semibold mb-2">无权限访问</p>
                      <p className="text-gray-400">您没有权限查看此文档内容</p>
                    </div>
                  </div>
                ) : selectedItem.documentId && documentPermission === null ? (
                  // 有 documentId 但权限还在加载中
                  <div className="h-full flex items-center justify-center text-gray-500">
                    <div className="text-center">
                      <p className="text-lg mb-2">⏳</p>
                      <p>正在检查权限...</p>
                    </div>
                  </div>
                ) : (
                  // 有权限（edit 或 view），或者没有 documentId（不需要权限检查），显示编辑器
                  <>
                    {(() => {
                      const contentStr = selectedItem.content ? JSON.stringify(selectedItem.content) : 'null';
                      const logPrefix = `[EDITOR_PROVIDER] [${new Date().toISOString()}]`;
                      return null;
                    })()}
                    <EditorProvider
                      key="editor-provider" // 使用固定的 key，让编辑器实例持久化
                      content={selectedItem.content}
                      documentPath={selectedItem.title}
                      documentId={selectedItem.documentId}
                      itemId={selectedItem.documentId ? undefined : selectedItem.id}
                      onSave={handleSave}
                      onTextChange={debounceSave}
                      readonly={selectedItem.documentId ? documentPermission === 'view' : false}
                    >
                      <EditorRefSync
                        onRefReady={(ref) => {
                          editorRefFromProvider.current = ref;
                        }}
                      />
                      {children}
                    </EditorProvider>
                  </>
                )
              ) : !dataError && !loadError && (
                <div className="h-full flex items-center justify-center text-gray-500">
                  <div className="text-center">
                    {dataLoading ? (
                      <>
                        <p className="text-lg mb-2">⏳</p>
                        <p>加载中...</p>
                      </>
                    ) : (
                      <>
                        <p className="text-lg mb-2">📄</p>
                        <p>请选择一个文档进行编辑</p>
                      </>
                    )}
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
