/**
 * 图表容器组件
 * 
 * 负责渲染 ECharts 图表和高度调整条
 */

'use client';

import { useState, useRef, useCallback, useEffect, memo } from 'react';
import ReactECharts from 'echarts-for-react';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import { getGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';

interface ChartContainerProps {
  chartOption: any;
  containerRef: React.RefObject<HTMLDivElement | null>;
  innerContainerRef: React.RefObject<HTMLDivElement | null>;
  containerReady: boolean;
  isInMultiColumn: boolean;
  height: string;
  localHeight: string | null;
  isResizing: boolean;
  onHeightUpdate?: (height: string) => void;
  onMouseDown: (e: React.MouseEvent) => void;
  handleChartEvents: (params: any) => void;
  onDelete?: () => void;
  // 复制功能需要的配置
  chartConfig?: {
    metricId: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
    height?: string;
  };
  // 拖拽功能：图表所在的 DOM 节点（用于查找 blot 位置）
  chartDomNode?: HTMLElement;
}

function ChartContainerComponent({
  chartOption,
  containerRef,
  innerContainerRef,
  containerReady,
  isInMultiColumn,
  height,
  localHeight,
  isResizing,
  onHeightUpdate,
  onMouseDown,
  handleChartEvents,
  onDelete,
  chartConfig,
  chartDomNode,
}: ChartContainerProps) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showCopyButton, setShowCopyButton] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragIndicatorY, setDragIndicatorY] = useState<number | null>(null);
  const [dragIndicatorBounds, setDragIndicatorBounds] = useState<{ left: number; right: number } | null>(null);
  const echartsRef = useRef<any>(null);
  const dragStartRef = useRef<{
    startY: number;
    originalIndex: number;
    chartValue: any;
  } | null>(null);


  // 监听容器大小变化，触发重绘
  useEffect(() => {
    if (!echartsRef.current) return;

    const echartsInstance = echartsRef.current.getEchartsInstance();
    if (!echartsInstance) return;

    // 当容器大小改变时，让 ECharts 自动重绘
    const handleResize = () => {
      echartsInstance.resize();
    };

    // 使用 ResizeObserver 监听容器大小变化
    const resizeObserver = new ResizeObserver(handleResize);
    if (innerContainerRef.current) {
      resizeObserver.observe(innerContainerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  // 更新 slider 显示状态（必须通过 ECharts API，因为 slider 是 canvas 渲染的）
  const updateSliderVisibility = useCallback((show: boolean) => {
    if (!echartsRef.current) return;
    
    const echartsInstance = echartsRef.current.getEchartsInstance();
    if (!echartsInstance) return;

    echartsInstance.setOption({
      dataZoom: [{
        show: show
      }]
    }, { 
      notMerge: false,
      lazyUpdate: true,
      silent: true
    });
  }, []);

  // 复制 chart 的 delta 到剪切板
  const handleCopy = useCallback(async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!chartConfig) {
      console.warn('ChartContainer: chartConfig is not provided');
      return;
    }

    // 构建 Quill delta 格式
    const delta = {
      insert: {
        chart: {
          metricId: chartConfig.metricId,
          startYear: chartConfig.startYear || '2021',
          endYear: chartConfig.endYear || '2025',
          height: chartConfig.height || height || '400px',
          ...(chartConfig.yAxisMin !== undefined && { yAxisMin: chartConfig.yAxisMin }),
          ...(chartConfig.yAxisMax !== undefined && { yAxisMax: chartConfig.yAxisMax }),
        }
      }
    };

    // 转换为 JSON 字符串
    const deltaJson = JSON.stringify(delta, null, 2);

    try {
      // 使用 Clipboard API 复制到剪切板
      await navigator.clipboard.writeText(deltaJson);
      console.log('Chart delta copied to clipboard:', deltaJson);
      
      // 显示复制成功提示
      setCopySuccess(true);
      setTimeout(() => {
        setCopySuccess(false);
      }, 2000); // 2秒后隐藏提示
    } catch (err) {
      console.error('Failed to copy to clipboard:', err);
      // 降级方案：使用传统的复制方法
      const textArea = document.createElement('textarea');
      textArea.value = deltaJson;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        console.log('Chart delta copied to clipboard (fallback)');
        
        // 显示复制成功提示
        setCopySuccess(true);
        setTimeout(() => {
          setCopySuccess(false);
        }, 2000);
      } catch (fallbackErr) {
        console.error('Fallback copy failed:', fallbackErr);
      }
      document.body.removeChild(textArea);
    }
  }, [chartConfig, height]);

  // 根据鼠标Y坐标获取 Quill 索引位置
  const getIndexFromY = useCallback((y: number): number | null => {
    const quill = getGlobalQuillInstance();
    if (!quill) return null;

    try {
      const container = quill.container;
      if (!container) return null;

      const editorElement = container.querySelector('.ql-editor') as HTMLElement;
      if (!editorElement) return null;

      const editorRect = editorElement.getBoundingClientRect();
      const relativeY = y - editorRect.top;

      // 使用二分查找或线性查找找到最接近的位置
      const docLength = quill.getLength();
      let bestIndex = 0;
      let minDistance = Infinity;

      // 优化：使用步长查找
      const searchStep = Math.max(1, Math.min(10, Math.floor(docLength / 50)));

      for (let i = 0; i <= docLength; i += searchStep) {
        try {
          const bounds = quill.getBounds(i);
          if (bounds) {
            const distance = Math.abs(bounds.top - relativeY);

            // 如果鼠标在行的范围内
            if (relativeY >= bounds.top && relativeY <= bounds.top + bounds.height) {
              return i;
            }

            if (distance < minDistance) {
              minDistance = distance;
              bestIndex = i;
            }

            // 如果已经超过目标位置很多，可以提前退出
            if (bounds.top > relativeY + 50) {
              break;
            }
          }
        } catch (e) {
          continue;
        }
      }

      // 如果没有找到精确匹配，返回最接近的位置
      if (minDistance < 50) {
        return bestIndex;
      }

      // 如果鼠标在文档下方，返回文档末尾
      if (relativeY > editorRect.height) {
        return Math.max(0, docLength - 1);
      }

      return 0;
    } catch (e) {
      console.error('Error getting index from Y:', e);
      return null;
    }
  }, []);

  // 处理拖拽开始
  const handleDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!chartConfig || !chartDomNode) {
      console.warn('ChartContainer: chartConfig or chartDomNode is not provided for drag');
      return;
    }

    const quill = getGlobalQuillInstance();
    if (!quill) {
      console.warn('ChartContainer: Quill instance not found');
      return;
    }

    // 找到当前图表 blot 的位置
    const blot = (quill as any).scroll.find(chartDomNode, true);
    if (!blot) {
      console.warn('ChartContainer: Chart blot not found');
      return;
    }

    const originalIndex = blot.offset((quill as any).scroll);
    
    // 保存拖拽开始信息
    dragStartRef.current = {
      startY: e.clientY,
      originalIndex,
      chartValue: {
        metricId: chartConfig.metricId,
        startYear: chartConfig.startYear || '2021',
        endYear: chartConfig.endYear || '2025',
        height: chartConfig.height || height || '400px',
        ...(chartConfig.yAxisMin !== undefined && { yAxisMin: chartConfig.yAxisMin }),
        ...(chartConfig.yAxisMax !== undefined && { yAxisMax: chartConfig.yAxisMax }),
      },
    };

    setIsDragging(true);
    setDragIndicatorY(e.clientY);

    // 添加全局鼠标移动和释放事件监听器
    const handleMouseMove = (moveEvent: MouseEvent) => {
      const quill = getGlobalQuillInstance();
      if (!quill) return;

      const newIndex = getIndexFromY(moveEvent.clientY);
      if (newIndex !== null) {
        // 获取新位置的边界，用于显示指示器
        try {
          const bounds = quill.getBounds(newIndex);
          if (bounds) {
            const container = quill.container;
            const editorElement = container?.querySelector('.ql-editor') as HTMLElement;
            if (editorElement) {
              const editorRect = editorElement.getBoundingClientRect();
              // 显示在行的顶部
              setDragIndicatorY(editorRect.top + bounds.top);
              // 设置指示线的左右边界为编辑器的边界
              setDragIndicatorBounds({
                left: editorRect.left,
                right: editorRect.right,
              });
            } else {
              setDragIndicatorY(moveEvent.clientY);
              setDragIndicatorBounds(null);
            }
          } else {
            setDragIndicatorY(moveEvent.clientY);
            setDragIndicatorBounds(null);
          }
        } catch (e) {
          setDragIndicatorY(moveEvent.clientY);
          setDragIndicatorBounds(null);
        }
      }
    };

    const handleMouseUp = (upEvent: MouseEvent) => {
      const newIndex = getIndexFromY(upEvent.clientY);
      
      if (dragStartRef.current && newIndex !== null) {
        const { originalIndex, chartValue } = dragStartRef.current;
        
        // 如果位置发生了变化
        if (newIndex !== originalIndex) {
          try {
            // 计算正确的插入位置
            // 如果新位置在旧位置之后，删除旧位置后新位置会减1
            let insertIndex = newIndex;
            if (newIndex > originalIndex) {
              insertIndex = newIndex - 1;
            }

            // 先删除旧位置的图表
            quill.deleteText(originalIndex, 1, 'user');
            
            // 在新位置插入
            quill.insertEmbed(insertIndex, 'chart', chartValue, 'user');
            
            // 将光标移动到新插入的图表之后
            setTimeout(() => {
              try {
                quill.setSelection(insertIndex + 1, 0, 'user');
              } catch (err) {
                // 忽略设置光标错误
              }
            }, 0);
          } catch (error) {
            console.error('Error moving chart:', error);
          }
        }
      }

      // 清理
      setIsDragging(false);
      setDragIndicatorY(null);
      setDragIndicatorBounds(null);
      dragStartRef.current = null;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [chartConfig, height, chartDomNode, getIndexFromY]);

  return (
    <div 
      ref={containerRef}
      className="chart-container bg-white  rounded-lg shadow" 
      style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        overflow: 'hidden',
        position: 'relative',
        width: '100%',
        height: isInMultiColumn ? '100%' : (localHeight || height),
        minHeight: isInMultiColumn ? '100%' : (localHeight || height),
        ...(isDragging && {
          opacity: 0.5,
          cursor: 'grabbing',
        }),
      }}
      onMouseEnter={(e) => {
        e.stopPropagation();
        updateSliderVisibility(true);
        setShowCopyButton(true);
      }}
      onMouseLeave={(e) => {
        e.stopPropagation();
        updateSliderVisibility(false);
        if (!isDragging) {
          setShowCopyButton(false);
        }
      }}
    >
      {/* 拖拽按钮 */}
      {chartConfig && chartDomNode && (
        <button
          onMouseDown={handleDragStart}
          className="chart-drag-button"
          style={{
            position: 'absolute',
            top: '8px',
            right: (() => {
              let offset = 8;
              if (onDelete) offset += 32;
              if (showCopyButton && chartConfig) offset += 32;
              return `${offset}px`;
            })(),
            width: '24px',
            height: '24px',
            borderRadius: '50%',
            border: 'none',
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            color: 'white',
            cursor: 'grab',
            display: isInMultiColumn ? 'none' : 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 300,
            fontSize: '14px',
            lineHeight: '1',
            transition: 'opacity 0.2s, background-color 0.2s',
            opacity: isInMultiColumn ? 0 : (showCopyButton ? 1 : 0),
            pointerEvents: isInMultiColumn ? 'none' : (showCopyButton ? 'auto' : 'none'),
          }}
          title="拖拽图表"
          aria-label="拖拽图表"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="5 9 2 12 5 15"></polyline>
            <polyline points="9 5 12 2 15 5"></polyline>
            <polyline points="15 19 12 22 9 19"></polyline>
            <polyline points="19 9 22 12 19 15"></polyline>
            <line x1="2" y1="12" x2="22" y2="12"></line>
            <line x1="12" y1="2" x2="12" y2="22"></line>
          </svg>
        </button>
      )}

      {/* 复制按钮 */}
      {chartConfig && (
        <button
          onClick={handleCopy}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="chart-copy-button"
          style={{
            position: 'absolute',
            top: '8px',
            right: (() => {
              let offset = 8;
              if (onDelete) offset += 32;
              return `${offset}px`;
            })(),
            width: '24px',
            height: '24px',
            borderRadius: '50%',
            border: 'none',
            backgroundColor: copySuccess ? 'rgba(34, 197, 94, 0.8)' : 'rgba(0, 0, 0, 0.5)',
            color: 'white',
            cursor: 'pointer',
            display: isInMultiColumn ? 'none' : 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 300,
            fontSize: '14px',
            lineHeight: '1',
            transition: 'opacity 0.2s, background-color 0.2s',
            opacity: isInMultiColumn ? 0 : (showCopyButton ? 1 : 0),
            pointerEvents: isInMultiColumn ? 'none' : (showCopyButton ? 'auto' : 'none'),
          }}
          title={copySuccess ? "复制成功！" : "复制图表"}
          aria-label="复制图表"
        >
          {copySuccess ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
          )}
        </button>
      )}
      
      {/* 删除按钮 */}
      {onDelete && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setShowDeleteConfirm(true);
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="chart-delete-button"
          style={{
            position: 'absolute',
            top: '8px',
            right: '8px',
            width: '24px',
            height: '24px',
            borderRadius: '50%',
            border: 'none',
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            color: 'white',
            cursor: 'pointer',
            display: isInMultiColumn ? 'none' : 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 300,
            fontSize: '16px',
            lineHeight: '1',
            transition: 'opacity 0.2s, background-color 0.2s',
            opacity: isInMultiColumn ? 0 : (showCopyButton ? 1 : 0),
            pointerEvents: isInMultiColumn ? 'none' : (showCopyButton ? 'auto' : 'none'),
          }}
          title="删除图表"
          aria-label="删除图表"
        >
          ×
        </button>
      )}
      <div 
        ref={innerContainerRef}
        style={{ flex: 1, minHeight: 200, width: '100%', position: 'relative', overflow: 'hidden' }}
        onWheel={(e) => {
          e.stopPropagation();
        }}
      >
        {containerReady && containerRef.current && innerContainerRef.current &&
         containerRef.current.clientHeight > 0 && containerRef.current.clientWidth > 0 &&
         innerContainerRef.current.clientHeight > 0 && innerContainerRef.current.clientWidth > 0 ? (
          <ReactECharts
            ref={echartsRef}
            option={chartOption}
            notMerge={false} // 设置为false，让ECharts智能合并配置变化
            style={{ height: '100%', width: '100%', minHeight: '200px' }}
            opts={{ renderer: 'canvas' }}
            onEvents={{
              click: handleChartEvents,
              // 阻止滚轮事件，防止图表缩放
              mousewheel: (e: any) => {
                if (e.event) {
                  e.event.stopPropagation();
                  e.event.preventDefault();
                }
                return false;
              },
              // 也处理 wheel 事件（现代浏览器）
              wheel: (e: any) => {
                if (e.event) {
                  e.event.stopPropagation();
                  e.event.preventDefault();
                }
                return false;
              }
            }}
          />
        ) : (
          <div style={{ padding: '20px', textAlign: 'center', color: '#999' }}>
            等待容器准备...
            <br />
            <small>
              {containerRef.current?.clientHeight || 0} x {containerRef.current?.clientWidth || 0} 
              {' / '}
              {innerContainerRef.current?.clientHeight || 0} x {innerContainerRef.current?.clientWidth || 0}
            </small>
          </div>
        )}
      </div>
      
      {onHeightUpdate && (
        <div
          onMouseDown={onMouseDown}
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: '8px',
            cursor: 'row-resize',
            backgroundColor: isResizing ? '#3b82f6' : 'transparent',
            transition: 'background-color 0.2s',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 200,
          }}
          onMouseEnter={(e) => {
            if (!isResizing) {
              e.currentTarget.style.backgroundColor = '#e5e7eb';
            }
          }}
          onMouseLeave={(e) => {
            if (!isResizing) {
              e.currentTarget.style.backgroundColor = 'transparent';
            }
          }}
        >
          <div
            style={{
              width: '40px',
              height: '3px',
              backgroundColor: isResizing ? '#3b82f6' : '#9ca3af',
              borderRadius: '2px',
              transition: 'background-color 0.2s',
            }}
          />
        </div>
      )}
      
      {/* 拖拽指示器 */}
      {isDragging && dragIndicatorY !== null && dragIndicatorBounds && (
        <div
          style={{
            position: 'fixed',
            left: `${dragIndicatorBounds.left}px`,
            width: `${dragIndicatorBounds.right - dragIndicatorBounds.left}px`,
            top: `${dragIndicatorY}px`,
            height: '2px',
            backgroundColor: '#3b82f6',
            zIndex: 10000,
            pointerEvents: 'none',
            boxShadow: '0 2px 8px rgba(59, 130, 246, 0.6)',
            borderRadius: '2px',
          }}
        />
      )}

      {/* 删除确认对话框 */}
      <DeleteConfirmDialog
        show={showDeleteConfirm}
        itemTitle="图表"
        hasChildren={false}
        onConfirm={() => {
          setShowDeleteConfirm(false);
          if (onDelete) {
            onDelete();
          }
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
}

// 使用 memo 优化，避免不必要的重新渲染
export const ChartContainer = memo(ChartContainerComponent, (prevProps, nextProps) => {
  return (
    prevProps.chartOption === nextProps.chartOption &&
    prevProps.containerReady === nextProps.containerReady &&
    prevProps.isInMultiColumn === nextProps.isInMultiColumn &&
    prevProps.height === nextProps.height &&
    prevProps.localHeight === nextProps.localHeight &&
    prevProps.isResizing === nextProps.isResizing
  );
});

