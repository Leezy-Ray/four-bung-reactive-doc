/**
 * 清理未使用的文件脚本
 * 
 * 功能：
 * 1. 扫描 documents_public 和 documents_private 表，提取所有文件ID
 * 2. 对比 files 表中的所有文件
 * 3. 删除未被任何文档引用的文件
 * 
 * 使用方法：
 * bun run scripts/cleanup-unused-files.ts
 */

import { getAllReferencedFileIds } from '@/lib/utils/file-reference';
import { db } from '@/lib/db/queries';
import { files } from '@/lib/db/schema';
import { inArray } from 'drizzle-orm';

async function cleanupUnusedFiles() {
  const startTime = Date.now();
  console.log('========================================');
  console.log('[文件清理] 开始清理未使用的文件...');
  console.log(`[文件清理] 开始时间: ${new Date().toISOString()}`);
  console.log('========================================');
  
  try {
    // 1. 获取所有文档中引用的文件ID
    console.log('[文件清理] 步骤1: 扫描所有文档，提取文件引用...');
    const referencedFileIds = await getAllReferencedFileIds();
    console.log(`[文件清理] 找到 ${referencedFileIds.size} 个被引用的文件ID`);
    
    // 2. 获取所有文件ID
    console.log('[文件清理] 步骤2: 获取数据库中所有文件...');
    const allFiles = await db.select({ 
      id: files.id, 
      fileName: files.fileName,
      fileSize: files.fileSize,
      uploadedAt: files.uploadedAt,
    }).from(files);
    const allFileIds = allFiles.map(f => f.id);
    console.log(`[文件清理] 数据库中总共有 ${allFileIds.length} 个文件`);
    
    // 3. 找出未使用的文件ID
    console.log('[文件清理] 步骤3: 对比文件引用，找出未使用的文件...');
    const unusedFileIds = allFileIds.filter(id => !referencedFileIds.has(id));
    
    if (unusedFileIds.length === 0) {
      const duration = Date.now() - startTime;
      console.log('========================================');
      console.log('[文件清理] ✅ 没有未使用的文件');
      console.log(`[文件清理] 总文件数: ${allFileIds.length}`);
      console.log(`[文件清理] 被引用文件数: ${referencedFileIds.size}`);
      console.log(`[文件清理] 执行时间: ${duration}ms`);
      console.log('========================================');
      return {
        success: true,
        totalFiles: allFileIds.length,
        referencedFiles: referencedFileIds.size,
        deletedFiles: 0,
        deletedFileIds: [],
        duration,
      };
    }
    
    // 4. 显示待删除的文件信息
    console.log(`[文件清理] 找到 ${unusedFileIds.length} 个未使用的文件:`);
    const unusedFiles = allFiles.filter(f => unusedFileIds.includes(f.id));
    unusedFiles.forEach((file, index) => {
      const sizeMB = (file.fileSize / (1024 * 1024)).toFixed(2);
      console.log(`  ${index + 1}. ID: ${file.id}, 文件名: ${file.fileName}, 大小: ${sizeMB}MB, 上传时间: ${file.uploadedAt}`);
    });
    
    // 5. 删除未使用的文件
    console.log('[文件清理] 步骤4: 删除未使用的文件...');
    await db.delete(files).where(inArray(files.id, unusedFileIds));
    
    const duration = Date.now() - startTime;
    const totalSizeMB = unusedFiles.reduce((sum, f) => sum + (f.fileSize || 0), 0) / (1024 * 1024);
    
    console.log('========================================');
    console.log('[文件清理] ✅ 清理完成');
    console.log(`[文件清理] 总文件数: ${allFileIds.length}`);
    console.log(`[文件清理] 被引用文件数: ${referencedFileIds.size}`);
    console.log(`[文件清理] 删除文件数: ${unusedFileIds.length}`);
    console.log(`[文件清理] 释放空间: ${totalSizeMB.toFixed(2)}MB`);
    console.log(`[文件清理] 执行时间: ${duration}ms`);
    console.log(`[文件清理] 删除的文件ID: [${unusedFileIds.join(', ')}]`);
    console.log('========================================');
    
    return {
      success: true,
      totalFiles: allFileIds.length,
      referencedFiles: referencedFileIds.size,
      deletedFiles: unusedFileIds.length,
      deletedFileIds: unusedFileIds,
      freedSpaceMB: totalSizeMB,
      duration,
    };
  } catch (error: any) {
    const duration = Date.now() - startTime;
    console.error('========================================');
    console.error('[文件清理] ❌ 清理失败');
    console.error(`[文件清理] 错误信息: ${error.message}`);
    console.error(`[文件清理] 错误堆栈:`, error.stack);
    console.error(`[文件清理] 执行时间: ${duration}ms`);
    console.error('========================================');
    throw error;
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  cleanupUnusedFiles()
    .then((result) => {
      console.log('[文件清理] 脚本执行完成:', result);
      process.exit(0);
    })
    .catch((error) => {
      console.error('[文件清理] 脚本执行失败:', error);
      process.exit(1);
    });
}

export default cleanupUnusedFiles;

