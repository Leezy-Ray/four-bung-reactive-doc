/**
 * 文件存储配置诊断脚本
 * 检查 FILE_STORAGE_PATH 配置和路径访问性
 */

import { fileStorageConfig } from '../lib/config/file-storage';
import { existsSync, mkdirSync } from 'fs';
import { join } from 'path';

console.log('🔍 文件存储配置诊断');
console.log('=' .repeat(60));

// 1. 检查环境变量
console.log('\n1. 环境变量检查:');
console.log('   FILE_STORAGE_PATH:', process.env.FILE_STORAGE_PATH || '(未设置)');
console.log('   FILE_STORAGE_BASE_URL:', process.env.FILE_STORAGE_BASE_URL || '(未设置，使用默认)');
console.log('   NODE_ENV:', process.env.NODE_ENV);
console.log('   Platform:', process.platform);
console.log('   CWD:', process.cwd());

// 2. 获取配置的存储路径
try {
  const storagePath = fileStorageConfig.getStoragePath();
  console.log('\n2. 配置的存储路径:');
  console.log('   ', storagePath);
  
  // 3. 检查路径是否存在
  console.log('\n3. 路径检查:');
  const pathExists = existsSync(storagePath);
  console.log('   路径存在:', pathExists ? '✅ 是' : '❌ 否');
  
  if (!pathExists) {
    console.log('   ⚠️  路径不存在，尝试创建...');
    try {
      mkdirSync(storagePath, { recursive: true, mode: 0o775 });
      console.log('   ✅ 路径创建成功');
    } catch (error: any) {
      console.error('   ❌ 路径创建失败:', error.message);
      console.error('   错误代码:', error.code);
      console.error('   错误堆栈:', error.stack);
    }
  } else {
    // 检查是否可写
    try {
      const testFile = join(storagePath, '.test-write');
      require('fs').writeFileSync(testFile, 'test');
      require('fs').unlinkSync(testFile);
      console.log('   路径可写: ✅ 是');
    } catch (error: any) {
      console.error('   路径可写: ❌ 否');
      console.error('   错误:', error.message);
    }
  }
  
  // 4. 检查路径类型
  console.log('\n4. 路径类型检查:');
  if (process.platform === 'win32') {
    if (storagePath.startsWith('/')) {
      console.log('   ⚠️  警告: Windows系统上使用了Linux路径格式');
      console.log('   这可能无法正常工作，除非使用WSL或网络挂载');
    } else if (storagePath.startsWith('\\\\')) {
      console.log('   ✅ 网络路径格式 (Windows UNC)');
    } else {
      console.log('   ✅ Windows本地路径格式');
    }
  } else {
    if (storagePath.startsWith('/')) {
      console.log('   ✅ Linux/Unix路径格式');
    } else {
      console.log('   ⚠️  警告: 非标准路径格式');
    }
  }
  
  // 5. 显示配置摘要
  console.log('\n5. 配置摘要:');
  console.log('   存储路径:', storagePath);
  console.log('   基础URL:', fileStorageConfig.getBaseUrl());
  console.log('   示例文件URL:', fileStorageConfig.getFileUrl('test.pdf'));
  
} catch (error: any) {
  console.error('\n❌ 配置检查失败:');
  console.error('   错误:', error.message);
  console.error('   堆栈:', error.stack);
}

console.log('\n' + '=' .repeat(60));
console.log('✨ 诊断完成');

