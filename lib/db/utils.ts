import { hash, compare } from "bcrypt-ts";
import { generateId } from "ai";

// 生成哈希密码
export async function generateHashedPassword(password: string) {
  const hashedPassword = await hash(password, 10);
  return hashedPassword;
}

// 验证密码
export async function verifyPassword(password: string, hashedPassword: string) {
  return await compare(password, hashedPassword);
}

// 生成虚拟密码（用于访客用户）
export async function generateDummyPassword() {
  const dummyPassword = generateId();
  return await generateHashedPassword(dummyPassword);
}

// 分页查询辅助函数
export interface PaginationOptions {
  page?: number;
  limit?: number;
}

export interface PaginationResult<T> {
  data: T[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export function calculatePagination<T>(
  data: T[],
  totalCount: number,
  options: PaginationOptions
): PaginationResult<T> {
  const page = options.page && options.page > 0 ? options.page : 1;
  const limit = options.limit && options.limit > 0 ? options.limit : 10;
  const totalPages = Math.ceil(totalCount / limit);
  
  return {
    data,
    totalCount,
    currentPage: page,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

// 数据处理辅助函数
export function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDate(dateString: string): Date {
  return new Date(dateString);
}

// 批量数据处理辅助函数
export async function batchProcess<T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  batchSize: number = 100
): Promise<R[]> {
  const results: R[] = [];
  
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map(processor));
    results.push(...batchResults);
  }
  
  return results;
}