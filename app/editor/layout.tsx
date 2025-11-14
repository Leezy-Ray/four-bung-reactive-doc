'use client';

import React, { useState, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { EditorProvider, useEditor } from './context';
import type { ContentDelta } from '@/types/content';
import { emptyDelta } from '@/types/content';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';

// 用于同步 editorRef 的组件
function EditorRefSync({ onRefReady }: { onRefReady: (ref: RichTextEditorHandle | null) => void }) {
  const { editorRef } = useEditor();
  
  useEffect(() => {
    if (editorRef) {
      onRefReady(editorRef.current);
      
      // 监听 editorRef 的变化
      const checkRef = () => {
        if (editorRef.current) {
          onRefReady(editorRef.current);
        }
      };
      
      // 定期检查（因为 ref 可能在稍后才设置）
      const interval = setInterval(checkRef, 100);
      return () => clearInterval(interval);
    }
  }, [editorRef, onRefReady]);
  
  return null;
}

// 定义目录项类型
type TocItem = {
  id: number;
  title: string;
  level: number;
  isDirectory: boolean; // 是否为目录
  content?: ContentDelta | null; // 文档内容（Delta JSON 格式），目录不应该有 content
  children?: TocItem[]; // 子项
};

// 递归查找第一个文档（非目录）
const findFirstDocument = (items: TocItem[]): TocItem | null => {
  for (const item of items) {
    // 如果不是目录，返回它
    if (!item.isDirectory) {
      return item;
    }
    
    // 如果是目录，递归查找子项
    if (item.children && item.children.length > 0) {
      const found = findFirstDocument(item.children);
      if (found) {
        return found;
      }
    }
  }
  
  // 没有找到文档
  return null;
};

export default function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [selectedItem, setSelectedItem] = useState<TocItem | null>(null);
  const [selectedDirectory, setSelectedDirectory] = useState<TocItem | null>(null); // 当前选中的目录（用于显示提示信息）
  const [editingItemId, setEditingItemId] = useState<number | null>(null); // 正在编辑标题的项目ID
  const [editingTitle, setEditingTitle] = useState<string>(''); // 正在编辑的标题
  const [deleteConfirm, setDeleteConfirm] = useState<{ item: TocItem; parentItem?: TocItem } | null>(null); // 删除确认对话框
  const editorRefFromProvider = useRef<RichTextEditorHandle | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 目录数据（从数据库加载）
  const [tocItems, setTocItems] = useState<TocItem[]>([]);
  
  // 从数据库加载节点树
  useEffect(() => {
    const loadNodes = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/nodes?tree=true');
        const result = await response.json();
        if (result.success) {
          setTocItems(result.data);
        } else {
          console.error('Failed to load nodes:', result.error);
        }
      } catch (error) {
        console.error('Error loading nodes:', error);
      } finally {
        setLoading(false);
      }
    };
    
    loadNodes();
  }, []);

  // 保存当前编辑的内容到数据库
  const saveCurrentContent = async () => {
    if (selectedItem && !selectedItem.isDirectory && editorRefFromProvider.current) {
      const currentContent = editorRefFromProvider.current.getContent();
      
      try {
        // 更新节点内容到数据库
        const response = await fetch(`/api/nodes/${selectedItem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: currentContent }),
        });
        
        const result = await response.json();
        if (result.success) {
          // 更新本地状态
          const updateItems = (items: TocItem[]): TocItem[] => {
            return items.map(i => {
              if (i.id === selectedItem.id) {
                return {
                  ...i,
                  content: currentContent
                };
              }
              if (i.children) {
                return {
                  ...i,
                  children: updateItems(i.children)
                };
              }
              return i;
            });
          };
          setTocItems(updateItems(tocItems));
        } else {
          console.error('Failed to save content:', result.error);
        }
      } catch (error) {
        console.error('Error saving content:', error);
      }
    }
  };

  // 更新项目标题（同步到数据库）
  const updateItemTitle = async (itemId: number, newTitle: string) => {
    try {
      const response = await fetch(`/api/nodes/${itemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTitle }),
      });
      
      const result = await response.json();
      if (result.success) {
        // 重新加载节点树以获取最新数据（包括路径更新）
        const treeResponse = await fetch('/api/nodes?tree=true');
        const treeResult = await treeResponse.json();
        if (treeResult.success) {
          setTocItems(treeResult.data);
          
          // 同步更新 selectedItem 和 selectedDirectory
          const findNode = (nodes: TocItem[]): TocItem | null => {
            for (const node of nodes) {
              if (node.id === itemId) return node;
              if (node.children) {
                const found = findNode(node.children);
                if (found) return found;
              }
            }
            return null;
          };
          
          const updatedNode = findNode(treeResult.data);
          if (updatedNode) {
            if (selectedItem && selectedItem.id === itemId) {
              setSelectedItem(updatedNode);
            }
            if (selectedDirectory && selectedDirectory.id === itemId) {
              setSelectedDirectory(updatedNode);
            }
          }
        }
      } else {
        console.error('Failed to update title:', result.error);
        alert(result.error || '更新标题失败');
      }
    } catch (error) {
      console.error('Error updating title:', error);
    }
  };

  // 开始编辑标题
  const startEditingTitle = (item: TocItem) => {
    setEditingItemId(item.id);
    setEditingTitle(item.title);
  };

  // 完成编辑标题
  const finishEditingTitle = () => {
    if (editingItemId !== null && editingTitle.trim()) {
      updateItemTitle(editingItemId, editingTitle.trim());
    }
    setEditingItemId(null);
    setEditingTitle('');
  };

  // 取消编辑标题
  const cancelEditingTitle = () => {
    setEditingItemId(null);
    setEditingTitle('');
  };

  // 递归删除目录下的所有文档
  const deleteDirectoryDocuments = (directory: TocItem): TocItem => {
    if (!directory.children) {
      return { ...directory, children: [] };
    }
    
    // 只保留目录，删除所有文档
    const filteredChildren = directory.children
      .filter(child => child.isDirectory)
      .map(child => deleteDirectoryDocuments(child)); // 递归处理子目录
    
    return {
      ...directory,
      children: filteredChildren
    };
  };

  // 删除项目（同步到数据库）
  const deleteItem = async (itemToDelete: TocItem, parentItem?: TocItem) => {
    await saveCurrentContent();
    
    try {
      // 从数据库删除节点
      const response = await fetch(`/api/nodes?id=${itemToDelete.id}`, {
        method: 'DELETE',
      });
      
      const result = await response.json();
      if (!result.success) {
        console.error('Failed to delete node:', result.error);
        return;
      }
    } catch (error) {
      console.error('Error deleting node:', error);
      return;
    }
    
    if (itemToDelete.isDirectory) {
      // 删除目录：删除目录下的所有文档
      const updateItems = (items: TocItem[]): TocItem[] => {
        return items.map(i => {
          if (i.id === itemToDelete.id) {
            // 找到要删除的目录，清空其下的所有文档，只保留子目录
            return deleteDirectoryDocuments(i);
          }
          if (i.children) {
            return {
              ...i,
              children: updateItems(i.children)
            };
          }
          return i;
        });
      };
      
      const updatedItems = updateItems(tocItems);
      setTocItems(updatedItems);
      
      // 如果删除的是当前选中的目录，清除选中状态
      if (selectedDirectory?.id === itemToDelete.id) {
        setSelectedDirectory(null);
        setSelectedItem(null);
      } else if (selectedItem) {
        // 检查选中的文档是否在被删除的目录下
        const isItemInDirectory = (dir: TocItem, docId: number): boolean => {
          if (dir.children) {
            return dir.children.some(child => {
              if (child.id === docId) {
                return true;
              }
              if (child.isDirectory) {
                return isItemInDirectory(child, docId);
              }
              return false;
            });
          }
          return false;
        };
        
        if (isItemInDirectory(itemToDelete, selectedItem.id)) {
          setSelectedItem(null);
          setSelectedDirectory(null);
        }
      }
    } else {
      // 删除文档：从父项的 children 中移除
      const updateItems = (items: TocItem[]): TocItem[] => {
        return items
          .map(i => {
            if (i.children) {
              // 从子项中移除要删除的文档
              const filteredChildren = i.children.filter(child => child.id !== itemToDelete.id);
              if (filteredChildren.length !== i.children.length) {
                // 找到了要删除的项
                return {
                  ...i,
                  children: filteredChildren.length > 0 ? filteredChildren : undefined
                };
              }
              // 递归查找子项
              return {
                ...i,
                children: updateItems(i.children)
              };
            }
            return i;
          })
          .filter(i => {
            // 如果是根级别的项，检查是否是要删除的项
            if (!parentItem && i.id === itemToDelete.id) {
              return false;
            }
            return true;
          });
      };
      
      const updatedItems = updateItems(tocItems);
      setTocItems(updatedItems);
      
      // 如果删除的是当前选中的文档，清除选中状态或选择其他文档
      if (selectedItem?.id === itemToDelete.id) {
        if (selectedDirectory) {
          // 如果当前在目录下，尝试选择目录下的其他文档
          const updatedDirectory = updatedItems.find(item => item.id === selectedDirectory.id);
          if (updatedDirectory && updatedDirectory.children) {
            const firstDoc = findFirstDocument(updatedDirectory.children);
            if (firstDoc) {
              setSelectedItem(firstDoc);
            } else {
              setSelectedItem(null);
            }
          } else {
            setSelectedItem(null);
            setSelectedDirectory(null);
          }
        } else {
          setSelectedItem(null);
        }
      }
    }
    
    setDeleteConfirm(null);
  };

  // 打开删除确认对话框
  const openDeleteConfirm = (item: TocItem, parentItem?: TocItem) => {
    setDeleteConfirm({ item, parentItem });
  };

  // 关闭删除确认对话框
  const closeDeleteConfirm = () => {
    setDeleteConfirm(null);
  };
  
   // 递归渲染目录项
  const renderTocItem = (item: TocItem, depth: number = 0) => {
    const hasChildren = item.children && item.children.length > 0;
    const isEditing = editingItemId === item.id;
    
    // 处理点击事件的函数
    const handleItemClick = () => {
      // 如果正在编辑，不处理点击
      if (isEditing) return;
      
      // 切换前，先保存当前编辑的内容
      saveCurrentContent();
      
      // 如果是目录
      if (item.isDirectory) {
        // 查找第一个文档
        if (hasChildren) {
          const firstDoc = findFirstDocument(item.children!);
          if (firstDoc) {
            // 找到文档，显示文档内容，但保持目录选中状态（用于显示标题）
            setSelectedDirectory(item);
            setSelectedItem(firstDoc);
            return;
          }
        }
        // 如果没有文档，只设置目录，不设置文档
        setSelectedDirectory(item);
        setSelectedItem(null);
        return;
      }
      
      // 如果是文档，直接选中，清除目录选中状态
      setSelectedItem(item);
      setSelectedDirectory(null);
    };
    
    return (
      <div key={item.id} className="ml-4">
        <div 
          className={`flex items-center justify-between px-2 py-1 rounded hover:bg-gray-100 cursor-pointer ${
            (selectedItem?.id === item.id || selectedDirectory?.id === item.id) ? 'bg-blue-100' : ''
          }`}
          onClick={handleItemClick}
        >
          {isEditing ? (
            <input
              type="text"
              value={editingTitle}
              onChange={(e) => setEditingTitle(e.target.value)}
              onBlur={finishEditingTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  finishEditingTitle();
                } else if (e.key === 'Escape') {
                  cancelEditingTitle();
                }
              }}
              autoFocus
              className="flex-1 px-2 py-1 border border-blue-500 rounded text-sm"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <>
              <span 
                className={`${depth === 0 ? 'font-medium' : depth === 1 ? 'font-normal' : 'text-gray-600'} flex items-center gap-1`}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startEditingTitle(item);
                }}
              >
                {item.isDirectory && <span className="text-gray-400">📁</span>}
                {!item.isDirectory && <span className="text-gray-400">📄</span>}
                {item.title}
              </span>
              <div className="flex space-x-1">
                
                {item.isDirectory && (
                  <>
                    <button 
                      onClick={async (e) => {
                        e.stopPropagation();
                        await saveCurrentContent();
                        
                        try {
                          // 创建新目录到数据库
                          const response = await fetch('/api/nodes', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              title: '新目录',
                              isDirectory: true,
                              parentId: item.id,
                            }),
                          });
                          
                          const result = await response.json();
                          if (result.success) {
                            // 重新加载节点树
                            const treeResponse = await fetch('/api/nodes?tree=true');
                            const treeResult = await treeResponse.json();
                            if (treeResult.success) {
                              setTocItems(treeResult.data);
                            }
                          } else {
                            console.error('Failed to create directory:', result.error);
                          }
                        } catch (error) {
                          console.error('Error creating directory:', error);
                        }
                      }}
                      className="text-xs bg-gray-200 hover:bg-gray-300 rounded px-1"
                    >
                      目录
                    </button>
                    <button 
                      onClick={async (e) => {
                        e.stopPropagation();
                        await saveCurrentContent();
                        
                        try {
                          // 创建新文档到数据库
                          const response = await fetch('/api/nodes', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              title: '新文档',
                              isDirectory: false,
                              parentId: item.id,
                              content: emptyDelta,
                            }),
                          });
                          
                          const result = await response.json();
                          if (result.success) {
                            // 重新加载节点树
                            const treeResponse = await fetch('/api/nodes?tree=true');
                            const treeResult = await treeResponse.json();
                            if (treeResult.success) {
                              setTocItems(treeResult.data);
                              // 自动选中新创建的文档
                              const findNode = (nodes: TocItem[]): TocItem | null => {
                                for (const node of nodes) {
                                  if (node.id === result.data.id) return node;
                                  if (node.children) {
                                    const found = findNode(node.children);
                                    if (found) return found;
                                  }
                                }
                                return null;
                              };
                              const newDoc = findNode(treeResult.data);
                              if (newDoc) {
                                setSelectedItem(newDoc);
                                setSelectedDirectory(item);
                              }
                            }
                          } else {
                            console.error('Failed to create document:', result.error);
                          }
                        } catch (error) {
                          console.error('Error creating document:', error);
                        }
                      }}
                      className="text-xs bg-blue-200 hover:bg-blue-300 rounded px-1"
                    >
                      文档
                    </button>
                  </>
                )}
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    // 查找父项（用于删除文档时定位）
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
                    
                    const parent = findParent(tocItems, item.id);
                    openDeleteConfirm(item, parent);
                  }}
                  className="text-xs bg-red-200 hover:bg-red-300 rounded px-1 text-red-700"
                  title={item.isDirectory ? "删除此目录下的所有文档" : "删除此文档"}
                >
                  删除
                </button>
              </div>
            </>
          )}
        </div>
        
        {hasChildren && (
          <div className="ml-2 border-l border-gray-200">
            {item.children?.map(child => renderTocItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* 删除确认对话框 */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">
              {deleteConfirm.item.isDirectory ? '删除目录下的所有文档' : '删除文档'}
            </h3>
            <p className="text-gray-700 mb-6 whitespace-pre-line">
              {deleteConfirm.item.isDirectory
                ? `确定要删除目录"${deleteConfirm.item.title}"下的所有文档吗？\n\n此操作不可撤销，目录本身不会被删除。`
                : `确定要删除文档"${deleteConfirm.item.title}"吗？\n\n此操作不可撤销。`}
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={closeDeleteConfirm}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-md text-gray-700"
              >
                取消
              </button>
              <button
                onClick={() => deleteItem(deleteConfirm!.item, deleteConfirm!.parentItem)}
                className="px-4 py-2 bg-red-500 hover:bg-red-600 rounded-md text-white"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
      
      <div className="flex h-screen bg-gray-50">
      {/* Left Sidebar */}
      {isSidebarOpen && (
        <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold">目录</h2>
            <div className="flex space-x-1">
              <button
                onClick={async () => {
                  await saveCurrentContent();
                  
                  try {
                    // 在根目录新建目录
                    const response = await fetch('/api/nodes', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title: '新目录',
                        isDirectory: true,
                        parentId: null,
                      }),
                    });
                    
                    const result = await response.json();
                    if (result.success) {
                      // 重新加载节点树
                      const treeResponse = await fetch('/api/nodes?tree=true');
                      const treeResult = await treeResponse.json();
                      if (treeResult.success) {
                        setTocItems(treeResult.data);
                        // 选中新创建的目录
                        const newDir = treeResult.data.find((n: TocItem) => n.id === result.data.id);
                        if (newDir) {
                          setSelectedDirectory(newDir);
                          setSelectedItem(null);
                        }
                      }
                    } else {
                      console.error('Failed to create directory:', result.error);
                    }
                  } catch (error) {
                    console.error('Error creating directory:', error);
                  }
                }}
                className="text-xs bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded"
                title="在根目录新建目录"
              >
                + 目录
              </button>
              <button
                onClick={async () => {
                  await saveCurrentContent();
                  
                  try {
                    // 在根目录新建文档
                    const response = await fetch('/api/nodes', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title: '新文档',
                        isDirectory: false,
                        parentId: null,
                        content: emptyDelta,
                      }),
                    });
                    
                    const result = await response.json();
                    if (result.success) {
                      // 重新加载节点树
                      const treeResponse = await fetch('/api/nodes?tree=true');
                      const treeResult = await treeResponse.json();
                      if (treeResult.success) {
                        setTocItems(treeResult.data);
                        // 选中新创建的文档
                        const newDoc = treeResult.data.find((n: TocItem) => n.id === result.data.id);
                        if (newDoc) {
                          setSelectedItem(newDoc);
                          setSelectedDirectory(null);
                        }
                      }
                    } else {
                      console.error('Failed to create document:', result.error);
                    }
                  } catch (error) {
                    console.error('Error creating document:', error);
                  }
                }}
                className="text-xs bg-green-500 hover:bg-green-600 text-white px-2 py-1 rounded"
                title="在根目录新建文档"
              >
                + 文档
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto py-2">
            <nav>
              {tocItems.map(item => renderTocItem(item))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="bg-white border-b border-gray-200 p-4 flex items-center justify-between">
          <div className="flex items-center">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="mr-4 p-2 rounded-md hover:bg-gray-100"
            >
              {isSidebarOpen ? '隐藏目录' : '显示目录'}
            </button>
            <h1 className="text-xl font-bold">
              {selectedItem && selectedDirectory
                ? `${selectedDirectory.title} > ${selectedItem.title}`
                : selectedItem
                  ? selectedItem.title
                  : selectedDirectory
                    ? `${selectedDirectory.title} (目录)`
                    : '文档编辑器'}
            </h1>

          </div>
          <div className="flex items-center space-x-4">
            <span className="text-sm text-gray-500">用户信息</span>
            <button 
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md text-sm"
              onClick={async () => {
                await saveCurrentContent();
              }}
            >
              保存
            </button>
          </div>
        </header>

        {/* Editor Content - takes remaining space */}
        <main className="flex-1 overflow-auto p-4">
          <div className="h-full bg-white rounded-lg shadow p-4">
            {/* 如果选中的是目录，显示提示信息或第一个文档 */}
            {selectedDirectory && !selectedItem ? (
              <div className="h-full flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <p className="text-lg mb-2">📁 {selectedDirectory.title}</p>
                  <p>此目录下还没有文档</p>
                  <p className="text-sm mt-2 text-gray-400">点击"文档"按钮创建新文档</p>
                </div>
              </div>
            ) : (
              <EditorProvider 
                content={selectedItem?.content || null} 
                documentPath={
                  selectedItem && selectedDirectory
                    ? `${selectedDirectory.title}/${selectedItem.title}`
                    : selectedItem
                      ? selectedItem.title
                      : undefined
                }
                onSave={async (content: ContentDelta) => {
                  // 更新选中文档的内容到数据库
                  if (selectedItem && !selectedItem.isDirectory) {
                    // 保存到数据库
                    const response = await fetch(`/api/nodes/${selectedItem.id}`, {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ content }),
                    });
                    
                    const result = await response.json();
                    if (result.success) {
                      // 更新本地状态
                      const updateItems = (items: TocItem[]): TocItem[] => {
                        return items.map(item => {
                          if (item.id === selectedItem.id) {
                            return {
                              ...item,
                              content
                            };
                          }
                          if (item.children) {
                            return {
                              ...item,
                              children: updateItems(item.children)
                            };
                          }
                          return item;
                        });
                      };
                      
                      setTocItems(updateItems(tocItems));
                    } else {
                      // 抛出错误，让调用者处理
                      throw new Error(result.error || '保存失败');
                    }
                  } else {
                    throw new Error('没有选中的文档或选中的是目录');
                  }
                }}
              >
                <EditorRefSync onRefReady={(ref) => { editorRefFromProvider.current = ref; }} />
                {children}
              </EditorProvider>
            )}
          </div>
        </main>
      </div>
    </div>
    </>
  );
}