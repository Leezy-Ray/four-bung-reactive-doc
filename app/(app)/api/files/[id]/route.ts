import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db/queries';
import { files } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

// GET - 获取文件信息或下载文件
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const fileId = parseInt(id);
    
    if (isNaN(fileId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid file ID' },
        { status: 400 }
      );
    }

    // 从数据库获取文件信息
    const fileRecords = await db
      .select()
      .from(files)
      .where(eq(files.id, fileId))
      .limit(1);

    if (!fileRecords || fileRecords.length === 0) {
      return NextResponse.json(
        { success: false, error: 'File not found' },
        { status: 404 }
      );
    }

    const fileRecord = fileRecords[0];

    // 检查查询参数，决定是返回文件信息还是下载文件
    const { searchParams } = new URL(request.url);
    const download = searchParams.get('download') === 'true';

    if (download) {
      // 下载文件
      const filePath = join(process.cwd(), 'public', fileRecord.filePath);
      
      if (!existsSync(filePath)) {
        return NextResponse.json(
          { success: false, error: 'File not found on server' },
          { status: 404 }
        );
      }

      const fileBuffer = await readFile(filePath);
      
      return new NextResponse(fileBuffer, {
        headers: {
          'Content-Type': fileRecord.mimeType || fileRecord.fileType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(fileRecord.fileName)}"`,
          'Content-Length': fileRecord.fileSize.toString(),
        },
      });
    } else {
      // 返回文件信息
      return NextResponse.json({
        success: true,
        data: {
          id: fileRecord.id,
          fileName: fileRecord.fileName,
          fileUrl: fileRecord.fileUrl,
          fileSize: fileRecord.fileSize,
          fileType: fileRecord.fileType,
          mimeType: fileRecord.mimeType,
          uploadedAt: fileRecord.uploadedAt,
        },
      });
    }
  } catch (error: any) {
    console.error('Get file error:', error);
    return NextResponse.json(
      { success: false, error: `Failed to get file: ${error.message}` },
      { status: 500 }
    );
  }
}

// DELETE - 删除文件
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const fileId = parseInt(id);
    
    if (isNaN(fileId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid file ID' },
        { status: 400 }
      );
    }

    // 从数据库获取文件信息
    const fileRecords = await db
      .select()
      .from(files)
      .where(eq(files.id, fileId))
      .limit(1);

    if (!fileRecords || fileRecords.length === 0) {
      return NextResponse.json(
        { success: false, error: 'File not found' },
        { status: 404 }
      );
    }

    const fileRecord = fileRecords[0];

    // 删除服务器上的文件
    const filePath = join(process.cwd(), 'public', fileRecord.filePath);
    if (existsSync(filePath)) {
      const fs = require('fs');
      fs.unlinkSync(filePath);
    }

    // 从数据库删除记录
    await db.delete(files).where(eq(files.id, fileId));

    return NextResponse.json({
      success: true,
      message: 'File deleted successfully',
    });
  } catch (error: any) {
    console.error('Delete file error:', error);
    return NextResponse.json(
      { success: false, error: `Failed to delete file: ${error.message}` },
      { status: 500 }
    );
  }
}

