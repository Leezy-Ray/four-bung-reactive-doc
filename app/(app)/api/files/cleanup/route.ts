import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import cleanupUnusedFiles from '@/scripts/cleanup-unused-files';

/**
 * POST - 手动触发文件清理
 * 需要登录用户权限（可选：可以添加管理员权限检查）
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
    
    // 可选：检查管理员权限
    // if (session.user.role !== 'admin') {
    //   return NextResponse.json(
    //     { success: false, error: 'Forbidden: Admin only' },
    //     { status: 403 }
    //   );
    // }
    
    console.log(`[文件清理API] 用户 ${session.user.email} 手动触发文件清理`);
    
    // 执行清理
    const result = await cleanupUnusedFiles();
    
    return NextResponse.json({
      success: true,
      message: result.deletedFiles > 0 
        ? `成功清理 ${result.deletedFiles} 个未使用的文件，释放 ${result.freedSpaceMB?.toFixed(2)}MB 空间`
        : '没有未使用的文件',
      data: result,
    });
  } catch (error: any) {
    console.error('[文件清理API] 清理失败:', error);
    return NextResponse.json(
      { success: false, error: `清理失败: ${error.message}` },
      { status: 500 }
    );
  }
}

