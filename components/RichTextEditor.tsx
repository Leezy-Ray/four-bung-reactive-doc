'use client';

import { useEffect, useState, forwardRef, useRef } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { useSession } from 'next-auth/react';
import { useEditor } from '@/app/(app)/editor/context';
import QuillEditor, { type QuillEditorHandle } from './QuillEditor';
import type { ContentDelta } from '@/types/content';

export type RichTextEditorHandle = QuillEditorHandle;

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
    const { documentId } = useEditor();
    const { data: session } = useSession();
    const [yText, setYText] = useState<Y.Text>();
    const [isReady, setIsReady] = useState(false);
    
    const ydocRef = useRef<Y.Doc | null>(null);
    const providerRef = useRef<WebsocketProvider | null>(null);

    // 获取 WebSocket URL（从环境变量或使用当前页面的 hostname）
    // 参考 TestEditor.tsx 的实现方式
    const getWebSocketUrl = () => {
      // 优先使用环境变量（必须使用 NEXT_PUBLIC_ 前缀才能在客户端访问）
      // 读取环境变量并去除可能的空白字符
      let wsHost = process.env.NEXT_PUBLIC_WS_HOST;
      let wsPort = process.env.NEXT_PUBLIC_WS_PORT;
      
      // 如果环境变量不存在或格式错误，使用当前页面的 hostname（客户端）或 localhost（服务端）
      if (!wsHost || wsHost.trim() === '') {
        if (typeof window !== 'undefined') {
          // 客户端：使用当前页面的 hostname（支持 IP 地址访问）
          wsHost = window.location.hostname;
        } else {
          // 服务端：使用 localhost
          wsHost = 'localhost';
        }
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
      
      const protocol = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      
      // 如果使用 HTTPS/WSS 且端口是 443，通过 Nginx 代理路径 /ws 访问（标准端口不需要在 URL 中指定）
      // 否则直接使用配置的 host 和 port
      if (protocol === 'wss:' && (wsPort === '443' || wsPort === '')) {
        // 通过 Nginx 代理路径访问 WebSocket
        const url = `${protocol}//${wsHost}/ws`;
        return url;
      } else {
        // 直接连接 WebSocket 服务器
        const url = `${protocol}//${wsHost}:${wsPort}`;
        return url;
      }
    };

    // 初始化 YJS 文档和 WebSocket Provider
    useEffect(() => {
      if (!documentId) return;

      // 确保只在客户端执行
      if (typeof window === 'undefined') {
        return;
      }

      // 创建 Y.Doc
      const ydoc = new Y.Doc();
      const ytext = ydoc.getText('quill');
      ydocRef.current = ydoc;

      // 创建 WebSocket Provider
      const wsUrl = getWebSocketUrl();
      // const wsUrl ='ws://192.168.120.63:1234';
      const roomName = `document-${documentId}`;
      
      // 验证 URL 格式
      try {
        new URL(wsUrl); // 验证 URL 格式
      } catch (e) {
        console.error('Invalid WebSocket URL:', wsUrl, e);
        return; // 如果 URL 无效，提前返回
      }
      
      const provider = new WebsocketProvider(wsUrl, roomName, ydoc);
      providerRef.current = provider;

      // 监听连接状态
      const handleStatus = (event: { status: string }) => {
        if (event.status === 'connected') {
          setIsReady(true);
        } else if (event.status === 'disconnected') {
          setIsReady(false);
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
        if (providerRef.current) {
          console.error('WebSocket connection error:', error);
          setIsReady(false);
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
      if (session?.user) {
        const userId = session.user.id || 0;
        const userName = session.user.name || session.user.email || 'Anonymous';
        const userColor = generateUserColor(userId);
        
        provider.awareness.setLocalStateField("user", {
          name: userName,
          color: userColor,
        });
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

      // 清理函数
      return () => {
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
            
            // 临时覆盖 console.error 来抑制预期的清理错误
            const originalConsoleError = console.error;
            let suppressedError = false;
            
            console.error = (...args: any[]) => {
              const errorMessage = args.join(' ');
              // 抑制预期的清理错误（React Strict Mode 导致的）
              if (errorMessage.includes('WebSocket is closed before the connection is established') ||
                  errorMessage.includes('closed before the connection is established')) {
                suppressedError = true;
                return; // 不输出这个错误
              }
              // 其他错误正常输出
              originalConsoleError.apply(console, args);
            };
            
            try {
              // 先尝试断开连接（如果连接已建立）
              // @ts-ignore - provider.ws 可能不存在于类型定义中
              if (provider.ws && provider.ws.readyState !== WebSocket.CLOSED) {
                provider.disconnect();
              }
              // 然后销毁
              provider.destroy();
            } finally {
              // 恢复原始的 console.error
              console.error = originalConsoleError;
            }
          } catch (e) {
            // 处理其他异常
            const errorMessage = e instanceof Error ? e.message : String(e);
            if (!errorMessage.includes('closed before the connection is established') &&
                !errorMessage.includes('WebSocket is closed')) {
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
        
        setYText(undefined);
        setIsReady(false);
      };
    }, [documentId, session]);

    if (!yText || !isReady) {
      return (
        <div className="flex items-center justify-center h-full min-h-[400px]">
          <div className="text-gray-500">初始化编辑器...</div>
        </div>
      );
    }

    return <QuillEditor ref={ref} yText={yText} provider={providerRef.current!} initialContent={content} />;
  }
);

RichTextEditor.displayName = 'RichTextEditor';

export default RichTextEditor;
