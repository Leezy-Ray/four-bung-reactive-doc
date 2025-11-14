import { NextRequest, NextResponse } from 'next/server';
import { 
  getNodeTree, 
  getNodeById, 
  createNode, 
  updateNode, 
  deleteNode,
  getRootNodes,
  getChildrenNodes 
} from '@/lib/db/queries';
import { updateNodePath, getMaxSortOrder } from '@/lib/db/node-utils';
import { createDocument } from '@/lib/db/queries';
import type { ContentDelta } from '@/types/content';
import { emptyDelta } from '@/types/content';

// GET - 获取节点树
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const parentId = searchParams.get('parentId');
    const tree = searchParams.get('tree') === 'true';
    
    if (tree) {
      // 返回完整树形结构
      const treeData = await getNodeTree(parentId ? parseInt(parentId) : null);
      return NextResponse.json({ success: true, data: treeData });
    } else if (parentId) {
      // 返回指定父节点的子节点
      const children = await getChildrenNodes(parseInt(parentId));
      return NextResponse.json({ success: true, data: children });
    } else {
      // 返回根节点
      const rootNodes = await getRootNodes();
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

// POST - 创建节点
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, isDirectory, parentId, content } = body;
    
    if (!title) {
      return NextResponse.json(
        { success: false, error: 'Title is required' },
        { status: 400 }
      );
    }
    
    // 获取父节点信息（如果存在）
    let parentLevel = 0;
    if (parentId) {
      const parent = await getNodeById(parentId);
      if (!parent) {
        return NextResponse.json(
          { success: false, error: 'Parent node not found' },
          { status: 404 }
        );
      }
      parentLevel = parent.level || 0;
    }
    
    // 创建文档（如果是文档节点）
    let documentId: number | null = null;
    if (!isDirectory) {
      const documentContent: ContentDelta = content || emptyDelta;
      const document = await createDocument({ content: documentContent });
      documentId = document[0].id;
    }
    
    // 获取排序顺序
    const sortOrder = await getMaxSortOrder(parentId || null);
    
    // 创建节点
    const node = await createNode({
      title,
      isDirectory: isDirectory || false,
      parentId: parentId || null,
      level: parentLevel + 1,
      sortOrder,
      documentId,
    });
    
    // 更新路径
    try {
      await updateNodePath(node[0].id);
    } catch (error: any) {
      console.error('Error updating node path:', error);
      // 即使路径更新失败，节点已创建，继续返回
    }
    
    // 重新获取节点（包含路径信息）
    const createdNode = await getNodeById(node[0].id);
    
    if (!createdNode) {
      return NextResponse.json(
        { success: false, error: 'Failed to retrieve created node' },
        { status: 500 }
      );
    }
    
    return NextResponse.json({ success: true, data: createdNode });
  } catch (error: any) {
    console.error('Error creating node:', error);
    
    // 检查是否是唯一约束冲突
    if (error?.code === '23505' || error?.message?.includes('unique') || error?.message?.includes('duplicate')) {
      return NextResponse.json(
        { success: false, error: '同一目录下已存在相同名称的节点，请使用不同的名称' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create node', details: error?.stack },
      { status: 500 }
    );
  }
}

// PUT - 更新节点
export async function PUT(request: NextRequest) {
  try {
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
      
      const newLevel = newParent ? newParent.level + 1 : 1;
      const maxSortOrder = await getMaxSortOrder(parentId || null);
      
      await updateNode(id, {
        parentId: parentId || null,
        level: newLevel,
        sortOrder: maxSortOrder,
      });
    }
    
    // 更新文档内容（如果是文档节点）
    if (!node.isDirectory && content !== undefined && node.documentId) {
      const { updateDocument } = await import('@/lib/db/queries');
      await updateDocument(node.documentId, { content });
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

