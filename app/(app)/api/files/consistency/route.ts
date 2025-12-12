import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db/queries';
import { files } from '@/lib/db/schema';
import { eq, isNull } from 'drizzle-orm';

/**
 * 检查文件一致性
 * GET: 检查files表和uploads文件夹的一致性
 * POST: 清理不一致的文件（删除数据库记录或物理文件）
 */
export async function GET(request: NextRequest) {
  try {
    // 获取数据库中的所有文件记录
    const dbFiles = await db.select().from(files);
    
    // 检查哪些文件缺少内容
    const filesWithoutContent: Array<{ id: number; fileName: string; fileUrl: string | null }> = [];
    
    for (const dbFile of dbFiles) {
      if (!dbFile.fileContent || dbFile.fileContent.trim() === '') {
        filesWithoutContent.push({
          id: dbFile.id,
          fileName: dbFile.fileName,
          fileUrl: dbFile.fileUrl,
        });
      }
    }

    const isConsistent = filesWithoutContent.length === 0;

    return NextResponse.json({
      success: true,
      data: {
        totalDbFiles: dbFiles.length,
        filesWithContent: dbFiles.length - filesWithoutContent.length,
        filesWithoutContent: filesWithoutContent.length,
        missingContentFiles: filesWithoutContent,
        isConsistent,
        message: isConsistent 
          ? '所有文件都有内容存储在数据库中' 
          : `发现 ${filesWithoutContent.length} 个文件缺少内容（可能是旧数据）`,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: `检查失败: ${error.message}` },
      { status: 500 }
    );
  }
}

/**
 * 清理不一致的文件
 * body: { action: 'delete-db' | 'delete-physical' | 'delete-all', ids?: number[], files?: string[] }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, ids } = body;

    const deletedDbRecords: number[] = [];
    const errors: string[] = [];

    if (action === 'delete-db' || action === 'delete-all') {
      // 删除数据库记录
      if (ids && ids.length > 0) {
        for (const id of ids) {
          try {
            await db.delete(files).where(eq(files.id, id));
            deletedDbRecords.push(id);
          } catch (error: any) {
            errors.push(`删除数据库记录 ${id} 失败: ${error.message}`);
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        deletedDbRecords,
        errors: errors.length > 0 ? errors : undefined,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: `清理失败: ${error.message}` },
      { status: 500 }
    );
  }
}

