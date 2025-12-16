import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { getTrashItems, restoreDocument } from '@/lib/db/queries';

/**
 * GET - 获取回收站列表
 * 查询参数：
 * - type: 'public' | 'private' | undefined（全部）
 */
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
    const type = searchParams.get('type') as 'public' | 'private' | null;
    
    const userId = session.user.id as number;
    const items = await getTrashItems(userId, type || undefined);
    
    return NextResponse.json({
      success: true,
      data: items,
    });
  } catch (error) {
    console.error('Error fetching trash items:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch trash items' },
      { status: 500 }
    );
  }
}

/**
 * POST - 恢复文档
 * 请求体：{ trashId: number }
 */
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
    const { trashId } = body;
    
    if (!trashId || typeof trashId !== 'number') {
      return NextResponse.json(
        { success: false, error: 'trashId is required' },
        { status: 400 }
      );
    }
    
    const userId = session.user.id as number;
    await restoreDocument(trashId, userId);
    
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error restoring document:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to restore document' },
      { status: 500 }
    );
  }
}

