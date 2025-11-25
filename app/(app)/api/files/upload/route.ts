import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { db } from '@/lib/db/queries';
import { files } from '@/lib/db/schema';

// 允许的文件类型
const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
];

// 文件大小限制：50MB
const MAX_FILE_SIZE = 50 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    // 获取原始文件名
    const originalName = file.name;

    // 检查文件类型（如果 file.type 为空或不完整，根据文件扩展名判断）
    let fileType = file.type;
    if (!fileType || fileType === '' || fileType.endsWith('/')) {
      // 根据文件扩展名推断 MIME 类型
      const extension = originalName.split('.').pop()?.toLowerCase();
      const mimeTypeMap: Record<string, string> = {
        'pdf': 'application/pdf',
        'doc': 'application/msword',
        'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'xls': 'application/vnd.ms-excel',
        'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'ppt': 'application/vnd.ms-powerpoint',
        'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'txt': 'text/plain',
        'zip': 'application/zip',
      };
      fileType = extension ? (mimeTypeMap[extension] || 'application/octet-stream') : 'application/octet-stream';
    }

    // 检查文件类型是否允许
    if (!ALLOWED_FILE_TYPES.includes(fileType)) {
      return NextResponse.json(
        { success: false, error: `File type not allowed: ${fileType}. Supported types: PDF, Word, Excel, PowerPoint, TXT, ZIP` },
        { status: 400 }
      );
    }

    // 检查文件大小
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: `File size exceeds ${MAX_FILE_SIZE / 1024 / 1024}MB limit` },
        { status: 400 }
      );
    }

    // 创建上传目录
    const uploadDir = join(process.cwd(), 'public', 'uploads');
    if (!existsSync(uploadDir)) {
      await mkdir(uploadDir, { recursive: true, mode: 0o775 });
    }

    // 生成唯一文件名（时间戳 + 原始文件名）
    const timestamp = Date.now();
    const fileExtension = originalName.split('.').pop();
    const fileName = `${timestamp}_${originalName.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const filePath = join(uploadDir, fileName);

    // 保存文件
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(filePath, buffer);

    // 文件 URL（相对于 public）
    const fileUrl = `/uploads/${fileName}`;
    const relativePath = `uploads/${fileName}`;

    // 保存文件信息到数据库
    try {
      const [insertedFile] = await db.insert(files).values({
        fileName: originalName,
        filePath: relativePath,
        fileUrl: fileUrl,
        fileSize: file.size,
        fileType: fileType,
        mimeType: fileType,
      }).returning();

      return NextResponse.json({
        success: true,
        data: {
          id: insertedFile.id,
          url: fileUrl,
          fileName: originalName,
          fileSize: file.size,
          fileType: fileType,
        },
      });
    } catch (dbError: any) {
      console.error('Database error:', dbError);
      // 如果数据库保存失败，删除已上传的文件
      try {
        const fs = require('fs');
        if (existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (cleanupError) {
        console.error('Failed to cleanup file:', cleanupError);
      }
      
      return NextResponse.json(
        { success: false, error: `Failed to save file info to database: ${dbError.message}` },
        { status: 500 }
      );
    }
  } catch (error: any) {
    console.error('File upload error:', error);
    return NextResponse.json(
      { success: false, error: `Failed to upload file: ${error.message}` },
      { status: 500 }
    );
  }
}

