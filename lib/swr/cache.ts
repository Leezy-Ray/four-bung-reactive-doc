/**
 * SWR 自定义缓存 Provider
 * 实现 30 分钟持久化缓存，即使页面刷新也保留
 */

import { Cache } from 'swr';

interface CacheEntry {
  data: any;
  timestamp: number;
}

const CACHE_DURATION = 30 * 60 * 1000; // 30 分钟
const CACHE_KEY_PREFIX = 'swr-cache:';

// 从 localStorage 读取缓存
function getFromStorage(key: string): CacheEntry | null {
  try {
    const item = localStorage.getItem(CACHE_KEY_PREFIX + key);
    if (!item) return null;
    
    const entry: CacheEntry = JSON.parse(item);
    const now = Date.now();
    
    // 检查缓存是否过期
    if (now - entry.timestamp > CACHE_DURATION) {
      localStorage.removeItem(CACHE_KEY_PREFIX + key);
      return null;
    }
    
    return entry;
  } catch (e) {
    return null;
  }
}

// 写入 localStorage
function setToStorage(key: string, data: any): void {
  try {
    const entry: CacheEntry = {
      data,
      timestamp: Date.now(),
    };
    localStorage.setItem(CACHE_KEY_PREFIX + key, JSON.stringify(entry));
  } catch (e) {
    // localStorage 可能已满或不可用，忽略错误
  }
}

// 从 localStorage 删除
function removeFromStorage(key: string): void {
  try {
    localStorage.removeItem(CACHE_KEY_PREFIX + key);
  } catch (e) {
    // 忽略错误
  }
}

// 创建自定义缓存
export const persistentCache: Cache<any> = {
  get: (key: string) => {
    const entry = getFromStorage(key);
    return entry ? entry.data : undefined;
  },
  
  set: (key: string, value: any) => {
    setToStorage(key, value);
  },
  
  delete: (key: string) => {
    removeFromStorage(key);
  },
  
  keys: () => {
    // 返回所有缓存键的迭代器
    const keys: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(CACHE_KEY_PREFIX)) {
          keys.push(key.substring(CACHE_KEY_PREFIX.length));
        }
      }
    } catch (e) {
      // 忽略错误
    }
    return keys[Symbol.iterator]();
  },
};

