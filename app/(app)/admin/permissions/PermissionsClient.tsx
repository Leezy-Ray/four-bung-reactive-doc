'use client';

import React, { useState, useTransition } from 'react';
import type { TreeNode, User, Permission } from './actions';
import { fetchPermissions, grantPermission, revokePermission } from './actions';

interface PermissionsClientProps {
  initialTreeData: TreeNode[];
  initialUsers: User[];
}

export default function PermissionsClient({
  initialTreeData,
  initialUsers,
}: PermissionsClientProps) {
  const [treeData] = useState<TreeNode[]>(initialTreeData);
  const [expandedNodes, setExpandedNodes] = useState<Set<number>>(new Set());
  const [users] = useState<User[]>(initialUsers);
  const [selectedNode, setSelectedNode] = useState<number | null>(null);
  const [selectedNodeInfo, setSelectedNodeInfo] = useState<TreeNode | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // 查找节点信息（包括所有子节点）
  const findNodeInTree = (nodeId: number, tree: TreeNode[]): TreeNode | null => {
    for (const node of tree) {
      if (node.id === nodeId) {
        return node;
      }
      if (node.children) {
        const found = findNodeInTree(nodeId, node.children);
        if (found) return found;
      }
    }
    return null;
  };

  // 计算节点及其所有子节点的文档数量
  const countDescendantDocuments = (node: TreeNode): number => {
    let count = node.documentId ? 1 : 0;
    if (node.children) {
      for (const child of node.children) {
        count += countDescendantDocuments(child);
      }
    }
    return count;
  };

  const handleNodeSelect = async (nodeId: number) => {
    setSelectedNode(nodeId);
    const node = findNodeInTree(nodeId, treeData);
    setSelectedNodeInfo(node || null);
    
    // 如果节点有 documentId，加载该文档的权限
    if (node?.documentId) {
      startTransition(async () => {
        const result = await fetchPermissions(node.documentId!);
        if (result.error) {
          console.error('Error loading permissions:', result.error);
          setPermissions([]);
        } else {
          setPermissions(result.permissions);
        }
      });
    } else {
      setPermissions([]);
    }
  };

  const toggleExpand = (nodeId: number) => {
    const newExpanded = new Set(expandedNodes);
    if (newExpanded.has(nodeId)) {
      newExpanded.delete(nodeId);
    } else {
      newExpanded.add(nodeId);
    }
    setExpandedNodes(newExpanded);
  };

  const handleGrantPermission = async (userId: number, permission: 'edit' | 'view') => {
    if (!selectedNode || !selectedNodeInfo) return;

    const userEmail = users.find(u => u.id === userId)?.email;
    if (!confirm(`确定要授予用户 ${userEmail} "${permission === 'edit' ? '编辑' : '查看'}"权限吗？\n\n这将授权该节点及其所有子节点的权限。`)) {
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await grantPermission(selectedNode, userId, permission);
      
      if (!result.success) {
        setError(result.error || '授权失败');
        alert(`授权失败：${result.error}`);
      } else {
        alert('权限授予成功！');
        // 重新加载权限列表
        if (selectedNodeInfo.documentId) {
          const permResult = await fetchPermissions(selectedNodeInfo.documentId);
          if (!permResult.error) {
            setPermissions(permResult.permissions);
          }
        }
      }
    });
  };

  const handleRevokePermission = async (userId: number, documentId: number) => {
    if (!selectedNode) return;

    if (!confirm('确定要撤销此用户的权限吗？\n\n这将撤销该节点及其所有子节点的权限。')) {
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await revokePermission(selectedNode, userId);
      
      if (!result.success) {
        setError(result.error || '撤销权限失败');
        alert(`撤销权限失败：${result.error}`);
      } else {
        alert('权限撤销成功！');
        // 重新加载权限列表
        if (selectedNodeInfo?.documentId) {
          const permResult = await fetchPermissions(selectedNodeInfo.documentId);
          if (!permResult.error) {
            setPermissions(permResult.permissions);
          }
        }
      }
    });
  };

  const getUserPermission = (userId: number, documentId: number): 'edit' | 'view' | null => {
    const perm = permissions.find((p) => p.permission.userId === userId && p.permission.documentId === documentId);
    return perm ? perm.permission.permission : null;
  };

  // 渲染树节点
  const renderTreeNode = (node: TreeNode, level: number = 0): React.ReactElement => {
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = expandedNodes.has(node.id);
    const isSelected = selectedNode === node.id;
    const hasDocument = node.documentId !== null;

    return (
      <div key={node.id}>
        <div
          className={`flex items-center gap-2 py-1 px-2 rounded cursor-pointer transition-colors ${
            isSelected
              ? 'bg-blue-100 dark:bg-blue-900/30 border border-blue-500'
              : 'hover:bg-gray-100 dark:hover:bg-gray-700'
          }`}
          style={{ paddingLeft: `${level * 20 + 8}px` }}
          onClick={() => handleNodeSelect(node.id)}
        >
          {hasChildren ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(node.id);
              }}
              className="w-4 h-4 flex items-center justify-center text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            >
              {isExpanded ? '▼' : '▶'}
            </button>
          ) : (
            <span className="w-4"></span>
          )}
          <span className="flex-1 text-sm">
            {node.title}
            {hasDocument && (
              <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">📄</span>
            )}
          </span>
        </div>
        {hasChildren && isExpanded && (
          <div>
            {node.children!.map((child) => renderTreeNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="container mx-auto p-6">
      {error && (
        <div className="mb-4 rounded-lg bg-red-50 p-4 text-red-800 dark:bg-red-900/20 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 文档树 */}
        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-50">
            文档目录树
          </h2>
          <div className="max-h-[600px] overflow-y-auto border border-gray-200 dark:border-gray-700 rounded p-2">
            {treeData.length === 0 ? (
              <p className="text-gray-500 dark:text-gray-400">暂无节点</p>
            ) : (
              treeData.map((node) => renderTreeNode(node))
            )}
          </div>
        </div>

        {/* 权限管理 */}
        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-50">
            {selectedNodeInfo ? `节点权限 (${selectedNodeInfo.title})` : '选择节点'}
          </h2>

          {selectedNodeInfo ? (
            <div className="space-y-4">
              {/* 节点信息 */}
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-700">
                <div className="text-sm text-gray-700 dark:text-gray-300">
                  <div>节点名称: <span className="font-medium">{selectedNodeInfo.title}</span></div>
                  <div className="mt-1">文档数量: <span className="font-medium">{countDescendantDocuments(selectedNodeInfo)}</span></div>
                  <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    授权将应用于此节点及其所有子节点
                  </div>
                </div>
              </div>

              {/* 当前权限列表 */}
              {selectedNodeInfo.documentId && (
                <div>
                  <h3 className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                    已授权用户（当前文档）
                    {isPending && <span className="ml-2 text-blue-500">加载中...</span>}
                  </h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {permissions.length === 0 ? (
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        暂无授权用户
                      </p>
                    ) : (
                      permissions.map((perm) => (
                        <div
                          key={perm.permission.id}
                          className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-700"
                        >
                          <div>
                            <div className="font-medium text-gray-900 dark:text-gray-50">
                              {perm.user.email}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              权限: {perm.permission.permission === 'edit' ? '编辑' : '查看'}
                            </div>
                          </div>
                          <button
                            onClick={() => handleRevokePermission(perm.user.id, perm.permission.documentId)}
                            disabled={isPending}
                            className="rounded bg-red-500 px-3 py-1 text-sm text-white hover:bg-red-600 disabled:opacity-50"
                          >
                            撤销
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* 授权新用户 */}
              <div>
                <h3 className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                  授权新用户
                </h3>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {users
                    .filter((user) => {
                      // 排除已有权限的用户（仅检查当前文档）
                      if (selectedNodeInfo.documentId) {
                        return !getUserPermission(user.id, selectedNodeInfo.documentId);
                      }
                      return true;
                    })
                    .map((user) => (
                      <div
                        key={user.id}
                        className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-700"
                      >
                        <div>
                          <div className="font-medium text-gray-900 dark:text-gray-50">
                            {user.email}
                          </div>
                          {user.name && (
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {user.name}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleGrantPermission(user.id, 'view')}
                            disabled={isPending}
                            className="rounded bg-blue-500 px-3 py-1 text-sm text-white hover:bg-blue-600 disabled:opacity-50"
                            title="查看权限：用户只能查看，不能编辑或新增节点"
                          >
                            查看
                          </button>
                          <button
                            onClick={() => handleGrantPermission(user.id, 'edit')}
                            disabled={isPending}
                            className="rounded bg-green-500 px-3 py-1 text-sm text-white hover:bg-green-600 disabled:opacity-50"
                            title="编辑权限：用户可以编辑和新增节点"
                          >
                            编辑
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-gray-500 dark:text-gray-400">
              请从左侧选择一个节点
            </p>
          )}
        </div>
      </div>
    </div>
  );
}



