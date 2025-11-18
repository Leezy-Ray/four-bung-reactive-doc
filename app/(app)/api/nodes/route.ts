import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { auth } from '@/app/(auth)/auth';
import { 
  getNodeTree,
  getNodeTreeStructure,
  getNodeById, 
  createNode, 
  updateNode, 
  deleteNode,
  getRootNodes,
  getChildrenNodes,
  getParentLevelByNodeId,
  getDocumentById,
  db
} from '@/lib/db/queries';
import { canViewDocument, canEditDocument } from '@/lib/auth/permissions';
import { updateNodePath, getMaxSortOrder } from '@/lib/db/node-utils';
import { createDocument, documents, nodes } from '@/lib/db/queries';
import type { ContentDelta } from '@/types/content';
import { emptyDelta } from '@/types/content';

// GET - 获取节点树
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
    const parentId = searchParams.get('parentId');
    const tree = searchParams.get('tree') === 'true';
    const includeContent = searchParams.get('includeContent') === 'true'; // 是否包含文档内容
    
    const userId = session.user.id;
    
    // 确保用户有"我的文档"根节点
    const { ensureUserMyDocumentsNode } = await import('@/lib/db/queries');
    await ensureUserMyDocumentsNode(userId);
    
    if (tree) {
      // 根据 includeContent 参数决定是否包含文档内容
      if (includeContent) {
        // 返回完整树形结构（包含文档内容），只返回属于当前用户的节点
        const treeData = await getNodeTree(parentId ? parseInt(parentId) : null, userId);
        return NextResponse.json({ success: true, data: treeData });
      } else {
        // 返回轻量级树形结构（不包含文档内容），只返回属于当前用户的节点
        const treeData = await getNodeTreeStructure(parentId ? parseInt(parentId) : null, userId);
        return NextResponse.json({ success: true, data: treeData });
      }
    } else if (parentId) {
      // 返回指定父节点的子节点，只返回属于当前用户的节点
      const children = await getChildrenNodes(parseInt(parentId), userId);
      return NextResponse.json({ success: true, data: children });
    } else {
      // 返回根节点，只返回属于当前用户的节点
      const rootNodes = await getRootNodes(userId);
      return NextResponse.json({ success: true, data: rootNodes });
    }
  } catch (error) {
    console.error('Error fetching nodes:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch nodes' },
      { status: 500 }
    );
  }
}

// POST - 创建节点（统一为文件）
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, parentId, content } = body;
    
    if (!title) {
      return NextResponse.json(
        { success: false, error: 'Title is required' },
        { status: 400 }
      );
    }
    
    // 先进行认证检查
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }
    
    // 确保用户有"我的文档"根节点
    const { ensureUserMyDocumentsNode, getUserMyDocumentsNodeId } = await import('@/lib/db/queries');
    await ensureUserMyDocumentsNode(session.user.id);
    
    // 如果 parentId 为 null，自动设置为用户的"我的文档"根节点ID
    let actualParentId = parentId;
    if (!actualParentId) {
      const myDocumentsNodeId = await getUserMyDocumentsNodeId(session.user.id);
      if (!myDocumentsNodeId) {
        return NextResponse.json(
          { success: false, error: 'Failed to get "我的文档" root node' },
          { status: 500 }
        );
      }
      actualParentId = myDocumentsNodeId;
    }
    
    // 获取父节点信息
    let parentLevel = 0;
    const parentNode = await getNodeById(actualParentId);
    if (!parentNode) {
      return NextResponse.json(
        { success: false, error: 'Parent node not found' },
        { status: 404 }
      );
    }
    parentLevel = parentNode.level || 0;
    
    // 检查父节点是否属于当前用户（通过文档的 ownerId）
    if (parentNode.documentId) {
      const parentDocument = await getDocumentById(parentNode.documentId);
      if (parentDocument.length === 0 || parentDocument[0].ownerId !== session.user.id) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: 父节点不属于当前用户' },
          { status: 403 }
        );
      }
      
      // 检查是否有编辑权限（不能只是查看权限）
      if (!(await canEditDocument(parentNode.documentId))) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: 您只有查看权限，不能在此节点下新增子节点' },
          { status: 403 }
        );
      }
    } else {
      // 如果父节点没有 documentId，不允许创建子节点
      return NextResponse.json(
        { success: false, error: 'Parent node has no document' },
        { status: 400 }
      );
    }
    
    // 获取排序顺序
    const sortOrder = await getMaxSortOrder(actualParentId || null);
    
    // 使用事务确保 document 和 node 的创建是原子性的
    const documentContent: ContentDelta = content !== undefined ? content : emptyDelta;
    
    console.log('[POST /api/nodes] Starting transaction to create document and node');
    console.log('[POST /api/nodes] Document content:', JSON.stringify(documentContent));
    console.log('[POST /api/nodes] Node data: title=', title, 'parentId=', parentId, 'sortOrder=', sortOrder);

    const result = await db.transaction(async (tx) => {
      // 1. 在事务中创建 document（设置所有者为当前用户）
      console.log('[POST /api/nodes] Transaction Step 1: Creating document');
      const document = await tx.insert(documents).values({ 
        content: documentContent,
        ownerId: session.user.id,
      }).returning();
      
      if (!document || document.length === 0 || !document[0] || !document[0].id) {
        throw new Error('Failed to create document: invalid result');
      }
      
      const documentId = document[0].id;
      console.log('[POST /api/nodes] Transaction Step 1: Document created with id:', documentId);
      
      // 验证 documentId
      if (typeof documentId !== 'number' || isNaN(documentId)) {
        throw new Error(`Invalid document ID: ${documentId}`);
      }
      
      // 2. 在同一个事务中创建 node（使用刚创建的 documentId）
      console.log('[POST /api/nodes] Transaction Step 2: Creating node with documentId:', documentId);
      const nodeData = {
        title,
        parentId: actualParentId,
        level: parentLevel + 1,
        sortOrder,
        documentId,
      };
      
      const node = await tx.insert(nodes).values(nodeData).returning();
      
      if (!node || node.length === 0) {
        throw new Error('Failed to create node: empty result');
      }
      
      console.log('[POST /api/nodes] Transaction Step 2: Node created with id:', node[0].id);
      
      // 3. 在事务中查询完整的节点信息（包含 document）
      console.log('[POST /api/nodes] Transaction Step 3: Retrieving created node with document');
      const nodeWithDoc = await tx
        .select({
          node: nodes,
          document: documents,
        })
        .from(nodes)
        .leftJoin(documents, eq(nodes.documentId, documents.id))
        .where(eq(nodes.id, node[0].id))
        .limit(1);
      
      if (!nodeWithDoc || nodeWithDoc.length === 0) {
        throw new Error('Failed to retrieve created node from transaction');
      }
      
      // 4. 更新路径（在事务外，因为 updateNodePath 可能使用全局 db）
      try {
        await updateNodePath(node[0].id);
        console.log('[POST /api/nodes] Transaction Step 4: Node path updated');
      } catch (pathError: any) {
        console.error('[POST /api/nodes] Error updating node path (non-fatal):', pathError);
        // 路径更新失败不影响节点创建，继续
      }
      
      // 返回创建的节点（包含 document 信息）
      return {
        ...nodeWithDoc[0].node,
        document: nodeWithDoc[0].document,
      };
    });
    
    console.log('[POST /api/nodes] Transaction completed successfully');
    return NextResponse.json({ success: true, data: result });
    
  } catch (error: any) {
    console.error('[POST /api/nodes] Transaction failed:', error);
    console.error('[POST /api/nodes] Error code:', error?.code);
    console.error('[POST /api/nodes] Error message:', error?.message);
    console.error('[POST /api/nodes] Error details:', error?.stack);
    
    // 优先检查错误代码：23505 = 唯一约束冲突，23503 = 外键约束失败
    // 检查是否是唯一约束冲突（错误代码 23505）
    if (error?.code === '23505') {
      return NextResponse.json(
        { success: false, error: '同一目录下已存在相同名称的节点，请使用不同的名称' },
        { status: 400 }
      );
    }

    // 检查是否是外键约束失败（错误代码 23503）
    if (error?.code === '23503') {
      return NextResponse.json(
        { success: false, error: `外键约束失败: ${error?.message || 'Unknown error'}` },
        { status: 400 }
      );
    }

    // 如果错误代码不存在，检查错误消息中的关键字（作为后备方案）
    const errorMessage = error?.message?.toLowerCase() || '';
    
    // 检查唯一约束关键字（在错误消息中）
    if (errorMessage.includes('unique') || errorMessage.includes('duplicate') || errorMessage.includes('uniqueParentTitle') || errorMessage.includes('nodes_parent_id_title_unique')) {
      return NextResponse.json(
        { success: false, error: '同一目录下已存在相同名称的节点，请使用不同的名称' },
        { status: 400 }
      );
    }

    // 检查外键约束关键字（在错误消息中）
    if (errorMessage.includes('foreign key') || (errorMessage.includes('constraint') && errorMessage.includes('document_id'))) {
      return NextResponse.json(
        { success: false, error: `外键约束失败: ${error?.message || 'Unknown error'}` },
        { status: 400 }
      );
    }

    // 返回详细错误信息
    return NextResponse.json(
      {
        success: false,
        error: `Failed to create node: ${error?.message || 'Unknown error'}`,
        errorCode: error?.code,
        details: error?.stack,
      },
      { status: 500 }
    );
  }
}

// PUT - 更新节点
export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { id, title, parentId, content } = body;
    
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Node ID is required' },
        { status: 400 }
      );
    }
    
    const node = await getNodeById(id);
    if (!node) {
      return NextResponse.json(
        { success: false, error: 'Node not found' },
        { status: 404 }
      );
    }

    // 检查编辑权限（更新节点或文档内容需要编辑权限）
    if (node.documentId && !(await canEditDocument(node.documentId))) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: No permission to edit this document' },
        { status: 403 }
      );
    }
    
    // 更新节点标题
    if (title !== undefined) {
      await updateNode(id, { title });
    }
    
    // 更新父节点（移动节点）
    if (parentId !== undefined && parentId !== node.parentId) {
      const newParent = parentId ? await getNodeById(parentId) : null;
      if (parentId && !newParent) {
        return NextResponse.json(
          { success: false, error: 'Parent node not found' },
          { status: 404 }
        );
      }
      
      // 检查新父节点是否属于当前用户
      if (newParent && newParent.documentId) {
        const parentDocument = await getDocumentById(newParent.documentId);
        if (parentDocument.length === 0 || parentDocument[0].ownerId !== session.user.id) {
          return NextResponse.json(
            { success: false, error: 'Forbidden: 新父节点不属于当前用户' },
            { status: 403 }
          );
        }
      }
      
      const newLevel = newParent ? newParent.level + 1 : 1;
      const maxSortOrder = await getMaxSortOrder(parentId || null);
      
      await updateNode(id, {
        parentId: parentId || null,
        level: newLevel,
        sortOrder: maxSortOrder,
      });
    }
    
    // 更新文档内容（如果节点有关联的文档）
    if (content !== undefined) {
      if (node.documentId) {
        // 如果已有文档，更新内容
        const { updateDocument } = await import('@/lib/db/queries');
        await updateDocument(node.documentId, { content });
      } else if (content) {
        // 如果之前没有文档，现在提供了内容，创建新文档并关联
        const documentContent: ContentDelta = content || emptyDelta;
        const document = await createDocument({ content: documentContent });
        await updateNode(id, { documentId: document[0].id });
      }
    }
    
    // 更新路径
    await updateNodePath(id);
    
    // 重新获取节点
    const updatedNode = await getNodeById(id);
    
    return NextResponse.json({ success: true, data: updatedNode });
  } catch (error) {
    console.error('Error updating node:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update node' },
      { status: 500 }
    );
  }
}

// DELETE - 删除节点
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Node ID is required' },
        { status: 400 }
      );
    }
    
    const node = await getNodeById(parseInt(id));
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
    
    // 删除节点（级联删除会自动处理子节点和关联的文档）
    await deleteNode(parseInt(id));
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting node:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete node' },
      { status: 500 }
    );
  }
}

