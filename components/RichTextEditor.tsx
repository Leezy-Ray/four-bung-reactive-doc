'use client';

import { useEffect, useState, forwardRef, useRef, useImperativeHandle, useCallback } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { useSession } from 'next-auth/react';
import { useEditor } from '@/app/(app)/editor/context';
import QuillEditor, { type QuillEditorHandle } from './QuillEditor';
import type { ContentDelta } from '@/types/content';
import { isContentEmpty } from '@/lib/editor/content-utils';

export interface RichTextEditorHandle extends QuillEditorHandle {
  /** 保存当前内容并断开 WebSocket 连接 */
  saveAndDisconnect: () => Promise<void>;
}

interface RichTextEditorProps {
  /** 初始内容，用于渲染编辑器内容 */
  content?: ContentDelta | null;
}

// 生成用户颜色
const generateUserColor = (userId: number | string): string => {
  const colors = [
    "#D583F0", "#F08385", "#F0D885", "#85EED6",
    "#85BBF0", "#8594F0", "#85DBF0", "#87EE85",
    "#F0A885", "#D4F085", "#85F0C7", "#B885F0",
  ];
  const id = typeof userId === 'string' ? parseInt(userId) || 0 : userId;
  return colors[Math.abs(id) % colors.length];
};

/**
 * RichTextEditor 组件
 * 负责 YJS 文档和 Provider 的管理
 * 
 * 使用 y-websocket 作为协作后端
 * - 这个组件负责 YJS 和 WebsocketProvider 的初始化
 * - Quill 编辑器由 QuillEditor 组件负责
 */
const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  ({ content }, ref) => {
    const { documentId, itemId, onSave, onTextChange, readonly } = useEditor();
    const { data: session } = useSession();
    const [yText, setYText] = useState<Y.Text>();
    const [isReady, setIsReady] = useState(false);
    
    const ydocRef = useRef<Y.Doc | null>(null);
    const providerRef = useRef<WebsocketProvider | null>(null);
    const isMountedRef = useRef(true);
    const quillEditorRef = useRef<QuillEditorHandle | null>(null);
    const hasSavedOnDisconnectRef = useRef(false); // 防止重复保存

    // 获取 WebSocket URL（从环境变量或使用默认值）
    // 参考 TestEditor.tsx 的实现方式
    const getWebSocketUrl = () => {
      // 优先使用环境变量（必须使用 NEXT_PUBLIC_ 前缀才能在客户端访问）
      // 读取环境变量并去除可能的空白字符
      let wsHost = process.env.NEXT_PUBLIC_WS_HOST;
      let wsPort = process.env.NEXT_PUBLIC_WS_PORT;
      
      // 调试日志（仅在开发环境）
      if (process.env.NODE_ENV === 'development') {
        // WebSocket environment variables logged in development
      }
      
      // 如果环境变量不存在或格式错误，使用默认值
      if (!wsHost || wsHost.trim() === '') {
        wsHost = 'localhost';
      } else {
        wsHost = wsHost.trim();
      }
      
      if (!wsPort || wsPort.trim() === '') {
        wsPort = '1234';
      } else {
        wsPort = wsPort.trim();
      }
      
      // 验证：确保 host 不是数字，port 是数字
      // 如果发现值被交换了，自动修正（静默修正，不显示警告）
      if (!isNaN(Number(wsHost)) && isNaN(Number(wsPort))) {
        const temp = wsHost;
        wsHost = wsPort;
        wsPort = temp;
      }
      
      // 确定协议：如果端口是 443 或当前页面是 HTTPS，使用 wss://，否则使用 ws://
      const portNum = parseInt(wsPort, 10);
      const isSecurePort = portNum === 443;
      const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
      const protocol = (isSecurePort || isHttps) ? 'wss:' : 'ws:';
      
      // 如果是标准端口（443 for wss, 80 for ws），可以省略端口号
      let url: string;
      if (isSecurePort && protocol === 'wss:') {
        url = `${protocol}//${wsHost}`;
      } else if (portNum === 80 && protocol === 'ws:') {
        url = `${protocol}//${wsHost}`;
      } else {
        url = `${protocol}//${wsHost}:${wsPort}`;
      }
      
      // 调试日志（仅在开发环境）
      if (process.env.NODE_ENV === 'development') {
        // WebSocket URL generated in development
      }
      
      return url;
    };

    // 使用 fetch with keepalive 进行同步保存（适用于页面卸载场景）
    // keepalive: true 允许在页面卸载后继续发送请求，这是最可靠的方式
    const saveWithKeepalive = useCallback((content: ContentDelta, updateLocalState: boolean = false, suppressErrors: boolean = false) => {
      const currentItemId = documentId || itemId;
      if (!currentItemId) {
        return false;
      }

      try {
        const url = documentId 
          ? `/api/documents/${documentId}`
          : `/api/nodes/${itemId}`;
        
        const data = JSON.stringify({ content });
        
        // 检查组件是否已卸载，如果已卸载则不再发起fetch请求
        if (!isMountedRef.current) {
          return false;
        }
        
        // 使用 fetch with keepalive 进行保存（允许在页面卸载后继续发送请求）
        // keepalive: true 确保即使页面关闭，请求也会被发送
        fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: data,
          keepalive: true, // 关键：允许在页面卸载后继续发送请求
        }).then((response) => {
          // 检查组件是否仍然挂载，如果已卸载则不更新状态
          if (!isMountedRef.current) {
            return;
          }
          
          if (response.ok) {
            // 如果需要在保存成功后更新本地状态，调用 onSave
            if (updateLocalState && onSave) {
              // 异步更新本地状态（不阻塞）
              const saveResult = onSave(content);
              if (saveResult && typeof saveResult.catch === 'function') {
                saveResult.catch(() => {
                  // 静默处理错误
                });
              }
            }
          }
        }).catch(() => {
          // 静默处理错误，因为在页面隐藏/卸载时fetch失败是预期的
        });
        
        // 返回 true 表示请求已发送（即使可能还未完成）
        return true;
      } catch (error) {
        return false;
      }
    }, [documentId, itemId, onSave]);

    // 页面卸载时的保存逻辑（beforeunload 事件）
    useEffect(() => {
      if (typeof window === 'undefined') return;

      const handleBeforeUnload = (event: BeforeUnloadEvent) => {
        // 在页面卸载前尝试保存（只读模式下不保存）
        if (quillEditorRef.current && !readonly && !hasSavedOnDisconnectRef.current) {
          try {
            const currentContent = quillEditorRef.current.getContent();
            
            // 检查内容是否为空
            if (isContentEmpty(currentContent)) {
              return; // 内容为空，不需要保存
            }

            hasSavedOnDisconnectRef.current = true;
            
            // 使用 fetch with keepalive 进行保存（最可靠的方式）
            // 第三个参数为 true，表示在页面卸载时如果fetch失败，静默处理错误（不显示到console）
            const saved = saveWithKeepalive(currentContent, false, true);
            
            if (!saved && onSave) {
              // 如果 keepalive 保存失败，尝试异步保存（可能无法完成，但至少尝试）
              const saveResult = onSave(currentContent);
              if (saveResult && typeof saveResult.catch === 'function') {
                saveResult.catch((error: any) => {
                  // 页面卸载时的错误也静默处理，因为这是预期的行为
                });
              }
            }
          } catch (error) {
            // 页面卸载时的错误静默处理，因为这是预期的行为
          }
        }
      };

      // 监听页面可见性变化（更好的方式）
      // 当页面隐藏时（切换标签页、最小化窗口等），立即保存
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          // 页面被隐藏（可能是切换标签页、最小化窗口或关闭浏览器）
          // 检查是否正在切换文档（通过检查 provider 是否正在清理）
          if (providerRef.current && (providerRef.current as any)._isCleaningUp) {
            // 如果正在清理，说明正在切换文档，不在这里保存
            return;
          }
          
          // 检查组件是否已卸载，如果已卸载则不再执行保存操作
          if (!isMountedRef.current) {
            return;
          }
          
          if (quillEditorRef.current && !readonly && !hasSavedOnDisconnectRef.current) {
            try {
              const currentContent = quillEditorRef.current.getContent();
              
              // 检查内容是否为空
              if (isContentEmpty(currentContent)) {
                return; // 内容为空，不需要保存
              }

              hasSavedOnDisconnectRef.current = true;
              
              // 使用 fetch with keepalive 保存（可靠，支持 PUT 方法）
              // 注意：在 visibilitychange 中，我们可以等待保存完成并更新本地状态
              // 第三个参数为 true，表示在页面隐藏时如果fetch失败，静默处理错误（不显示到console）
              const saved = saveWithKeepalive(currentContent, true, true); // 第二个参数为 true，表示保存成功后更新本地状态；第三个参数为 true，表示静默处理错误
              
              if (!saved && onSave) {
                // 如果 keepalive 保存失败，使用异步保存
                const saveResult = onSave(currentContent);
                if (saveResult && typeof saveResult.catch === 'function') {
                  saveResult.catch((error: any) => {
                    console.error('页面隐藏时异步保存失败:', error);
                  });
                }
              }
            } catch (error) {
              console.error('页面隐藏时获取内容失败:', error);
            }
          }
        } else if (document.visibilityState === 'visible') {
          // 页面重新可见时，如果之前保存过，重新加载文档内容以确保显示最新数据
          if (hasSavedOnDisconnectRef.current && onSave && (documentId || itemId)) {
            // 延迟一小段时间，确保保存请求已完成
            setTimeout(async () => {
              try {
                // 根据是否有 documentId 决定使用哪个 API
                const url = documentId 
                  ? `/api/documents/${documentId}`
                  : `/api/nodes/${itemId}`;
                
                // 重新加载文档内容
                const response = await fetch(url);
                const result = await response.json();
                
                if (result.success && result.data && result.data.content !== undefined) {
                  const latestContent = result.data.content;
                  
                  // 更新本地状态
                  await onSave(latestContent);
                  
                  // 更新编辑器内容（如果内容不同）
                  if (quillEditorRef.current) {
                    const currentContent = quillEditorRef.current.getContent();
                    const currentContentStr = JSON.stringify(currentContent);
                    const latestContentStr = JSON.stringify(latestContent);
                    
                    if (currentContentStr !== latestContentStr) {
                      // 内容不同，需要更新编辑器
                      // 注意：这里可能需要通过 YJS 来更新，而不是直接设置 Quill 内容
                      // 因为 YJS 会同步内容，我们只需要确保 YJS 文档是最新的
                    }
                  }
                }
              } catch (error) {
                // 静默处理错误
              }
            }, 500); // 延迟 500ms，确保保存请求已完成
          }
          
          // 重置保存标记
          hasSavedOnDisconnectRef.current = false;
        }
      };

      window.addEventListener('beforeunload', handleBeforeUnload);
      document.addEventListener('visibilitychange', handleVisibilityChange);

      return () => {
        window.removeEventListener('beforeunload', handleBeforeUnload);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }, [onSave, documentId, itemId, readonly, saveWithKeepalive, quillEditorRef]);

    // 初始化 YJS 文档和 WebSocket Provider
    // 关键修复：当 documentId 变化时，先断开旧的连接，再创建新的
    useEffect(() => {
      if (!documentId) {
        // 如果没有 documentId，清空状态
        setYText(undefined);
        setIsReady(false);
        return;
      }

      // 确保只在客户端执行
      if (typeof window === 'undefined') {
        return;
      }

      // 重置保存标记
      hasSavedOnDisconnectRef.current = false;

      // 标记组件已挂载
      isMountedRef.current = true;

      // 关键修复：如果已有旧的 provider，先断开并清理
      const cleanupOldProvider = async () => {
        if (providerRef.current) {
          const oldProvider = providerRef.current;
          const oldDoc = ydocRef.current;
          
          
          // 保存旧文档的内容（如果有）- 确保保存完成
          if (quillEditorRef.current && onSave && !readonly && oldDoc) {
            try {
              const oldContent = quillEditorRef.current.getContent();
              // 只有在内容不为空时才保存
              if (!isContentEmpty(oldContent)) {
                // 等待保存完成，确保内容已持久化到数据库
                await onSave(oldContent);
                // 额外等待一小段时间，确保数据库写入完成
                await new Promise(resolve => setTimeout(resolve, 100));
              }
            } catch (error) {
              console.error(`[WEBSOCKET] 保存旧文档内容失败:`, error);
              // 即使保存失败，也继续清理，但记录错误
            }
          }
          
          // 断开并销毁旧的 provider
          try {
            (oldProvider as any)._isCleaningUp = true;
            if (oldProvider.ws && oldProvider.ws.readyState === WebSocket.OPEN) {
              oldProvider.disconnect();
            }
            oldProvider.destroy();
          } catch (e) {
            console.warn(`[WEBSOCKET] 清理旧 provider 时出错:`, e);
          }
          providerRef.current = null;
          
          // 销毁旧的 Y.Doc
          if (oldDoc) {
            try {
              oldDoc.destroy();
            } catch (e) {
              console.warn(`[WEBSOCKET] 清理旧 Y.Doc 时出错:`, e);
            }
            ydocRef.current = null;
          }
          
        }
      };

      // 先清理旧的，然后创建新的
      cleanupOldProvider().then(() => {
        // 再次检查组件是否仍然挂载
        if (!isMountedRef.current) {
          return;
        }
        
        // 创建新的 Y.Doc
        const ydoc = new Y.Doc();
        const ytext = ydoc.getText('quill');
        ydocRef.current = ydoc;
        
        // 创建 WebSocket Provider
        const wsUrl = getWebSocketUrl();
        const roomName = `document-${documentId}`;
      
        const timestamp = new Date().toISOString();
        const logPrefix = `[WEBSOCKET] [${timestamp}]`;
        
        
        // 验证 URL 格式
        try {
          new URL(wsUrl); // 验证 URL 格式
        } catch (e) {
          console.error(`${logPrefix} 错误: WebSocket URL 无效:`, wsUrl, e);
          return; // 如果 URL 无效，提前返回
        }
        
        // 使用 setTimeout 延迟创建 provider，避免 React Strict Mode 导致的立即卸载问题
        // 这给 React 时间稳定，减少不必要的连接尝试
        const timeoutId = setTimeout(() => {
        // 再次检查组件是否仍然挂载
        if (!isMountedRef.current) {
          // 如果组件已卸载，清理 Y.Doc 并返回
          if (ydocRef.current) {
            try {
              ydocRef.current.destroy();
            } catch (e) {
              // 忽略清理错误
            }
            ydocRef.current = null;
          }
          return;
        }
        
        // 创建 provider，并处理可能的连接错误（在 React Strict Mode 下）
        let provider: WebsocketProvider;
        
        // 临时覆盖 console.error 来抑制创建时的连接错误
        const originalConsoleError = console.error;
        console.error = (...args: any[]) => {
          const errorMessage = args.join(' ');
          // 抑制预期的 WebSocket 连接错误（React Strict Mode 导致的）
          if (errorMessage.includes('WebSocket connection to') && 
              errorMessage.includes('failed') &&
              (errorMessage.includes('closed before the connection is established') ||
               errorMessage.includes('WebSocket is closed'))) {
            return; // 不输出这个错误
          }
          // 其他错误正常输出
          originalConsoleError.apply(console, args);
        };
        
        try {
          provider = new WebsocketProvider(wsUrl, roomName, ydoc);
          
          // 再次检查组件是否仍然挂载
          if (!isMountedRef.current) {
            // 如果组件在创建 provider 后立即卸载，标记为清理中并立即销毁
            (provider as any)._isCleaningUp = true;
            try {
              provider.destroy();
            } catch (e) {
              // 忽略销毁错误
            }
            providerRef.current = null;
            return;
          }
          providerRef.current = provider;
        } catch (error) {
          // 恢复 console.error
          console.error = originalConsoleError;
          // 如果创建 provider 时出错，清理并返回
          if (ydocRef.current) {
            try {
              ydocRef.current.destroy();
            } catch (e) {
              // 忽略清理错误
            }
            ydocRef.current = null;
          }
          return;
        } finally {
          // 恢复 console.error（在成功创建后）
          console.error = originalConsoleError;
        }
        
        // 设置事件监听器等
        // 监听断开连接事件，自动保存内容（只读模式下不保存）
        const handleDisconnect = async () => {
          const disconnectTimestamp = new Date().toISOString();
          const disconnectLogPrefix = `[WEBSOCKET_DISCONNECT] [${disconnectTimestamp}]`;
          
          // 只读模式下不保存
          if (readonly) {
            return;
          }
          
          // 防止重复保存
          if (hasSavedOnDisconnectRef.current) {
            return;
          }

          // 检查是否还有其他用户在线
          if (provider && provider.awareness) {
            const states = provider.awareness.getStates();
            const otherUsers = Array.from(states.entries()).filter(
              ([clientId]) => clientId !== provider.awareness.clientID
            );
            
            // 如果是最后一个用户，或者没有其他用户，则保存
            if (otherUsers.length === 0) {
              try {
                // 从 QuillEditor 获取内容
                if (quillEditorRef.current && onSave) {
                  const currentContent = quillEditorRef.current.getContent();
                  
                  // 检查内容是否为空
                  if (!isContentEmpty(currentContent)) {
                    hasSavedOnDisconnectRef.current = true;
                    
                    // 同步保存，确保内容已持久化到数据库
                    // 这是最后一个用户，必须确保保存完成
                    try {
                      await onSave(currentContent);
                      // 额外等待一小段时间，确保数据库写入完成
                      await new Promise(resolve => setTimeout(resolve, 100));
                    } catch (error) {
                      console.error('最后一个用户断开时保存失败:', error);
                    }
                  }
                }
              } catch (error) {
                console.error('获取内容失败:', error);
              }
            }
          }
        };

        // 监听连接状态
        const handleStatus = (event: { status: string }) => {
  
          if (event.status === 'connected') {
            setIsReady(true);
            // 连接成功时，确保内容已从数据库加载
            // 如果WebSocket服务器是空的，使用数据库中的内容
          } else if (event.status === 'disconnected') {
            setIsReady(false);
            // 断开连接时尝试保存（确保内容不丢失）
            handleDisconnect();
          }
        };

        // 监听同步状态
        const handleSync = (isSynced: boolean) => {
        
          if (isSynced) {
           
            setIsReady(true);
          }
        };

        // 监听连接错误（静默处理，避免在 React Strict Mode 下产生噪音）
        const handleConnectionError = (error: Error) => {
          // 只在非清理阶段记录错误
          if (providerRef.current && !(providerRef.current as any)._isCleaningUp) {
            console.error('WebSocket connection error:', error);
            setIsReady(false);
            
            // 如果WebSocket连接失败，确保内容已保存到数据库
            // 这样即使WebSocket服务器不可用，内容也不会丢失
            if (quillEditorRef.current && onSave && !readonly && !hasSavedOnDisconnectRef.current) {
              try {
                const currentContent = quillEditorRef.current.getContent();
                if (!isContentEmpty(currentContent)) {
                  // 异步保存，不阻塞错误处理
                  const saveResult = onSave(currentContent);
                  if (saveResult && typeof saveResult.catch === 'function') {
                    saveResult.catch((saveError: any) => {
                      console.error('[WEBSOCKET] 连接失败时保存内容失败:', saveError);
                    });
                  }
                }
              } catch (saveError) {
                console.error('[WEBSOCKET] 连接失败时获取内容失败:', saveError);
              }
            }
          }
        };

        provider.on('status', handleStatus);
        provider.on('sync', handleSync);
        
        // 尝试监听连接错误（如果支持）
        try {
          (provider as any).on('connection-error', handleConnectionError);
        } catch (e) {
          // 某些版本的 y-websocket 可能不支持这个事件
        }

        // 设置用户信息到 awareness
        if (session?.user && provider && provider.awareness) {
          const userId = session.user.id || 0;
          const userName = session.user.name || session.user.email || 'Anonymous';
          const userColor = generateUserColor(userId);
          
          try {
            provider.awareness.setLocalStateField("user", {
              name: userName,
              color: userColor,
            });
          } catch (e) {
            console.warn('[WEBSOCKET] 设置用户信息失败:', e);
          }
        }

        // 监听 awareness 变化，检测其他用户（用于调试和监控）
        const handleAwarenessChange = () => {
          if (!provider || !provider.awareness) return;
          
          // 获取所有在线用户（排除自己）
          const states = provider.awareness.getStates();
          const otherUsers = Array.from(states.entries()).filter(
            ([clientId]) => clientId !== provider.awareness.clientID
          );
          
          // 可以在这里添加日志或其他逻辑
          if (process.env.NODE_ENV === 'development') {
          }
        };

        // 监听 awareness 变化
        if (provider && provider.awareness) {
          try {
            provider.awareness.on('change', handleAwarenessChange);
          } catch (e) {
            console.warn('[WEBSOCKET] 监听 awareness 变化失败:', e);
          }
        }

        // 设置初始状态
        setYText(ytext);
        setIsReady(true); // 允许编辑器在离线模式下工作

        // 保存事件处理函数的引用，以便清理时使用
        const cleanup = () => {
          if (providerRef.current) {
            try {
              providerRef.current.off('status', handleStatus);
              providerRef.current.off('sync', handleSync);
              // 移除 awareness 监听器
              if (providerRef.current.awareness) {
                providerRef.current.awareness.off('change', handleAwarenessChange);
              }
              try {
                (providerRef.current as any).off('connection-error', handleConnectionError);
              } catch (e) {
                // 忽略，可能不支持
              }
            } catch (e) {
              console.warn('Cleanup: Error removing event listeners:', e);
            }
          }
        };
        
        // 将 cleanup 函数保存到 ref 中，以便在清理函数中使用
        (providerRef.current as any)._cleanup = cleanup;
        
          // 保存 awareness 和 disconnect 处理函数，以便清理时使用
          (providerRef.current as any)._handleAwarenessChange = handleAwarenessChange;
          (providerRef.current as any)._handleDisconnect = handleDisconnect;
        }, 0); // 使用 0ms 延迟，让 React 完成当前渲染周期
        
        // 保存 timeoutId 以便清理
        (window as any)._websocketTimeoutId = timeoutId;
      }).catch((error) => {
        console.error(`[WEBSOCKET] 清理旧连接时出错:`, error);
      });
      
      // 清理函数
      return () => {
        // 清除 timeout（如果组件在 timeout 执行前卸载）
        const timeoutId = (window as any)._websocketTimeoutId;
        if (timeoutId) {
          clearTimeout(timeoutId);
          delete (window as any)._websocketTimeoutId;
        }
        
        // 标记组件已卸载，防止后续操作
        isMountedRef.current = false;
        
        // 在断开连接前尝试保存（如果是最后一个用户）（只读模式下不保存）
        if (providerRef.current && onSave && quillEditorRef.current && !readonly) {
          try {
            const provider = providerRef.current;
            if (provider && provider.awareness) {
              try {
                const states = provider.awareness.getStates();
                const otherUsers = Array.from(states.entries()).filter(
                  ([clientId]) => clientId !== provider.awareness?.clientID
                );
              
              // 如果是最后一个用户，保存内容
              if (otherUsers.length === 0 && !hasSavedOnDisconnectRef.current) {
                try {
                  const currentContent = quillEditorRef.current.getContent();
                  
                  // 检查内容是否为空
                  if (!isContentEmpty(currentContent)) {
                    hasSavedOnDisconnectRef.current = true;
                    
                    // 使用 fetch with keepalive 进行保存（最可靠的方式）
                    // 这是最后一个用户，必须确保保存完成
                    saveWithKeepalive(currentContent, false, true);
                  }
                } catch (error) {
                  console.error('获取内容失败（组件卸载时）:', error);
                }
              }
              } catch (e) {
                console.warn('检查其他用户失败（组件卸载时）:', e);
              }
            }
          } catch (e) {
            // 静默处理错误
          }
        }
        
        // 移除事件监听器
        const cleanup = (providerRef.current as any)?._cleanup;
        if (cleanup && typeof cleanup === 'function') {
          try {
            cleanup();
          } catch (e) {
            // 静默处理清理错误（React Strict Mode 可能导致重复清理）
          }
        }
        
        // 清理 WebSocket Provider
        if (providerRef.current) {
          try {
            const provider = providerRef.current;
            
            // 标记正在清理，防止连接错误处理器记录错误
            (provider as any)._isCleaningUp = true;
            
            // 临时覆盖 console.error 来抑制预期的清理错误
            const originalConsoleError = console.error;
            
            // 添加全局错误处理器来捕获 WebSocket 错误
            const errorHandler = (event: ErrorEvent) => {
              const errorMessage = event.message || '';
              if (errorMessage.includes('WebSocket') && 
                  (errorMessage.includes('closed before the connection is established') ||
                   errorMessage.includes('failed'))) {
                event.preventDefault();
                event.stopPropagation();
                return false;
              }
            };
            
            // 临时添加错误监听器
            window.addEventListener('error', errorHandler, true);
            
            console.error = (...args: any[]) => {
              const errorMessage = args.join(' ');
              // 抑制预期的清理错误（React Strict Mode 导致的）
              if (errorMessage.includes('WebSocket is closed before the connection is established') ||
                  errorMessage.includes('closed before the connection is established') ||
                  (errorMessage.includes('WebSocket connection to') && errorMessage.includes('failed'))) {
                return; // 不输出这个错误
              }
              // 其他错误正常输出
              originalConsoleError.apply(console, args);
            };
            
            try {
              // 检查 WebSocket 状态，只在连接已建立时断开
              // @ts-ignore - provider.ws 可能不存在于类型定义中
              const ws = provider.ws;
              if (ws && ws.readyState === WebSocket.OPEN) {
                // 只在 WebSocket 已打开时调用 disconnect
                try {
                  provider.disconnect();
                } catch (disconnectError) {
                  // 忽略断开连接时的错误
                }
              }
              // 对于 CONNECTING 或 CLOSED 状态，直接调用 destroy
              // destroy() 会处理所有状态的清理，包括正在连接的 WebSocket
              
              // 销毁 provider（这会关闭 WebSocket，包括正在连接的状态）
              try {
                provider.destroy();
              } catch (destroyError) {
                // 忽略销毁时的错误（在 React Strict Mode 下这是预期的）
              }
            } finally {
              // 移除错误监听器
              window.removeEventListener('error', errorHandler, true);
              // 恢复原始的 console.error
              console.error = originalConsoleError;
              // 清除清理标志
              delete (provider as any)._isCleaningUp;
            }
          } catch (e) {
            // 处理其他异常
            const errorMessage = e instanceof Error ? e.message : String(e);
            if (!errorMessage.includes('closed before the connection is established') &&
                !errorMessage.includes('WebSocket is closed') &&
                !errorMessage.includes('WebSocket connection')) {
              if (process.env.NODE_ENV === 'development') {
                console.warn('Cleanup: Unexpected error destroying WebsocketProvider:', e);
              }
            }
          }
          providerRef.current = null;
        }
        
        // 清理 Y.Doc
        if (ydocRef.current) {
          try {
            ydocRef.current.destroy();
          } catch (e) {
            // 静默处理清理错误
          }
          ydocRef.current = null;
        }
        
        // 更新状态（React 会在组件卸载后忽略这些更新）
        setYText(undefined);
        setIsReady(false);
      };
    }, [documentId, session, readonly]);

    // 暴露方法给外部使用（必须在条件返回之前，确保 Hooks 顺序一致）
    useImperativeHandle(ref, () => {
      const baseHandle = quillEditorRef.current;
      return {
        // 确保即使 baseHandle 为 null，也提供所有必需的方法
        getContent: baseHandle?.getContent || (() => ({ ops: [] })),
        setContent: baseHandle?.setContent || (() => {}),
        getHTML: baseHandle?.getHTML || (() => ''),
        getQuill: baseHandle?.getQuill || (() => null),
        ...(baseHandle || {}),
        // 保存当前内容并断开 WebSocket 连接
        saveAndDisconnect: async () => {
          const timestamp = new Date().toISOString();
          const logPrefix = `[SAVE_AND_DISCONNECT] [${timestamp}]`;
          
          // 1. 先保存当前内容到数据库（确保保存完成）
          if (quillEditorRef.current && onSave && !readonly) {
            try {
              const currentContent = quillEditorRef.current.getContent();
              
              // 检查内容是否为空
              if (!isContentEmpty(currentContent)) {
                // 标记已经保存，防止 handleDisconnect 重复保存
                hasSavedOnDisconnectRef.current = true;
                
                // 等待保存完成，确保内容已持久化到数据库
                await onSave(currentContent);
                
                // 额外等待一小段时间，确保数据库写入完成
                await new Promise(resolve => setTimeout(resolve, 100));
              }
            } catch (error) {
              console.error(`${logPrefix} 保存内容失败:`, error);
              // 如果保存失败，重置标记，允许 handleDisconnect 重试
              hasSavedOnDisconnectRef.current = false;
              // 抛出错误，让调用者知道保存失败
              throw error;
            }
          }
          
          // 2. 断开 WebSocket 连接
          if (providerRef.current) {
            try {
              const provider = providerRef.current;
              
              // 标记正在清理
              (provider as any)._isCleaningUp = true;
              
              // 断开连接
              try {
                // @ts-ignore
                const ws = provider.ws;
                if (ws && ws.readyState === WebSocket.OPEN) {
                  provider.disconnect();
                }
              } catch (e) {
                // 忽略断开连接错误
              }
              
              // 销毁 provider
              try {
                provider.destroy();
              } catch (e) {
                // 忽略销毁错误
              }
              
              providerRef.current = null;
            } catch (error) {
              console.error('断开 WebSocket 连接失败:', error);
            }
          }
          
          // 3. 清理 Y.Doc
          if (ydocRef.current) {
            try {
              ydocRef.current.destroy();
            } catch (e) {
              // 忽略清理错误
            }
            ydocRef.current = null;
          }
          
          // 4. 不要在这里重置状态，让 React 的清理函数来处理
          // 重置状态会导致组件重新渲染，可能会触发 documentId 的 useEffect
          // setYText(undefined);
          // setIsReady(false);
          
          // 5. 等待一小段时间，确保连接完全断开
          await new Promise(resolve => setTimeout(resolve, 100));
        },
      } as RichTextEditorHandle;
    }, [onSave, readonly]);

    if (!yText || !isReady) {
      return (
        <div className="flex items-center justify-center h-full min-h-[400px]">
          <div className="text-gray-500">初始化编辑器...</div>
        </div>
      );
    }

    // 同步 ref：将 QuillEditor 的 ref 同时传递给外部 ref 和内部 ref
    const handleQuillEditorRef = (instance: QuillEditorHandle | null) => {
      quillEditorRef.current = instance;
    };

    return <QuillEditor ref={handleQuillEditorRef} yText={yText} provider={providerRef.current!} initialContent={content} readonly={readonly || false} documentId={documentId} onTextChange={onTextChange} />;
  }
);

RichTextEditor.displayName = 'RichTextEditor';

export default RichTextEditor;
