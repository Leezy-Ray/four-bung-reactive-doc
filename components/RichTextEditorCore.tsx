'use client';

import { useEffect, useRef, forwardRef, useImperativeHandle, useState, useCallback, useMemo } from 'react';
import Quill from 'quill';
import 'quill/dist/quill.snow.css';
import type { ContentDelta } from '@/types/content';
import { ChartBlot } from '@/lib/quill/formats/chart';
import { MultiColumnBlot } from '@/lib/quill/formats/multi-column';
import { FileBlot } from '@/lib/quill/formats/file';
import { registerQuillInstance } from '@/lib/quill/utils/quill-instance';
import CustomToolbarContainer from '@/components/CustomToolbarContainer';
import SlashCommandTooltip from '@/components/SlashCommandTooltip';
import ChartConfigDialog from '@/components/ChartConfigDialog';
import MultiColumnConfigDialog from '@/components/MultiColumnConfigDialog';
import FileUploadDialog from '@/components/FileUploadDialog';

// Define the ref type for the RichTextEditor component
export type RichTextEditorHandle = {
  getContent: () => ContentDelta;
  setContent: (content: ContentDelta | string) => void;
  getHTML: () => string;
  getQuill: () => Quill | null;
};

// 工具栏配置 - 提取到组件外部，避免每次渲染都创建
const TOOLBAR_OPTIONS = [
  ['bold', 'italic', 'underline', 'strike'],
  ['image'],
  [{ 'list': 'ordered'}, { 'list': 'bullet' }, { 'list': 'check' }],
  [{ 'header': [1, 2, 3, 4, 5, 6, false] }],
  [{ 'color': [] }, { 'background': [] }],
];

// Quill 配置
const QUILL_CONFIG = {
  theme: 'snow' as const,
  modules: {
    toolbar: TOOLBAR_OPTIONS,
  },
  placeholder: 'Write something...',
  readOnly: false,
};

const RichTextEditorCore = forwardRef<RichTextEditorHandle>((_, ref) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const quillRef = useRef<Quill | null>(null);
  const isInitializedRef = useRef(false);
  const [quillReady, setQuillReady] = useState(false);
  const [showChartDialog, setShowChartDialog] = useState(false);
  const [showMultiColumnDialog, setShowMultiColumnDialog] = useState(false);
  const [showFileUploadDialog, setShowFileUploadDialog] = useState(false);
  const [multiColumnEditConfig, setMultiColumnEditConfig] = useState<{
    columns: number;
    rows: number;
    height: string;
    nodeIndex?: number;
  } | null>(null);

  // 设置 Enter 键处理：清除标题格式继承
  const setupEnterKeyHandler = (quillInstance: Quill) => {
    let beforeEnterFormat: any = null;
    let beforeEnterIndex = -1;
    
    // 拦截 Enter 键，记录按 Enter 前的格式状态
    quillInstance.keyboard.addBinding(
      { key: 'Enter' },
      (range: any) => {
        if (!quillRef.current) return true;
        beforeEnterFormat = quillRef.current.getFormat(range.index);
        beforeEnterIndex = range.index;
        return true;
      }
    );

    // 监听 text-change 事件，在换行后清除新行的块级格式
    const textChangeHandler = (delta: any, oldDelta: any, source: string) => {
      if (source !== 'user' || !beforeEnterFormat || beforeEnterIndex < 0 || !quillRef.current) {
        return;
      }
      
      // 检查是否有换行符插入
      const hasNewline = delta.ops?.some((op: any) => 
        typeof op.insert === 'string' && op.insert.includes('\n')
      );
      
      if (!hasNewline) {
        beforeEnterFormat = null;
        beforeEnterIndex = -1;
        return;
      }
      
      // 如果前行有标题格式，清除新行的格式
      if (beforeEnterFormat.header) {
        requestAnimationFrame(() => {
          if (!quillRef.current) {
            beforeEnterFormat = null;
            beforeEnterIndex = -1;
            return;
          }
          
          const selection = quillRef.current.getSelection(true);
          if (!selection || selection.index <= beforeEnterIndex) {
            beforeEnterFormat = null;
            beforeEnterIndex = -1;
            return;
          }
          
          const currentFormats = quillRef.current.getFormat(selection.index);
          if (currentFormats.header) {
            quillRef.current.format('header', false, 'silent');
            quillRef.current.setSelection(selection.index, 0, 'silent');
          }
          
          beforeEnterFormat = null;
          beforeEnterIndex = -1;
        });
      } else {
        beforeEnterFormat = null;
        beforeEnterIndex = -1;
      }
    };
    
    quillInstance.on('text-change', textChangeHandler);
    
    // 返回清理函数
    return () => {
      quillInstance.off('text-change', textChangeHandler);
    };
  };

  // 初始化 Quill 编辑器
  const initializeQuill = () => {
    const container = editorRef.current;
    if (!container || isInitializedRef.current || quillRef.current) {
      return null;
    }

    // 注册自定义 Blot
    ChartBlot.register();
    MultiColumnBlot.register();
    FileBlot.register();

    // 再次检查容器
    if (!editorRef.current) {
      return null;
    }

    // 创建 Quill 实例
    const quillInstance = new Quill(editorRef.current, QUILL_CONFIG);
    
    // 注册 Quill 实例到全局 WeakMap
    const editorContainer = quillInstance.container as HTMLElement;
    if (editorContainer) {
      registerQuillInstance(editorContainer, quillInstance);
    }

    // 设置 Enter 键处理
    const cleanupEnterHandler = setupEnterKeyHandler(quillInstance);

    // 保存引用和状态
    quillRef.current = quillInstance;
    isInitializedRef.current = true;
    setQuillReady(true);

    // 返回清理函数
    return () => {
      cleanupEnterHandler();
    };
  };

  // 初始化 Quill（必须在 DOM 准备好之后）
  useEffect(() => {
    const cleanup = initializeQuill();
    return cleanup || undefined;
  }, []);

  // 监听自定义事件，打开对话框
  useEffect(() => {
    if (!quillRef.current) return;

    const editorElement = quillRef.current.root as HTMLElement;
    if (!editorElement) return;

    const handleShowChartDialog = () => {
      setShowChartDialog(true);
    };

    const handleShowMultiColumnDialog = () => {
      setShowMultiColumnDialog(true);
    };

    const handleShowFileUploadDialog = () => {
      setShowFileUploadDialog(true);
    };

    editorElement.addEventListener('quill-show-chart-dialog', handleShowChartDialog);
    editorElement.addEventListener('quill-show-multi-column-dialog', handleShowMultiColumnDialog);
    editorElement.addEventListener('quill-show-file-upload-dialog', handleShowFileUploadDialog);
    
    // 处理编辑多列布局配置的回调函数
    const handleEditMultiColumnConfig = (config: { columns: number; rows: number; height: string }) => {
      const { columns, rows, height } = config;
      if (!columns || !rows || !height) return;
      
      // 找到当前选中的多列布局节点
      if (quillRef.current) {
        const range = quillRef.current.getSelection(true);
        if (range) {
          const [blot, offset] = quillRef.current.getLeaf(range.index);
          if (blot && blot.statics.blotName === 'multiColumn') {
            setMultiColumnEditConfig({ columns, rows, height, nodeIndex: range.index });
            setShowMultiColumnDialog(true);
          } else {
            // 如果当前光标不在多列布局内，尝试查找最近的多列布局
            const contents = quillRef.current.getContents();
            let foundIndex = -1;
            for (let i = range.index; i >= 0; i--) {
              const [b, o] = quillRef.current.getLeaf(i);
              if (b && b.statics.blotName === 'multiColumn') {
                foundIndex = i;
                break;
              }
            }
            if (foundIndex >= 0) {
              const [blot, offset] = quillRef.current.getLeaf(foundIndex);
              const value = (blot as any).value();
              if (value) {
                setMultiColumnEditConfig({ 
                  columns: value.columns || columns, 
                  rows: value.rows || rows, 
                  height: value.height || height, 
                  nodeIndex: foundIndex 
                });
                setShowMultiColumnDialog(true);
              }
            }
          }
        }
      }
    };
    
    // 将回调函数存储到 Quill 实例上，供 MultiColumnBlot 使用
    if (quillRef.current) {
      (quillRef.current as any).__multiColumnEditConfigCallback = handleEditMultiColumnConfig;
    }

    return () => {
      editorElement.removeEventListener('quill-show-chart-dialog', handleShowChartDialog);
      editorElement.removeEventListener('quill-show-multi-column-dialog', handleShowMultiColumnDialog);
      editorElement.removeEventListener('quill-show-file-upload-dialog', handleShowFileUploadDialog);
      // 清理回调函数
      if (quillRef.current) {
        delete (quillRef.current as any).__multiColumnEditConfigCallback;
      }
    };
  }, [quillReady]);


  // 处理 tooltip 选项点击
  const handleTooltipOptionClick = (option: any, newIndex: number) => {
    if (!quillRef.current) return;

    if (option.format === 'image') {
      // 对于图片，使用 Quill 官方的 image 格式
      // 创建一个临时的文件输入框让用户选择图片
      const input = document.createElement('input');
      input.setAttribute('type', 'file');
      input.setAttribute('accept', 'image/*');
      input.style.display = 'none';
      input.onchange = (e: any) => {
        const file = e.target.files?.[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (event: any) => {
            const imageUrl = event.target.result;
            // 使用 Quill 官方的 image 插入方式
            quillRef.current?.insertEmbed(newIndex, 'image', imageUrl, 'user');
            quillRef.current?.setSelection(newIndex + 1, 0);
          };
          reader.readAsDataURL(file);
        }
        document.body.removeChild(input);
      };
      document.body.appendChild(input);
      input.click();
    } else if (option.format === 'chart') {
      // 对于图表，打开配置对话框
      setShowChartDialog(true);
    } else if (option.format === 'multi-column') {
      // 对于多列布局，打开配置对话框
      setShowMultiColumnDialog(true);
    } else if (option.format === 'file') {
      // 对于文件，打开上传对话框
      setShowFileUploadDialog(true);
    } else if (option.format === 'header') {
      // 对于标题格式，需要应用到当前行/块
      quillRef.current.format('header', option.value, 'user');
      quillRef.current.setSelection(newIndex, 0);
    } else if (option.format === 'list') {
      // 对于列表格式，应用到当前块
      quillRef.current.format('list', option.value, 'user');
      quillRef.current.setSelection(newIndex, 0);
    } else {
      // 其他格式（如粗体、斜体等行内格式）
      quillRef.current.format(option.format, option.value, 'user');
      quillRef.current.setSelection(newIndex, 0);
    }
  };

  // 插入图表
  const handleInsertChart = (chartConfig: {
    metricId: number;
    startYear: string;
    endYear: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => {
    if (quillRef.current) {
      const range = quillRef.current.getSelection(true);
      if (range) {
        const chartValue = {
          type: 'chart-data' as const,
          metricId: chartConfig.metricId,
          startYear: chartConfig.startYear || '2021',
          endYear: chartConfig.endYear || '2025',
          yAxisMin: chartConfig.yAxisMin,
          yAxisMax: chartConfig.yAxisMax,
        };

        try {
          // 插入图表（作为块级元素）
          quillRef.current.insertEmbed(range.index, 'chart', chartValue, 'user');

          // 等待 DOM 更新后插入换行符并移动光标
          setTimeout(() => {
            if (quillRef.current) {
              const newRange = quillRef.current.getSelection(true);
              if (newRange) {
                // 在图表后插入换行符
                quillRef.current.insertText(newRange.index + 1, '\n', 'user');
                // 移动光标到换行符后
                quillRef.current.setSelection(newRange.index + 2, 0);
              }
            }
          }, 0);
        } catch (error) {
          console.error('Failed to insert chart:', error);
          alert('插入图表失败，请重试');
        }
      }
    }
  };

  // 插入文件
  const handleFileUploadSuccess = (fileData: {
    id?: number;
    url: string;
    fileName: string;
    fileSize: number;
    fileType: string;
  }) => {
    if (quillRef.current) {
      const range = quillRef.current.getSelection(true);
      if (range) {
        const fileValue = {
          id: fileData.id,
          url: fileData.url,
          fileName: fileData.fileName,
          fileSize: fileData.fileSize,
          fileType: fileData.fileType,
        };

        try {
          quillRef.current.insertEmbed(range.index, 'file', fileValue, 'user');
          
          setTimeout(() => {
            if (quillRef.current) {
              const newRange = quillRef.current.getSelection(true);
              if (newRange) {
                // 在文件后插入换行符
                quillRef.current.insertText(newRange.index + 1, '\n', 'user');
                // 移动光标到换行符后
                quillRef.current.setSelection(newRange.index + 2, 0);
              }
            }
          }, 0);
        } catch (error) {
          console.error('Failed to insert file:', error);
          alert('插入文件失败，请重试');
        }
      }
    }
  };

  // 插入/更新多列布局
  const handleInsertMultiColumn = (config: {
    columns: number;
    rows: number;
    height: string;
  }) => {
    if (quillRef.current) {
      // 如果是编辑模式
      if (multiColumnEditConfig && multiColumnEditConfig.nodeIndex !== undefined) {
        const nodeIndex = multiColumnEditConfig.nodeIndex;
        const [blot, offset] = quillRef.current.getLeaf(nodeIndex);
        if (blot && blot.statics.blotName === 'multiColumn') {
          // 更新现有多列布局的配置
          const updatedValue = {
            columns: config.columns,
            rows: config.rows || 1,
            height: config.height,
            items: (blot as any).value()?.items || [],
          };
          
          // 更新 DOM 属性
          const domNode = (blot as any).domNode;
          if (domNode) {
            domNode.setAttribute('data-columns', updatedValue.columns.toString());
            domNode.setAttribute('data-rows', updatedValue.rows.toString());
            domNode.setAttribute('data-height', updatedValue.height);
            domNode.style.height = updatedValue.height;
            domNode.style.minHeight = updatedValue.height;
            
            // 触发重新渲染
            if ((blot as any).renderLayout) {
              (blot as any).renderLayout();
            }
          }
          
          setMultiColumnEditConfig(null);
          return;
        }
      }
      
      // 插入新多列布局
      const range = quillRef.current.getSelection(true);
      if (range) {
        const multiColumnValue = {
          columns: config.columns,
          rows: config.rows || 1,
          height: config.height,
          items: [],
        };

        try {
          quillRef.current.insertEmbed(range.index, 'multiColumn', multiColumnValue, 'user');
          
          setTimeout(() => {
            if (quillRef.current) {
              const newRange = quillRef.current.getSelection(true);
              if (newRange) {
                // 在多列布局后插入换行符
                quillRef.current.insertText(newRange.index + 1, '\n', 'user');
                // 移动光标到换行符后
                quillRef.current.setSelection(newRange.index + 2, 0);
              }
            }
          }, 0);
        } catch (error) {
          console.error('Failed to insert multi-column layout:', error);
          alert('插入多列布局失败，请重试');
        }
      }
    }
  };





  // 暴露getContent和setContent函数给父组件
  useImperativeHandle(ref, () => ({
    getContent: (): ContentDelta => {
      if (quillRef.current) {
        // 返回 Delta JSON 格式
        const delta = quillRef.current.getContents();
        
        // 转换为我们的 ContentDelta 类型
        return {
          ops: delta.ops.map(op => {
            // 处理 Quill 的 Op 类型转换为我们的 DeltaOperation
            if (typeof op.insert === 'string') {
              return {
                insert: op.insert,
                attributes: op.attributes as any,
              };
            } else if (op.insert && typeof op.insert === 'object') {
              // 处理嵌入对象（如图表、文件等）
              return {
                insert: op.insert as any,
              };
            }
            // 默认返回字符串插入
            return {
              insert: typeof op.insert === 'string' ? op.insert : '\n',
              attributes: op.attributes as any,
            };
          }),
        };
      }
      return { ops: [{ insert: '\n' }] };
    },
    setContent: (content: ContentDelta | string) => {
      if (quillRef.current) {
        if (typeof content === 'string') {
          // 兼容 HTML 字符串格式（向后兼容）
          if (content && (content.includes('<') || content.includes('>'))) {
            // 创建一个临时的div来解析HTML
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = content;

            // 将HTML转换为Quill的Delta格式
            const delta = quillRef.current.clipboard.convert({ html: tempDiv.innerHTML });
            quillRef.current.setContents(delta, 'user');
          } else {
            // 如果是纯文本，使用setText方法
            quillRef.current.setText(content || '', 'user');
          }
        } else {
          // Delta JSON 格式直接设置
          if (content && content.ops && content.ops.length > 0) {
            // 处理 Delta 中的图表和图片嵌入
            // Quill 的 embed 格式应该是 { insert: { [blotName]: value } }
            // 我们的格式是 { insert: { chart: { type: 'chart-data', ... } } } 或 { insert: { image: { type: 'image-data', ... } } }
            const processedOps = content.ops.map(op => {
              // 检查是否是嵌入对象
              if (typeof op.insert === 'object' && op.insert !== null && !Array.isArray(op.insert)) {
                // 检查是否有 chart 字段（我们的 ChartEmbed 格式）
                if ('chart' in op.insert) {
                  const chartEmbed = op.insert as any;
                  const chartData = chartEmbed.chart;
                  if (chartData && chartData.type === 'chart-data') {
                    // Quill 需要 { insert: { chart: chartData } } 格式
                    return {
                      insert: { chart: chartData },
                      attributes: (op as any).attributes,
                    } as any;
                  }
                }
                // 检查是否有 image 字段（我们的 ImageEmbed 格式）
                if ('image' in op.insert) {
                  const imageEmbed = op.insert as any;
                  const imageData = imageEmbed.image;
                  if (imageData && imageData.type === 'image-data') {
                    // Quill 需要 { insert: { image: imageData } } 格式
                    return {
                      insert: { image: imageData },
                      attributes: (op as any).attributes,
                    } as any;
                  }
                }
                // 检查是否有 file 字段（我们的 FileEmbed 格式）
                if ('file' in op.insert) {
                  const fileEmbed = op.insert as any;
                  const fileData = fileEmbed.file;
                  if (fileData && fileData.url) {
                    // Quill 需要 { insert: { file: fileData } } 格式
                    return {
                      insert: { file: fileData },
                      attributes: (op as any).attributes,
                    } as any;
                  }
                }
                // 如果已经是 Quill 格式 { insert: { chart: {...} } } 或 { insert: { image: {...} } } 或 { insert: { file: {...} } }，直接返回
                if (('chart' in op.insert && typeof (op.insert as any).chart === 'object') ||
                    ('image' in op.insert && typeof (op.insert as any).image === 'object') ||
                    ('file' in op.insert && typeof (op.insert as any).file === 'object')) {
                  return op as any;
                }
              }
              return op as any;
            });

            quillRef.current.setContents({ ops: processedOps } as any, 'user');
          } else {
            // 空内容
            quillRef.current.setContents({ ops: [{ insert: '\n' }] } as any, 'user');
          }
        }
      }
    },
    getHTML: () => {
      if (quillRef.current) {
        return quillRef.current.root.innerHTML;
      }
      return '';
    },
    getQuill: () => {
      return quillRef.current;
    },
  }));

  return (
    <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div ref={editorRef} style={{ height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column' }} />
     
      {/* 自定义工具栏容器 - 统一管理所有自定义工具栏按钮 */}
      {quillRef.current && quillReady && (
          <CustomToolbarContainer
            quillInstance={quillRef.current}
          />
      )}

      {/* Slash 命令 Tooltip 组件 */}
      {quillRef.current && quillReady && (
        <SlashCommandTooltip
          quillInstance={quillRef.current}
          onOptionClick={handleTooltipOptionClick}
          onShowChartDialog={() => setShowChartDialog(true)}
          onShowMultiColumnDialog={() => setShowMultiColumnDialog(true)}
        />
      )}

      {/* 图表配置对话框 */}
      <ChartConfigDialog
        open={showChartDialog}
        onClose={() => setShowChartDialog(false)}
        onInsert={handleInsertChart}
        quillInstance={quillRef.current}
      />

      {/* 多列布局配置对话框 */}
      <MultiColumnConfigDialog
        open={showMultiColumnDialog}
        onClose={() => {
          setShowMultiColumnDialog(false);
          setMultiColumnEditConfig(null);
        }}
        onInsert={handleInsertMultiColumn}
        quillInstance={quillRef.current}
        initialConfig={multiColumnEditConfig ? {
          columns: multiColumnEditConfig.columns,
          rows: multiColumnEditConfig.rows,
          height: multiColumnEditConfig.height,
        } : undefined}
        isEditMode={!!multiColumnEditConfig}
        centerMode={!!multiColumnEditConfig}
      />

      {/* 文件上传对话框 */}
      <FileUploadDialog
        open={showFileUploadDialog}
        onClose={() => setShowFileUploadDialog(false)}
        onUploadSuccess={handleFileUploadSuccess}
        centerMode={true}
      />
    </div>
  );
});

RichTextEditorCore.displayName = 'RichTextEditorCore';
export default RichTextEditorCore;

