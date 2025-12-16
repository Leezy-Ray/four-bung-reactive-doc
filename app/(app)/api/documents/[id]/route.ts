import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { getDocumentById, updateDocument, deleteDocument, getNodeByDocumentId } from '@/lib/db/queries';
import { canViewDocument, canEditDocument } from '@/lib/auth/permissions';
import { db } from '@/lib/db/queries';
import { nodesUser } from '@/lib/db/schema';
import { eq, and, isNull } from 'drizzle-orm';
import type { ContentDelta } from '@/types/content';

// GET - 获取文档
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { id } = await params;
    const documentId = parseInt(id);
    
    // 先获取文档，判断是公共还是私有
    const docResult = await getDocumentById(documentId);
    
    if (docResult.data.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // 如果是私有文档，检查是否是所有者（不需要权限检查）
    if (docResult.isPublic === false) {
      const userId = session.user.id as number;
      const [nodeUser] = await db
        .select()
        .from(nodesUser)
        .where(
          and(
            eq(nodesUser.documentId, documentId),
            eq(nodesUser.ownerId, userId),
            isNull(nodesUser.deletedAt) // 只查询未删除的节点
          )
        )
        .limit(1);
      
      if (!nodeUser) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: You are not the owner of this document or the document has been deleted' },
          { status: 403 }
        );
      }
    } else {
      // 公共文档：检查查看权限
      if (!(await canViewDocument(documentId))) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: No permission to view this document' },
          { status: 403 }
        );
      }
    }
    
    return NextResponse.json({ success: true, data: docResult.data[0] });
  } catch (error: any) {
    console.error('Error fetching document:', error);
    console.error('Error stack:', error?.stack);
    console.error('Error message:', error?.message);
    return NextResponse.json(
      { 
        success: false, 
        error: error?.message || 'Failed to fetch document',
        details: process.env.NODE_ENV === 'development' ? error?.stack : undefined
      },
      { status: 500 }
    );
  }
}

// PUT - 更新文档内容
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { id } = await params;
    const documentId = parseInt(id);
    
    // 先获取文档，判断是公共还是私有
    const docResult = await getDocumentById(documentId);
    
    if (docResult.data.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // 如果是私有文档，检查是否是所有者（不需要权限检查）
    if (docResult.isPublic === false) {
      const userId = session.user.id as number;
      const [nodeUser] = await db
        .select()
        .from(nodesUser)
        .where(
          and(
            eq(nodesUser.documentId, documentId),
            eq(nodesUser.ownerId, userId),
            isNull(nodesUser.deletedAt) // 只查询未删除的节点
          )
        )
        .limit(1);
      
      if (!nodeUser) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: You are not the owner of this document or the document has been deleted' },
          { status: 403 }
        );
      }
    } else {
      // 公共文档：检查编辑权限
    if (!(await canEditDocument(documentId))) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: No permission to edit this document' },
        { status: 403 }
      );
      }
    }

    const body = await request.json();
    const { content } = body;
    
    if (!content) {
      return NextResponse.json(
        { success: false, error: 'Content is required' },
        { status: 400 }
      );
    }
    
    const updated = await updateDocument(documentId, { content }); // isPublic 会自动检测
    
    return NextResponse.json({ success: true, data: updated[0] });
  } catch (error) {
    console.error('Error updating document:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update document' },
      { status: 500 }
    );
  }
}

// DELETE - 删除文档
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { id } = await params;
    const documentId = parseInt(id);
    
    // 先获取文档，判断是公共还是私有
    const docResult = await getDocumentById(documentId);
    
    if (docResult.data.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // 如果是私有文档，检查是否是所有者（不需要权限检查）
    if (docResult.isPublic === false) {
      const userId = session.user.id as number;
      const [nodeUser] = await db
        .select()
        .from(nodesUser)
        .where(
          and(
            eq(nodesUser.documentId, documentId),
            eq(nodesUser.ownerId, userId),
            isNull(nodesUser.deletedAt) // 只查询未删除的节点
          )
        )
        .limit(1);
      
      if (!nodeUser) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: You are not the owner of this document or the document has been deleted' },
          { status: 403 }
        );
      }
    } else {
      // 公共文档：检查编辑权限（只有有编辑权限的用户才能删除）
    if (!(await canEditDocument(documentId))) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: No permission to delete this document' },
        { status: 403 }
      );
      }
    }

    const userId = session.user.id as number;
    
    // 获取节点信息（用于记录到回收站）
    let nodeId: number | undefined;
    let nodeType: 'public' | 'private' | undefined;
    let originalPath: string | undefined;
    let originalParentId: number | null | undefined;
    
    if (docResult.isPublic === false) {
      // 私有文档：查找对应的 nodesUser（只查询未删除的节点）
      const [nodeUser] = await db
        .select()
        .from(nodesUser)
        .where(
          and(
            eq(nodesUser.documentId, documentId),
            isNull(nodesUser.deletedAt)
          )
        )
        .limit(1);
      if (nodeUser) {
        nodeId = nodeUser.id;
        nodeType = 'private';
        originalPath = nodeUser.path || undefined;
        originalParentId = nodeUser.parentId;
      }
    } else {
      // 公共文档：查找对应的 nodes
      const node = await getNodeByDocumentId(documentId);
      if (node) {
        nodeId = node.id;
        nodeType = 'public';
        originalPath = node.path || undefined;
        originalParentId = node.parentId;
      }
    }
    
    await deleteDocument(
      documentId,
      userId,
      nodeId,
      nodeType,
      originalPath,
      originalParentId,
      docResult.isPublic
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting document:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete document' },
      { status: 500 }
    );
  }
}

