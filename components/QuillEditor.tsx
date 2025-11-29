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
import { ChartBlot } from '@/lib/quill/formats/chart';
import { MultiColumnBlot } from '@/lib/quill/formats/multi-column';
import { FileBlot } from '@/lib/quill/formats/file';
import { ImageBlot } from '@/lib/quill/formats/image';
import { registerQuillInstance, clearGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';
import CustomToolbarContainer from '@/components/CustomToolbarContainer';
import SlashCommandTooltip from '@/components/SlashCommandTooltip';
import LineStartButton from '@/components/LineStartButton';
import ChartConfigDialog from '@/components/ChartConfigDialog';
import MultiColumnConfigDialog from '@/components/MultiColumnConfigDialog';
import FileUploadDialog from '@/components/FileUploadDialog';
import TableOfContents from '@/components/TableOfContents';

// 条件导入：只在客户端导入 Quill 相关模块
let Quill: any = null;
let QuillCursors: any = null;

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
    const [quillReady, setQuillReady] = useState(false);
    const [showChartDialog, setShowChartDialog] = useState(false);
    const [showMultiColumnDialog, setShowMultiColumnDialog] = useState(false);
    const [showFileUploadDialog, setShowFileUploadDialog] = useState(false);
    const [isTocExpanded, setIsTocExpanded] = useState(true);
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
          
          // 注册 quill-cursors（如果还没注册）
          if (Quill && QuillCursors && !Quill.imports['modules/cursors']) {
            Quill.register('modules/cursors', QuillCursors);
          }

          // 注册自定义 Blot（只需要注册一次）
          if (!blotsRegistered) {
            ChartBlot.register();
            MultiColumnBlot.register();
            FileBlot.register();
            ImageBlot.register(); // 注册自定义 ImageBlot（覆盖默认的 image Blot）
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

          // 设置初始内容（如果提供）
          if (initialContent && initialContent.ops && initialContent.ops.length > 0) {
            try {
              quill.setContents(initialContent as any, 'silent');
            } catch (e) {
              console.warn('Failed to set initial content:', e);
              // 如果设置失败，至少设置一个空内容
              quill.setContents({ ops: [{ insert: '\n' }] } as any, 'silent');
            }
          } else {
            // 如果没有初始内容，设置一个空内容（至少一个换行符）
            quill.setContents({ ops: [{ insert: '\n' }] } as any, 'silent');
          }

          // 创建 QuillBinding
          const binding = new QuillBinding(yText, quill, provider.awareness);
          bindingRef.current = binding;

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
          console.error('Error initializing Quill:', error);
        }
      };

    // 创建 Quill 实例和 QuillBinding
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

      // 调用异步初始化函数
      initQuill().then(() => {
        // 如果组件已经卸载或依赖项已变化，不执行后续操作
        if (cancelled) {
          return;
        }
      }).catch((error) => {
        if (!cancelled) {
          console.error('Error initializing Quill:', error);
        }
      });

      return () => {
        // 标记为已取消
        cancelled = true;

        // 清理 QuillBinding
        if (bindingRef.current) {
          try {
            bindingRef.current.destroy?.();
          } catch (e) {
            console.warn('Cleanup: Error destroying QuillBinding:', e);
          }
          bindingRef.current = null;
        }
        
        // 清理 Quill 实例和 DOM
        // 清理整个 parentNode 的内容（包括所有 toolbar）
        if (editorRef.current && editorRef.current.parentNode) {
          try {
            const parentNode = editorRef.current.parentNode;
            
            // 移除所有 toolbar（可能有多个）
            // Quill 会将 toolbar 插入到 parentNode 的第一个位置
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
            
            // 清空 container（editorRef.current）的内容，但保留节点本身
            if (editorRef.current) {
              editorRef.current.innerHTML = '';
            }
            
            // 重置 toolbarRef
            toolbarRef.current = null;
          } catch (e) {
            console.warn('Cleanup: Error removing toolbar/container:', e);
          }
        }
        
        quillRef.current = null;
        clearGlobalQuillInstance(); // 清除全局 Quill 实例
        setQuillReady(false);
      };
    }, [yText, provider, readonly]);
    
    // 当 initialContent 变化时，更新 Quill 内容（不重新初始化编辑器）
    useEffect(() => {
      if (quillRef.current && quillReady) {
        try {
          // 如果 initialContent 存在，更新内容
          if (initialContent && initialContent.ops) {
            // 获取当前内容
            const currentContent = quillRef.current.getContents();
            const currentOps = currentContent.ops || [];
            const newOps = initialContent.ops || [];
            
            // 比较内容，如果不同才更新
            const currentOpsStr = JSON.stringify(currentOps);
            const newOpsStr = JSON.stringify(newOps);
            
            if (currentOpsStr !== newOpsStr) {
              // 使用 'silent' 模式避免触发 change 事件
              quillRef.current.setContents(initialContent as any, 'silent');
            }
          } else if (initialContent === null || initialContent === undefined) {
            // 如果内容为 null 或 undefined，清空编辑器（但保留一个换行符）
            const currentLength = quillRef.current.getLength();
            if (currentLength > 1) {
              quillRef.current.setContents({ ops: [{ insert: '\n' }] } as any, 'silent');
            }
          }
        } catch (e) {
          console.warn('Failed to update Quill content:', e);
        }
      }
    }, [initialContent, quillReady]);
    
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
            {/* {console.log('quillRef.current', quillRef.current)} */}
            {/* <CustomToolbarContainer quillInstance={quillRef.current} /> */}

            {/* Slash 命令 Tooltip */}
            <SlashCommandTooltip
              quillInstance={quillRef.current}
              onShowChartDialog={() => setShowChartDialog(true)}
              onShowMultiColumnDialog={() => setShowMultiColumnDialog(true)}
              onShowFileUploadDialog={() => setShowFileUploadDialog(true)}
            />

            {/* 行首 '+' 按钮 */}
            <LineStartButton
              quillInstance={quillRef.current}
              onShowChartDialog={() => setShowChartDialog(true)}
              onShowMultiColumnDialog={() => setShowMultiColumnDialog(true)}
              onShowFileUploadDialog={() => setShowFileUploadDialog(true)}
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
                  
                  // 更新 DOM 属性
                  blotNode.setAttribute('data-columns', config.columns.toString());
                  blotNode.setAttribute('data-rows', config.rows.toString());
                  blotNode.setAttribute('data-height', config.height);
                  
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
                    console.warn('Failed to find Blot instance for re-render:', e);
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
                  
                  // 移动光标到插入位置之后
                  setTimeout(() => {
                    quill.setSelection(index + 1, 0, 'user');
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
          </>
        )}
        </div>

        {/* 标题目录 */}
        {quillReady && quillRef.current && (
          <TableOfContents 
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

