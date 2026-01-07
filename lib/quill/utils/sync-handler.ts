/**
 * Quill YJS 同步处理工具
 * 处理 WebSocket 同步完成后的初始内容设置逻辑
 */

import type { ContentDelta } from '@/types/content';

interface SyncHandlerOptions {
  quill: any;
  yText: any;
  provider: any;
  binding: any;
  editorRef: React.RefObject<HTMLDivElement | null>;
  initialContentRef: React.MutableRefObject<ContentDelta | null | undefined>;
  onSyncComplete?: () => void; // 同步完成回调
}

export function createSyncHandler({
  quill,
  yText,
  provider,
  binding,
  editorRef,
  initialContentRef,
  onSyncComplete,
}: SyncHandlerOptions) {
  let hasSetInitialContent = false;
  let hasSyncedFromServer = false;
  let syncTimeoutId: NodeJS.Timeout | null = null;
  let yjsObserveHandler: ((event: any) => void) | null = null;
  let retryCount = 0;
  
  // 标记同步完成的辅助函数
  const markSyncComplete = (source: string) => {
    if (!hasSetInitialContent) {
      hasSetInitialContent = true;
      (binding as any)._hasSetInitialContent = true;
      // 调用回调通知同步完成
      if (onSyncComplete) {
        onSyncComplete();
      }
    }
  };
  
  // 检查数据库内容是否为空
  const hasValidDatabaseContent = (): boolean => {
    const content = initialContentRef.current;
    if (!content || !content.ops || content.ops.length === 0) {
      return false;
    }
    // 检查是否只有空行
    if (content.ops.length === 1 && content.ops[0].insert === '\n') {
      return false;
    }
    return true;
  };
  
  // 根据场景动态调整等待参数
  const hasDatabaseContent = hasValidDatabaseContent();
  const MAX_RETRIES = hasDatabaseContent ? 8 : 3; // 有数据库内容时多等待，空文档快速完成
  const INITIAL_DELAY = hasDatabaseContent ? 300 : 100; // 有内容时稍等，空文档快速开始
  const RETRY_DELAY = 200; // 重试延迟200ms
  const MAX_WAIT_TIME = hasDatabaseContent ? 2500 : 800; // 有内容时等待2.5秒，空文档只等0.8秒
  const YJS_STABLE_TIME = 300; // YJS内容稳定时间300ms
  const startTime = Date.now();
  let lastYjsLength = 0;
  let lastYjsLengthChangeTime = Date.now();
  
  // 检查YJS是否有有效内容的辅助函数
  const hasValidYjsContent = (): boolean => {
    try {
      const yjsLength = yText.length;
      if (yjsLength > 1) {
        return true;
      }
      const yjsContent = yText.toString();
      if (yjsContent && yjsContent.trim() !== '' && yjsContent !== '\n') {
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  };
  
  // 检查并设置内容的函数
  const checkAndSetContent = (source: string = 'timeout') => {
    if (hasSetInitialContent) {
      return;
    }
    
    const elapsedTime = Date.now() - startTime;
    const currentInitialContent = initialContentRef.current;
    const yjsHasContent = hasValidYjsContent();
    
    // 确保provider已同步
    if (!provider.synced) {
      if (retryCount < MAX_RETRIES && elapsedTime < MAX_WAIT_TIME) {
        retryCount++;
        syncTimeoutId = setTimeout(() => checkAndSetContent('retry'), RETRY_DELAY);
      } else {
        setDatabaseContent();
      }
      return;
    }
    
    // 优先级1: YJS内容（WebSocket服务器）- 最高优先级
    if (yjsHasContent) {
      hasSyncedFromServer = true;
      markSyncComplete('yjs');
      (binding as any)._contentSource = 'yjs';
      // 清理YJS observe监听器
      if (yjsObserveHandler) {
        try {
          yText.unobserve(yjsObserveHandler);
        } catch (e) {
          // 忽略清理错误
        }
        yjsObserveHandler = null;
      }
      return;
    }
    
    // 优先级2: 数据库内容 - 次优先级
    if (currentInitialContent && currentInitialContent.ops && currentInitialContent.ops.length > 0) {
      // 检测YJS内容是否在增长
      const currentYjsLength = yText.length;
      const yjsIsGrowing = currentYjsLength > lastYjsLength;
      const timeSinceLastChange = Date.now() - lastYjsLengthChangeTime;
      
      if (yjsIsGrowing) {
        lastYjsLengthChangeTime = Date.now();
      }
      lastYjsLength = currentYjsLength;
      
      // 如果YJS内容正在增长，继续等待
      if (yjsIsGrowing && retryCount < MAX_RETRIES && elapsedTime < MAX_WAIT_TIME) {
        retryCount++;
        syncTimeoutId = setTimeout(() => checkAndSetContent('retry'), RETRY_DELAY);
        return;
      }
      
      // 如果YJS内容刚停止增长，等待稳定
      if (currentYjsLength > 1 && timeSinceLastChange < YJS_STABLE_TIME && retryCount < MAX_RETRIES && elapsedTime < MAX_WAIT_TIME) {
        retryCount++;
        syncTimeoutId = setTimeout(() => checkAndSetContent('retry'), RETRY_DELAY);
        return;
      }
      
      // 如果还有重试机会，继续等待
      if (retryCount < MAX_RETRIES && elapsedTime < MAX_WAIT_TIME) {
        retryCount++;
        syncTimeoutId = setTimeout(() => checkAndSetContent('retry'), RETRY_DELAY);
        return;
      }
      
      setDatabaseContent();
    } else {
      // YJS和数据库都为空
      markSyncComplete('empty');
      (binding as any)._contentSource = 'empty';
    }
  };
  
  // 设置数据库内容的函数
  const setDatabaseContent = () => {
    // 再次检查YJS是否有内容
    const yjsHasContentNow = hasValidYjsContent();
    
    if (yjsHasContentNow) {
      hasSyncedFromServer = true;
      markSyncComplete('yjs-has-content');
      (binding as any)._contentSource = 'yjs';
      if (yjsObserveHandler) {
        try {
          yText.unobserve(yjsObserveHandler);
        } catch (e) {}
        yjsObserveHandler = null;
      }
      return;
    }
    
    const currentInitialContent = initialContentRef.current;
    if (!currentInitialContent || !currentInitialContent.ops || currentInitialContent.ops.length === 0) {
      markSyncComplete('no-initial-content');
      return;
    }
    
    try {
      // 再次检查YJS
      const yjsHasContentBeforeClear = hasValidYjsContent();
      
      if (yjsHasContentBeforeClear) {
        hasSyncedFromServer = true;
        markSyncComplete('yjs-before-clear');
        (binding as any)._contentSource = 'yjs';
        if (yjsObserveHandler) {
          try {
            yText.unobserve(yjsObserveHandler);
          } catch (e) {}
          yjsObserveHandler = null;
        }
        return;
      }
      
      markSyncComplete('database');
      (binding as any)._contentSource = 'database';
      
      // 在设置内容前保存滚动位置
      const containerBeforeSetContent = quill.container || editorRef.current?.querySelector('.ql-container') as HTMLElement;
      const scrollTopBeforeSetContent = containerBeforeSetContent?.scrollTop || 0;
      
      // 通过 Quill 设置内容（使用 'silent' 源，不触发 QuillBinding 同步到 YJS）
      quill.setContents(currentInitialContent as any, 'silent');
      
      // 恢复滚动位置
      if (containerBeforeSetContent && scrollTopBeforeSetContent > 0) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (containerBeforeSetContent) {
              containerBeforeSetContent.scrollTop = scrollTopBeforeSetContent;
            }
          });
        });
      }
    } catch (e) {
      console.error('[SYNC_HANDLER] 设置数据库内容时出错:', e);
      markSyncComplete('error');
    }
  };
  
  const handleSync = (isSynced: boolean) => {
    if (isSynced && !hasSetInitialContent) {
      if (syncTimeoutId) {
        clearTimeout(syncTimeoutId);
        syncTimeoutId = null;
      }
      retryCount = 0;
      syncTimeoutId = setTimeout(() => checkAndSetContent('sync-event'), INITIAL_DELAY);
    }
  };
  
  // 恢复YJS内容的函数
  const restoreYjsContent = () => {
    if (!hasValidYjsContent()) {
      return;
    }
    
    hasSyncedFromServer = true;
    (binding as any)._contentSource = 'yjs';
    
    if (yjsObserveHandler) {
      try {
        yText.unobserve(yjsObserveHandler);
      } catch (e) {}
      yjsObserveHandler = null;
    }
  };
  
  // 监听YJS内容变化
  yjsObserveHandler = (event: any) => {
    const yjsLength = yText.length;
    const yjsHasContent = hasValidYjsContent();
    const contentSource = (binding as any)?._contentSource;
    
    if (yjsLength !== lastYjsLength) {
      lastYjsLengthChangeTime = Date.now();
      lastYjsLength = yjsLength;
    }
    
    // 如果YJS内容在设置数据库内容后到达，恢复YJS内容
    if (yjsHasContent && hasSetInitialContent && contentSource === 'database') {
      setTimeout(() => {
        restoreYjsContent();
      }, 150);
      return;
    }
    
    if (hasSetInitialContent) {
      return;
    }
    
    setTimeout(() => {
      checkAndSetContent('yjs-observe');
    }, 50);
  };
  
  // 注册YJS observe监听器
  try {
    yText.observe(yjsObserveHandler);
  } catch (e) {
    console.warn('[SYNC_HANDLER] 注册YJS observe监听器失败:', e);
  }
  
  // 保存到 binding 以便清理
  (binding as any)._handleSync = handleSync;
  (binding as any)._hasSyncedFromServer = () => hasSyncedFromServer;
  (binding as any)._syncTimeoutId = syncTimeoutId;
  (binding as any)._yjsObserveHandler = yjsObserveHandler;
  
  // 注册同步事件监听器
  provider.on('sync', handleSync);
  
  // 如果 WebSocket 已经同步完成，延迟检查
  if (provider.synced) {
    setTimeout(() => {
      handleSync(true);
    }, 100);
  }
  
  // 返回清理函数
  return () => {
    if (syncTimeoutId) {
      clearTimeout(syncTimeoutId);
    }
    try {
      provider.off('sync', handleSync);
    } catch (e) {}
    if (yjsObserveHandler) {
      try {
        yText.unobserve(yjsObserveHandler);
      } catch (e) {}
      yjsObserveHandler = null;
    }
  };
}
