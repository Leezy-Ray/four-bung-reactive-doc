import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { db } from '@/lib/db/queries';
import { nodesUser } from '@/lib/db/schema';
import { eq, and, isNull } from 'drizzle-orm';
import {
  renameFolder,
  deleteFolder,
  moveFolder,
} from '@/lib/db/nodes-user-utils';

// GET - 获取单个目录及其文档
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const resolvedParams = await Promise.resolve(params);
    const folderId = parseInt(resolvedParams.id);

    if (isNaN(folderId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid folder ID' },
        { status: 400 }
      );
    }

    const folder = await db.select()
      .from(nodesUser)
      .where(and(
        eq(nodesUser.id, folderId),
        isNull(nodesUser.deletedAt) // 只查询未删除的节点
      ))
      .limit(1);

    if (folder.length === 0) {
      return NextResponse.json(
        { success: false, error: '目录不存在' },
        { status: 404 }
      );
    }

    // 私有目录不做权限管理，移除权限检查

    return NextResponse.json({
      success: true,
      data: folder[0],
    });
  } catch (error) {
    console.error('Error fetching folder:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch folder' },
      { status: 500 }
    );
  }
}

// PUT - 更新目录（重命名或移动）
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const resolvedParams = await Promise.resolve(params);
    const folderId = parseInt(resolvedParams.id);

    if (isNaN(folderId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid folder ID' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { name, parentId, targetIndex } = body;

    const userId = session.user.id as number;

    // 获取当前节点信息（只查询未删除的）
    const currentFolder = await db.select()
      .from(nodesUser)
      .where(and(
        eq(nodesUser.id, folderId),
        isNull(nodesUser.deletedAt) // 只查询未删除的节点
      ))
      .limit(1);

    if (currentFolder.length === 0) {
      return NextResponse.json(
        { success: false, error: '目录不存在' },
        { status: 404 }
      );
    }

    const currentParentId = currentFolder[0].parentId;

    // 如果提供了 parentId 或 targetIndex，执行移动操作
    // 注意：即使 parentId 没变，如果有 targetIndex，也需要更新 sort_order
    if (parentId !== undefined || targetIndex !== undefined) {
      // 确定实际的 parentId（如果有 targetIndex 但 parentId 没变，使用当前的 parentId）
      const actualParentId = parentId !== undefined 
        ? (parentId === null ? null : parseInt(parentId))
        : currentParentId;
      
      // 移动目录
      await moveFolder(
        folderId, 
        actualParentId, 
        userId,
        targetIndex !== undefined ? targetIndex : undefined
      );
    } else if (name && name.trim()) {
      // 否则执行重命名操作
      await renameFolder(folderId, name.trim(), userId);
    } else {
      return NextResponse.json(
        { success: false, error: '必须提供 name 或 parentId' },
        { status: 400 }
      );
    }

    // 重新获取目录（只查询未删除的）
    const updatedFolder = await db.select()
      .from(nodesUser)
      .where(and(
        eq(nodesUser.id, folderId),
        isNull(nodesUser.deletedAt) // 只查询未删除的节点
      ))
      .limit(1);

    return NextResponse.json({ success: true, data: updatedFolder[0] });
  } catch (error: any) {
    console.error('Error updating folder:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update folder' },
      { status: 500 }
    );
  }
}

// DELETE - 删除目录
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const resolvedParams = await Promise.resolve(params);
    const folderId = parseInt(resolvedParams.id);

    if (isNaN(folderId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid folder ID' },
        { status: 400 }
      );
    }

    const userId = session.user.id as number;

    // 删除目录
    await deleteFolder(folderId, userId);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting folder:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete folder' },
      { status: 500 }
    );
  }
}

