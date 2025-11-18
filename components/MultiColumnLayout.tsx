'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import ChartDataComponent from '@/components/ChartData';
import ChartConfigDialog from '@/components/ChartConfigDialog';
import type { MultiColumnValue } from '@/lib/quill/formats/multi-column';

interface MultiColumnLayoutProps {
  columns: number;
  rows: number;
  height: string;
  items: MultiColumnValue['items'];
  editable?: boolean;
  onItemInsert: (columnIndex: number, type: 'image' | 'chart', data: any) => void;
  onItemRemove: (columnIndex: number) => void;
  onConfigUpdate?: (config: { columns: number; rows: number; height: string }) => void;
  onEditConfig?: (config: { columns: number; rows: number; height: string }) => void;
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
  quillInstance,
}: MultiColumnLayoutProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showInsertMenu, setShowInsertMenu] = useState<number | null>(null);
  const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 });
  const [showChartConfig, setShowChartConfig] = useState<number | null>(null);
  const [chartConfigPosition, setChartConfigPosition] = useState({ x: 0, y: 0 });
  const chartRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // 计算每列的宽度和每行的高度
  const columnWidth = `${100 / columns}%`;
  const rowHeight = `${100 / rows}%`;
  
  // 监听图表高度变化，自动调整多列布局高度
  useEffect(() => {
    if (!editable || !onConfigUpdate) return;
    
    const checkChartHeights = () => {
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
        if (maxHeight > cellHeight) {
          // 图表高度超过单个单元格高度，增加单元格高度
          const newCellHeight = `${Math.ceil(maxHeight + 50)}px`; // 增加50px的缓冲
          onConfigUpdate({ columns, rows, height: newCellHeight });
        }
      }
    };
    
    // 使用 ResizeObserver 监听图表高度变化
    const observers: ResizeObserver[] = [];
    chartRefs.current.forEach((chartElement) => {
      if (chartElement) {
        const observer = new ResizeObserver(checkChartHeights);
        observer.observe(chartElement);
        observers.push(observer);
      }
    });
    
    // 延迟检查一次，确保图表已渲染
    setTimeout(checkChartHeights, 500);
    
    return () => {
      observers.forEach(observer => observer.disconnect());
    };
  }, [editable, onConfigUpdate, columns, rows, height, items]);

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
  const handleInsertClick = useCallback((cellIndex: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenuPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    setShowInsertMenu(cellIndex);
  }, []);

  // 处理插入图片
  const handleInsertImage = useCallback(async (cellIndex: number) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        const src = event.target?.result as string;
        onItemInsert(cellIndex, 'image', {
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
  const handleInsertChart = useCallback((cellIndex: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setChartConfigPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    setShowChartConfig(cellIndex);
    setShowInsertMenu(null);
  }, []);
  
  // 处理图表配置确认
  const handleChartConfigConfirm = useCallback((cellIndex: number, chartConfig: {
    metricId: number;
    startYear: string;
    endYear: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => {
    onItemInsert(cellIndex, 'chart', {
      ...chartConfig,
      width: '100%',
      height: '400px',
    });
    setShowChartConfig(null);
  }, [onItemInsert]);

  // 处理删除
  const handleRemove = useCallback((cellIndex: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onItemRemove(cellIndex);
  }, [onItemRemove]);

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
          gridTemplateRows: `repeat(${rows}, ${height})`,
          width: '100%',
          gap: '8px',
          padding: '8px',
          boxSizing: 'border-box',
          position: 'relative',
        }}
      >
        {/* 编辑配置按钮 */}
        {editable && onConfigUpdate && (
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // 直接调用回调函数
              if (onEditConfig) {
                onEditConfig({ columns, rows, height });
              } 

            }}
            style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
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
                border: editable ? '2px dashed #ccc' : 'none',
                borderRadius: '4px',
                height: '100%',
                minHeight: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: isEmpty ? '#f9f9f9' : 'transparent',
                overflow: 'hidden',
              }}
          >
            {isEmpty ? (
              // 空列：显示插入按钮
              editable && (
                <div style={{ position: 'relative' }}>
                  <button
                    className="insert-button"
                    onClick={(e) => handleInsertClick(columnIndex, e)}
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
                  {showInsertMenu === columnIndex && (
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
                      onClick={() => handleInsertImage(cellIndex)}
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
                        onClick={(e) => handleInsertChart(cellIndex, e)}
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
                        onClick={(e) => handleRemove(columnIndex, e)}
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
                        chartRefs.current.set(cellIndex, el);
                      } else {
                        chartRefs.current.delete(cellIndex);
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
                  >
                    <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
                      <ChartDataComponent
                        metricId={item.data.metricId || 0}
                        startYear={item.data.startYear}
                        endYear={item.data.endYear}
                        yAxisMin={item.data.yAxisMin}
                        yAxisMax={item.data.yAxisMax}
                        editable={editable}
                      />
                    </div>
                    {editable && (
                      <button
                        onClick={(e) => handleRemove(cellIndex, e)}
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
      </div>
    </>
  );
}

