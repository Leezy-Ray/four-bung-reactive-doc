/**
 * 文件一致性修复脚本
 * 
 * 功能：
 * 1. 检查数据库中的文件是否有内容
 * 2. 自动修复不一致的情况：
 *    - 删除没有文件内容的记录
 * 
 * 使用方法：
 * bun run scripts/fix-file-consistency.ts
 */

import { db } from '../lib/db/queries';
import { files } from '../lib/db/schema';
import { eq } from 'drizzle-orm';

interface ConsistencyReport {
  totalDbFiles: number;
  filesWithContent: number;
  filesWithoutContent: number;
  missingContentFiles: Array<{ id: number; fileName: string; fileUrl: string | null }>;
  isConsistent: boolean;
}

/**
 * 检查文件一致性
 */
async function checkConsistency(): Promise<ConsistencyReport> {
  console.log('\n📁 检查数据库文件一致性...');

  // 获取数据库中的所有文件记录
  const dbFiles = await db.select().from(files);
  console.log(`数据库记录数: ${dbFiles.length}`);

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

  return {
    totalDbFiles: dbFiles.length,
    filesWithContent: dbFiles.length - filesWithoutContent.length,
    filesWithoutContent: filesWithoutContent.length,
    missingContentFiles: filesWithoutContent,
    isConsistent,
  };
}

/**
 * 修复不一致的文件
 */
async function fixConsistency(
  report: ConsistencyReport,
  options: {
    deleteMissingContentRecords?: boolean;
  } = {}
): Promise<void> {
  const { deleteMissingContentRecords = true } = options;

  console.log('\n🔧 开始修复...');

  // 删除没有文件内容的数据库记录
  if (deleteMissingContentRecords && report.missingContentFiles.length > 0) {
    console.log(`\n删除 ${report.missingContentFiles.length} 个没有文件内容的数据库记录...`);
    for (const missingFile of report.missingContentFiles) {
      try {
        await db.delete(files).where(eq(files.id, missingFile.id));
        console.log(`  ✓ 已删除数据库记录: ID=${missingFile.id}, 文件名=${missingFile.fileName}`);
      } catch (error: any) {
        console.error(`  ✗ 删除数据库记录失败: ID=${missingFile.id}, 错误=${error.message}`);
      }
    }
  }
}

/**
 * 主函数
 */
async function main() {
  try {
    console.log('🚀 文件一致性修复脚本');
    console.log('=' .repeat(50));

    // 检查一致性
    const report = await checkConsistency();

    // 显示报告
    console.log('\n📊 一致性检查报告:');
    console.log('=' .repeat(50));
    console.log(`数据库记录总数: ${report.totalDbFiles}`);
    console.log(`有文件内容的记录: ${report.filesWithContent}`);
    console.log(`缺少文件内容的记录: ${report.filesWithoutContent}`);
    console.log(`一致性状态: ${report.isConsistent ? '✅ 一致' : '❌ 不一致'}`);

    if (report.missingContentFiles.length > 0) {
      console.log('\n⚠️  缺少文件内容的记录:');
      report.missingContentFiles.forEach((file, index) => {
        console.log(`  ${index + 1}. ID=${file.id}, 文件名=${file.fileName}, URL=${file.fileUrl}`);
      });
    }

    // 如果一致，直接返回
    if (report.isConsistent) {
      console.log('\n✅ 文件一致性检查通过，所有文件都有内容存储在数据库中！');
      return;
    }

    // 询问是否修复
    console.log('\n' + '=' .repeat(50));
    console.log('修复选项:');
    console.log('1. 自动删除缺少文件内容的数据库记录（推荐）');
    console.log('2. 仅显示报告，不执行修复');

    // 默认执行选项1（删除缺少文件内容的数据库记录）
    const fixOption = process.argv[2] || '1';

    if (fixOption === '1') {
      await fixConsistency(report, {
        deleteMissingContentRecords: true,
      });
      console.log('\n✅ 修复完成！已删除缺少文件内容的数据库记录。');
    } else {
      console.log('\nℹ️  仅显示报告，未执行修复。');
      console.log('如需修复，请运行: bun run scripts/fix-file-consistency.ts 1');
    }

    // 再次检查一致性
    console.log('\n📋 修复后的一致性检查:');
    const finalReport = await checkConsistency();
    console.log(`一致性状态: ${finalReport.isConsistent ? '✅ 一致' : '❌ 仍不一致'}`);

  } catch (error: any) {
    console.error('\n❌ 执行失败:', error);
    console.error('错误堆栈:', error.stack);
    process.exit(1);
  }
}

// 执行主函数
main()
  .then(() => {
    console.log('\n✨ 脚本执行完成！');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ 脚本执行失败:', error);
    process.exit(1);
  });

