import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { isAdmin } from '@/lib/auth/permissions';
import {
  getDocumentPermissions,
  grantDocumentPermission,
  revokeDocumentPermission,
} from '@/lib/db/queries';

// GET - 获取文档的所有权限列表
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 只有管理员可以查看所有权限
    if (!(await isAdmin())) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const documentId = searchParams.get('documentId');

    if (!documentId) {
      return NextResponse.json(
        { success: false, error: 'documentId is required' },
        { status: 400 }
      );
    }

    const permissions = await getDocumentPermissions(parseInt(documentId));
    
    return NextResponse.json({ success: true, data: permissions });
  } catch (error) {
    console.error('Error fetching permissions:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch permissions' },
      { status: 500 }
    );
  }
}

// POST - 授予文档权限（仅管理员）
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 只有管理员可以授予权限
    if (!(await isAdmin())) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { documentId, userId, permission } = body;

    if (!documentId || !userId || !permission) {
      return NextResponse.json(
        { success: false, error: 'documentId, userId, and permission are required' },
        { status: 400 }
      );
    }

    if (permission !== 'edit' && permission !== 'view') {
      return NextResponse.json(
        { success: false, error: 'permission must be "edit" or "view"' },
        { status: 400 }
      );
    }

    const result = await grantDocumentPermission({
      documentId: parseInt(documentId),
      userId: parseInt(userId),
      permission,
      grantedBy: session.user.id,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error('Error granting permission:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to grant permission' },
      { status: 500 }
    );
  }
}

// DELETE - 撤销文档权限（仅管理员）
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 只有管理员可以撤销权限
    if (!(await isAdmin())) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const documentId = searchParams.get('documentId');
    const userId = searchParams.get('userId');

    if (!documentId || !userId) {
      return NextResponse.json(
        { success: false, error: 'documentId and userId are required' },
        { status: 400 }
      );
    }

    await revokeDocumentPermission(
      parseInt(documentId),
      parseInt(userId)
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error revoking permission:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to revoke permission' },
      { status: 500 }
    );
  }
}


