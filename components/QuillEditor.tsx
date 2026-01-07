"use client";

/**
 * QuillEditor 组件
 * 负责 Quill 编辑器的创建和 QuillBinding 绑定
 * 
 * 职责分离设计：
 * - 这个组件只负责 Quill 和 YJS 的绑定
 * - UI 组件（Toolbar、SlashCommand）通过 props 传入
 */

import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import { useSession } from 'next-auth/react';
import type { ContentDelta } from '@/types/content';
import { useQuillInit } from '@/hooks/useQuillInit';
import { useQuillScrollPosition } from '@/hooks/useQuillScrollPosition';
import SlashCommandTooltip from '@/components/SlashCommandTooltip';
import LineStartButton from '@/components/LineStartButton';
import ChartConfigDialog from '@/components/ChartConfigDialog';
import MultiColumnConfigDialog from '@/components/MultiColumnConfigDialog';
import FileUploadDialog from '@/components/FileUploadDialog';
import TableConfigDialog from '@/components/TableConfigDialog';
import Catalog from '@/components/Catalog';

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
  /** 文档ID，用于保存和恢复滚动位置 */
  documentId?: number;
  /** 文本变化回调，用于触发防抖保存 */
  onTextChange?: () => void;
}

export type QuillEditorHandle = {
  getContent: () => ContentDelta;
  setContent: (content: ContentDelta | string) => void;
  getHTML: () => string;
  getQuill: () => QuillEditorType | null;
};

const QuillEditor = forwardRef<QuillEditorHandle, QuillEditorProps>(
  ({ yText, provider, initialContent, readonly = false, documentId, onTextChange }, ref) => {
    const { data: session } = useSession();
    const editorRef = useRef<HTMLDivElement>(null);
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
      blotNode?: HTMLElement;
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

    // 使用 Quill 初始化 Hook
    const { quillRef, quillReady, isSyncing } = useQuillInit({
      editorRef,
      yText,
      provider,
      readonly,
      documentId,
      initialContent,
      onTextChange,
      onMultiColumnEdit: (config, domNode) => {
        setMultiColumnEditConfig({
          columns: config.columns,
          rows: config.rows,
          height: config.height,
          blotNode: domNode,
        });
        setShowMultiColumnDialog(true);
      },
    });
    
    // 延迟显示加载状态，避免短暂闪烁（如果同步在 300ms 内完成，不显示加载状态）
    const [showSyncingOverlay, setShowSyncingOverlay] = useState(false);
    useEffect(() => {
      let timeoutId: NodeJS.Timeout | null = null;
      
      if (isSyncing) {
        // 延迟 300ms 后再显示加载状态
        timeoutId = setTimeout(() => {
          setShowSyncingOverlay(true);
        }, 300);
      } else {
        // 同步完成，立即隐藏
        setShowSyncingOverlay(false);
      }
      
      return () => {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      };
    }, [isSyncing]);

    // 使用滚动位置管理 Hook
    useQuillScrollPosition({
      quillInstance: quillRef.current,
      editorRef,
      documentId,
      quillReady,
    });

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
          {/* 同步加载遮罩 - 只有在同步时间超过 300ms 时才显示 */}
          {showSyncingOverlay && (
            <div style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(255, 255, 255, 0.9)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              gap: '12px',
            }}>
              <div style={{
                width: '32px',
                height: '32px',
                border: '3px solid #e5e7eb',
                borderTopColor: '#3b82f6',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite',
              }} />
              <div style={{ color: '#6b7280', fontSize: '14px' }}>
                正在同步文档内容...
              </div>
              <style>{`
                @keyframes spin {
                  to { transform: rotate(360deg); }
                }
              `}</style>
            </div>
          )}
          
          {/* Quill 编辑器容器 */}
          <div ref={editorRef} style={{ height: '100%', minHeight: 0, flex: 1, pointerEvents: isSyncing ? 'none' : 'auto' }} />

          {quillReady && quillRef.current && !isSyncing && (
            <>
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
                onInsertMultiple={(config) => {
                  const quill = quillRef.current;
                  if (!quill) return;
                  
                  const selection = quill.getSelection(true);
                  const index = selection ? selection.index : quill.getLength();
                  
                  // 如果只选择了一个指标，插入单个图表
                  if (config.metricIds.length === 1) {
                    quill.insertEmbed(index, 'chart', {
                      metricId: config.metricIds[0],
                      startYear: config.startYear,
                      endYear: config.endYear,
                      yAxisMin: config.yAxisMin,
                      yAxisMax: config.yAxisMax,
                    }, 'user');
                    
                    // 移动光标到插入位置之后
                    setTimeout(() => {
                      quill.setSelection(index + 1, 0, 'user');
                    }, 0);
                  } else {
                    // 多个指标，插入多列布局
                    const columns = config.columns || 3;
                    const metricCount = config.metricIds.length;
                    const rows = Math.ceil(metricCount / columns);
                    
                    // 创建 MultiColumnValue
                    const multiColumnValue = {
                      columns,
                      rows,
                      height: '400px',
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
                  }
                  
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
                      const blot = (quill as any).scroll.find(blotNode, true);
                      if (blot && typeof blot.renderLayout === 'function') {
                        setTimeout(() => {
                          blot.renderLayout();
                        }, 0);
                      }
                    } catch (e) {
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
                    
                    // 移动光标到插入位置之后第一行
                    setTimeout(() => {
                      const afterIndex = index + 1;
                      quill.insertText(afterIndex, '\n', 'user');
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
