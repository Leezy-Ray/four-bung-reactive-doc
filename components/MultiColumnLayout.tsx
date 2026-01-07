'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import ChartDataComponent from '@/components/ChartData';
import ChartConfigDialog from '@/components/ChartConfigDialog';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import type { MultiColumnValue } from '@/lib/quill/formats/multi-column';
import { getGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';

interface MultiColumnLayoutProps {
  columns: number;
  rows: number;
  height: string;
  items: MultiColumnValue['items'];
  editable?: boolean;
  onItemInsert: (cellId: string, type: 'image' | 'chart', data: any) => void;
  onItemRemove: (cellId: string) => void;
  onItemSwap?: (sourceCellId: string, targetCellId: string) => void;
  onConfigUpdate?: (config: { columns: number; rows: number; height: string }) => void;
  onEditConfig?: (config: { columns: number; rows: number; height: string }) => void;
  onRemove?: () => void;
  quillInstance?: any;
  // 复制功能需要的配置
  multiColumnConfig?: {
    columns: number;
    rows: number;
    height: string;
    items: MultiColumnValue['items'];
  };
  // 拖拽功能：多列布局所在的 DOM 节点（用于查找 blot 位置）
  multiColumnDomNode?: HTMLElement;
}

export default function MultiColumnLayout({
  columns,
  rows,
  height,
  items,
  editable = false,
  onItemInsert,
  onItemRemove,
  onItemSwap,
  onConfigUpdate,
  onEditConfig,
  onRemove,
  quillInstance,
  multiColumnConfig,
  multiColumnDomNode,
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
  // 跟踪整个容器的悬停状态
  const [isContainerHovered, setIsContainerHovered] = useState(false);
  // 删除确认对话框状态
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // 复制和拖拽相关状态
  const [showCopyButton, setShowCopyButton] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragIndicatorY, setDragIndicatorY] = useState<number | null>(null);
  const [dragIndicatorBounds, setDragIndicatorBounds] = useState<{ left: number; right: number } | null>(null);
  const dragStartRef = useRef<{
    startY: number;
    originalIndex: number;
    multiColumnValue: MultiColumnValue;
  } | null>(null);
  // 图表拖拽交换相关状态
  const [isChartDragging, setIsChartDragging] = useState(false);
  const [draggedChartCellId, setDraggedChartCellId] = useState<string | null>(null);
  const [dragOverCellId, setDragOverCellId] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<{
    x: number;
    y: number;
    item: MultiColumnValue['items'][0] | null;
    width: number;
    height: number;
  } | null>(null);
  const chartDragStartRef = useRef<{
    cellId: string;
    startX: number;
    startY: number;
    originalElement: HTMLElement | null;
  } | null>(null);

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
    // 优先使用新格式：使用 cellId 精确匹配
    const itemByCellId = items.find(item => (item as any).cellId === cellId);
    if (itemByCellId) {
      return itemByCellId;
    }
    
    // 兼容旧数据格式：如果没有 cellId，尝试通过 cellIndex 和 columnIndex 匹配
    // 解析 cellId 获取行列信息
    const [rowIndexStr, columnIndexStr] = cellId.split('-');
    const targetRowIndex = parseInt(rowIndexStr, 10);
    const targetColumnIndex = parseInt(columnIndexStr, 10);
    
    // 查找匹配的 item（旧格式只有 columnIndex，需要推断行）
    // 由于旧格式不够精确，这里只作为后备方案
    return items.find(item => {
      if (!(item as any).cellId && item.columnIndex === targetColumnIndex) {
        // 如果只有一个匹配项，直接返回
        // 如果有多个，优先返回第一个（不够精确，但作为后备方案）
        return true;
      }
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
  
  // 处理图表配置确认（单选）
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

  // 处理多图表插入
  const handleChartConfigConfirmMultiple = useCallback((startCellId: string, config: {
    metricIds: number[];
    startYear: string;
    endYear: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => {
    if (!onItemInsert || !onConfigUpdate) {
      return;
    }

    // 解析起始单元格位置
    const [startRowStr, startColStr] = startCellId.split('-');
    const startRow = parseInt(startRowStr, 10);
    const startCol = parseInt(startColStr, 10);
    
    // 计算起始单元格的索引
    const startCellIndex = startRow * columns + startCol;
    
    // 找到所有空单元格的位置（从起始位置开始）
    const emptyCellIds: string[] = [];
    const totalCells = columns * rows;
    
    // 从起始位置开始查找空单元格
    for (let i = startCellIndex; i < totalCells; i++) {
      const rowIndex = Math.floor(i / columns);
      const colIndex = i % columns;
      const cellId = `${rowIndex}-${colIndex}`;
      
      // 检查该单元格是否为空
      const item = getCellItem(i, cellId);
      if (!item || !item.type) {
        emptyCellIds.push(cellId);
        // 如果已经找到足够的空单元格，停止查找
        if (emptyCellIds.length >= config.metricIds.length) {
          break;
        }
      }
    }
    
    // 如果空单元格不够，需要扩展行数
    let currentRows = rows;
    let remainingCount = config.metricIds.length - emptyCellIds.length;
    let needsExpansion = remainingCount > 0;
    
    if (needsExpansion) {
      // 计算需要扩展多少行
      const additionalRows = Math.ceil(remainingCount / columns);
      currentRows = rows + additionalRows;
      
      // 继续查找新行的空单元格（基于新的行数）
      const newTotalCells = columns * currentRows;
      for (let i = totalCells; i < newTotalCells && emptyCellIds.length < config.metricIds.length; i++) {
        const rowIndex = Math.floor(i / columns);
        const colIndex = i % columns;
        const cellId = `${rowIndex}-${colIndex}`;
        emptyCellIds.push(cellId);
      }
    }
    
    // 如果不需要扩展行数，直接插入
    // 如果需要扩展行数，先插入所有图表，然后再扩展行数（避免 cellId 重新分配导致的问题）
    if (!needsExpansion) {
      // 直接插入所有图表
      config.metricIds.forEach((metricId, index) => {
        if (index < emptyCellIds.length) {
          const cellId = emptyCellIds[index];
          onItemInsert(cellId, 'chart', {
            metricId,
            startYear: config.startYear,
            endYear: config.endYear,
            yAxisMin: config.yAxisMin,
            yAxisMax: config.yAxisMax,
            width: '100%',
            height: '400px',
          });
        }
      });
    } else {
      // 需要扩展行数：先插入所有图表，然后再扩展行数
      // 这样可以避免 onConfigUpdate 重新分配 cellId 时丢失新插入的数据
      config.metricIds.forEach((metricId, index) => {
        if (index < emptyCellIds.length) {
          const cellId = emptyCellIds[index];
          onItemInsert(cellId, 'chart', {
            metricId,
            startYear: config.startYear,
            endYear: config.endYear,
            yAxisMin: config.yAxisMin,
            yAxisMax: config.yAxisMax,
            width: '100%',
            height: '400px',
          });
        }
      });
      
      // 使用 setTimeout 确保所有 onItemInsert 调用完成后再扩展行数
      setTimeout(() => {
        onConfigUpdate({ columns, rows: currentRows, height });
      }, 100);
    }
    
    setShowChartConfig(null);
  }, [onItemInsert, onConfigUpdate, columns, rows, height, getCellItem]);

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

  // 复制 multi-column 的 delta 到剪切板
  const handleCopy = useCallback(async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!multiColumnConfig) {
      console.warn('MultiColumnLayout: multiColumnConfig is not provided');
      return;
    }

    // 构建 Quill delta 格式
    const delta = {
      insert: {
        multiColumn: {
          columns: multiColumnConfig.columns,
          rows: multiColumnConfig.rows,
          height: multiColumnConfig.height,
          items: multiColumnConfig.items || [],
        }
      }
    };

    // 转换为 JSON 字符串
    const deltaJson = JSON.stringify(delta, null, 2);

    try {
      // 使用 Clipboard API 复制到剪切板
      await navigator.clipboard.writeText(deltaJson);
      console.log('MultiColumn delta copied to clipboard:', deltaJson);
      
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
        console.log('MultiColumn delta copied to clipboard (fallback)');
        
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
  }, [multiColumnConfig]);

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

  // 根据鼠标位置获取目标单元格 ID
  const getCellIdFromPosition = useCallback((x: number, y: number): string | null => {
    if (!containerRef.current) return null;
    
    const containerRect = containerRef.current.getBoundingClientRect();
    const relativeX = x - containerRect.left;
    const relativeY = y - containerRect.top;
    
    // 计算单元格尺寸（与 CSS 保持一致）
    const gap = 8;
    const padding = 12;
    
    // 如果鼠标在容器外部，返回 null
    if (relativeX < padding || relativeY < padding || 
        relativeX > containerRect.width - padding || 
        relativeY > containerRect.height - padding) {
      return null;
    }
    
    const containerWidth = containerRect.width - padding * 2;
    const containerHeight = containerRect.height - padding * 2;
    const cellWidth = (containerWidth - gap * (columns - 1)) / columns;
    const cellHeight = (containerHeight - gap * (rows - 1)) / rows;
    
    // 计算列索引（考虑 gap）
    let columnIndex = Math.floor((relativeX - padding) / (cellWidth + gap));
    // 如果鼠标在单元格的 gap 区域，需要调整
    const cellX = (relativeX - padding) % (cellWidth + gap);
    if (cellX > cellWidth) {
      return null; // 在 gap 区域
    }
    
    // 计算行索引（考虑 gap）
    let rowIndex = Math.floor((relativeY - padding) / (cellHeight + gap));
    // 如果鼠标在单元格的 gap 区域，需要调整
    const cellY = (relativeY - padding) % (cellHeight + gap);
    if (cellY > cellHeight) {
      return null; // 在 gap 区域
    }
    
    // 验证索引是否有效
    if (columnIndex >= 0 && columnIndex < columns && rowIndex >= 0 && rowIndex < rows) {
      return `${rowIndex}-${columnIndex}`;
    }
    
    return null;
  }, [columns, rows]);

  // 处理图表拖拽开始
  const handleChartDragStart = useCallback((cellId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!editable || !onItemSwap) return;
    
    // 获取被拖拽的元素
    const target = e.currentTarget as HTMLElement;
    const cellElement = target.closest('[data-cell-container]') as HTMLElement;
    if (!cellElement) return;
    
    // 获取原始元素的位置和尺寸
    const rect = cellElement.getBoundingClientRect();
    
    // 获取被拖拽的 item
    const item = items.find(item => {
      if ((item as any).cellId === cellId) return true;
      const [rowIndexStr, columnIndexStr] = cellId.split('-');
      const columnIndex = parseInt(columnIndexStr, 10);
      if (item.columnIndex === columnIndex) return true;
      return false;
    });
    
    if (!item) return;
    
    chartDragStartRef.current = {
      cellId,
      startX: e.clientX,
      startY: e.clientY,
      originalElement: cellElement,
    };
    
    // 创建拖拽预览
    setDragPreview({
      x: e.clientX,
      y: e.clientY,
      item,
      width: rect.width,
      height: rect.height,
    });
    
    setIsChartDragging(true);
    setDraggedChartCellId(cellId);
    
    // 添加全局鼠标移动和释放事件监听器
    const handleMouseMove = (moveEvent: MouseEvent) => {
      // 更新预览位置（跟随鼠标，但稍微偏移以避免遮挡）
      setDragPreview(prev => prev ? {
        ...prev,
        x: moveEvent.clientX - 20,
        y: moveEvent.clientY - 20,
      } : null);
      
      const targetCellId = getCellIdFromPosition(moveEvent.clientX, moveEvent.clientY);
      setDragOverCellId(targetCellId);
    };
    
    const handleMouseUp = (upEvent: MouseEvent) => {
      const targetCellId = getCellIdFromPosition(upEvent.clientX, upEvent.clientY);
      
      // 如果拖拽到了有效的目标单元格，且不是同一个单元格，则交换
      if (targetCellId && targetCellId !== cellId && onItemSwap) {
        onItemSwap(cellId, targetCellId);
      }
      
      // 清理状态
      setIsChartDragging(false);
      setDraggedChartCellId(null);
      setDragOverCellId(null);
      setDragPreview(null);
      chartDragStartRef.current = null;
      
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [editable, onItemSwap, getCellIdFromPosition, items]);

  // 处理拖拽开始
  const handleDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!multiColumnConfig || !multiColumnDomNode) {
      console.warn('MultiColumnLayout: multiColumnConfig or multiColumnDomNode is not provided for drag');
      return;
    }

    const quill = getGlobalQuillInstance();
    if (!quill) {
      console.warn('MultiColumnLayout: Quill instance not found');
      return;
    }

    // 找到当前多列布局 blot 的位置
    const blot = (quill as any).scroll.find(multiColumnDomNode, true);
    if (!blot) {
      console.warn('MultiColumnLayout: MultiColumn blot not found');
      return;
    }

    const originalIndex = blot.offset((quill as any).scroll);
    
    // 保存拖拽开始信息
    dragStartRef.current = {
      startY: e.clientY,
      originalIndex,
      multiColumnValue: {
        columns: multiColumnConfig.columns,
        rows: multiColumnConfig.rows,
        height: multiColumnConfig.height,
        items: multiColumnConfig.items || [],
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
        const { originalIndex, multiColumnValue } = dragStartRef.current;
        
        // 如果位置发生了变化
        if (newIndex !== originalIndex) {
          try {
            // 计算正确的插入位置
            // 如果新位置在旧位置之后，删除旧位置后新位置会减1
            let insertIndex = newIndex;
            if (newIndex > originalIndex) {
              insertIndex = newIndex - 1;
            }

            // 先删除旧位置的多列布局
            quill.deleteText(originalIndex, 1, 'user');
            
            // 在新位置插入
            quill.insertEmbed(insertIndex, 'multiColumn', multiColumnValue, 'user');
            
            // 将光标移动到新插入的多列布局之后
            setTimeout(() => {
              try {
                quill.setSelection(insertIndex + 1, 0, 'user');
              } catch (err) {
                // 忽略设置光标错误
              }
            }, 0);
          } catch (error) {
            console.error('Error moving multiColumn:', error);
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
  }, [multiColumnConfig, multiColumnDomNode, getIndexFromY]);

  // 计算总单元格数
  const totalCells = columns * rows;
  
  return (
    <>
      {/* 图表配置对话框 */}
      {showChartConfig !== null && (
        <ChartConfigDialog
          open={true}
          onClose={() => setShowChartConfig(null)}
          onInsertMultiple={(config) => {
            if (showChartConfig !== null) {
              handleChartConfigConfirmMultiple(showChartConfig, config);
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
          ...(isDragging && {
            opacity: 0.5,
            cursor: 'grabbing',
          }),
        }}
        onMouseEnter={(e) => {
          e.stopPropagation();
          setIsContainerHovered(true);
          setShowCopyButton(true);
        }}
        onMouseLeave={(e) => {
          e.stopPropagation();
          setIsContainerHovered(false);
          if (!isDragging) {
            setShowCopyButton(false);
          }
        }}
      >
        {/* 拖拽按钮 */}
        {multiColumnConfig && multiColumnDomNode && (
          <button
            onMouseDown={handleDragStart}
            className="multi-column-drag-button"
            style={{
              position: 'absolute',
              top: '8px',
              right: (() => {
                let offset = 8;
                if (onRemove) offset += 32;
                if (showCopyButton && multiColumnConfig) offset += 32;
                return `${offset}px`;
              })(),
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              border: 'none',
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              color: 'white',
              cursor: 'grab',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 300,
              fontSize: '14px',
              lineHeight: '1',
              transition: 'opacity 0.2s, background-color 0.2s',
              opacity: showCopyButton ? 1 : 0,
              pointerEvents: showCopyButton ? 'auto' : 'none',
            }}
            title="拖拽多列布局"
            aria-label="拖拽多列布局"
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
        {multiColumnConfig && (
          <button
            onClick={handleCopy}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="multi-column-copy-button"
            style={{
              position: 'absolute',
              top: '8px',
              right: (() => {
                let offset = 8;
                if (onRemove) offset += 32;
                return `${offset}px`;
              })(),
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              border: 'none',
              backgroundColor: copySuccess ? 'rgba(34, 197, 94, 0.8)' : 'rgba(0, 0, 0, 0.5)',
              color: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 300,
              fontSize: '14px',
              lineHeight: '1',
              transition: 'opacity 0.2s, background-color 0.2s',
              opacity: showCopyButton ? 1 : 0,
              pointerEvents: showCopyButton ? 'auto' : 'none',
            }}
            title={copySuccess ? "复制成功！" : "复制多列布局"}
            aria-label="复制多列布局"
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
              top: '8px',
              right: '8px',
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              border: 'none',
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              color: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 300,
              fontSize: '14px',
              lineHeight: '1',
              transition: 'opacity 0.2s, background-color 0.2s',
              opacity: showCopyButton ? 1 : 0,
              pointerEvents: showCopyButton ? 'auto' : 'none',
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
              className={editable && isEmpty ? 'multi-column-cell' : ''}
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
                ...(isChartDragging && dragOverCellId === cellId && {
                  border: '2px solid #3b82f6',
                  backgroundColor: '#eff6ff',
                }),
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
                className="cell-content-container"
                data-cell-container={cellId}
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
                  <div 
                    onMouseDown={(e) => {
                      // 如果点击的不是删除按钮，则开始拖拽
                      const target = e.target as HTMLElement;
                      if (!target.closest('.cell-delete-button')) {
                        handleChartDragStart(cellId, e);
                      }
                    }}
                    style={{
                      width: '100%',
                      height: '100%',
                      position: 'relative',
                      cursor: editable && onItemSwap ? (isChartDragging && draggedChartCellId === cellId ? 'grabbing' : 'grab') : 'default',
                      opacity: isChartDragging && draggedChartCellId === cellId ? 0.3 : 1,
                      transition: isChartDragging && draggedChartCellId === cellId ? 'none' : 'opacity 0.2s',
                    }}
                  >
                    <img
                      src={item.data.src}
                      alt={item.data.alt || ''}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        borderRadius: '4px',
                        pointerEvents: 'none', // 防止图片本身阻止拖拽
                      }}
                    />
                    {editable && (
                      <button
                        className="cell-delete-button"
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
                          zIndex: 10,
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                )}
                {item.type === 'chart' && (
                  <div 
                    className="cell-content-container"
                    ref={(el) => {
                      if (el) {
                        chartRefs.current.set(cellId, el);
                      } else {
                        chartRefs.current.delete(cellId);
                      }
                    }}
                    onMouseDown={(e) => {
                      // 如果点击的不是删除按钮，则开始拖拽
                      const target = e.target as HTMLElement;
                      if (!target.closest('.cell-delete-button')) {
                        handleChartDragStart(cellId, e);
                      }
                    }}
                    style={{ 
                      width: '100%', 
                      height: '100%', 
                      position: 'relative',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      cursor: editable && onItemSwap ? (isChartDragging && draggedChartCellId === cellId ? 'grabbing' : 'grab') : 'default',
                      opacity: isChartDragging && draggedChartCellId === cellId ? 0.3 : 1,
                      transition: isChartDragging && draggedChartCellId === cellId ? 'none' : 'opacity 0.2s',
                    }}
                  >
                    <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
                      <ChartDataComponent
                        key={`chart-${cellId}-${item.data.metricId}`}
                        metricId={item.data.metricId ? Number(item.data.metricId) : 0}
                        startYear={item.data.startYear || '2021'}
                        endYear={item.data.endYear || '2025'}
                        yAxisMin={item.data.yAxisMin}
                        yAxisMax={item.data.yAxisMax}
                        height={height} // 传递单元格高度，让图表适应单元格高度
                        onConfigUpdate={(config) => handleChartConfigUpdate(cellId, config)}
                      />
                    </div>
                    {editable && (
                      <button
                        className="cell-delete-button"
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

      {/* 拖拽预览元素 */}
      {isChartDragging && dragPreview && dragPreview.item && (
        <div
          style={{
            position: 'fixed',
            left: `${dragPreview.x}px`,
            top: `${dragPreview.y}px`,
            width: `${Math.min(dragPreview.width * 0.8, 250)}px`,
            height: `${Math.min(dragPreview.height * 0.8, 250)}px`,
            pointerEvents: 'none',
            zIndex: 10000,
            opacity: 0.9,
            transform: 'rotate(3deg) scale(0.95)',
            transition: 'transform 0.1s ease-out',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(59, 130, 246, 0.2)',
            borderRadius: '8px',
            overflow: 'hidden',
            backgroundColor: '#fff',
            border: '2px solid #3b82f6',
            backdropFilter: 'blur(4px)',
          }}
        >
          {dragPreview.item.type === 'image' && (
            <img
              src={dragPreview.item.data.src}
              alt={dragPreview.item.data.alt || ''}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
              }}
              draggable={false}
            />
          )}
          {dragPreview.item.type === 'chart' && (
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%)',
                background: '#f9fafb',
                padding: '12px',
                position: 'relative',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  background: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(59, 130, 246, 0.05) 10px, rgba(59, 130, 246, 0.05) 20px)',
                }}
              />
              <div style={{ 
                textAlign: 'center', 
                color: '#3b82f6', 
                fontSize: '14px',
                fontWeight: 500,
                zIndex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}>
                <div style={{ 
                  fontSize: '32px',
                  lineHeight: '1',
                }}>📊</div>
                <div style={{ 
                  fontSize: '12px',
                  color: '#6b7280',
                }}>图表</div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

