import { useState, useEffect } from 'react';
import type { TocItem } from '@/types/editor';

/**
 * 将公共目录 API 返回的数据转换为 TocItem 格式（公共文档）
 * 导出供其他模块使用
 */
export function convertPublicToTocItems(items: any[]): TocItem[] {
  return items.map(item => ({
    id: item.id,
    title: item.title,
    level: item.level,
    documentId: item.documentId,
    isPublic: true, // 公共文档
    children: item.children ? convertPublicToTocItems(item.children) : undefined,
  }));
}

/**
 * 将 API 返回的数据转换为 TocItem 格式（私有文档）
 * 导出供其他模块使用
 */
export function convertToTocItems(items: any[]): TocItem[] {
  return items.map(item => {
    const nodeId = item.id;
    const documentId = item.documentId;
    return {
      id: nodeId,
      title: item.title,
      level: item.level,
      documentId: documentId,
      isPublic: false, // 私有文档
      children: item.children ? convertToTocItems(item.children) : undefined,
    };
  });
}


// 错误类型
export interface EditorDataError {
  type: 'public' | 'private' | 'both';
  status: number;
  message: string;
}

/**
 * Hook 用于加载和管理编辑器数据（公共目录和用户目录）
 */
export function useEditorData(userId: string | number | undefined) {
  const [tocItems, setTocItems] = useState<TocItem[]>([]); // nodes 表数据（公共目录）
  const [userItems, setUserItems] = useState<TocItem[]>([]); // nodes_user 表数据（用户目录）
  const [error, setError] = useState<EditorDataError | null>(null); // 错误状态
  const [loading, setLoading] = useState(true); // 加载状态

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }
    
    // 确保 userId 是字符串
    const userIdStr = String(userId);

    const loadData = async () => {
      setLoading(true);
      setError(null);
      
      let publicError: EditorDataError | null = null;
      let privateError: EditorDataError | null = null;
      
      try {
        // 1. 加载公共目录（使用 nodes API）
        const nodesResponse = await fetch('/api/nodes?tree=true&includeContent=false');
        
        // 检查响应状态
        if (!nodesResponse.ok) {
          console.error('Failed to load nodes: HTTP', nodesResponse.status, nodesResponse.statusText);
          // 尝试解析错误信息
          let errorMessage = '加载公共目录失败';
          try {
            const errorResult = await nodesResponse.json();
            console.error('Error details:', errorResult);
            if (nodesResponse.status === 403) {
              errorMessage = errorResult.error || '您没有权限访问公共目录';
            } else if (nodesResponse.status === 401) {
              errorMessage = '请先登录';
            } else {
              errorMessage = errorResult.error || `加载失败 (HTTP ${nodesResponse.status})`;
            }
          } catch {
            // 如果不是 JSON，可能是 HTML 错误页面
            console.error('Response is not JSON');
          }
          publicError = {
            type: 'public',
            status: nodesResponse.status,
            message: errorMessage,
          };
          setTocItems([]);
        } else {
          const nodesResult = await nodesResponse.json();
          if (nodesResult.success) {
            // 检查是否有根节点，如果没有则创建一个
            if (!nodesResult.data || nodesResult.data.length === 0) {
              // 创建默认根节点
              const createRootResponse = await fetch('/api/nodes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  title: '根目录',
                  parentId: null,
                }),
              });

              if (createRootResponse.ok) {
                const createRootResult = await createRootResponse.json();
                if (createRootResult.success) {
                  // 重新加载节点树
                  const treeResponse = await fetch('/api/nodes?tree=true&includeContent=false');
                  if (treeResponse.ok) {
                    const treeResult = await treeResponse.json();
                    if (treeResult.success) {
                      // 为公共目录设置 isPublic: true
                      setTocItems(convertPublicToTocItems(treeResult.data));
                    }
                  }
                } else {
                  console.error('Failed to create root node:', createRootResult.error);
                  setTocItems([]);
                }
              } else {
                console.error('Failed to create root node: HTTP', createRootResponse.status);
                setTocItems([]);
              }
            } else {
              // 为公共目录设置 isPublic: true
              setTocItems(convertPublicToTocItems(nodesResult.data));
            }
          } else {
            console.error('Failed to load nodes:', nodesResult.error);
            setTocItems([]);
          }
        }

        // 2. 加载用户目录（使用 nodes_user API）
        const nodesUserResponse = await fetch('/api/nodes-user?tree=true&includeContent=false');
        
        if (!nodesUserResponse.ok) {
          console.error('Failed to load nodes-user: HTTP', nodesUserResponse.status, nodesUserResponse.statusText);
          let errorMessage = '加载用户目录失败';
          try {
            const errorResult = await nodesUserResponse.json();
            if (nodesUserResponse.status === 403) {
              errorMessage = errorResult.error || '您没有权限访问用户目录';
            } else if (nodesUserResponse.status === 401) {
              errorMessage = '请先登录';
            } else {
              errorMessage = errorResult.error || `加载失败 (HTTP ${nodesUserResponse.status})`;
            }
          } catch {
            // 忽略
          }
          privateError = {
            type: 'private',
            status: nodesUserResponse.status,
            message: errorMessage,
          };
          setUserItems([]);
        } else {
          const nodesUserResult = await nodesUserResponse.json();
          if (nodesUserResult.success) {
            setUserItems(convertToTocItems(nodesUserResult.data || []));
          } else {
            console.error('Failed to load nodes-user:', nodesUserResult.error);
            setUserItems([]);
          }
        }
        
        // 设置错误状态
        if (publicError && privateError) {
          setError({
            type: 'both',
            status: publicError.status,
            message: '加载目录失败：' + publicError.message,
          });
        } else if (publicError) {
          setError(publicError);
        } else if (privateError) {
          setError(privateError);
        }
      } catch (err) {
        console.error('Error loading data:', err);
        // 设置空数组，避免 UI 显示错误
        setTocItems([]);
        setUserItems([]);
        setError({
          type: 'both',
          status: 500,
          message: '加载数据时发生错误',
        });
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [userId]);

  return { tocItems, setTocItems, userItems, setUserItems, error, loading };
}

