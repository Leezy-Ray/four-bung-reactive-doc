import { NextRequest, NextResponse } from 'next/server';
import { getNodeById, updateNode, deleteNode } from '@/lib/db/queries';
import { updateNodePath } from '@/lib/db/node-utils';

// GET - 获取单个节点
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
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
    
    return NextResponse.json({ success: true, data: node });
  } catch (error) {
    console.error('Error fetching node:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch node' },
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
    const resolvedParams = await Promise.resolve(params);
    const nodeId = parseInt(resolvedParams.id);
    
    if (isNaN(nodeId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid node ID' },
        { status: 400 }
      );
    }
    
    const body = await request.json();
    const { title, parentId, content } = body;
    
    const node = await getNodeById(nodeId);
    if (!node) {
      return NextResponse.json(
        { success: false, error: 'Node not found' },
        { status: 404 }
      );
    }
    
    // 更新节点标题
    if (title !== undefined && title !== node.title) {
      await updateNode(nodeId, { title });
      // 标题改变后需要更新路径
      await updateNodePath(nodeId);
    }
    
    // 更新文档内容（如果是文档节点）
    if (!node.isDirectory && content !== undefined && node.documentId) {
      const { updateDocument } = await import('@/lib/db/queries');
      await updateDocument(node.documentId, { content });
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
    
    // 删除节点（级联删除会自动处理子节点和关联的文档）
    await deleteNode(nodeId);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting node:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete node' },
      { status: 500 }
    );
  }
}

