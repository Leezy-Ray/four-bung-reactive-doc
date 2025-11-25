import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { db } from '@/lib/db/queries';
import { documentsPublic, documentsPrivate } from '@/lib/db/schema';
import { emptyDelta } from '@/types/content';
import type { ContentDelta } from '@/types/content';

// POST - 创建文档（仅支持公共文档，私有文档必须通过 /api/nodes-user 创建）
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
    const { title, content, isPublic } = body; // isPublic: true 表示公共文档，false 表示私有文档

    const documentContent: ContentDelta = content !== undefined ? content : emptyDelta;
    
    if (isPublic) {
      // 创建公共文档
      const newDocument = await db.insert(documentsPublic).values({
        title: title || '新文档',
        content: documentContent,
      }).returning();
      
      return NextResponse.json({ success: true, data: newDocument[0] });
    } else {
      // 禁止直接创建私有文档，私有文档必须通过 /api/nodes-user 创建
      // 这样可以确保每个私有文档都有对应的 nodes_user 记录，保持数据一致性
      return NextResponse.json(
        { 
          success: false, 
          error: '私有文档不能直接创建，请使用 /api/nodes-user 接口创建。这样可以确保每个私有文档都有对应的目录节点。' 
        },
        { status: 400 }
      );
    }

  } catch (error: any) {
    console.error('Error creating document:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create document' },
      { status: 500 }
    );
  }
}

