import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db/queries';
import { files } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

// 配置API路由
export const runtime = 'nodejs';
export const maxDuration = 60; // 60秒超时，足够处理大文件上传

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

    // 读取文件内容为Buffer
    let fileBuffer: Buffer;
    try {
      const bytes = await file.arrayBuffer();
      fileBuffer = Buffer.from(bytes);
      
      // 验证大小
      if (fileBuffer.length !== file.size) {
        throw new Error(`文件大小不匹配：期望 ${file.size} 字节，实际 ${fileBuffer.length} 字节`);
      }
    } catch (readError: any) {
      return NextResponse.json(
        { success: false, error: `Failed to read file: ${readError.message}` },
        { status: 500 }
      );
    }

    // 保存文件到数据库（包括文件内容）
    try {
      // 将Buffer转换为Base64字符串存储
      const fileContentBase64 = fileBuffer.toString('base64');
      
      // 先插入文件记录获取ID，然后生成fileUrl
      const tempFileUrl = `/api/files/temp`;
      const [insertedFile] = await db.insert(files).values({
        fileName: originalName,
        fileUrl: tempFileUrl, // 临时URL，插入后会立即更新
        fileSize: file.size,
        fileType: fileType,
        mimeType: fileType,
        fileContent: fileContentBase64, // 文件内容（Base64编码）存储在数据库中
      }).returning();

      // 生成真实的fileUrl并更新
      const realFileUrl = `/api/files/${insertedFile.id}`;
      await db.update(files)
        .set({ fileUrl: realFileUrl })
        .where(eq(files.id, insertedFile.id));

      return NextResponse.json({
        success: true,
        data: {
          id: insertedFile.id,
          url: realFileUrl,
          fileName: originalName,
          fileSize: file.size,
          fileType: fileType,
        },
      });
    } catch (dbError: any) {
      return NextResponse.json(
        { 
          success: false, 
          error: `Failed to save file to database: ${dbError.message}`,
        },
        { status: 500 }
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      { 
        success: false, 
        error: `Failed to upload file: ${error.message}`,
      },
      { status: 500 }
    );
  }
}

