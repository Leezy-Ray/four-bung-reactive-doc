'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import ChartDataComponent from '@/components/ChartData';
import type { MultiColumnValue } from '@/lib/quill/formats/multi-column';

interface MultiColumnLayoutProps {
  columns: number;
  height: string;
  items: MultiColumnValue['items'];
  editable?: boolean;
  onItemInsert: (columnIndex: number, type: 'image' | 'chart', data: any) => void;
  onItemRemove: (columnIndex: number) => void;
}

export default function MultiColumnLayout({
  columns,
  height,
  items,
  editable = false,
  onItemInsert,
  onItemRemove,
}: MultiColumnLayoutProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showInsertMenu, setShowInsertMenu] = useState<number | null>(null);
  const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 });

  // 计算每列的宽度
  const columnWidth = `${100 / columns}%`;

  // 获取列中的 item
  const getColumnItem = useCallback((columnIndex: number) => {
    return items.find(item => item.columnIndex === columnIndex);
  }, [items]);

  // 处理插入按钮点击
  const handleInsertClick = useCallback((columnIndex: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenuPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    setShowInsertMenu(columnIndex);
  }, []);

  // 处理插入图片
  const handleInsertImage = useCallback(async (columnIndex: number) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        const src = event.target?.result as string;
        onItemInsert(columnIndex, 'image', {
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

  // 处理插入图表
  const handleInsertChart = useCallback((columnIndex: number) => {
    onItemInsert(columnIndex, 'chart', {
      metricId: 0,
      startYear: '2021',
      endYear: '2025',
      width: '100%',
      height: '400px',
    });
    setShowInsertMenu(null);
  }, [onItemInsert]);

  // 处理删除
  const handleRemove = useCallback((columnIndex: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onItemRemove(columnIndex);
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

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        width: '100%',
        height: height,
        gap: '8px',
        padding: '8px',
        boxSizing: 'border-box',
      }}
    >
      {Array.from({ length: columns }).map((_, columnIndex) => {
        const item = getColumnItem(columnIndex);
        const isEmpty = !item || !item.type;

        return (
          <div
            key={columnIndex}
            style={{
              flex: `0 0 ${columnWidth}`,
              position: 'relative',
              border: editable ? '2px dashed #ccc' : 'none',
              borderRadius: '4px',
              minHeight: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isEmpty ? '#f9f9f9' : 'transparent',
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
                        onClick={() => handleInsertImage(columnIndex)}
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
                        onClick={() => handleInsertChart(columnIndex)}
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
                  <div style={{ width: '100%', height: '100%', position: 'relative' }}>
                    <ChartDataComponent
                      metricId={item.data.metricId || 0}
                      startYear={item.data.startYear}
                      endYear={item.data.endYear}
                      yAxisMin={item.data.yAxisMin}
                      yAxisMax={item.data.yAxisMax}
                      editable={editable}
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
  );
}

