import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { getNodeById, updateNode, deleteNode } from '@/lib/db/queries';
import { updateNodePath, moveNode } from '@/lib/db/node-utils';
import { canViewDocument, canEditDocument } from '@/lib/auth/permissions';
import type { ContentDelta } from '@/types/content';

// GET - 获取单个节点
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
    const nodeId = parseInt(resolvedParams.id);
    
    if (isNaN(nodeId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid node ID' },
        { status: 400 }
      );
    }
    
    console.log(`[API_NODES_GET] 开始查询节点，nodeId: ${nodeId}`);
    
    // 通过 nodeId 查找节点（nodes 表 -> documents_public）
    const node = await getNodeById(nodeId);
    
    if (!node) {
      console.error(`[API_NODES_GET] 节点未找到，nodeId: ${nodeId}`);
      return NextResponse.json(
        { success: false, error: 'Node not found' },
        { status: 404 }
      );
    }
    
    console.log(`[API_NODES_GET] 节点找到，nodeId: ${node.id}, documentId: ${node.documentId}`);

    // 检查查看权限
    if (node.documentId) {
      try {
        const hasPermission = await canViewDocument(node.documentId);
        if (!hasPermission) {
          console.error(`[API_NODES_GET] 无查看权限，nodeId: ${nodeId}, documentId: ${node.documentId}`);
          return NextResponse.json(
            { success: false, error: 'Forbidden: No permission to view this document' },
            { status: 403 }
          );
        }
      } catch (permError: any) {
        console.error(`[API_NODES_GET] 权限检查失败，nodeId: ${nodeId}, documentId: ${node.documentId}`, permError);
        return NextResponse.json(
          { success: false, error: `Permission check failed: ${permError?.message || 'Unknown error'}` },
          { status: 500 }
        );
      }
    }
    
    // 添加调试日志
    const contentStr = node.document?.content ? JSON.stringify(node.document.content) : 'null';
    console.log(`[API_NODES_GET] [${new Date().toISOString()}] ========== 返回节点数据 ==========`);
    console.log(`[API_NODES_GET] 节点ID: ${nodeId}`);
    console.log(`[API_NODES_GET] 文档ID: ${node.documentId}`);
    console.log(`[API_NODES_GET] 文档内容长度: ${contentStr.length}`);
    console.log(`[API_NODES_GET] 文档内容预览: ${contentStr.substring(0, 300)}`);
    console.log(`[API_NODES_GET] 文档内容完整:`, node.document?.content);
    
    return NextResponse.json({ success: true, data: node });
  } catch (error: any) {
    console.error('[API_NODES_GET] 错误详情:', {
      message: error?.message,
      stack: error?.stack,
      code: error?.code,
      name: error?.name,
    });
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to fetch node',
        details: error?.message || 'Unknown error'
      },
      { status: 500 }
    );
  }
}

// PUT - 更新单个节点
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
    const nodeId = parseInt(resolvedParams.id);
    
    if (isNaN(nodeId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid node ID' },
        { status: 400 }
      );
    }
    
    const body = await request.json();
    const { title, parentId, content, targetIndex } = body;
    
    const node = await getNodeById(nodeId);
    if (!node) {
      return NextResponse.json(
        { success: false, error: 'Node not found' },
        { status: 404 }
      );
    }

    const userId = session.user.id as number;

    // 如果提供了 parentId 或 targetIndex，执行移动操作
    // 注意：如果有 targetIndex，即使 parentId 没变，也需要更新 sort_order
    if (parentId !== undefined || targetIndex !== undefined) {
      // 确定实际的 parentId（如果有 targetIndex 但 parentId 没变，使用当前的 parentId）
      const actualParentId = parentId !== undefined 
        ? (parentId === null ? null : parseInt(parentId))
        : node.parentId;
      
      // 移动节点（内部会检查源节点和目标节点的编辑权限）
      await moveNode(nodeId, actualParentId, userId, targetIndex);
    } else {
      // 否则执行其他更新操作
      
      // 检查编辑权限（更新节点或文档内容需要编辑权限）
      if (node.documentId && !(await canEditDocument(node.documentId))) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: No permission to edit this document' },
          { status: 403 }
        );
      }
      
      // 更新节点标题
      if (title !== undefined && title !== node.title) {
        await updateNode(nodeId, { title });
        // 同步更新关联的 documents_public 表的标题
        if (node.documentId) {
          const { updateDocument } = await import('@/lib/db/queries');
          await updateDocument(node.documentId, { title }, true); // isPublic = true (nodes 表关联公共文档)
        }
        // 标题改变后需要更新路径
        await updateNodePath(nodeId);
      }
      
      // 更新文档内容（如果节点有关联的文档）
      if (content !== undefined) {
        if (node.documentId) {
          // 如果已有文档，更新内容
          // 注意：content 可能是 null（表示空文档），这是合法的
          const { updateDocument } = await import('@/lib/db/queries');
          const { emptyDelta } = await import('@/types/content');
          // 如果 content 是 null，使用 emptyDelta；否则使用提供的 content
          const documentContent: ContentDelta = content || emptyDelta;
          await updateDocument(node.documentId, { content: documentContent }, true); // isPublic = true (nodes 表关联公共文档)
        } else {
          // 如果之前没有文档，现在提供了内容，创建新文档并关联
          const { createDocument } = await import('@/lib/db/queries');
          const { emptyDelta } = await import('@/types/content');
          // 如果 content 是 null 或 undefined，使用 emptyDelta
          const documentContent: ContentDelta = content || emptyDelta;
          const document = await createDocument({ content: documentContent }, true); // isPublic = true (nodes 表关联公共文档)
          await updateNode(nodeId, { documentId: document[0].id });
        }
      }
    }
    
    // 重新获取节点
    const updatedNode = await getNodeById(nodeId);
    
    if (!updatedNode) {
      return NextResponse.json(
        { success: false, error: 'Node not found after update' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, data: updatedNode });
  } catch (error: any) {
    console.error('Error updating node:', error);
    
    // 检查是否是唯一约束冲突（同一父节点下标题重复）
    if (error?.code === '23505' || error?.message?.includes('unique') || error?.message?.includes('duplicate')) {
      return NextResponse.json(
        { success: false, error: '同一目录下已存在相同名称的节点，请使用不同的名称' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update node', details: error?.stack },
      { status: 500 }
    );
  }
}

// DELETE - 删除单个节点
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
    const nodeId = parseInt(resolvedParams.id);
    
    if (isNaN(nodeId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid node ID' },
        { status: 400 }
      );
    }
    
    const node = await getNodeById(nodeId);
    if (!node) {
      return NextResponse.json(
        { success: false, error: 'Node not found' },
        { status: 404 }
      );
    }

    // 检查编辑权限（删除节点需要编辑权限）
    if (node.documentId && !(await canEditDocument(node.documentId))) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: No permission to delete this document' },
        { status: 403 }
      );
    }
    
    // 软删除节点（移动到回收站）
    const userId = session.user.id as number;
    await deleteNode(nodeId, userId);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting node:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete node' },
      { status: 500 }
    );
  }
}

