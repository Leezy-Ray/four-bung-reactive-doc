'use client';

import React, { useState, useEffect, useRef } from 'react';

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
   * 插入图表回调
   */
  onInsert: (config: {
    metricId: number;
    startYear: string;
    endYear: string;
    yAxisMin?: number;
    yAxisMax?: number;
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
  onInsert,
  position,
  quillInstance,
  centerMode = false,
}: ChartConfigDialogProps) {
  const [metrics, setMetrics] = useState<Array<{ id: number; metric_name: string }>>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [config, setConfig] = useState({
    metricId: '',
    startYear: '2021',
    endYear: '2025',
    yAxisMin: '',
    yAxisMax: '',
  });
  const dialogRef = useRef<HTMLDivElement>(null);
  const [dialogPosition, setDialogPosition] = useState({ x: 0, y: 0 });

  // 根据搜索关键词过滤指标
  const filteredMetrics = React.useMemo(() => {
    if (!searchQuery.trim()) {
      return metrics;
    }
    // 将搜索关键词拆分成多个部分（按空格、下划线、中划线等分隔符）
    const queryParts = searchQuery
      .toLowerCase()
      .trim()
      .split(/[\s_\-]+/)
      .filter(part => part.length > 0);
    
    if (queryParts.length === 0) {
      return metrics;
    }
    
    // 检查指标名称是否包含所有搜索部分（不要求连续）
    return metrics.filter(metric => {
      const metricNameLower = metric.metric_name.toLowerCase();
      return queryParts.every(part => metricNameLower.includes(part));
    });
  }, [metrics, searchQuery]);

  // 加载指标列表
  useEffect(() => {
    if (open) {
      fetch('/api/future-metric-mapping')
        .then(res => res.json())
        .then(result => {
          const data = result.data || result;
          setMetrics(data);
          // 默认选择第一个指标
          if (data.length > 0 && !config.metricId) {
            setConfig(prev => ({
              ...prev,
              metricId: data[0].id.toString(),
            }));
          }
        })
        .catch(err => console.error('Failed to fetch metrics:', err));
    }
  }, [open]);

  // 当对话框关闭时，清空搜索框
  useEffect(() => {
    if (!open) {
      setSearchQuery('');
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
    if (config.metricId) {
      onInsert({
        metricId: parseInt(config.metricId),
        startYear: config.startYear || '2021',
        endYear: config.endYear || '2025',
        yAxisMin: config.yAxisMin ? parseFloat(config.yAxisMin) : undefined,
        yAxisMax: config.yAxisMax ? parseFloat(config.yAxisMax) : undefined,
      });
      onClose();
    }
  };

  if (!open) return null;

  return (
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
          <div style={{ position: 'relative', marginBottom: '8px' }}>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索指标..."
              style={{
                width: '100%',
                padding: '6px 8px 6px 32px',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '14px',
                boxSizing: 'border-box',
              }}
            />
            <span
              style={{
                position: 'absolute',
                left: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#9ca3af',
                fontSize: '14px',
              }}
            >
              🔍
            </span>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#9ca3af',
                  fontSize: '16px',
                  padding: '0',
                  width: '20px',
                  height: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = '#374151';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = '#9ca3af';
                }}
              >
                ×
              </button>
            )}
          </div>
          <select
            value={config.metricId}
            onChange={(e) => setConfig(prev => ({ ...prev, metricId: e.target.value }))}
            style={{
              width: '100%',
              padding: '6px 8px',
              border: '1px solid #d1d5db',
              borderRadius: '4px',
              fontSize: '14px',
            }}
          >
            <option value="">选择指标</option>
            {filteredMetrics.length > 0 ? (
              filteredMetrics.map((metric) => (
                <option key={metric.id} value={metric.id}>
                  {metric.metric_name}
                </option>
              ))
            ) : (
              <option value="" disabled>
                {searchQuery ? '未找到匹配的指标' : '暂无指标'}
              </option>
            )}
          </select>
          {searchQuery && (
            <div style={{ marginTop: '4px', fontSize: '12px', color: '#6b7280' }}>
              找到 {filteredMetrics.length} 个匹配的指标
            </div>
          )}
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
          disabled={!config.metricId}
          style={{
            padding: '6px 12px',
            backgroundColor: config.metricId ? '#3b82f6' : '#9ca3af',
            border: 'none',
            borderRadius: '4px',
            cursor: config.metricId ? 'pointer' : 'not-allowed',
            fontSize: '14px',
            color: 'white',
          }}
          onMouseEnter={(e) => {
            if (config.metricId) {
              e.currentTarget.style.backgroundColor = '#2563eb';
            }
          }}
          onMouseLeave={(e) => {
            if (config.metricId) {
              e.currentTarget.style.backgroundColor = '#3b82f6';
            }
          }}
        >
          插入
        </button>
      </div>
    </div>
  );
}

