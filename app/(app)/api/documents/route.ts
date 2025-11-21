import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { db } from '@/lib/db/queries';
import { documentsPublic, documentsPrivate } from '@/lib/db/schema';
import { emptyDelta } from '@/types/content';
import type { ContentDelta } from '@/types/content';

// POST - 创建文档（纯粹创建文档，不负责创建目录）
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
      // 创建私有文档
      const newDocument = await db.insert(documentsPrivate).values({
        title: title || '新文档',
        content: documentContent,
      }).returning();
      
      return NextResponse.json({ success: true, data: newDocument[0] });
    }

  } catch (error: any) {
    console.error('Error creating document:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create document' },
      { status: 500 }
    );
  }
}

