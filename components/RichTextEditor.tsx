'use client';

import  { useEffect, useRef, forwardRef, useImperativeHandle, useState } from 'react';
import 'quill/dist/quill.snow.css'; 
import type { ContentDelta } from '@/types/content';

// Define the ref type for the RichTextEditor component
export type RichTextEditorHandle = {
  getContent: () => ContentDelta;
  setContent: (content: ContentDelta | string) => void;
  getHTML: () => string; // 可选：获取 HTML 格式
};

const RichTextEditor = forwardRef<RichTextEditorHandle>((_, ref) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const quillRef = useRef<any>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [showTooltip, setShowTooltip] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });

  const [showChartDialog, setShowChartDialog] = useState(false);
  const [chartConfig, setChartConfig] = useState({
    metricId: '',
    startYear: '2021',
    endYear: '2025',
    yAxisMin: '',
    yAxisMax: '',
  });
  const [metrics, setMetrics] = useState<Array<{ id: number; metric_name: string }>>([]);

  // Tooltip options
  const tooltipOptions = [
    { id: 'h1', label: 'H1', format: 'header', value: 1 },
    { id: 'h2', label: 'H2', format: 'header', value: 2 },
    { id: 'h3', label: 'H3', format: 'header', value: 3 },
    { id: 'h4', label: 'H4', format: 'header', value: 4 },
    { id: 'list', label: '列表', format: 'list', value: 'bullet' },
    { id: 'image', label: '图片', format: 'image', value: true },
    { id: 'chart', label: '图表', format: 'chart', value: true },
  ];

  useEffect(() => {
    if (typeof window !== 'undefined') {
      Promise.all([
        import('quill'),
        import('@/lib/quill/formats/chart')
      ]).then(([QuillModule, ChartModule]) => {
        const Quill = QuillModule.default;
        
        // 确保 ChartBlot 已注册（必须在创建 Quill 实例之前）
        if (ChartModule.registerChartBlot) {
          ChartModule.registerChartBlot();
        }
        
        if (editorRef.current) {
          const quillInstance = new Quill(editorRef.current, {
            theme: 'snow',
            modules: {
              toolbar: [
                [{ header: [1, 2, 3, false] }],
                ['bold', 'italic', 'underline', 'strike'],
                [{ list: 'ordered' }, { list: 'bullet' }],
                ['link', 'image'],
                ['clean'],
              ],
            },
            placeholder: 'Write something...',
          });
          
          quillRef.current = quillInstance;
          
          // 加载指标列表
          fetch('/api/future-metric-mapping')
            .then(res => res.json())
            .then(result => {
              const data = result.data || result;
              setMetrics(data);
              // 默认选择第一个指标
              if (data.length > 0) {
                setChartConfig(prev => {
                  if (!prev.metricId) {
                    return { ...prev, metricId: data[0].id.toString() };
                  }
                  return prev;
                });
              }
            })
            .catch(err => console.error('Failed to fetch metrics:', err));
          
          // 添加键盘事件监听器
          quillInstance.keyboard.addBinding({ key: '/' }, (range: any, context: any) => {
            // 获取光标位置
            const bounds = quillInstance.getBounds(range.index);
            if (bounds) {
              // 设置tooltip位置
              setTooltipPosition({
                x: bounds.left,
                y: bounds.top + bounds.height
              });
              setShowTooltip(true);
            }
            
            // 阻止默认行为
            return false;
          });
          
          // 点击编辑器其他区域时隐藏tooltip
          quillInstance.root.addEventListener('click', () => {
            setShowTooltip(false);
          });
        }
      });
    }

    // 点击tooltip外部时隐藏tooltip
    const handleClickOutside = (event: MouseEvent) => {
      if (tooltipRef.current && !tooltipRef.current.contains(event.target as Node)) {
        setShowTooltip(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (quillRef.current) {
        quillRef.current = null; // Cleanup to avoid memory leaks
      }
    };
  }, []);

  // 处理tooltip选项点击
  const handleOptionClick = (option: any) => {
    if (quillRef.current) {
      const range = quillRef.current.getSelection();
      if (range) {
        // 删除'/'字符
        quillRef.current.deleteText(range.index - 1, 1);
        
        // 应用格式
        if (option.format === 'image') {
          // 对于图片，我们需要一个URL，这里使用占位符
          quillRef.current.insertEmbed(range.index - 1, 'image', 'https://placehold.co/200x100?text=Image');
        } else if (option.format === 'chart') {
          // 对于图表，打开配置对话框
          setShowChartDialog(true);
        } else {
          quillRef.current.format(option.format, option.value, 'user');
        }
        
        // 将光标移动到新插入内容的末尾
        quillRef.current.setSelection(range.index, 0);
      }
    }
    setShowTooltip(false);
  };

  // 插入图表
  const handleInsertChart = () => {
    if (quillRef.current && chartConfig.metricId) {
      const range = quillRef.current.getSelection(true);
      if (range) {
        const chartValue = {
          type: 'chart-data' as const,
          metricId: parseInt(chartConfig.metricId),
          startYear: chartConfig.startYear || '2021',
          endYear: chartConfig.endYear || '2025',
          yAxisMin: chartConfig.yAxisMin ? parseFloat(chartConfig.yAxisMin) : undefined,
          yAxisMax: chartConfig.yAxisMax ? parseFloat(chartConfig.yAxisMax) : undefined,
          width: '100%',
          height: '600px',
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
      setShowChartDialog(false);
    }
  };

  // 暴露getContent和setContent函数给父组件
  useImperativeHandle(ref, () => ({
    getContent: () => {
      if (quillRef.current) {
        // 返回 Delta JSON 格式
        return quillRef.current.getContents();
      }
      return { ops: [{ insert: '\n' }] };
    },
    setContent: (content: ContentDelta | string) => {
      if (quillRef.current) {
        if (typeof content === 'string') {
          // 兼容 HTML 字符串格式（向后兼容）
          if (content && (content.includes('<') || content.includes('>'))) {
            // 创建一个临时的div来解析HTML
            const container = document.createElement('div');
            container.innerHTML = content;
            
            // 将HTML转换为Quill的Delta格式
            const delta = quillRef.current.clipboard.convert(container);
            quillRef.current.setContents(delta, 'user');
          } else {
            // 如果是纯文本，使用setText方法
            quillRef.current.setText(content || '', 'user');
          }
        } else {
          // Delta JSON 格式直接设置
          if (content && content.ops && content.ops.length > 0) {
            // 处理 Delta 中的图表嵌入
            // Quill 的 embed 格式应该是 { insert: { [blotName]: value } }
            // 我们的格式是 { insert: { chart: { type: 'chart-data', ... } } }
            const processedOps = content.ops.map(op => {
              // 检查是否是图表嵌入
              if (typeof op.insert === 'object' && op.insert !== null && !Array.isArray(op.insert)) {
                // 检查是否有 chart 字段（我们的 ChartEmbed 格式）
                if ('chart' in op.insert) {
                  const chartEmbed = op.insert as any;
                  const chartData = chartEmbed.chart;
                  if (chartData && chartData.type === 'chart-data') {
                    // Quill 需要 { insert: { chart: chartData } } 格式
                    return {
                      insert: { chart: chartData }
                    };
                  }
                }
                // 如果已经是 Quill 格式 { insert: { chart: {...} } }，直接返回
                if ('chart' in op.insert && typeof (op.insert as any).chart === 'object') {
                  return op;
                }
              }
              return op;
            });
            
            quillRef.current.setContents({ ops: processedOps }, 'user');
          } else {
            // 空内容
            quillRef.current.setContents({ ops: [{ insert: '\n' }] }, 'user');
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
  }));

  return (
    <div style={{ position: 'relative', height: '100%' }}>
      <div ref={editorRef} style={{ height: '100%' }} />
      {showTooltip && (
        <div
          ref={tooltipRef}
          style={{
            position: 'absolute',
            left: `${tooltipPosition.x}px`,
            top: `${tooltipPosition.y}px`,
            backgroundColor: 'white',
            border: '1px solid #ccc',
            borderRadius: '4px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            zIndex: 1000,
            padding: '8px',
            display: 'flex',
            flexDirection: 'column',
            minWidth: '120px'
          }}
        >
          {tooltipOptions.map((option) => (
            <button
              key={option.id}
              onClick={() => handleOptionClick(option)}
              style={{
                background: 'none',
                border: 'none',
                padding: '6px 8px',
                textAlign: 'left',
                cursor: 'pointer',
                fontSize: '14px',
                borderRadius: '3px'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f0f0f0'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      
      {/* 图表配置对话框 */}
      {showChartDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">插入图表</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  指标:
                </label>
                <select
                  value={chartConfig.metricId}
                  onChange={(e) => setChartConfig(prev => ({ ...prev, metricId: e.target.value }))}
                  className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
                >
                  <option value="">选择指标</option>
                  {metrics.map((metric) => (
                    <option key={metric.id} value={metric.id}>
                      {metric.metric_name}
                    </option>
                  ))}
                </select>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    起始年份:
                  </label>
                  <input
                    type="number"
                    value={chartConfig.startYear}
                    onChange={(e) => setChartConfig(prev => ({ ...prev, startYear: e.target.value }))}
                    className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    结束年份:
                  </label>
                  <input
                    type="number"
                    value={chartConfig.endYear}
                    onChange={(e) => setChartConfig(prev => ({ ...prev, endYear: e.target.value }))}
                    className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Y轴最小值:
                  </label>
                  <input
                    type="number"
                    value={chartConfig.yAxisMin}
                    onChange={(e) => setChartConfig(prev => ({ ...prev, yAxisMin: e.target.value }))}
                    placeholder="自动"
                    className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Y轴最大值:
                  </label>
                  <input
                    type="number"
                    value={chartConfig.yAxisMax}
                    onChange={(e) => setChartConfig(prev => ({ ...prev, yAxisMax: e.target.value }))}
                    placeholder="自动"
                    className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
                  />
                </div>
              </div>
            </div>
            
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowChartDialog(false)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-md text-gray-700"
              >
                取消
              </button>
              <button
                onClick={handleInsertChart}
                disabled={!chartConfig.metricId}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed rounded-md text-white"
              >
                插入
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

RichTextEditor.displayName = 'RichTextEditor';
export default RichTextEditor;