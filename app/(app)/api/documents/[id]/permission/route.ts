import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { checkDocumentPermission } from '@/lib/auth/permissions';

// GET - 获取当前用户对文档的权限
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
    
    if (isNaN(documentId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid document ID' },
        { status: 400 }
      );
    }

    const permission = await checkDocumentPermission(documentId, session.user.id);
    
    return NextResponse.json({ 
      success: true, 
      data: { permission } 
    });
  } catch (error) {
    console.error('Error fetching document permission:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch document permission' },
      { status: 500 }
    );
  }
}



