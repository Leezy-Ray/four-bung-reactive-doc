'use server';

import { auth } from '@/app/(auth)/auth';
import { isAdmin } from '@/lib/auth/permissions';
import { revalidatePath } from 'next/cache';
import { 
  getNodeTreeStructure, 
  getAllUsers,
  getDocumentPermissions,
  getAllDescendantDocumentIds,
  grantDocumentPermission,
  revokeDocumentPermission,
  getNodeById,
} from '@/lib/db/queries';

// 类型定义
export interface TreeNode {
  id: number;
  title: string;
  level: number;
  documentId: number | null;
  parentId: number | null;
  children?: TreeNode[];
}

export interface User {
  id: number;
  email: string;
  name: string | null;
  role: string;
  createdAt: Date;
}

export interface Permission {
  permission: {
    id: number;
    documentId: number;
    userId: number;
    permission: 'edit' | 'view';
    grantedBy: number | null;
    createdAt: Date;
  };
  user: {
    id: number;
    email: string;
    name: string | null;
  };
}

// 获取初始数据（用于服务端预获取）
export async function getInitialData(): Promise<{
  treeData: TreeNode[];
  users: User[];
  error: string | null;
}> {
  try {
    const session = await auth();
    
    if (!session?.user) {
      return { treeData: [], users: [], error: 'unauthorized' };
    }

    if (session.user.role !== 'admin') {
      return { treeData: [], users: [], error: 'forbidden' };
    }

    // 并行获取数据
    const [treeData, users] = await Promise.all([
      getNodeTreeStructure(null, session.user.id as number),
      getAllUsers(),
    ]);

    return {
      treeData: treeData as TreeNode[],
      users: users as User[],
      error: null,
    };
  } catch (error: any) {
    console.error('Error fetching initial data:', error);
    return { treeData: [], users: [], error: error.message || '加载数据失败' };
  }
}

// 获取文档权限列表
export async function fetchPermissions(documentId: number): Promise<{
  permissions: Permission[];
  error: string | null;
}> {
  try {
    const session = await auth();
    if (!session?.user || !(await isAdmin())) {
      return { permissions: [], error: 'Unauthorized' };
    }

    const permissions = await getDocumentPermissions(documentId);
    return { permissions: permissions as Permission[], error: null };
  } catch (error: any) {
    console.error('Error fetching permissions:', error);
    return { permissions: [], error: error.message };
  }
}

// 授予权限
export async function grantPermission(
  nodeId: number,
  userId: number,
  permission: 'edit' | 'view'
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await auth();
    if (!session?.user || !(await isAdmin())) {
      return { success: false, error: 'Unauthorized' };
    }

    // 验证节点存在
    const node = await getNodeById(nodeId);
    if (!node) {
      return { success: false, error: 'Node not found' };
    }

    // 获取节点及其所有子节点的 documentId
    const documentIds = await getAllDescendantDocumentIds(nodeId);

    if (documentIds.length === 0) {
      return { success: false, error: '该节点及其子节点都没有关联文档，无法授权' };
    }

    // 批量授予权限
    for (const documentId of documentIds) {
      await grantDocumentPermission({
        documentId,
        userId,
        permission,
        grantedBy: session.user.id as number,
      });
    }

    revalidatePath('/admin/permissions');
    return { success: true };
  } catch (error: any) {
    console.error('Error granting permission:', error);
    return { success: false, error: error.message || '授权失败' };
  }
}

// 撤销权限
export async function revokePermission(
  nodeId: number,
  userId: number
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await auth();
    if (!session?.user || !(await isAdmin())) {
      return { success: false, error: 'Unauthorized' };
    }

    // 验证节点存在
    const node = await getNodeById(nodeId);
    if (!node) {
      return { success: false, error: 'Node not found' };
    }

    // 获取节点及其所有子节点的 documentId
    const documentIds = await getAllDescendantDocumentIds(nodeId);

    if (documentIds.length === 0) {
      return { success: false, error: '该节点及其子节点都没有关联文档' };
    }

    // 批量撤销权限
    for (const documentId of documentIds) {
      await revokeDocumentPermission(documentId, userId);
    }

    revalidatePath('/admin/permissions');
    return { success: true };
  } catch (error: any) {
    console.error('Error revoking permission:', error);
    return { success: false, error: error.message || '撤销权限失败' };
  }
}
