/**
 * Quill 编辑器初始化 Hook
 * 负责 Quill 实例的创建、模块加载、Blot 注册等初始化工作
 */

import { useRef, useState, useEffect } from 'react';
import { QuillBinding } from 'y-quill';
import { ChartBlot } from '@/lib/quill/formats/chart';
import { MultiColumnBlot } from '@/lib/quill/formats/multi-column';
import { FileBlot } from '@/lib/quill/formats/file';
import { ImageBlot } from '@/lib/quill/formats/image';
import { TableBlot } from '@/lib/quill/formats/table';
import { registerQuillInstance } from '@/lib/quill/utils/quill-instance';
import { createPasteHandler } from '@/lib/quill/utils/paste-handler';
import { createSyncHandler } from '@/lib/quill/utils/sync-handler';
import type { ContentDelta } from '@/types/content';

// 条件导入：只在客户端导入 Quill 相关模块
let Quill: any = null;
let QuillCursors: any = null;
let QuillUploader: any = null;

// 标记是否已注册自定义 Blot
let blotsRegistered = false;

interface UseQuillInitOptions {
  editorRef: React.RefObject<HTMLDivElement | null>;
  yText: any;
  provider: any;
  readonly: boolean;
  documentId?: number;
  initialContent?: ContentDelta | null;
  onTextChange?: () => void;
  onMultiColumnEdit?: (config: { columns: number; rows: number; height: string }, domNode?: HTMLElement) => void;
}

export function useQuillInit({
  editorRef,
  yText,
  provider,
  readonly,
  documentId,
  initialContent,
  onTextChange,
  onMultiColumnEdit,
}: UseQuillInitOptions) {
  const quillRef = useRef<any>(null);
  const bindingRef = useRef<QuillBinding | null>(null);
  const providerRefForSync = useRef<any>(null);
  const initialContentRef = useRef<ContentDelta | null | undefined>(initialContent);
  const [quillReady, setQuillReady] = useState(false);
  const [isSyncing, setIsSyncing] = useState(true); // 同步状态，初始为 true（正在同步）

  // 更新 initialContent ref
  useEffect(() => {
    initialContentRef.current = initialContent;
  }, [initialContent]);

  // 清空 Quill 内容（不清空 YJS，避免覆盖其他用户的内容）
  // 关键修复：不再直接操作 YJS！直接操作 YJS 会传播到 WebSocket 服务器，覆盖其他用户的内容
  const clearQuillOnly = (quill: any, editorRef: React.RefObject<HTMLDivElement | null>) => {
    // 只清空 Quill 内容（只保留一个换行符）
    // 在清空前保存滚动位置（如果有）
    const containerBeforeClear = quill.container || editorRef.current?.querySelector('.ql-container') as HTMLElement;
    const scrollTopBeforeClear = containerBeforeClear?.scrollTop || 0;
    
    const quillLength = quill.getLength();
    if (quillLength > 1) {
      // 使用 'silent' 模式，避免触发 QuillBinding 同步到 YJS
      quill.setContents({ ops: [{ insert: '\n' }] } as any, 'silent');
      
      // 如果之前有滚动位置，恢复它
      if (containerBeforeClear && scrollTopBeforeClear > 0) {
        requestAnimationFrame(() => {
          if (containerBeforeClear) {
            containerBeforeClear.scrollTop = scrollTopBeforeClear;
          }
        });
      }
    }
    // 不再清空 YJS！让 sync-handler 来处理内容同步
  };

  // 初始化 Quill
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

      if (!QuillUploader) {
        // @ts-ignore
        const uploaderModule = await import('quill/modules/uploader');
        QuillUploader = uploaderModule.default;
      }
      
      // 注册 quill-cursors（如果还没注册）
      if (Quill && QuillCursors && !Quill.imports['modules/cursors']) {
        Quill.register('modules/cursors', QuillCursors);
      }

      // 注册 Uploader 模块（如果需要）
      if (Quill && QuillUploader && !Quill.imports['modules/uploader']) {
        Quill.register('modules/uploader', QuillUploader);
      }

      // 注册自定义 Blot（只需要注册一次）
      if (!blotsRegistered) {
        ChartBlot.register();
        MultiColumnBlot.register();
        FileBlot.register();
        ImageBlot.register();
        TableBlot.register();
        blotsRegistered = true;
      }
      
      // 导入 CSS（如果还没导入）
      // @ts-ignore - CSS 文件没有类型声明
      await import('quill/dist/quill.snow.css');

      // 确保容器是空的（清理之前可能残留的内容）
      if (!editorRef.current) return;
      
      // 清理整个 parentNode 的内容（包括所有 toolbar）
      if (editorRef.current.parentNode) {
        const parentNode = editorRef.current.parentNode;
        
        // 移除所有 toolbar（可能有多个）
        let child = parentNode.firstChild;
        while (child) {
          const nextSibling = child.nextSibling;
          if (child.nodeType === Node.ELEMENT_NODE) {
            const element = child as HTMLElement;
            // 检查是否是 toolbar 或包含 toolbar 的元素
            if (element.classList.contains('ql-toolbar') || 
                element.querySelector('.ql-toolbar')) {
              element.remove();
            }
          }
          child = nextSibling;
        }
      }
      
      // 清空 container 的内容
      editorRef.current.innerHTML = '';

      // 创建 Quill 实例
      if (!editorRef.current) return;
      
      const quill = new Quill(editorRef.current, {
        theme: 'snow',
        modules: {
          cursors: true,
          toolbar: false, // 隐藏工具栏
          history: {
            // Local undo shouldn't undo changes from remote users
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
        placeholder: 'Start typing here…',
        readOnly: readonly,
      });

      quillRef.current = quill;
      
      // 在 Quill 创建后立即保存滚动位置引用
      const containerAfterInit = quill.container || editorRef.current?.querySelector('.ql-container') as HTMLElement;
      if (containerAfterInit && documentId) {
        const key = `quill-scroll-${documentId}`;
        const savedScrollTop = localStorage.getItem(key);
        if (savedScrollTop) {
          const scrollTop = parseInt(savedScrollTop, 10);
          if (!isNaN(scrollTop) && scrollTop > 0) {
            // 立即设置滚动位置，防止后续操作重置
            containerAfterInit.scrollTop = scrollTop;
          }
        }
      }

      // 设置粘贴事件处理器
      const handlePaste = createPasteHandler(quill);
      if (editorRef.current) {
        editorRef.current.addEventListener('paste', handlePaste, true);
        // 保存事件处理器引用，以便清理
        (quill as any).__chartPasteHandler = handlePaste;
      }

      // 清空 Quill 内容（不清空 YJS，让 sync-handler 处理内容同步）
      clearQuillOnly(quill, editorRef);
      
      // 创建 QuillBinding
      const binding = new QuillBinding(yText, quill, provider.awareness);
      bindingRef.current = binding;
      providerRefForSync.current = provider;
      
      // 标记 QuillBinding 已创建
      (binding as any)._bindingCreated = true;
      
      // 设置同步处理逻辑
      createSyncHandler({
        quill,
        yText,
        provider,
        binding,
        editorRef,
        initialContentRef,
        onSyncComplete: () => setIsSyncing(false), // 同步完成时设置状态
      });

      // 注册 Quill 实例
      const editorContainer = editorRef.current?.querySelector('.ql-container') as HTMLElement || editorRef.current;
      if (editorContainer) {
        registerQuillInstance(editorContainer, quill);
      }

      // 设置多列布局编辑配置回调
      if (onMultiColumnEdit) {
        (quill as any).__multiColumnEditConfigCallback = onMultiColumnEdit;
      }

      // 监听文本变化事件，触发防抖保存（仅在非只读模式下）
      if (!readonly && onTextChange) {
        const textChangeHandler = () => {
          onTextChange();
        };
        quill.on('text-change', textChangeHandler);
        // 保存处理器引用，以便清理时移除
        (quill as any).__textChangeHandler = textChangeHandler;
      }

      setQuillReady(true);
    } catch (error) {
      // 忽略初始化错误
    }
  };

  // 重新创建 QuillBinding（当 yText 或 provider 变化时）
  const recreateBinding = () => {
    if (!quillRef.current || !yText || !provider) return;

    // 重置同步状态
    setIsSyncing(true);

    // 清理旧的 QuillBinding
    if (bindingRef.current) {
      try {
        const syncTimeoutId = (bindingRef.current as any)?._syncTimeoutId;
        if (syncTimeoutId) {
          clearTimeout(syncTimeoutId);
        }
        const handleSync = (bindingRef.current as any)?._handleSync;
        if (handleSync && providerRefForSync.current) {
          try {
            providerRefForSync.current.off('sync', handleSync);
          } catch (e) {
            // 忽略移除监听器的错误
          }
        }
        bindingRef.current.destroy?.();
      } catch (e) {
        // 忽略清理错误
      }
      bindingRef.current = null;
      providerRefForSync.current = null;
      
      // 清理 text-change 事件监听器
      if (quillRef.current) {
        const textChangeHandler = (quillRef.current as any).__textChangeHandler;
        if (textChangeHandler) {
          try {
            quillRef.current.off('text-change', textChangeHandler);
          } catch (e) {
            // 忽略清理错误
          }
          delete (quillRef.current as any).__textChangeHandler;
        }
      }
    }
    
    // 创建新的 QuillBinding
    const quill = quillRef.current;
    
    // 清空 Quill 内容（不清空 YJS，让 sync-handler 处理内容同步）
    clearQuillOnly(quill, editorRef);
    
    // 创建 QuillBinding
    const binding = new QuillBinding(yText, quill, provider.awareness);
    bindingRef.current = binding;
    providerRefForSync.current = provider;
    
    // 标记 QuillBinding 已创建
    (binding as any)._bindingCreated = true;
    
    // 设置同步处理逻辑
    createSyncHandler({
      quill,
      yText,
      provider,
      binding,
      editorRef,
      initialContentRef,
      onSyncComplete: () => setIsSyncing(false), // 同步完成时设置状态
    });
    
    // 如果 WebSocket 已经同步完成，立即检查
    if (provider.synced) {
      setTimeout(() => {
        const handleSync = (binding as any)._handleSync;
        if (handleSync) {
          handleSync(true);
        }
      }, 100);
    }
    
    // 关键修复：重新注册 text-change 事件监听器（用于防抖保存）
    if (!readonly && onTextChange) {
      const textChangeHandler = () => {
        onTextChange();
      };
      quill.on('text-change', textChangeHandler);
      // 保存处理器引用，以便清理时移除
      (quill as any).__textChangeHandler = textChangeHandler;
    }
    
    setQuillReady(true);
  };

  // 初始化或重新创建绑定
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    if (!editorRef.current) {
      return;
    }

    let cancelled = false;

    // 如果 Quill 实例已存在，只重新创建 QuillBinding
    if (quillRef.current && yText && provider) {
      recreateBinding();
      return;
    }

    // 如果 Quill 实例不存在，创建新的 Quill 实例和 QuillBinding
    initQuill().then(() => {
      if (cancelled) {
        return;
      }
    }).catch((error) => {
      // 忽略初始化错误
    });

    return () => {
      cancelled = true;

      // 清理粘贴事件监听器
      if (quillRef.current && editorRef.current) {
        const pasteHandler = (quillRef.current as any).__chartPasteHandler;
        if (pasteHandler) {
          editorRef.current.removeEventListener('paste', pasteHandler, true);
          if (quillRef.current.root) {
            quillRef.current.root.removeEventListener('paste', pasteHandler, true);
          }
          delete (quillRef.current as any).__chartPasteHandler;
        }
      }

      // 清理 QuillBinding（但保留 Quill 实例）
      if (bindingRef.current) {
        try {
          const syncTimeoutId = (bindingRef.current as any)?._syncTimeoutId;
          if (syncTimeoutId) {
            clearTimeout(syncTimeoutId);
          }
          
          const handleSync = (bindingRef.current as any)?._handleSync;
          if (handleSync && providerRefForSync.current) {
            try {
              providerRefForSync.current.off('sync', handleSync);
            } catch (e) {
              // 忽略移除监听器的错误
            }
          }
          bindingRef.current.destroy?.();
        } catch (e) {
          // 忽略清理错误
        }
        bindingRef.current = null;
        providerRefForSync.current = null;
      }
    };
  }, [yText, provider, readonly]);

  // 当readonly状态变化时，更新Quill的只读状态
  useEffect(() => {
    if (quillRef.current && quillReady) {
      quillRef.current.enable(!readonly);
    }
  }, [readonly, quillReady]);

  return {
    quillRef,
    bindingRef,
    quillReady,
    isSyncing, // 是否正在同步
  };
}

