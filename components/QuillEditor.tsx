"use client";

/**
 * QuillEditor 组件
 * 负责 Quill 编辑器的创建和 QuillBinding 绑定
 * 
 * 职责分离设计：
 * - 这个组件只负责 Quill 和 YJS 的绑定
 * - UI 组件（Toolbar、SlashCommand）通过 props 传入
 */

import { useEffect, useRef, useCallback, useState, forwardRef, useImperativeHandle } from 'react';
import { QuillBinding } from 'y-quill';
import { useSession } from 'next-auth/react';
import type { ContentDelta } from '@/types/content';
import {ChartBlot}  from '@/lib/quill/formats/chart';
import { MultiColumnBlot } from '@/lib/quill/formats/multi-column';
import { FileBlot } from '@/lib/quill/formats/file';
import { ImageBlot } from '@/lib/quill/formats/image';
import { TableBlot } from '@/lib/quill/formats/table';
import { registerQuillInstance, clearGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';
import SlashCommandTooltip from '@/components/SlashCommandTooltip';
import LineStartButton from '@/components/LineStartButton';
import ChartConfigDialog from '@/components/ChartConfigDialog';
import MultiColumnConfigDialog from '@/components/MultiColumnConfigDialog';
import FileUploadDialog from '@/components/FileUploadDialog';
import TableConfigDialog from '@/components/TableConfigDialog';
import Catalog from '@/components/Catalog';

// 条件导入：只在客户端导入 Quill 相关模块
let Quill: any = null;
let QuillCursors: any = null;
let QuillUploader: any = null;

// 标记是否已注册自定义 Blot
let blotsRegistered = false;

export type QuillEditorType = any; // Quill 类型，但使用 any 因为 Quill 是动态加载的

interface QuillEditorProps {
  /** YJS Text 对象 */
  yText: any; // Y.Text 类型，但避免导入以避免类型问题
  /** WebsocketProvider 实例 */
  provider: any; // WebsocketProvider 类型，但避免导入以避免类型问题
  /** 初始内容 */
  initialContent?: ContentDelta | null;
  /** 是否只读 */
  readonly?: boolean;
}

export type QuillEditorHandle = {
  getContent: () => ContentDelta;
  setContent: (content: ContentDelta | string) => void;
  getHTML: () => string;
  getQuill: () => QuillEditorType | null;
};

const QuillEditor = forwardRef<QuillEditorHandle, QuillEditorProps>(
  ({ yText, provider, initialContent, readonly = false }, ref) => {
    const { data: session } = useSession();
    const editorRef = useRef<HTMLDivElement>(null);
    const toolbarRef = useRef<HTMLElement | null>(null);
    const quillRef = useRef<any>(null);
    const bindingRef = useRef<QuillBinding | null>(null);
    const providerRefForSync = useRef<any>(null); // 保存 provider 引用，用于清理 sync 监听器
    const initialContentRef = useRef<ContentDelta | null | undefined>(initialContent); // 保存最新的 initialContent
    const [quillReady, setQuillReady] = useState(false);
    const [showChartDialog, setShowChartDialog] = useState(false);
    const [showMultiColumnDialog, setShowMultiColumnDialog] = useState(false);
    const [showFileUploadDialog, setShowFileUploadDialog] = useState(false);
    const [showTableDialog, setShowTableDialog] = useState(false);
    const [isTocExpanded, setIsTocExpanded] = useState(false);
    const [multiColumnEditConfig, setMultiColumnEditConfig] = useState<{
      columns: number;
      rows: number;
      height: string;
      nodeIndex?: number;
      blotNode?: HTMLElement; // 存储要编辑的 Blot DOM 节点
    } | null>(null);

    // 生成用户颜色（基于用户 ID）
    const generateUserColor = (userId: number | string): string => {
      const colors = [
        "#D583F0", "#F08385", "#F0D885", "#85EED6",
        "#85BBF0", "#8594F0", "#85DBF0", "#87EE85",
        "#F0A885", "#D4F085", "#85F0C7", "#B885F0",
      ];
      const id = typeof userId === 'string' ? parseInt(userId) || 0 : userId;
      return colors[Math.abs(id) % colors.length];
    };

    // 设置用户信息（用于光标显示）
    useEffect(() => {
      if (session?.user) {
        const userId = session.user.id || 0;
        const userName = session.user.name || session.user.email || 'Anonymous';
        const userColor = generateUserColor(userId);
        
        provider.awareness.setLocalStateField("user", {
          name: userName,
          color: userColor,
        });
      }
    }, [session, provider]);


    // 动态加载 Quill 和初始化编辑器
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
            ImageBlot.register(); // 注册自定义 ImageBlot（覆盖默认的 image Blot）
            TableBlot.register();
            blotsRegistered = true;
          }
          
          // 导入 CSS（如果还没导入）
          // @ts-ignore - CSS 文件没有类型声明
          await import('quill/dist/quill.snow.css');

          // 确保容器是空的（清理之前可能残留的内容）
          if (!editorRef.current) return;
          
          // 清理整个 parentNode 的内容（包括所有 toolbar）
          // 这确保在创建新 Quill 实例之前，所有旧的 DOM 元素都被移除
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
            readOnly: readonly, // 根据权限设置只读模式
          });

          quillRef.current = quill;

          // 设置 toolbarRef 指向 parentNode 的第一个子节点（toolbar）
          if (editorRef.current && editorRef.current.parentNode) {
            const firstChild = editorRef.current.parentNode.firstChild;
            if (firstChild && firstChild.nodeType === Node.ELEMENT_NODE) {
              toolbarRef.current = firstChild as HTMLElement;
            }
          }

        
          
          //  DOM 事件监听器
          const handlePaste = (e: ClipboardEvent) => {
            const clipboardData = e.clipboardData;
            if (!clipboardData) {
              return;
            }

            const pastedText = clipboardData.getData('text/plain');
            if (!pastedText || !pastedText.trim()) {
              return;
            }

            // 尝试解析粘贴的文本，检查是否是 delta JSON 格式
            try {
              const json = JSON.parse(pastedText.trim());
              
              // 检查是否是完整的 delta JSON 格式（包含 ops 数组）
              if (json && Array.isArray(json.ops) && json.ops.length > 0) {
                // 使用 Quill 官方 API 获取光标位置
                const selection = quill.getSelection(true);
                
                if (!selection) {
                  return;
                }
                
                // 完全阻止默认粘贴行为
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                
                const insertIndex = selection.index;
                
                // 删除选中的内容（如果有）
                if (selection.length > 0) {
                  quill.deleteText(selection.index, selection.length, 'user');
                }
                
                // 使用 Quill 的 Delta 类来处理完整的 delta
                const Delta = Quill.import('delta');
                const deltaToInsert = new Delta(json.ops);
                
                // 在光标位置插入完整的 delta 内容
                // 使用 updateContents 方法在指定位置插入 delta
                const insertDelta = new Delta()
                  .retain(insertIndex)  // 保留插入位置之前的内容
                  .concat(deltaToInsert); // 插入要粘贴的 delta
                
                quill.updateContents(insertDelta, 'user');
                
                // 计算新光标位置（插入内容的末尾）
                const insertedLength = deltaToInsert.length();
                quill.setSelection(insertIndex + insertedLength, 0, 'user');
                
                return false;
              }
              
              // 检查是否是单个 chart delta 格式（向后兼容）
              if (json && json.insert && json.insert.chart) {
                const chartValue = json.insert.chart;
                
                // 验证 chart 值是否有效
                if (chartValue && typeof chartValue.metricId === 'number') {
                  // 使用 Quill 官方 API 获取光标位置
                  const selection = quill.getSelection(true);
                  
                  if (!selection) {
                    return;
                  }
                  
                  // 完全阻止默认粘贴行为
                  e.preventDefault();
                  e.stopPropagation();
                  e.stopImmediatePropagation();
                  
                  const insertIndex = selection.index;
                  
                  // 删除选中的内容（如果有）
                  if (selection.length > 0) {
                    quill.deleteText(selection.index, selection.length, 'user');
                  }
                  
                  // 使用 Quill 官方 API 插入 chart blot
                  quill.insertEmbed(insertIndex, 'chart', chartValue, 'user');
                  
                  // 将光标移动到插入的 chart 之后
                  quill.setSelection(insertIndex + 1, 0, 'user');
                  
                  return false;
                }
              }
              
              // 检查是否是单个 multiColumn delta 格式（向后兼容）
              if (json && json.insert && json.insert.multiColumn) {
                const multiColumnValue = json.insert.multiColumn;
                
                // 验证 multiColumn 值是否有效
                if (multiColumnValue && 
                    typeof multiColumnValue.columns === 'number' && 
                    typeof multiColumnValue.rows === 'number' &&
                    typeof multiColumnValue.height === 'string') {
                  
                  // 使用 Quill 官方 API 获取光标位置
                  const selection = quill.getSelection(true);
                  
                  if (!selection) {
                    return;
                  }
                  
                  // 完全阻止默认粘贴行为
                  e.preventDefault();
                  e.stopPropagation();
                  e.stopImmediatePropagation();
                  
                  const insertIndex = selection.index;
                  
                  // 删除选中的内容（如果有）
                  if (selection.length > 0) {
                    quill.deleteText(selection.index, selection.length, 'user');
                  }
                  
                  // 使用 Quill 官方 API 插入 multiColumn blot
                  quill.insertEmbed(insertIndex, 'multiColumn', multiColumnValue, 'user');
                  
                  // 将光标移动到插入的 multiColumn 之后
                  quill.setSelection(insertIndex + 1, 0, 'user');
                  
                  return false;
                }
              }
            } catch (e) {
              // 不是有效的 JSON 或不是 delta 格式，让 Quill 正常处理
            }
          };

          // 在编辑器容器上添加粘贴事件监听器（使用捕获阶段）
          if (editorRef.current) {
            editorRef.current.addEventListener('paste', handlePaste, true);
            
            // 保存事件处理器引用，以便清理
            (quill as any).__chartPasteHandler = handlePaste;
          }
          


          // 关键修复：在创建 QuillBinding 之前，必须确保 Quill 和 YJS 都是空的
          // 这样可以避免 QuillBinding 创建时将 Quill 的内容同步到 YJS，导致与服务器端内容合并
          
          // 先清空 YJS 内容（避免与 Quill 内容合并）
          const yjsContentBefore = yText.toString();
          if (yjsContentBefore.length > 0) {
            yText.delete(0, yjsContentBefore.length);
          }
          
          // 先清空 Quill 内容（只保留一个换行符）
          const quillLength = quill.getLength();
          if (quillLength > 1) {
            // 使用 'silent' 模式，避免触发 change 事件
            quill.setContents({ ops: [{ insert: '\n' }] } as any, 'silent');
          }
          
          // 再次检查并清空 YJS（防止在清空 Quill 的过程中 WebSocket 同步了内容）
          const yjsContentAfterQuillClear = yText.toString();
          if (yjsContentAfterQuillClear.length > 0) {
            yText.delete(0, yjsContentAfterQuillClear.length);
          }
          
          // 现在创建 QuillBinding（此时 Quill 和 YJS 都是空的）
          const binding = new QuillBinding(yText, quill, provider.awareness);
          bindingRef.current = binding;
          
          // 标记 QuillBinding 已创建
          (binding as any)._bindingCreated = true;
          
          
          // 监听 WebSocket 同步状态，只有在同步完成后才设置初始内容
          // 这样可以避免与服务器端内容冲突
          let hasSetInitialContent = false;
          let hasSyncedFromServer = false; // 标记是否已从服务器同步了内容
          let syncTimeoutId: NodeJS.Timeout | null = null;
          
          const handleSync = (isSynced: boolean) => {
            if (isSynced && !hasSetInitialContent) {
              // 清除之前的超时定时器
              if (syncTimeoutId) {
                clearTimeout(syncTimeoutId);
                syncTimeoutId = null;
              }
              
              // 延迟一小段时间，确保 WebSocket 同步完全完成
              syncTimeoutId = setTimeout(() => {
                if (hasSetInitialContent) {
                  return;
                }
                
                // 检查 YJS 中是否已有内容（可能从服务器端同步来的）
                const yjsContent = yText.toString();
                const currentInitialContent = initialContentRef.current;
                const quillContent = quill.getContents();
                const quillText = quill.getText();
                
                // 详细的调试日志：比较数据库、YJS 和 Quill 的内容
                const dbContentStr = currentInitialContent ? JSON.stringify(currentInitialContent) : null;
                const quillContentStr = JSON.stringify(quillContent);
                
             
                
                // 如果 YJS 中有内容（且不只是换行符），说明服务器端有内容
                if (yjsContent && yjsContent.trim() !== '' && yjsContent !== '\n') {
                  hasSyncedFromServer = true;
                  hasSetInitialContent = true;
                  return;
                }
                
                // 如果 YJS 中没有内容（或只有换行符），且 initialContent 存在，才设置初始内容
                // 使用 ref 获取最新的 initialContent
                if (currentInitialContent && currentInitialContent.ops && currentInitialContent.ops.length > 0) {
                  // 清空 YJS
                  const yjsContentBefore = yText.toString();
                  if (yjsContentBefore.length > 0) {
                    yText.delete(0, yjsContentBefore.length);
                  }
                  
                  // 清空 Quill（只保留一个换行符）
                  const quillLength = quill.getLength();
                  if (quillLength > 1) {
                    quill.setContents({ ops: [{ insert: '\n' }] } as any, 'silent');
                  }
                  
                  hasSetInitialContent = true;
                  try {
                    // 标记已设置初始内容，防止 useEffect 再次设置
                    (binding as any)._hasSetInitialContent = true;
                    // 通过 Quill 设置内容，QuillBinding 会自动同步到 YJS
                    quill.setContents(currentInitialContent as any, 'silent');
                    
                    // 延迟检查同步后的状态
                    setTimeout(() => {
                      const yjsAfterSync = yText.toString();
                      const quillAfterSync = quill.getText();
                      const quillDeltaAfterSync = quill.getContents();
                      const dbContentStrAfterSync = JSON.stringify(currentInitialContent);
                      

                    }, 200);
                  } catch (e) {
                    // 忽略设置初始内容错误
                  }
                } else {

                  hasSetInitialContent = true;
                  (binding as any)._hasSetInitialContent = true;
                }
              }, 100);
            }
          };
          
          provider.on('sync', handleSync);
          
          // 保存 provider 和 handleSync 引用，以便清理时移除
          providerRefForSync.current = provider;
          (binding as any)._handleSync = handleSync;
          (binding as any)._hasSyncedFromServer = () => hasSyncedFromServer; // 保存检查函数
          (binding as any)._syncTimeoutId = syncTimeoutId; // 保存超时定时器引用
          
          // 如果 WebSocket 已经同步完成，立即检查
          // 但不要立即执行，因为 QuillBinding 刚创建，需要等待一下
          if (provider.synced) {
            // 延迟执行，确保 QuillBinding 已经初始化完成
            setTimeout(() => {
              handleSync(true);
            }, 50);
          }

          // 注册 Quill 实例
          // 在 Quill 2.x 中，container 属性可能不存在，使用 root 的父元素或直接使用 editorRef.current
          const editorContainer = editorRef.current?.querySelector('.ql-container') as HTMLElement || editorRef.current;
          if (editorContainer) {
            registerQuillInstance(editorContainer, quill);
          }

          // 设置多列布局编辑配置回调
          // 这个回调会被 MultiColumnBlot 使用，用于打开编辑对话框
          (quill as any).__multiColumnEditConfigCallback = (config: {
            columns: number;
            rows: number;
            height: string;
          }, domNode?: HTMLElement) => {
            // 打开编辑对话框
            setMultiColumnEditConfig({
              columns: config.columns,
              rows: config.rows,
              height: config.height,
              blotNode: domNode, // 保存 Blot 的 DOM 节点，用于后续更新
            });
            setShowMultiColumnDialog(true);
          };

          setQuillReady(true);
        } catch (error) {
          // 忽略初始化错误
        }
      };

    // 关键修复：Quill 实例只创建一次，持久化
    // 当 yText 或 provider 变化时，只重新创建 QuillBinding，不重新创建 Quill
    useEffect(() => {
      // 确保只在客户端执行
      if (typeof window === 'undefined') {
        return;
      }

      if (!editorRef.current) {
        return;
      }

      // 标记是否已取消（用于防止在清理后执行异步操作）
      let cancelled = false;

      // 如果 Quill 实例已存在，只重新创建 QuillBinding
      if (quillRef.current && yText && provider) {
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
        }
        
        // 创建新的 QuillBinding
        const quill = quillRef.current;
        
        // 关键修复：在创建 QuillBinding 之前，必须确保 Quill 和 YJS 都是空的
        // 这样可以避免 QuillBinding 创建时将 Quill 的内容同步到 YJS，导致与服务器端内容合并
        
        // 先清空 YJS 内容（避免与 Quill 内容合并）
        const yjsContentBefore = yText.toString();
        if (yjsContentBefore.length > 0) {
          yText.delete(0, yjsContentBefore.length);
        }
        
        // 先清空 Quill 内容（只保留一个换行符）
        const quillLength = quill.getLength();
        if (quillLength > 1) {
          // 使用 'silent' 模式，避免触发 change 事件
          quill.setContents({ ops: [{ insert: '\n' }] } as any, 'silent');
        }
        
        // 再次检查并清空 YJS（防止在清空 Quill 的过程中 WebSocket 同步了内容）
        const yjsContentAfterQuillClear = yText.toString();
        if (yjsContentAfterQuillClear.length > 0) {
          yText.delete(0, yjsContentAfterQuillClear.length);
        }
        
        // 现在创建 QuillBinding（此时 Quill 和 YJS 都是空的）
        const binding = new QuillBinding(yText, quill, provider.awareness);
        bindingRef.current = binding;
        providerRefForSync.current = provider;
        
        // 标记 QuillBinding 已创建
        (binding as any)._bindingCreated = true;
        
        // 设置同步处理逻辑（与 initQuill 中的逻辑相同）
        let hasSetInitialContent = false;
        let hasSyncedFromServer = false;
        let syncTimeoutId: NodeJS.Timeout | null = null;
        
        const handleSync = (isSynced: boolean) => {
          if (isSynced && !hasSetInitialContent) {
            if (syncTimeoutId) {
              clearTimeout(syncTimeoutId);
              syncTimeoutId = null;
            }
            
            syncTimeoutId = setTimeout(() => {
              if (hasSetInitialContent) {
                return;
              }
              
              const yjsContent = yText.toString();
              
              if (yjsContent && yjsContent.trim() !== '' && yjsContent !== '\n') {
                hasSyncedFromServer = true;
                hasSetInitialContent = true;
                return;
              }
              
              // 使用 ref 获取最新的 initialContent
              const currentInitialContent = initialContentRef.current;
              if (currentInitialContent && currentInitialContent.ops && currentInitialContent.ops.length > 0) {
                // 清空现有内容
                const yjsContentBefore = yText.toString();
                if (yjsContentBefore.length > 0) {
                  yText.delete(0, yjsContentBefore.length);
                }
                
                const quillLength = quill.getLength();
                if (quillLength > 1) {
                  quill.setContents({ ops: [{ insert: '\n' }] } as any, 'silent');
                }
                
                hasSetInitialContent = true;
                try {
                  (binding as any)._hasSetInitialContent = true;
                  quill.setContents(currentInitialContent as any, 'silent');
                } catch (e) {
                  // 忽略设置初始内容错误
                }
              } else {
                hasSetInitialContent = true;
                (binding as any)._hasSetInitialContent = true;
              }
            }, 100);
          }
        };
        
        provider.on('sync', handleSync);
        (binding as any)._handleSync = handleSync;
        (binding as any)._hasSyncedFromServer = () => hasSyncedFromServer;
        (binding as any)._syncTimeoutId = syncTimeoutId;
        
        
        // 如果 WebSocket 已经同步完成，立即检查
        if (provider.synced) {
          setTimeout(() => {
            handleSync(true);
          }, 100);
        }
        
        setQuillReady(true);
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
        // 标记为已取消
        cancelled = true;

        // 清理粘贴事件监听器
        if (quillRef.current && editorRef.current) {
          const pasteHandler = (quillRef.current as any).__chartPasteHandler;
          if (pasteHandler) {
            editorRef.current.removeEventListener('paste', pasteHandler, true);
            // 也清理 quill.root 上的监听器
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
        
        // 关键修复：不要销毁 Quill 实例，让它持久化
        // 只有在组件真正卸载时才清理（但这里我们让 Quill 持久化）
      };
    }, [yText, provider, readonly]); // 移除 initialContent 作为依赖，使用 ref 来访问最新值
    
    // 更新 initialContent ref
    useEffect(() => {
      initialContentRef.current = initialContent;
    }, [initialContent]);
    
    // 关键修复：移除 initialContent 的 useEffect
    // 初始内容的设置完全由 handleSync 回调处理，避免在 QuillBinding 创建之前设置内容
    // 这样可以确保：
    // 1. QuillBinding 创建时，Quill 和 YJS 都是空的
    // 2. 只有在 WebSocket 同步完成后，才根据服务器端是否有内容来决定是否设置 initialContent
    // 3. 避免内容重复的问题
    
    // 监听 QuillBinding 创建完成事件
    useEffect(() => {
      const handleBindingReady = () => {
        // 当 QuillBinding 创建完成时，重新触发 initialContent 的检查
        // 这确保在 QuillBinding 创建之后才设置内容
        if (quillRef.current && quillReady && bindingRef.current) {
          // 这里不直接设置内容，而是让上面的 useEffect 重新执行
          // 通过触发一个状态更新来实现
          setQuillReady((prev) => {
            // 返回相同的值，但会触发重新渲染
            return prev;
          });
        }
      };
      
      window.addEventListener('quill-binding-ready', handleBindingReady);
      return () => {
        window.removeEventListener('quill-binding-ready', handleBindingReady);
      };
    }, [quillReady]);
    
    // 当readonly状态变化时，更新Quill的只读状态
    useEffect(() => {
      if (quillRef.current && quillReady) {
        quillRef.current.enable(!readonly);
      }
    }, [readonly, quillReady]);

    // 监听自定义事件（用于工具栏按钮触发对话框）
    useEffect(() => {
      if (!quillRef.current) return;

      const handleShowChartDialog = () => setShowChartDialog(true);
      const handleShowMultiColumnDialog = () => setShowMultiColumnDialog(true);
      const handleShowFileUploadDialog = () => setShowFileUploadDialog(true);

      const editorRoot = quillRef.current.root;
      editorRoot.addEventListener('quill-show-chart-dialog', handleShowChartDialog);
      editorRoot.addEventListener('quill-show-multi-column-dialog', handleShowMultiColumnDialog);
      editorRoot.addEventListener('quill-show-file-upload-dialog', handleShowFileUploadDialog);

      return () => {
        // 清理事件监听器
        editorRoot.removeEventListener('quill-show-chart-dialog', handleShowChartDialog);
        editorRoot.removeEventListener('quill-show-multi-column-dialog', handleShowMultiColumnDialog);
        editorRoot.removeEventListener('quill-show-file-upload-dialog', handleShowFileUploadDialog);
      };
    }, [quillReady]);

    // 暴露 API
    useImperativeHandle(ref, () => ({
      getContent: (): ContentDelta => {
        const quill = quillRef.current;
        if (!quill) return { ops: [{ insert: '\n' }] };
        
        const delta = quill.getContents();
        // 确保 delta.ops 存在
        if (!delta.ops || delta.ops.length === 0) {
          return { ops: [{ insert: '\n' }] };
        }
        
        return {
          ops: delta.ops.map((op: any) => ({
            insert: typeof op.insert === 'string' ? op.insert : op.insert as any,
            attributes: op.attributes as any,
          })),
        };
      },
      setContent: (content: ContentDelta | string) => {
        const quill = quillRef.current;
        if (!quill) return;
        
        if (typeof content === 'string') {
          quill.setText(content || '', 'user');
        } else {
          quill.setContents(content as any, 'user');
        }
      },
      getHTML: () => {
        const quill = quillRef.current;
        return quill?.root.innerHTML || '';
      },
      getQuill: () => quillRef.current,
    }));

    return (
      <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'row' }}>
        {/* 编辑器主体区域 */}
        <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          {/* Quill 编辑器容器 */}
          <div ref={editorRef} style={{ height: '100%', minHeight: 0, flex: 1 }} />

        {quillReady && quillRef.current && (
          <>
            {/* 自定义工具栏 */}
            {/* <CustomToolbarContainer quillInstance={quillRef.current} /> */}

            {/* Slash 命令 Tooltip */}
            <SlashCommandTooltip
              quillInstance={quillRef.current}
              onShowChartDialog={() => setShowChartDialog(true)}
              onShowMultiColumnDialog={() => setShowMultiColumnDialog(true)}
              onShowFileUploadDialog={() => setShowFileUploadDialog(true)}
              onShowTableDialog={() => setShowTableDialog(true)}
            />

            {/* 行首 '+' 按钮 */}
            <LineStartButton
              quillInstance={quillRef.current}
              onShowChartDialog={() => setShowChartDialog(true)}
              onShowMultiColumnDialog={() => setShowMultiColumnDialog(true)}
              onShowFileUploadDialog={() => setShowFileUploadDialog(true)}
              onShowTableDialog={() => setShowTableDialog(true)}
            />

            {/* 图表配置对话框 */}
            <ChartConfigDialog
              open={showChartDialog}
              onClose={() => setShowChartDialog(false)}
              onInsert={(config) => {
                const quill = quillRef.current;
                if (!quill) return;
                
                const selection = quill.getSelection(true);
                const index = selection ? selection.index : quill.getLength();
                
                // 插入图表
                quill.insertEmbed(index, 'chart', config, 'user');
                
                // 移动光标到插入位置之后
                setTimeout(() => {
                  quill.setSelection(index + 1, 0, 'user');
                }, 0);
                
                setShowChartDialog(false);
              }}
              onInsertMultiple={(config) => {
                const quill = quillRef.current;
                if (!quill) return;
                
                const selection = quill.getSelection(true);
                const index = selection ? selection.index : quill.getLength();
                
                // 计算行数和列数（默认3列）
                const columns = config.columns || 3;
                const metricCount = config.metricIds.length;
                const rows = Math.ceil(metricCount / columns);
                
                // 创建 MultiColumnValue
                const multiColumnValue = {
                  columns,
                  rows,
                  height: '400px', // 默认高度
                  items: config.metricIds.map((metricId, idx) => {
                    const rowIndex = Math.floor(idx / columns);
                    const columnIndex = idx % columns;
                    const cellId = `${rowIndex}-${columnIndex}`;
                    
                    return {
                      columnIndex,
                      cellId,
                      type: 'chart' as const,
                      data: {
                        metricId,
                        startYear: config.startYear,
                        endYear: config.endYear,
                        yAxisMin: config.yAxisMin,
                        yAxisMax: config.yAxisMax,
                        width: '100%',
                        height: '400px',
                      },
                    };
                  }),
                };
                
                // 插入多列布局
                quill.insertEmbed(index, 'multiColumn', multiColumnValue, 'user');
                
                // 移动光标到插入位置之后
                setTimeout(() => {
                  const afterIndex = index + 1;
                  quill.insertText(afterIndex, '\n', 'user');
                  quill.setSelection(afterIndex + 1, 0, 'user');
                }, 0);
                
                setShowChartDialog(false);
              }}
              quillInstance={quillRef.current}
              centerMode={true}
            />

            {/* 多列布局配置对话框 */}
            <MultiColumnConfigDialog
              open={showMultiColumnDialog}
              onClose={() => {
                setShowMultiColumnDialog(false);
                setMultiColumnEditConfig(null);
              }}
              onInsert={(config) => {
                const quill = quillRef.current;
                if (!quill) return;
                
                if (multiColumnEditConfig && multiColumnEditConfig.blotNode) {
                  // 编辑模式：更新现有的多列布局
                  const blotNode = multiColumnEditConfig.blotNode;
                  
                  // 获取当前的 items
                  const itemsData = blotNode.getAttribute('data-items');
                  let items: Array<{ columnIndex: number; cellId?: string; type: 'image' | 'chart' | null; data: any }> = [];
                  if (itemsData) {
                    try {
                      const parsed = JSON.parse(itemsData);
                      if (Array.isArray(parsed)) {
                        items = parsed;
                      }
                    } catch (e) {
                      console.warn('Failed to parse items data', e);
                    }
                  }
                  
                  // 获取旧的列数
                  const oldColumns = parseInt(blotNode.getAttribute('data-columns') || '2', 10);
                  
                  // 收集所有有效的 items（有内容的）
                  const validItems = items.filter(item => item.type && item.data);
                  
                  // 按照旧的布局顺序排序 items
                  const sortedItems = validItems.sort((a, b) => {
                    let aRow = 0, aCol = 0, bRow = 0, bCol = 0;
                    
                    if ((a as any).cellId) {
                      const [rowStr, colStr] = (a as any).cellId.split('-');
                      aRow = parseInt(rowStr, 10);
                      aCol = parseInt(colStr, 10);
                    } else {
                      const oldIndex = a.columnIndex;
                      aRow = Math.floor(oldIndex / oldColumns);
                      aCol = oldIndex % oldColumns;
                    }
                    
                    if ((b as any).cellId) {
                      const [rowStr, colStr] = (b as any).cellId.split('-');
                      bRow = parseInt(rowStr, 10);
                      bCol = parseInt(colStr, 10);
                    } else {
                      const oldIndex = b.columnIndex;
                      bRow = Math.floor(oldIndex / oldColumns);
                      bCol = oldIndex % oldColumns;
                    }
                    
                    if (aRow !== bRow) {
                      return aRow - bRow;
                    }
                    return aCol - bCol;
                  });
                  
                  // 根据新的列数重新分配 cellId
                  const newItems = sortedItems.map((item, index) => {
                    const newRowIndex = Math.floor(index / config.columns);
                    const newColumnIndex = index % config.columns;
                    const newCellId = `${newRowIndex}-${newColumnIndex}`;
                    
                    return {
                      ...item,
                      columnIndex: newColumnIndex,
                      cellId: newCellId,
                    };
                  });
                  
                  // 更新 DOM 属性
                  blotNode.setAttribute('data-columns', config.columns.toString());
                  blotNode.setAttribute('data-rows', config.rows.toString());
                  blotNode.setAttribute('data-height', config.height);
                  blotNode.setAttribute('data-items', JSON.stringify(newItems));
                  
                  // 重新计算总高度
                  const cellHeight = config.height || '500px';
                  const cellHeightNum = parseInt(cellHeight.replace('px', '')) || 500;
                  const gap = 8;
                  const padding = 16;
                  const rowsCount = config.rows || 1;
                  const totalHeight = rowsCount * cellHeightNum + (rowsCount - 1) * gap + padding;
                  
                  blotNode.style.height = `${totalHeight}px`;
                  blotNode.style.minHeight = `${totalHeight}px`;
                  
                  // 查找对应的 Blot 实例并重新渲染
                  try {
                    // 使用 Quill 的 scroll.find() 查找 Blot 实例
                    const blot = (quill as any).scroll.find(blotNode, true);
                    if (blot && typeof blot.renderLayout === 'function') {
                      // 延迟渲染，确保 DOM 更新完成
                      setTimeout(() => {
                        blot.renderLayout();
                      }, 0);
                    }
                  } catch (e) {
                    // 如果找不到 Blot，至少触发 Quill 更新
                    if (typeof (quill as any).update === 'function') {
                      (quill as any).update('user');
                    }
                  }
                } else {
                  // 插入模式：插入新的多列布局
                  const selection = quill.getSelection(true);
                  const index = selection ? selection.index : quill.getLength();
                  
                  // 插入多列布局
                  quill.insertEmbed(index, 'multiColumn', config, 'user');
                  
                  // 移动光标到插入位置之后第一行（避免被 border 和 shadow 遮挡）
                 
                  setTimeout(() => {
                    const afterIndex = index + 1;
                    // 插入两个换行符
                    quill.insertText(afterIndex, '\n', 'user');
                    // 将光标移动到第二个换行符之后
                    quill.setSelection(afterIndex + 1, 0, 'user');
                  }, 0);
                }
                
                setShowMultiColumnDialog(false);
                setMultiColumnEditConfig(null);
              }}
              quillInstance={quillRef.current}
              initialConfig={multiColumnEditConfig ? {
                columns: multiColumnEditConfig.columns,
                rows: multiColumnEditConfig.rows,
                height: multiColumnEditConfig.height,
              } : undefined}
              isEditMode={!!multiColumnEditConfig}
              centerMode={true}
            />

            {/* 文件上传对话框 */}
            <FileUploadDialog
              open={showFileUploadDialog}
              onClose={() => setShowFileUploadDialog(false)}
              onUploadSuccess={(fileData) => {
                const quill = quillRef.current;
                if (!quill) return;
                
                const selection = quill.getSelection(true);
                const index = selection ? selection.index : quill.getLength();
                
                // 插入文件
                quill.insertEmbed(index, 'file', {
                  id: fileData.id,
                  url: fileData.url,
                  fileName: fileData.fileName,
                  fileSize: fileData.fileSize,
                  fileType: fileData.fileType,
                }, 'user');
                
                // 移动光标到插入位置之后
                setTimeout(() => {
                  quill.setSelection(index + 1, 0, 'user');
                }, 0);
                
                setShowFileUploadDialog(false);
              }}
              centerMode={true}
            />

            {/* 表格配置对话框 */}
            <TableConfigDialog
              open={showTableDialog}
              onClose={() => setShowTableDialog(false)}
              onInsert={(config) => {
                const quill = quillRef.current;
                if (!quill) return;
                
                const selection = quill.getSelection(true);
                const index = selection ? selection.index : quill.getLength();
                
                // 插入表格（不包含 formulaColumns，将在表格渲染后配置）
                quill.insertEmbed(index, 'table', {
                  ...config,
                  formulaColumns: undefined,
                }, 'user');
                
                // 移动光标到插入位置之后
                setTimeout(() => {
                  quill.setSelection(index + 1, 0, 'user');
                }, 0);
                
                setShowTableDialog(false);
              }}
              quillInstance={quillRef.current}
              centerMode={true}
            />
          </>
        )}
        </div>

        {/* 标题目录 */}
        {quillReady && quillRef.current && (
          <Catalog 
            quillInstance={quillRef.current} 
            isExpanded={isTocExpanded}
            onToggleExpand={() => setIsTocExpanded(!isTocExpanded)}
          />
        )}

        {/* 收起状态：浮动展开按钮 */}
        {quillReady && quillRef.current && !isTocExpanded && (
          <button
            onClick={() => setIsTocExpanded(true)}
            className="absolute right-1 top-1 z-50 p-1.5 bg-white border border-gray-300 rounded-lg shadow-lg hover:bg-gray-50 hover:shadow-xl transition-all flex items-center justify-center text-gray-600 hover:text-gray-900"
            title="展开目录"
            aria-label="展开目录"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        )}
      </div>
    );
  }
);

QuillEditor.displayName = 'QuillEditor';
export default QuillEditor;

