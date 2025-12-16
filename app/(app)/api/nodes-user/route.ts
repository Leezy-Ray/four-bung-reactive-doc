import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import {
  getFolderTree,
  getUserFolders,
  createFolder,
  getUserFolderTreeStructure,
} from '@/lib/db/nodes-user-utils';
import { createUserDefaultRoot } from '@/lib/db/nodes-user-utils';
import { db } from '@/lib/db/queries';
import { nodesUser } from '@/lib/db/schema';
import { eq, and, isNull, asc } from 'drizzle-orm';

// GET - 获取用户目录树
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const tree = searchParams.get('tree') === 'true';
    const parentId = searchParams.get('parentId');
    const includeContent = searchParams.get('includeContent') === 'true'; // 是否包含文档内容

    const userId = session.user.id as number;

    // 确保用户有"我的文档"根目录（只检查未删除的）
    const existingRoot = await db.select()
      .from(nodesUser)
      .where(
        and(
          eq(nodesUser.ownerId, userId),
          isNull(nodesUser.parentId),
          isNull(nodesUser.deletedAt) // 只检查未删除的根目录
        )
      )
      .limit(1);

    if (existingRoot.length === 0) {
      // 创建默认目录
      await createUserDefaultRoot(userId);
    }

    if (tree) {
      // 返回目录树结构（格式和 nodes API 一样）
      const folderTree = await getUserFolderTreeStructure(userId, parentId ? parseInt(parentId) : null);
      return NextResponse.json({ success: true, data: folderTree });
    } else {
      // 返回目录列表（扁平结构）
      const folderList = await getUserFolders(userId);
      return NextResponse.json({ success: true, data: folderList });
    }
  } catch (error: any) {
    console.error('Error fetching nodes-user:', error);
    console.error('Error stack:', error?.stack);
    console.error('Error message:', error?.message);
    console.error('Error code:', error?.code);
    return NextResponse.json(
      { 
        success: false, 
        error: error?.message || 'Failed to fetch nodes-user',
        details: process.env.NODE_ENV === 'development' ? error?.stack : undefined
      },
      { status: 500 }
    );
  }
}

// POST - 创建目录
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { name, parentId, documentId, content } = body; // documentId 和 content 用于创建带文档的节点

    if (!name || !name.trim()) {
      return NextResponse.json(
        { success: false, error: '目录名称不能为空' },
        { status: 400 }
      );
    }

    const userId = session.user.id as number;

    

    // 如果提供了 documentId，创建带文档的节点；否则只创建目录
    if (documentId) {
      // 创建带文档的节点（使用事务确保一致性）
      const result = await db.transaction(async (tx) => {
        // 获取父节点信息（只查询未删除的）
        const parentFolder = await tx.select()
          .from(nodesUser)
          .where(and(
            eq(nodesUser.id, parentId),
            isNull(nodesUser.deletedAt) // 只查询未删除的节点
          ))
          .limit(1)
          .then(r => r[0]);

        if (!parentFolder) {
          throw new Error('Parent folder not found');
        }

        // 获取排序顺序（只查询未删除的节点）
        const conditions = [];
        if (parentId === null) {
          conditions.push(isNull(nodesUser.parentId));
        } else {
          conditions.push(eq(nodesUser.parentId, parentId));
        }
        conditions.push(eq(nodesUser.ownerId, userId));
        conditions.push(isNull(nodesUser.deletedAt)); // 只查询未删除的节点
        
        const existingNodes = await tx.select()
          .from(nodesUser)
          .where(and(...conditions))
          .orderBy(asc(nodesUser.sortOrder));
        
        const sortOrder = existingNodes.length === 0 ? 0 : existingNodes[existingNodes.length - 1].sortOrder + 1;

        // 创建 nodes_user 节点，关联到已存在的文档
        const [newNode] = await tx.insert(nodesUser).values({
          name: name.trim(),
          ownerId: userId,
          parentId: parentId,
          level: (parentFolder.level || 1) + 1,
          sortOrder,
          documentId: documentId,
          path: `${parentFolder.path || '我的文档'}/${name.trim()}`,
          pathSegments: [...(parentFolder.pathSegments as string[] || ['我的文档']), name.trim()],
        }).returning();

        return newNode;
      });

      return NextResponse.json({ success: true, data: result });
    } else {
      // 只创建目录（不关联文档）
      const newFolder = await createFolder(parentId, name.trim(), userId);
      return NextResponse.json({ success: true, data: newFolder });
    }
  } catch (error: any) {
    console.error('Error creating folder:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create folder' },
      { status: 500 }
    );
  }
}

