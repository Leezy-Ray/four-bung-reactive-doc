'use client';

import { useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { QuillBinding } from 'y-quill';

// 条件导入：只在客户端导入 Quill 相关模块
let Quill: any = null;
let QuillCursors: any = null;



interface TestEditorProps {
  wsUrl: string;
  roomName: string;
}



export default function TestEditor({ wsUrl, roomName }: TestEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLElement | null>(null);
  const quillRef = useRef<any>(null);
  const ydocRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<WebsocketProvider | null>(null);
  const bindingRef = useRef<QuillBinding | null>(null);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [synced, setSynced] = useState(false);
  
  // 动态加载 Quill 和 quill-cursors（如果还没加载）
  const initQuill = async () => {
    try {
      // 如果 Quill 还没加载，动态导入
      if (!Quill) {
        const quillModule = await import('quill');
        Quill = quillModule.default;
      }
      
      if (!QuillCursors) {
        // @ts-ignore
        const cursorsModule = await import('quill-cursors');
        QuillCursors = cursorsModule.default;
      }
      
      // 注册 quill-cursors（如果还没注册）
      if (Quill && QuillCursors && !Quill.imports['modules/cursors']) {
        Quill.register('modules/cursors', QuillCursors);
      }

      // 注册自定义 Blot
      const { FileBlot } = await import('@/lib/quill/formats/file');
      const { ImageBlot } = await import('@/lib/quill/formats/image');
      const { ChartBlot } = await import('@/lib/quill/formats/chart');
      const { MultiColumnBlot } = await import('@/lib/quill/formats/multi-column');

      FileBlot.register();
      ImageBlot.register();
      ChartBlot.register();
      MultiColumnBlot.register();

      // 导入 Uploader 模块
      const { default: QuillUploader } = await import('quill/modules/uploader');
      
      // 导入 CSS（如果还没导入）
      // @ts-ignore - CSS 文件没有类型声明
      await import('quill/dist/quill.snow.css');

      // 创建 Y.Doc
      const ydoc = new Y.Doc();
      const ytext = ydoc.getText('quill');
      ydocRef.current = ydoc;

      // 创建 WebSocket Provider
      const provider = new WebsocketProvider(wsUrl, roomName, ydoc);
      providerRef.current = provider;

      // 监听连接状态
      const handleStatus = (event: { status: string }) => {
        if (event.status === 'connected') {
          setStatus('connected');
        } else if (event.status === 'disconnected') {
          setStatus('disconnected');
        }
      };

      // 监听同步状态
      const handleSync = (isSynced: boolean) => {
        setSynced(isSynced);
      };

      provider.on('status', handleStatus);
      provider.on('sync', handleSync);
      
      // 保存事件处理函数的引用，以便清理时使用
      const cleanup = () => {
        if (providerRef.current) {
          try {
            providerRef.current.off('status', handleStatus);
            providerRef.current.off('sync', handleSync);
          } catch (e) {
            // 忽略清理错误
          }
        }
      };
      
      // 将 cleanup 函数保存到 ref 中，以便在清理函数中使用
      (providerRef.current as any)._cleanup = cleanup;

      // 确保容器是空的（清理之前可能残留的内容）
      if (!editorRef.current) return;
      
      if (editorRef.current.innerHTML.trim() !== '') {
        editorRef.current.innerHTML = '';
      }

      // 创建 Quill 编辑器
      if (!editorRef.current) return;
      
      const quill = new Quill(editorRef.current, {
    theme: 'snow',
    modules: {
      cursors: true,
      toolbar: [
        ['bold', 'italic', 'underline', 'strike'],
        [{ 'header': [1, 2, 3, false] }],
        [{ 'list': 'ordered'}, { 'list': 'bullet' }],
        [{ 'color': [] }, { 'background': [] }],
        ['image', 'code-block'],
      ],
      history: {
        userOnly: true,
      },
      uploader: {
        mimetypes: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-powerpoint',
          'text/plain',
          'application/zip',
          'application/x-zip-compressed',
          'multipart/x-zip',
        ],
        handler: async function(this: any, range: any, files: File[]) {
          // 处理文件上传 - 串行处理，避免并发问题
          let currentIndex = range.index;
          
          for (let i = 0; i < files.length; i++) {
            const file = files[i];
            try {
              // 创建新的 FormData（每个文件独立）
              const formData = new FormData();
              formData.append('file', file);

              // 上传文件到服务器
              const response = await fetch('/api/files/upload', {
                method: 'POST',
                body: formData,
              });

              // 检查响应状态
              if (!response.ok) {
                let errorMessage = `上传失败: ${response.status} ${response.statusText}`;
                try {
                  const errorText = await response.text();
                  try {
                    const errorJson = JSON.parse(errorText);
                    errorMessage = errorJson.error || errorMessage;
                  } catch {
                    errorMessage = errorText.substring(0, 100) || errorMessage;
                  }
                } catch {
                  // 忽略解析错误
                }
                throw new Error(errorMessage);
              }

              const result = await response.json();

              if (result.success && result.data) {
                // 使用 FileBlot 插入文件链接
                const fileData = result.data;
                this.quill.insertEmbed(currentIndex, 'file', {
                  id: fileData.id,
                  url: fileData.url,
                  fileName: fileData.fileName,
                  fileSize: fileData.fileSize,
                  fileType: fileData.fileType,
                }, 'user');

                // 更新索引，为下一个文件做准备
                currentIndex += 1;
              } else {
                alert(`文件 "${file.name}" 上传失败: ${result.error || '未知错误'}`);
              }
            } catch (error: any) {
              alert(`文件 "${file.name}" 上传失败: ${error.message}`);
              // 继续处理下一个文件，不中断整个流程
            }
          }

          // 所有文件处理完成后，设置光标位置
          if (currentIndex > range.index) {
            setTimeout(() => {
              try {
                this.quill.setSelection(currentIndex, 0, 'user');
              } catch {
                // 忽略设置光标错误
              }
            }, 0);
          }
        }
      }
    },
        placeholder: '开始输入...',
      });

      quillRef.current = quill;

      // 设置 toolbarRef 指向 parentNode 的第一个子节点（toolbar）
      if (editorRef.current && editorRef.current.parentNode) {
        const firstChild = editorRef.current.parentNode.firstChild;
        if (firstChild && firstChild.nodeType === Node.ELEMENT_NODE) {
          toolbarRef.current = firstChild as HTMLElement;
        }
      }

      // 设置用户信息（用于显示光标）
      provider.awareness.setLocalStateField('user', {
        name: `用户-${Math.floor(Math.random() * 1000)}`,
        color: `#${Math.floor(Math.random() * 16777215).toString(16)}`,
      });

      // 创建 QuillBinding
      const binding = new QuillBinding(ytext, quill, provider.awareness);
      bindingRef.current = binding;

      // 重置状态
      setStatus('connecting');
      setSynced(false);
    } catch (error) {
      // 忽略初始化错误
    }
  };


  useEffect(() => {
    
    // 确保只在客户端执行
    if (typeof window === 'undefined') {
      return;
    }
    
    if (!editorRef.current) {
      return;
    }

  

    // 调用异步初始化函数
    initQuill();

    // 清理函数：当依赖项变化或组件卸载时，React 会先执行这个清理函数
    return () => {
      
      // 1. 清理 QuillBinding
      if (bindingRef.current) {
        try {
          bindingRef.current.destroy?.();
        } catch (e) {
          // 忽略清理错误
        }
        bindingRef.current = null;
      }
      
      // 2. 移除事件监听器
      if (providerRef.current) {
        try {
          // 使用保存的 cleanup 函数
          const cleanup = (providerRef.current as any)._cleanup;
          if (cleanup && typeof cleanup === 'function') {
            cleanup();
          }
        } catch (e) {
          // 忽略清理错误
        }
      }
      
      // 3. 清理 WebSocket Provider
      if (providerRef.current) {
        try {
          providerRef.current.destroy();
        } catch (e) {
          // 忽略清理错误
        }
        providerRef.current = null;
      }
      
      // 4. 清理 Y.Doc
      if (ydocRef.current) {
        try {
          ydocRef.current.destroy();
        } catch (e) {
          // 忽略清理错误
        }
        ydocRef.current = null;
      }
      
      // 5. 清理 Quill 实例和 DOM
      // 清理 toolbar 和 container
      if (editorRef.current) {
        try {
          // 移除 toolbar（parentNode 的第一个子节点）

          (editorRef.current.parentNode?.firstChild as HTMLElement).remove()
         
         
          
    
          editorRef.current.innerHTML = '';
        } catch (e) {
          // 忽略清理错误
        }
      }
      
      // 清理 Quill 实例引用
      quillRef.current = null;
      
   
      
      // 6. 重置状态
      setStatus('connecting');
      setSynced(false);
      
    };
  }, [wsUrl, roomName]);

  return (
    <div className="h-full flex flex-col">
      {/* 状态栏 */}
      <div className="bg-gray-100 px-4 py-2 border-b flex items-center gap-4 text-sm">
        <div className="flex items-center gap-2">
          <div
            className={`w-2 h-2 rounded-full ${
              status === 'connected'
                ? 'bg-green-500'
                : status === 'connecting'
                ? 'bg-yellow-500'
                : 'bg-red-500'
            }`}
          />
          <span>
            状态: {status === 'connected' ? '已连接' : status === 'connecting' ? '连接中' : '已断开'}
          </span>
        </div>
        <div>
          同步: {synced ? '✓ 已同步' : '⏳ 同步中...'}
        </div>
        <div>
          房间: <code className="bg-white px-1 rounded">{roomName}</code>
        </div>
        <div>
          URL: <code className="bg-white px-1 rounded">{wsUrl}</code>
        </div>
      </div>

      {/* 编辑器 */}
      <div className="flex-1 overflow-auto">
        <div ref={editorRef} className="h-full" />
      </div>
    </div>
  );
}

