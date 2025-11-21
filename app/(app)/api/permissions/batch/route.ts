import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { isAdmin } from '@/lib/auth/permissions';
import {
  getAllDescendantDocumentIds,
  grantDocumentPermission,
  revokeDocumentPermission,
  getNodeById,
} from '@/lib/db/queries';

// POST - 批量授予节点及其所有子节点的权限
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 只有管理员可以授予权限
    if (!(await isAdmin())) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { nodeId, userId, permission } = body;

    if (!nodeId || !userId || !permission) {
      return NextResponse.json(
        { success: false, error: 'nodeId, userId, and permission are required' },
        { status: 400 }
      );
    }

    if (permission !== 'edit' && permission !== 'view') {
      return NextResponse.json(
        { success: false, error: 'permission must be "edit" or "view"' },
        { status: 400 }
      );
    }

    // 验证节点存在
    const node = await getNodeById(nodeId);
    if (!node) {
      return NextResponse.json(
        { success: false, error: 'Node not found' },
        { status: 404 }
      );
    }

    // 获取节点及其所有子节点的 documentId
    const documentIds = await getAllDescendantDocumentIds(nodeId);

    if (documentIds.length === 0) {
      return NextResponse.json(
        { success: false, error: '该节点及其子节点都没有关联文档，无法授权' },
        { status: 400 }
      );
    }

    // 批量授予权限
    const results = [];
    for (const documentId of documentIds) {
      const result = await grantDocumentPermission({
        documentId,
        userId: parseInt(userId),
        permission,
        grantedBy: session.user.id,
      });
      results.push(result);
    }

    return NextResponse.json({
      success: true,
      data: {
        nodeId,
        documentIds,
        grantedCount: results.length,
        permission,
      },
    });
  } catch (error) {
    console.error('Error granting batch permission:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to grant permission' },
      { status: 500 }
    );
  }
}

// DELETE - 批量撤销节点及其所有子节点的权限
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 只有管理员可以撤销权限
    if (!(await isAdmin())) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { nodeId, userId } = body;

    if (!nodeId || !userId) {
      return NextResponse.json(
        { success: false, error: 'nodeId and userId are required' },
        { status: 400 }
      );
    }

    // 验证节点存在
    const node = await getNodeById(nodeId);
    if (!node) {
      return NextResponse.json(
        { success: false, error: 'Node not found' },
        { status: 404 }
      );
    }

    // 获取节点及其所有子节点的 documentId
    const documentIds = await getAllDescendantDocumentIds(nodeId);

    if (documentIds.length === 0) {
      return NextResponse.json(
        { success: false, error: '该节点及其子节点都没有关联文档' },
        { status: 400 }
      );
    }

    // 批量撤销权限
    const results = [];
    for (const documentId of documentIds) {
      const result = await revokeDocumentPermission(
        documentId,
        parseInt(userId)
      );
      results.push(...result);
    }

    return NextResponse.json({
      success: true,
      data: {
        nodeId,
        documentIds,
        revokedCount: results.length,
      },
    });
  } catch (error) {
    console.error('Error revoking batch permission:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to revoke permission' },
      { status: 500 }
    );
  }
}



