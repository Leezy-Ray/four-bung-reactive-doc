import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { getDocumentById, updateDocument, deleteDocument } from '@/lib/db/queries';
import { canViewDocument, canEditDocument } from '@/lib/auth/permissions';
import { db } from '@/lib/db/queries';
import { nodesUser } from '@/lib/db/schema';
import { eq, and } from 'drizzle-orm';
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
            eq(nodesUser.ownerId, userId)
          )
        )
        .limit(1);
      
      if (!nodeUser) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: You are not the owner of this document' },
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
    
    // 添加调试日志
    const docContentStr = docResult.data[0].content ? JSON.stringify(docResult.data[0].content) : 'null';
    const getLogPrefix = `[API_DOCUMENTS_GET] [${new Date().toISOString()}]`;
    console.log(`${getLogPrefix} ========== 返回文档数据 ==========`);
    console.log(`${getLogPrefix} 文档ID: ${documentId}`);
    console.log(`${getLogPrefix} 文档内容长度: ${docContentStr.length}`);
    console.log(`${getLogPrefix} 文档内容预览: ${docContentStr.substring(0, 300)}`);
    console.log(`${getLogPrefix} 文档内容完整:`, docResult.data[0].content);
    
    return NextResponse.json({ success: true, data: docResult.data[0] });
  } catch (error) {
    console.error('Error fetching document:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch document' },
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
            eq(nodesUser.ownerId, userId)
          )
        )
        .limit(1);
      
      if (!nodeUser) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: You are not the owner of this document' },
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
    
    const timestamp = new Date().toISOString();
    const logPrefix = `[DB_UPDATE] [${timestamp}]`;
    const contentStr = JSON.stringify(content);
    
    console.log(`${logPrefix} ========== 数据库更新文档 ==========`);
    console.log(`${logPrefix} 文档ID: ${documentId}`);
    console.log(`${logPrefix} 内容长度: ${contentStr.length}`);
    console.log(`${logPrefix} 内容预览:`, contentStr.substring(0, 200));
    
    if (!content) {
      console.error(`${logPrefix} 错误: 内容为空`);
      return NextResponse.json(
        { success: false, error: 'Content is required' },
        { status: 400 }
      );
    }
    
    // 先获取当前文档内容，用于对比
    const currentDocResult = await getDocumentById(documentId);
    if (currentDocResult.data.length > 0) {
      const currentContent = currentDocResult.data[0].content;
      const currentContentStr = JSON.stringify(currentContent);
      console.log(`${logPrefix} 当前数据库内容长度: ${currentContentStr.length}`);
      console.log(`${logPrefix} 当前数据库内容预览:`, currentContentStr.substring(0, 200));
      
      if (currentContentStr === contentStr) {
        console.log(`${logPrefix} 内容相同，跳过更新`);
      } else {
        console.log(`${logPrefix} 内容不同，执行更新`);
      }
    }
    
    const updated = await updateDocument(documentId, { content }); // isPublic 会自动检测
    
    const updatedContentStr = JSON.stringify(updated[0].content);
    console.log(`${logPrefix} 更新后内容长度: ${updatedContentStr.length}`);
    console.log(`${logPrefix} 更新后内容预览:`, updatedContentStr.substring(0, 200));
    console.log(`${logPrefix} 更新后内容完整:`, updated[0].content);
    console.log(`${logPrefix} ========== 数据库更新完成 ==========`);
    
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
            eq(nodesUser.ownerId, userId)
          )
        )
        .limit(1);
      
      if (!nodeUser) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: You are not the owner of this document' },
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

    await deleteDocument(documentId); // isPublic 会自动检测
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting document:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete document' },
      { status: 500 }
    );
  }
}

