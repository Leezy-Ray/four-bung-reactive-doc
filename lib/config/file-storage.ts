import { join } from 'path';

/**
 * 文件存储配置
 * 
 * 注意：文件现在直接存储在数据库中，不再需要文件系统路径配置
 * 此配置保留用于兼容性，但不再使用
 */
export const fileStorageConfig = {
  /**
   * 获取文件存储目录的绝对路径（已废弃，文件存储在数据库中）
   * @deprecated 文件现在存储在数据库中，不再需要文件系统路径
   */
  getStoragePath(): string {
    // 文件现在存储在数据库中，此方法不再使用
    // 保留用于兼容性检查
    return '';
  },

  /**
   * 获取文件访问的基础URL
   */
  getBaseUrl(): string {
    // 优先使用环境变量配置的URL
    if (process.env.FILE_STORAGE_BASE_URL) {
      return process.env.FILE_STORAGE_BASE_URL;
    }

    // 默认使用相对路径
    return '/uploads';
  },

  /**
   * 获取文件访问的完整URL（相对于网站根目录）
   */
  getFileUrl(fileName: string): string {
    const baseUrl = this.getBaseUrl();
    // 确保baseUrl不以/结尾，fileName不以/开头
    const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    const cleanFileName = fileName.startsWith('/') ? fileName.slice(1) : fileName;
    return `${cleanBaseUrl}/${cleanFileName}`;
  },

  /**
   * 获取文件在存储目录中的相对路径（用于数据库存储）
   * 由于必须使用 FILE_STORAGE_PATH，这里直接返回文件名
   */
  getRelativePath(fileName: string): string {
    // 由于必须使用 FILE_STORAGE_PATH，直接返回文件名
    // 数据库中的 filePath 字段存储文件名即可
    return fileName;
  },
};

