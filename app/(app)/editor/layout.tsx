'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import { EditorProvider, useEditor } from './context';
import type { ContentDelta } from '@/types/content';
import { emptyDelta } from '@/types/content';
import type { RichTextEditorHandle } from '@/components/RichTextEditor';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';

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

// 定义目录项类型（统一为文件）
type TocItem = {
  id: number;
  title: string;
  level: number;
  content?: ContentDelta | null; // 文件内容（Delta JSON 格式），可选
  children?: TocItem[]; // 子项（所有文件都可以有子文件）
  documentId?: number; // 关联的文档ID
};



export default function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [selectedItem, setSelectedItem] = useState<TocItem | null>(null);
  const [editingItemId, setEditingItemId] = useState<number | null>(null); // 正在编辑标题的项目ID
  const [editingTitle, setEditingTitle] = useState<string>(''); // 正在编辑的标题
  const [deleteConfirm, setDeleteConfirm] = useState<{ item: TocItem; parentItem?: TocItem } | null>(null); // 删除确认对话框
  const editorRefFromProvider = useRef<RichTextEditorHandle | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false); // 自动保存开关
  const [documentPermission, setDocumentPermission] = useState<'edit' | 'view' | 'none' | null>(null); // 当前文档权限
  
  // 目录数据（从数据库加载）
  const [tocItems, setTocItems] = useState<TocItem[]>([]);
  
  // 获取当前用户对文档的权限
  const fetchDocumentPermission = useCallback(async (documentId: number) => {
    try {
      const response = await fetch(`/api/documents/${documentId}/permission`);
      const result = await response.json();
      if (result.success) {
        setDocumentPermission(result.data.permission);
      } else {
        setDocumentPermission('none');
      }
    } catch (error) {
      console.error('Error fetching document permission:', error);
      setDocumentPermission('none');
    }
  }, []);

  // 当选中的文档变化时，获取权限
  useEffect(() => {
    if (selectedItem?.documentId) {
      fetchDocumentPermission(selectedItem.documentId);
    } else {
      setDocumentPermission(null);
    }
  }, [selectedItem?.documentId, fetchDocumentPermission]);

  // 从数据库加载节点树（初始加载时不包含内容，轻量级）
  useEffect(() => {
    const loadNodes = async () => {
      try {
        // 初始加载时不包含内容，轻量级加载
        const response = await fetch('/api/nodes?tree=true&includeContent=false');
        const result = await response.json();
        if (result.success) {
          // 检查是否有根节点，如果没有则创建一个
          if (!result.data || result.data.length === 0) {
            // 创建默认根节点
            const createRootResponse = await fetch('/api/nodes', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: '根目录',
                parentId: null,
              }),
            });
            
            const createRootResult = await createRootResponse.json();
            if (createRootResult.success) {
              // 重新加载节点树（轻量级，不包含内容）
              const treeResponse = await fetch('/api/nodes?tree=true&includeContent=false');
              const treeResult = await treeResponse.json();
              if (treeResult.success) {
                setTocItems(treeResult.data);
              }
            } else {
              console.error('Failed to create root node:', createRootResult.error);
              setTocItems([]);
            }
          } else {
            setTocItems(result.data);
          }
        } else {
          console.error('Failed to load nodes:', result.error);
        }
      } catch (error) {
        console.error('Error loading nodes:', error);
      }
    };
    
    loadNodes();
  }, []);

  // 保存当前编辑的内容到数据库（静默保存，不显示通知）
  const saveCurrentContentSilently = useCallback(async () => {
    if (selectedItem && editorRefFromProvider.current) {
      const currentContent = editorRefFromProvider.current.getContent();
      
      // 检查内容是否为空（只有换行符或空操作）
      const isEmpty = !currentContent || 
        !currentContent.ops || 
        currentContent.ops.length === 0 ||
        (currentContent.ops.length === 1 && 
         typeof currentContent.ops[0].insert === 'string' && 
         currentContent.ops[0].insert.trim() === '');
      
      // 检查之前的内容是否为空
      const previousIsEmpty = !selectedItem.content || 
        !selectedItem.content.ops || 
        selectedItem.content.ops.length === 0 ||
        (selectedItem.content.ops.length === 1 && 
         typeof selectedItem.content.ops[0].insert === 'string' && 
         selectedItem.content.ops[0].insert.trim() === '');
      
      // 如果内容为空，且之前也没有内容，不保存（避免清空已有内容）
      if (isEmpty && previousIsEmpty) {
        return false;
      }
      
      // 如果当前内容为空，但之前有内容，说明用户清空了内容，应该保存
      // 如果当前内容不为空，应该保存
      
      try {
        // 更新节点内容到数据库
        const response = await fetch(`/api/nodes/${selectedItem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: currentContent }),
        });
        
        const result = await response.json();
        if (result.success) {
          // 更新本地状态（使用函数式更新避免依赖 tocItems）
          setTocItems((prevItems) => {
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
            return updateItems(prevItems);
          });
          
          // 同时更新 selectedItem，确保 EditorProvider 接收到最新的 content
          setSelectedItem((prevItem) => {
            if (prevItem && prevItem.id === selectedItem.id) {
              return {
                ...prevItem,
                content: currentContent
              };
            }
            return prevItem;
          });
          
          return true;
        } else {
          console.error('Failed to save content:', result.error);
          return false;
        }
      } catch (error) {
        console.error('Error saving content:', error);
        return false;
      }
    }
    return false;
  }, [selectedItem]);

  // 保存当前编辑的内容到数据库（带通知）
  const saveCurrentContent = useCallback(async () => {
    await saveCurrentContentSilently();
  }, [saveCurrentContentSilently]);

  // 自动保存功能：每5秒保存一次
  useEffect(() => {
    if (!autoSaveEnabled || !selectedItem) {
      return;
    }

    const intervalId = setInterval(async () => {
      await saveCurrentContentSilently();
    }, 5000); // 每5秒保存一次

    return () => {
      clearInterval(intervalId);
    };
  }, [autoSaveEnabled, selectedItem, saveCurrentContentSilently]);

  // 创建新文件（封装新增逻辑）
  const [isCreating, setIsCreating] = useState(false);
  const createNewFile = async (parentId: number | null) => {
    // 防止重复点击
    if (isCreating) {
      console.log('Already creating a file, please wait...');
      return;
    }
    
    setIsCreating(true);
    try {
      // 如果 parentId 为 null，需要找到根节点作为父节点
      let actualParentId: number | null = parentId;
      if (parentId === null) {
        if (tocItems.length > 0) {
          // 找到根节点（第一个节点，parentId 为 null 的节点）
          actualParentId = tocItems[0].id;
        } else {
          console.error('Cannot create file: no root node found');
          return;
        }
      }
      
      // 创建新文件到数据库（有内容）
      const response = await fetch('/api/nodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: '新文件',
          parentId: actualParentId,
          content: emptyDelta,
        }),
      });
      
      const result = await response.json();
      if (result.success) {
        // 重新加载节点树（轻量级，不包含内容）
        const treeResponse = await fetch('/api/nodes?tree=true&includeContent=false');
        const treeResult = await treeResponse.json();
        if (treeResult.success) {
          // 保留已加载的内容
          const findItemById = (items: TocItem[], id: number): TocItem | null => {
            for (const item of items) {
              if (item.id === id) return item;
              if (item.children) {
                const found = findItemById(item.children, id);
                if (found) return found;
              }
            }
            return null;
          };
          
          const preserveContent = (oldItems: TocItem[], newItems: TocItem[]): TocItem[] => {
            return newItems.map(newItem => {
              const oldItem = findItemById(oldItems, newItem.id);
              if (oldItem && oldItem.content !== undefined) {
                return { ...newItem, content: oldItem.content };
              }
              if (newItem.children) {
                return { ...newItem, children: preserveContent(oldItems, newItem.children) };
              }
              return newItem;
            });
          };
          
          const updatedTree = preserveContent(tocItems, treeResult.data);
          setTocItems(updatedTree);
          
          // 自动选中新创建的文件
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
          
          const newFile = findNode(updatedTree);
          if (newFile) {
            setSelectedItem(newFile);
          }
        }
      } else {
        console.error('Failed to create file:', result.error);
      }
    } catch (error) {
      console.error('Error creating file:', error);
    } finally {
      setIsCreating(false);
    }
  };

  // 更新项目标题
  const updateItemTitle = async (itemId: number, newTitle: string) => {
    try {
      const response = await fetch(`/api/nodes/${itemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTitle }),
      });
      
      const result = await response.json();
      if (result.success) {
        // 重新加载节点树以获取最新数据（轻量级，不包含内容）
        const treeResponse = await fetch('/api/nodes?tree=true&includeContent=false');
        const treeResult = await treeResponse.json();
        if (treeResult.success) {
          // 更新节点树结构
          const updateTreeStructure = (items: TocItem[]): TocItem[] => {
            return items.map(node => {
              // 如果当前选中的节点，保留其内容
              if (node.id === itemId && selectedItem && selectedItem.id === itemId) {
                return {
                  ...node,
                  content: selectedItem.content, // 保留原有内容
                };
              }
              if (node.children) {
                return {
                  ...node,
                  children: updateTreeStructure(node.children),
                };
              }
              return node;
            });
          };
          
          const updatedTree = updateTreeStructure(treeResult.data);
          setTocItems(updatedTree);
          
          // 同步更新 selectedItem（保留内容）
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
          
          const updatedNode = findNode(updatedTree);
          if (updatedNode && selectedItem && selectedItem.id === itemId) {
            setSelectedItem(updatedNode);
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



  // 删除项目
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
    
    // 删除文件：从父项的 children 中移除
    const updateItems = (items: TocItem[]): TocItem[] => {
      return items
        .map(i => {
          if (i.children) {
            // 从子项中移除要删除的文件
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
    
    // 如果删除的是当前选中的文件，清除选中状态
    if (selectedItem?.id === itemToDelete.id) {
      setSelectedItem(null);
    } else if (selectedItem) {
      // 检查选中的文件是否在被删除的文件下
      const isItemInParent = (parent: TocItem, fileId: number): boolean => {
        if (parent.children) {
          return parent.children.some(child => {
            if (child.id === fileId) {
              return true;
            }
            if (child.children) {
              return isItemInParent(child, fileId);
            }
            return false;
          });
        }
        return false;
      };
      
      if (isItemInParent(itemToDelete, selectedItem.id)) {
        setSelectedItem(null);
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
    const handleItemClick = async () => {
      // 如果正在编辑，不处理点击
      if (isEditing) return;
      
      // 切换前，先保存当前编辑的内容
      // 注意：只有在有选中的项目时才保存，避免保存空内容
      if (selectedItem && selectedItem.id !== item.id) {
        await saveCurrentContent();
      }
      
      // 如果文件没有内容（content 为 undefined），尝试加载内容
      if (item.content === undefined) {
        try {
          // 从 API 获取该节点的完整信息（getNodeById 已经返回了包含 document 的数据）
          const response = await fetch(`/api/nodes/${item.id}`);
          const result = await response.json();
          if (result.success && result.data) {
            // getNodeById 已经返回了包含 document 的数据，直接使用
            const content: ContentDelta | null = result.data.document?.content || null;
            const documentId: number | undefined = result.data.documentId || result.data.document?.id;
            
            // 更新节点内容
            const updatedItem: TocItem = {
              ...item,
              content,
              documentId,
            };
            
            // 更新本地树结构
            const updateItems = (items: TocItem[]): TocItem[] => {
              return items.map(i => {
                if (i.id === item.id) {
                  return updatedItem;
                }
                if (i.children) {
                  return {
                    ...i,
                    children: updateItems(i.children),
                  };
                }
                return i;
              });
            };
            
            // 先更新 tocItems，然后从更新后的 tocItems 中找到对应的项
            const updatedTree = updateItems(tocItems);
            setTocItems(updatedTree);
            
            // 从更新后的树中找到对应的项，确保引用一致
            const findItemInTree = (items: TocItem[], id: number): TocItem | null => {
              for (const i of items) {
                if (i.id === id) return i;
                if (i.children) {
                  const found = findItemInTree(i.children, id);
                  if (found) return found;
                }
              }
              return null;
            };
            
            const foundItem = findItemInTree(updatedTree, item.id);
            if (foundItem) {
              setSelectedItem(foundItem);
            } else {
              console.error(`[handleItemClick] Failed to find item ${item.id} in updated tree`);
              setSelectedItem(updatedItem);
            }
            return; // 如果已经加载了内容并设置了 selectedItem，直接返回
          } else {
            console.error(`[handleItemClick] Failed to load content for node ${item.id}:`, result.error);
          }
        } catch (error) {
          console.error(`[handleItemClick] Error loading file content for node ${item.id}:`, error);
        }
      }
      
      // 如果文件已经有内容，直接选中该文件
      setSelectedItem(item);
    };
    
    return (
      <div key={item.id} className="ml-4">
        <div 
          className={`flex items-center justify-between px-2 py-1 rounded hover:bg-gray-100 cursor-pointer ${
            selectedItem?.id === item.id ? 'bg-blue-100' : ''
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
                <span className="text-gray-400">📄</span>
                {item.title}
              </span>
              <div className="flex space-x-1">
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    createNewFile(item.id);
                  }}
                  className="text-xs bg-blue-500 hover:bg-blue-600 text-white rounded px-2 py-1"
                  title="新增文件"
                >
                  新增
                </button>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    // 查找父项（用于删除文件时定位）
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
                  className="text-xs bg-red-500 hover:bg-red-600 text-white rounded px-2 py-1"
                  title="删除此文件"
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
        <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200 flex items-center justify-between">
            <h2 
              className={`text-lg font-semibold cursor-pointer hover:text-blue-600 ${
                selectedItem && tocItems.length > 0 && selectedItem.id === tocItems[0].id 
                  ? 'text-blue-600' 
                  : ''
              }`}
              onClick={async () => {
                await saveCurrentContent();
                // 点击目录标题，选中根节点
                if (tocItems.length > 0) {
                  const rootNode = tocItems[0];
                  // 如果根节点没有内容，尝试加载
                  if (rootNode.content === undefined) {
                    try {
                      const response = await fetch(`/api/nodes/${rootNode.id}`);
                      const result = await response.json();
                      if (result.success && result.data && result.data.documentId) {
                        const docResponse = await fetch(`/api/documents/${result.data.documentId}`);
                        const docResult = await docResponse.json();
                        if (docResult.success && docResult.data) {
                          const content: ContentDelta | null = docResult.data.content || null;
                          const documentId: number = result.data.documentId;
                          const updatedRoot: TocItem = {
                            ...rootNode,
                            content,
                            documentId,
                          };
                          const updateItems = (items: TocItem[]): TocItem[] => {
                            return items.map(i => {
                              if (i.id === rootNode.id) {
                                return updatedRoot;
                              }
                              if (i.children) {
                                return {
                                  ...i,
                                  children: updateItems(i.children),
                                };
                              }
                              return i;
                            });
                          };
                          setTocItems(updateItems(tocItems));
                          setSelectedItem(updatedRoot);
                          return;
                        }
                      } else if (result.success && result.data && !result.data.documentId) {
                        const updatedRoot: TocItem = {
                          ...rootNode,
                          content: null,
                          documentId: undefined,
                        };
                        const updateItems = (items: TocItem[]): TocItem[] => {
                          return items.map(i => {
                            if (i.id === rootNode.id) {
                              return updatedRoot;
                            }
                            if (i.children) {
                              return {
                                ...i,
                                children: updateItems(i.children),
                              };
                            }
                            return i;
                          });
                        };
                        setTocItems(updateItems(tocItems));
                        setSelectedItem(updatedRoot);
                        return;
                      }
                    } catch (error) {
                      console.error('Error loading root node content:', error);
                    }
                  }
                  setSelectedItem(rootNode);
                }
              }}
              title="点击选中根目录"
            >
              目录
            </h2>
            <div className="flex space-x-1">
              <button 
                onClick={() => {
                  // 传递根节点的 id，而不是 null
                  if (tocItems.length > 0) {
                    createNewFile(tocItems[0].id);
                  } else {
                    console.error('No root node found');
                  }
                }}
                className="text-xs bg-blue-500 hover:bg-blue-600 text-white rounded px-2 py-1"
                title="在根目录新增文件"
              >
                新增
              </button>
              {tocItems.length > 0 && (
                <button 
                  onClick={async () => {
                    await saveCurrentContent();
                    
                    // 删除所有根节点（通常只有一个根节点）
                    if (tocItems.length > 0) {
                      const rootNode = tocItems[0];
                      openDeleteConfirm(rootNode, undefined);
                    }
                  }}
                  className="text-xs bg-red-500 hover:bg-red-600 text-white rounded px-2 py-1"
                  title="删除根节点"
                >
                  删除
                </button>
              )}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto py-2">
            <nav>
              {/* 不显示根节点本身，只显示根节点的子节点 */}
              {tocItems.length > 0 && tocItems[0].children && tocItems[0].children.map(item => renderTocItem(item))}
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
              {selectedItem ? selectedItem.title : '文档编辑器'}
            </h1>
            
            {/* 权限状态显示 */}
            {selectedItem && documentPermission !== null && (
              <div className="ml-4 flex items-center">
                <span className={`px-3 py-1 rounded-md text-sm font-medium ${
                  documentPermission === 'edit' 
                    ? 'bg-green-100 text-green-800' 
                    : documentPermission === 'view'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-gray-100 text-gray-800'
                }`}>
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
            {/* 自动保存开关 */}
            <div className="flex items-center space-x-2">
              <label className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSaveEnabled}
                  onChange={(e) => setAutoSaveEnabled(e.target.checked)}
                  className="sr-only"
                />
                <div className={`relative w-11 h-6 rounded-full transition-colors ${
                  autoSaveEnabled ? 'bg-blue-500' : 'bg-gray-300'
                }`}>
                  <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                    autoSaveEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`} />
                </div>
                <span className="ml-2 text-sm text-gray-700">
                  自动保存 {autoSaveEnabled && '(每5秒)'}
                </span>
              </label>
            </div>
            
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
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md text-sm"
              onClick={async () => {
                await saveCurrentContent();
              }}
            >
              保存
            </button>
            <button
              onClick={() => signOut({ callbackUrl: '/login' })}
              className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded-md text-sm"
            >
              退出登录
            </button>
          </div>
        </header>

        {/* Editor Content - takes remaining space */}
        <main className="flex-1 overflow-auto p-4">
          <div className="h-full bg-white rounded-lg shadow p-4">
            {selectedItem ? (
              <EditorProvider 
                key={selectedItem.id} 
                content={selectedItem.content}
                documentPath={selectedItem.title}
                onSave={async (content: ContentDelta) => {
                  // 更新选中文件的内容到数据库
                  if (selectedItem) {
                    // 检查内容是否为空
                    const isEmpty = !content || 
                      !content.ops || 
                      content.ops.length === 0 ||
                      (content.ops.length === 1 && 
                       typeof content.ops[0].insert === 'string' && 
                       content.ops[0].insert.trim() === '');
                    
                    // 检查之前的内容是否为空
                    const previousIsEmpty = !selectedItem.content || 
                      !selectedItem.content.ops || 
                      selectedItem.content.ops.length === 0 ||
                      (selectedItem.content.ops.length === 1 && 
                       typeof selectedItem.content.ops[0].insert === 'string' && 
                       selectedItem.content.ops[0].insert.trim() === '');
                    
                    // 如果内容为空，且之前也没有内容，不保存（避免清空已有内容）
                    if (isEmpty && previousIsEmpty) {
                      return; // 不保存空内容
                    }
                    
                    // 如果当前内容为空，但之前有内容，说明用户清空了内容，应该保存
                    // 如果当前内容不为空，应该保存
                    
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
                      
                      // 更新 tocItems
                      const updatedItems = updateItems(tocItems);
                      setTocItems(updatedItems);
                      
                      // 同时更新 selectedItem，确保 EditorProvider 接收到最新的 content
                      setSelectedItem({
                        ...selectedItem,
                        content
                      });
                    } else {
                      // 抛出错误，让调用者处理
                      throw new Error(result.error || '保存失败');
                    }
                  } else {
                    throw new Error('没有选中的文件');
                  }
                }}
              >
                <EditorRefSync onRefReady={(ref) => { editorRefFromProvider.current = ref; }} />
                {children}
              </EditorProvider>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <p className="text-lg mb-2">📄</p>
                  <p>请选择一个文件进行编辑</p>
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