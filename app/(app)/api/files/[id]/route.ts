import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db/queries';
import { files } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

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

    // 检查查询参数，决定是返回文件信息、下载文件还是预览文件
    const { searchParams } = new URL(request.url);
    const download = searchParams.get('download') === 'true';
    const preview = searchParams.get('preview') === 'true';

    // 从数据库读取文件内容
    if (!fileRecord.fileContent) {
      // 如果没有文件内容，可能是旧数据
      return NextResponse.json(
        { success: false, error: 'File content not found in database' },
        { status: 404 }
      );
    }

    // fileContent是Base64编码的字符串，需要解码为Buffer
    const fileBuffer = Buffer.from(fileRecord.fileContent, 'base64');

    if (download) {
      // 下载模式：设置attachment头
      return new NextResponse(fileBuffer, {
        headers: {
          'Content-Type': fileRecord.mimeType || fileRecord.fileType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(fileRecord.fileName)}"`,
          'Content-Length': fileRecord.fileSize.toString(),
        },
      });
    } else if (preview) {
      // 预览模式：返回文件内容，不设置attachment头，允许浏览器预览
      // 添加 CORS 头，允许 kkFileView 访问
      return new NextResponse(fileBuffer, {
        headers: {
          'Content-Type': fileRecord.mimeType || fileRecord.fileType || 'application/octet-stream',
          'Content-Disposition': `inline; filename="${encodeURIComponent(fileRecord.fileName)}"`,
          'Content-Length': fileRecord.fileSize.toString(),
          'Cache-Control': 'public, max-age=3600',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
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
    return NextResponse.json(
      { success: false, error: `Failed to get file: ${error.message}` },
      { status: 500 }
    );
  }
}

// OPTIONS - 处理 CORS 预检请求
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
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

    // 从数据库删除记录（文件内容也在数据库中，删除记录即可）
    await db.delete(files).where(eq(files.id, fileId));

    return NextResponse.json({
      success: true,
      message: 'File deleted successfully',
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: `Failed to delete file: ${error.message}` },
      { status: 500 }
    );
  }
}

