'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import ChartDataComponent from '@/components/ChartData';
import ChartConfigDialog from '@/components/ChartConfigDialog';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import type { MultiColumnValue } from '@/lib/quill/formats/multi-column';

interface MultiColumnLayoutProps {
  columns: number;
  rows: number;
  height: string;
  items: MultiColumnValue['items'];
  editable?: boolean;
  onItemInsert: (cellId: string, type: 'image' | 'chart', data: any) => void;
  onItemRemove: (cellId: string) => void;
  onConfigUpdate?: (config: { columns: number; rows: number; height: string }) => void;
  onEditConfig?: (config: { columns: number; rows: number; height: string }) => void;
  onRemove?: () => void;
  quillInstance?: any;
}

export default function MultiColumnLayout({
  columns,
  rows,
  height,
  items,
  editable = false,
  onItemInsert,
  onItemRemove,
  onConfigUpdate,
  onEditConfig,
  onRemove,
  quillInstance,
}: MultiColumnLayoutProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showInsertMenu, setShowInsertMenu] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 });
  const [showChartConfig, setShowChartConfig] = useState<string | null>(null);
  const [chartConfigPosition, setChartConfigPosition] = useState({ x: 0, y: 0 });
  const chartRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [isResizing, setIsResizing] = useState(false);
  const resizeRef = useRef<HTMLDivElement>(null);
  const resizeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // 拖动时的临时高度（用于实时视觉反馈，不触发 onConfigUpdate）
  const [localHeight, setLocalHeight] = useState<string | null>(null);
  const localHeightRef = useRef<string | null>(null);
  // 跟踪每个单元格的悬停状态
  const [hoveredCells, setHoveredCells] = useState<Set<string>>(new Set());
  // 跟踪整个容器的悬停状态
  const [isContainerHovered, setIsContainerHovered] = useState(false);
  // 删除确认对话框状态
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // 计算每列的宽度和每行的高度
  const columnWidth = `${100 / columns}%`;
  const rowHeight = `${100 / rows}%`;
  
  // 监听图表高度变化，自动调整多列布局高度
  useEffect(() => {
    if (!editable || !onConfigUpdate) return;
    
    let lastCellHeight = parseInt(height.replace('px', '')) || 200;
    let isAdjusting = false; // 防止循环调整的标志
    let debounceTimer: NodeJS.Timeout | null = null;
    
    const checkChartHeights = () => {
      // 如果正在调整中或正在拖拽，忽略此次检查
      if (isAdjusting || isResizing) return;
      
      let maxHeight = 0;
      chartRefs.current.forEach((chartElement) => {
        if (chartElement) {
          const rect = chartElement.getBoundingClientRect();
          if (rect.height > maxHeight) {
            maxHeight = rect.height;
          }
        }
      });
      
      if (maxHeight > 0) {
        // height 是每个单元格的高度，需要检查图表高度是否超过单个单元格高度
        const cellHeight = parseInt(height.replace('px', '')) || 200;
        
        // 只有当图表高度明显超过单元格高度时才调整（避免因为容器高度变化导致的循环）
        // 并且只有当新的单元格高度与当前不同时才更新
        if (maxHeight > cellHeight + 10) { // 增加10px的阈值，避免微小变化触发
          const newCellHeight = Math.ceil(maxHeight + 50);
          
          // 只有当新高度与当前高度不同时才更新
          if (newCellHeight !== lastCellHeight) {
            isAdjusting = true;
            lastCellHeight = newCellHeight;
            
            // 使用防抖，避免频繁更新
            if (debounceTimer) {
              clearTimeout(debounceTimer);
            }
            
            debounceTimer = setTimeout(() => {
              onConfigUpdate({ columns, rows, height: `${newCellHeight}px` });
              // 延迟重置标志，给布局时间更新
              setTimeout(() => {
                isAdjusting = false;
              }, 300);
            }, 200);
          }
        }
      }
    };
    
    // 使用 ResizeObserver 监听图表高度变化
    const observers: ResizeObserver[] = [];
    chartRefs.current.forEach((chartElement) => {
      if (chartElement) {
        const observer = new ResizeObserver(() => {
          // 使用防抖，避免频繁触发
          if (debounceTimer) {
            clearTimeout(debounceTimer);
          }
          debounceTimer = setTimeout(checkChartHeights, 300);
        });
        observer.observe(chartElement);
        observers.push(observer);
      }
    });
    
    // 延迟检查一次，确保图表已渲染
    setTimeout(checkChartHeights, 500);
    
    return () => {
      observers.forEach(observer => observer.disconnect());
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
    };
  }, [editable, onConfigUpdate, columns, rows, height, items, isResizing]);

  // 获取单元格中的 item（兼容旧格式）
  const getCellItem = useCallback((cellIndex: number, cellId: string) => {
    return items.find(item => {
      // 兼容旧数据格式（只有 columnIndex）
      if (item.columnIndex === cellIndex) return true;
      // 新格式：使用 cellId
      if ((item as any).cellId === cellId) return true;
      return false;
    });
  }, [items]);

  // 处理插入按钮点击
  const handleInsertClick = useCallback((cellId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenuPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    setShowInsertMenu(cellId);
  }, []);

  // 处理插入图片
  const handleInsertImage = useCallback(async (cellId: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        const src = event.target?.result as string;
        onItemInsert(cellId, 'image', {
          src,
          alt: file.name,
          width: '100%',
          height: 'auto',
        });
        setShowInsertMenu(null);
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }, [onItemInsert]);

  // 处理插入图表 - 先显示配置对话框
  const handleInsertChart = useCallback((cellId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setChartConfigPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    setShowChartConfig(cellId);
    setShowInsertMenu(null);
  }, []);
  
  // 处理图表配置确认
  const handleChartConfigConfirm = useCallback((cellId: string, chartConfig: {
    metricId: number;
    startYear: string;
    endYear: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => {
    onItemInsert(cellId, 'chart', {
      ...chartConfig,
      width: '100%',
      height: '400px',
    });
    setShowChartConfig(null);
  }, [onItemInsert]);

  // 处理删除
  const handleRemove = useCallback((cellId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onItemRemove(cellId);
  }, [onItemRemove]);

  // 处理图表配置更新
  const handleChartConfigUpdate = useCallback((cellId: string, config: {
    metricId?: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => {
    // 直接通过 cellId 查找该单元格的 item
    const item = items.find(item => {
      // 新格式：使用 cellId
      if ((item as any).cellId === cellId) return true;
      // 兼容旧格式：解析 cellId 并匹配
      const [rowIndexStr, columnIndexStr] = cellId.split('-');
      const columnIndex = parseInt(columnIndexStr, 10);
      if (item.columnIndex === columnIndex) return true;
      return false;
    });
    
    if (!item || item.type !== 'chart') return;

    // 合并新的配置到现有数据
    const updatedData = {
      ...item.data,
      ...(config.metricId !== undefined && { metricId: config.metricId }),
      ...(config.startYear !== undefined && { startYear: config.startYear }),
      ...(config.endYear !== undefined && { endYear: config.endYear }),
      ...(config.yAxisMin !== undefined && { yAxisMin: config.yAxisMin }),
      ...(config.yAxisMax !== undefined && { yAxisMax: config.yAxisMax }),
    };

    // 调用 onItemInsert 来更新数据（它会处理更新逻辑）
    onItemInsert(cellId, 'chart', updatedData);
  }, [items, onItemInsert]);

  // 处理点击外部关闭菜单
  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (!target.closest('.insert-menu') && !target.closest('.insert-button')) {
      setShowInsertMenu(null);
    }
  }, []);

  // 监听点击外部事件
  useEffect(() => {
    if (showInsertMenu !== null) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showInsertMenu, handleClickOutside]);

  // 处理拖动开始
  const handleResizeMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
  }, []);

  // 处理拖动调整高度
  useEffect(() => {
    if (!isResizing || !containerRef.current || !onConfigUpdate || !editable) return;

    let rafId: number | null = null;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;

      const containerRect = containerRef.current.getBoundingClientRect();
      const newHeight = e.clientY - containerRect.top;
      
      // 计算每个单元格的高度
      // 总高度 = 行数 * 单元格高度 + (行数 - 1) * gap + padding
      const gap = 8; // gap 是 8px
      const padding = 16; // padding 是 8px * 2
      const cellHeight = (newHeight - (rows - 1) * gap - padding) / rows;
      
      // 设置最小和最大高度
      const minCellHeight = 50;
      const maxCellHeight = 1000;
      
      if (cellHeight >= minCellHeight && cellHeight <= maxCellHeight) {
        const newHeightStr = `${Math.round(cellHeight)}px`;
        localHeightRef.current = newHeightStr; // 更新 ref
        
        // 使用 requestAnimationFrame 实时更新 UI（不触发 onConfigUpdate）
        // 如果已经有待处理的帧，先取消它，然后创建新的帧
        // 这样可以确保总是使用最新的值
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
        }
        
        rafId = requestAnimationFrame(() => {
          setLocalHeight(localHeightRef.current);
          rafId = null;
        });
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      
      // 取消待处理的动画帧
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      
      // 鼠标释放时，保存最终值并清除本地状态
      const finalHeight = localHeightRef.current;
      if (finalHeight && onConfigUpdate) {
        onConfigUpdate({ columns, rows, height: finalHeight });
      }
      setLocalHeight(null);
      localHeightRef.current = null;
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      
      // 清理 requestAnimationFrame
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      
      // 清理防抖定时器
      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
        resizeTimeoutRef.current = null;
      }
    };
  }, [isResizing, columns, rows, editable, onConfigUpdate]);

  // 计算总单元格数
  const totalCells = columns * rows;
  
  return (
    <>
      {/* 图表配置对话框 */}
      {showChartConfig !== null && (
        <ChartConfigDialog
          open={true}
          onClose={() => setShowChartConfig(null)}
          onInsert={(chartConfig) => {
            if (showChartConfig !== null) {
              handleChartConfigConfirm(showChartConfig, chartConfig);
            }
          }}
          position={chartConfigPosition}
          quillInstance={quillInstance}
          centerMode={true}
        />
      )}
      
      <div
        ref={containerRef}
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${columns}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, ${localHeight || height})`,
          width: '100%',
          gap: '8px',
          padding: '12px',
          boxSizing: 'border-box',
          position: 'relative',
          border: '1px solid #e5e7eb',
          borderRadius: '8px',
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
        }}
        onMouseEnter={() => setIsContainerHovered(true)}
        onMouseLeave={() => setIsContainerHovered(false)}
      >
        {/* 编辑配置按钮 */}
        {editable && onEditConfig && (
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // 调用编辑配置回调函数
              onEditConfig({ columns, rows, height });
            }}
            style={{
              position: 'absolute',
              top: '4px',
              left: '4px',
              width: '32px',
              height: '32px',
              borderRadius: '4px',
              border: '1px solid #ccc',
              backgroundColor: '#fff',
              color: '#666',
              cursor: 'pointer',
              fontSize: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 100,
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
              transition: 'opacity 0.2s, background-color 0.2s',
              opacity: isContainerHovered ? 1 : 0,
              pointerEvents: isContainerHovered ? 'auto' : 'none',
            }}
            title="编辑配置"
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#f0f0f0';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#fff';
            }}
          >
            ⚙️
          </button>
        )}
        
        {/* 删除按钮 */}
        {editable && onRemove && (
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
            style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              border: 'none',
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              color: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 100,
              fontSize: '14px',
              lineHeight: '1',
              transition: 'opacity 0.2s, background-color 0.2s',
              opacity: isContainerHovered ? 1 : 0,
              pointerEvents: isContainerHovered ? 'auto' : 'none',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.8)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
            }}
            title="删除多列布局"
            aria-label="删除多列布局"
          >
            ×
          </button>
        )}
        {Array.from({ length: totalCells }).map((_, cellIndex) => {
          const columnIndex = cellIndex % columns;
          const rowIndex = Math.floor(cellIndex / columns);
          const cellId = `${rowIndex}-${columnIndex}`;
          
          // 查找该单元格的 item
          const item = getCellItem(cellIndex, cellId);
          const isEmpty = !item || !item.type;

          return (
            <div
              key={cellIndex}
              style={{
                position: 'relative',
                border: editable ? '1px dashed #d1d5db' : '1px solid #f3f4f6',
                borderRadius: '6px',
                height: '100%',
                minHeight: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: isEmpty ? '#f9fafb' : '#ffffff',
                overflow: 'hidden',
                transition: 'border-color 0.2s, background-color 0.2s',
              }}
          >
            {isEmpty ? (
              // 空列：显示插入按钮
              editable && (
                <div style={{ position: 'relative' }}>
                  <button
                    className="insert-button"
                    onClick={(e) => handleInsertClick(cellId, e)}
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '50%',
                      border: '2px solid #666',
                      backgroundColor: '#fff',
                      color: '#666',
                      fontSize: '24px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#f0f0f0';
                      e.currentTarget.style.borderColor = '#333';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#fff';
                      e.currentTarget.style.borderColor = '#666';
                    }}
                  >
                    +
                  </button>

                  {/* 插入菜单 */}
                  {showInsertMenu === cellId && (
                    <div
                      className="insert-menu"
                      style={{
                        position: 'fixed',
                        left: `${menuPosition.x}px`,
                        top: `${menuPosition.y}px`,
                        transform: 'translate(-50%, -50%)',
                        backgroundColor: '#fff',
                        border: '1px solid #ccc',
                        borderRadius: '8px',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                        padding: '8px',
                        zIndex: 1000,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        minWidth: '120px',
                      }}
                    >
                    <button
                      onClick={() => handleInsertImage(cellId)}
                      style={{
                          padding: '8px 16px',
                          border: 'none',
                          backgroundColor: 'transparent',
                          cursor: 'pointer',
                          textAlign: 'left',
                          borderRadius: '4px',
                          fontSize: '14px',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#f0f0f0';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        📷 插入图片
                      </button>
                      <button
                        onClick={(e) => handleInsertChart(cellId, e)}
                        style={{
                          padding: '8px 16px',
                          border: 'none',
                          backgroundColor: 'transparent',
                          cursor: 'pointer',
                          textAlign: 'left',
                          borderRadius: '4px',
                          fontSize: '14px',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#f0f0f0';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        📊 插入图表
                      </button>
                    </div>
                  )}
                </div>
              )
            ) : (
              // 有内容的列：显示内容
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => {
                  // 如果事件来自图表内部，不处理（避免触发重新渲染）
                  const target = e.target as HTMLElement;
                  if (target.closest('.bg-white.p-4.rounded-lg.shadow') || 
                      target.closest('.echarts-for-react') ||
                      item?.type === 'chart') {
                    // 图表相关的 hover 事件，不更新状态，避免重新渲染
                    return;
                  }
                  setHoveredCells(prev => {
                    if (prev.has(cellId)) {
                      return prev; // 如果已经在 Set 中，不创建新的 Set
                    }
                    const newSet = new Set(prev);
                    newSet.add(cellId);
                    return newSet;
                  });
                }}
                onMouseLeave={(e) => {
                  // 如果事件来自图表内部，不处理
                  const target = e.target as HTMLElement;
                  if (target.closest('.bg-white.p-4.rounded-lg.shadow') || 
                      target.closest('.echarts-for-react') ||
                      item?.type === 'chart') {
                    return;
                  }
                  // 检查鼠标是否真的离开了容器，还是只是移动到了子元素中
                  const relatedTarget = e.relatedTarget as Node | null;
                  const currentTarget = e.currentTarget;
                  
                  // 如果 relatedTarget 是 null 或者是 currentTarget 的子元素，不更新状态
                  if (relatedTarget && currentTarget.contains(relatedTarget)) {
                    return;
                  }
                  
                  setHoveredCells(prev => {
                    if (!prev.has(cellId)) {
                      return prev; // 如果不在 Set 中，不创建新的 Set
                    }
                    const newSet = new Set(prev);
                    newSet.delete(cellId);
                    return newSet;
                  });
                }}
              >
                {item.type === 'image' && (
                  <div style={{ width: '100%', height: '100%', position: 'relative' }}>
                    <img
                      src={item.data.src}
                      alt={item.data.alt || ''}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        borderRadius: '4px',
                      }}
                    />
                    {editable && (
                      <button
                        onClick={(e) => handleRemove(cellId, e)}
                        style={{
                          position: 'absolute',
                          top: '4px',
                          right: '4px',
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          border: 'none',
                          backgroundColor: 'rgba(255, 0, 0, 0.7)',
                          color: '#fff',
                          cursor: 'pointer',
                          fontSize: '14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'opacity 0.2s',
                          opacity: hoveredCells.has(cellId) ? 1 : 0,
                          pointerEvents: hoveredCells.has(cellId) ? 'auto' : 'none',
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                )}
                {item.type === 'chart' && (
                  <div 
                    ref={(el) => {
                      if (el) {
                        chartRefs.current.set(cellId, el);
                      } else {
                        chartRefs.current.delete(cellId);
                      }
                    }}
                    style={{ 
                      width: '100%', 
                      height: '100%', 
                      position: 'relative',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                    onMouseEnter={(e) => {
                      e.stopPropagation(); // 阻止事件冒泡到单元格，避免触发 hoveredCells 更新
                    }}
                    onMouseLeave={(e) => {
                      e.stopPropagation(); // 阻止事件冒泡到单元格，避免触发 hoveredCells 更新
                    }}
                  >
                    <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
                      <ChartDataComponent
                        key={`chart-${cellId}-${item.data.metricId}`}
                        metricId={item.data.metricId || 0}
                        startYear={item.data.startYear}
                        endYear={item.data.endYear}
                        yAxisMin={item.data.yAxisMin}
                        yAxisMax={item.data.yAxisMax}
                        height={height} // 传递单元格高度，让图表适应单元格高度
                        onConfigUpdate={(config) => handleChartConfigUpdate(cellId, config)}
                      />
                    </div>
                    {editable && (
                      <button
                        onClick={(e) => handleRemove(cellId, e)}
                        style={{
                          position: 'absolute',
                          top: '4px',
                          right: '4px',
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          border: 'none',
                          backgroundColor: 'rgba(255, 0, 0, 0.7)',
                          color: '#fff',
                          cursor: 'pointer',
                          fontSize: '14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          zIndex: 10,
                          transition: 'opacity 0.2s',
                          opacity: hoveredCells.has(cellId) ? 1 : 0,
                          pointerEvents: hoveredCells.has(cellId) ? 'auto' : 'none',
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
      
      {/* 可拖动的底部边框 */}
      {editable && onConfigUpdate && (
        <div
          ref={resizeRef}
          onMouseDown={handleResizeMouseDown}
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
          {/* 拖动指示器 */}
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
      </div>
      
      {/* 删除确认对话框 */}
      <DeleteConfirmDialog
        show={showDeleteConfirm}
        itemTitle="多列布局"
        hasChildren={false}
        onConfirm={() => {
          setShowDeleteConfirm(false);
          if (onRemove) {
            onRemove();
          }
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </>
  );
}

