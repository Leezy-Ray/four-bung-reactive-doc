'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import SearchableMetricSelect from './SearchableMetricSelect';

interface ChartConfigDialogProps {
  /**
   * 是否显示对话框
   */
  open: boolean;
  /**
   * 关闭对话框回调
   */
  onClose: () => void;
  /**
   * 插入图表回调（支持单选和多选）
   */
  onInsertMultiple: (config: {
    metricIds: number[];
    startYear: string;
    endYear: string;
    yAxisMin?: number;
    yAxisMax?: number;
    columns?: number; // 默认3列
  }) => void;
  /**
   * 对话框位置（相对于光标）
   */
  position?: { x: number; y: number };
  /**
   * Quill 实例（用于获取光标位置）
   */
  quillInstance?: any;
  /**
   * 是否居中显示（固定到屏幕中心）
   */
  centerMode?: boolean;
}

/**
 * 图表配置对话框组件
 * 显示为光标后的浮框
 */
export default function ChartConfigDialog({
  open,
  onClose,
  onInsertMultiple,
  position,
  quillInstance,
  centerMode = false,
}: ChartConfigDialogProps) {
  const [metrics, setMetrics] = useState<Array<{ id: number; metric_name: string }>>([]);
  const [config, setConfig] = useState({
    metricId: [] as string[],
    startYear: '2021',
    endYear: '2025',
    yAxisMin: '',
    yAxisMax: '',
  });
  const dialogRef = useRef<HTMLDivElement>(null);
  const [dialogPosition, setDialogPosition] = useState({ x: 0, y: 0 });

  // 加载指标列表
  useEffect(() => {
    if (open) {
      fetch('/api/future-metric-mapping')
        .then(res => res.json())
        .then(result => {
          const data = result.data || result;
          setMetrics(data);
        })
        .catch(err => console.error('Failed to fetch metrics:', err));
    } else {
      // 关闭时重置状态
      setConfig({
        metricId: [],
        startYear: '2021',
        endYear: '2025',
        yAxisMin: '',
        yAxisMax: '',
      });
    }
  }, [open]);


  // 计算对话框位置
  useEffect(() => {
    if (open) {
      if (centerMode) {
        // 居中模式：固定到屏幕中心
        setDialogPosition({
          x: window.innerWidth / 2,
          y: window.innerHeight / 2,
        });
      } else if (quillInstance) {
        const range = quillInstance.getSelection(true);
        if (range) {
          const bounds = quillInstance.getBounds(range.index);
          if (bounds) {
            // 获取 Quill 编辑器容器
            const container = quillInstance.container;
            if (container) {
              const containerRect = container.getBoundingClientRect();
              // 计算光标右侧位置（光标位置作为对话框左上角）
              const cursorX = containerRect.left + bounds.left + bounds.width;
              const cursorY = containerRect.top + bounds.top;
              
              setDialogPosition({
                x: cursorX,
                y: cursorY,
              });
            } 
          }
        }
      } else if (position) {
        setDialogPosition(position);
      }
    }
  }, [open, quillInstance, position, centerMode]);

  // 点击外部关闭
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (dialogRef.current && !dialogRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    // 延迟添加事件监听器，避免立即触发
    setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 0);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, onClose]);

  // ESC 键关闭
  useEffect(() => {
    if (!open) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open, onClose]);

  const handleInsert = () => {
    if (Array.isArray(config.metricId) && config.metricId.length > 0) {
      const metricIds = config.metricId.map(id => parseInt(id));
      onInsertMultiple({
        metricIds,
        startYear: config.startYear || '2021',
        endYear: config.endYear || '2025',
        yAxisMin: config.yAxisMin ? parseFloat(config.yAxisMin) : undefined,
        yAxisMax: config.yAxisMax ? parseFloat(config.yAxisMax) : undefined,
        columns: 3, // 默认3列
      });
      onClose();
    }
  };

  // 检查是否可以插入
  const canInsert = Array.isArray(config.metricId) && config.metricId.length > 0;

  if (!open) return null;

  // 使用 Portal 将 Dialog 渲染到 document.body，避免事件传递到 Quill
  const dialogContent = (
    <div
      ref={dialogRef}
      style={{
        position: 'fixed',
        left: centerMode ? '50%' : `${dialogPosition.x}px`,
        top: centerMode ? '50%' : `${dialogPosition.y}px`,
        transform: centerMode ? 'translate(-50%, -50%)' : 'none',
        backgroundColor: 'white',
        borderRadius: '8px',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
        padding: '16px',
        minWidth: '320px',
        maxWidth: '400px',
        zIndex: 1000,
      }}
    >
      <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 600 }}>
        插入图表
      </h3>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '14px', fontWeight: 500, marginBottom: '4px', color: '#374151' }}>
            指标:
          </label>
          <SearchableMetricSelect
            metrics={metrics}
            value={config.metricId}
            onChange={(metricId) => setConfig(prev => ({ ...prev, metricId: Array.isArray(metricId) ? metricId : [metricId] }))}
            placeholder="搜索指标..."
            multiple={true}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: 500, marginBottom: '4px', color: '#374151' }}>
              起始年份:
            </label>
            <input
              type="number"
              value={config.startYear}
              onChange={(e) => setConfig(prev => ({ ...prev, startYear: e.target.value }))}
              style={{
                width: '100%',
                padding: '6px 8px',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '14px',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: 500, marginBottom: '4px', color: '#374151' }}>
              结束年份:
            </label>
            <input
              type="number"
              value={config.endYear}
              onChange={(e) => setConfig(prev => ({ ...prev, endYear: e.target.value }))}
              style={{
                width: '100%',
                padding: '6px 8px',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '14px',
              }}
            />
          </div>
        </div>


      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
        <button
          onClick={onClose}
          style={{
            padding: '6px 12px',
            backgroundColor: '#f3f4f6',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '14px',
            color: '#374151',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#e5e7eb';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#f3f4f6';
          }}
        >
          取消
        </button>
        <button
          onClick={handleInsert}
          disabled={!canInsert}
          style={{
            padding: '6px 12px',
            backgroundColor: canInsert ? '#3b82f6' : '#9ca3af',
            border: 'none',
            borderRadius: '4px',
            cursor: canInsert ? 'pointer' : 'not-allowed',
            fontSize: '14px',
            color: 'white',
          }}
          onMouseEnter={(e) => {
            if (canInsert) {
              e.currentTarget.style.backgroundColor = '#2563eb';
            }
          }}
          onMouseLeave={(e) => {
            if (canInsert) {
              e.currentTarget.style.backgroundColor = '#3b82f6';
            }
          }}
        >
          插入
        </button>
      </div>
    </div>
  );

  // 使用 Portal 渲染到 document.body，完全脱离 Quill 的 DOM 树
  if (typeof window !== 'undefined') {
    return createPortal(dialogContent, document.body);
  }
  return dialogContent;
}

