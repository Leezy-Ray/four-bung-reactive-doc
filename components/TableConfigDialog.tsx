'use client';

import React, { useState, useEffect, useRef } from 'react';
import { DatePicker } from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import SearchableMetricSelect from './SearchableMetricSelect';

const { RangePicker } = DatePicker;

interface TableConfigDialogProps {
  open: boolean;
  onClose: () => void;
  onInsert: (config: {
    metricIds: number[];
    startDate: string;
    endDate: string;
  }) => void;
  position?: { x: number; y: number };
  quillInstance?: any;
  centerMode?: boolean;
}

type DateRangePreset = 'week' | 'month' | 'custom';

export default function TableConfigDialog({
  open,
  onClose,
  onInsert,
  position,
  quillInstance,
  centerMode = false,
}: TableConfigDialogProps) {
  const [metrics, setMetrics] = useState<Array<{ id: number; metric_name: string }>>([]);
  const [config, setConfig] = useState({
    metricIds: [] as string[],
    dateRangePreset: 'week' as DateRangePreset,
    startDate: '',
    endDate: '',
    dateRange: null as [Dayjs, Dayjs] | null,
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
        metricIds: [],
        dateRangePreset: 'week',
        startDate: '',
        endDate: '',
        dateRange: null,
      });
    }
  }, [open]);

  // 计算对话框位置
  useEffect(() => {
    if (open) {
      if (centerMode) {
        setDialogPosition({
          x: window.innerWidth / 2,
          y: window.innerHeight / 2,
        });
      } else if (quillInstance) {
        const range = quillInstance.getSelection(true);
        if (range) {
          const bounds = quillInstance.getBounds(range.index);
          if (bounds) {
            const container = quillInstance.container;
            if (container) {
              const containerRect = container.getBoundingClientRect();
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

  // 初始化日期范围
  useEffect(() => {
    if (open && config.dateRangePreset !== 'custom') {
      const today = dayjs();
      let startDate: Dayjs;

      if (config.dateRangePreset === 'week') {
        startDate = today.subtract(7, 'day');
      } else if (config.dateRangePreset === 'month') {
        startDate = today.subtract(1, 'month');
      } else {
        startDate = today;
      }

      const startDateStr = startDate.format('YYYY-MM-DD');
      const endDateStr = today.format('YYYY-MM-DD');

      setConfig(prev => ({
        ...prev,
        startDate: startDateStr,
        endDate: endDateStr,
        dateRange: [startDate, today],
      }));
    }
  }, [open, config.dateRangePreset]);

  // 点击外部关闭
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      
      // 检查点击是否在Dialog内部
      if (dialogRef.current && dialogRef.current.contains(target)) {
        return;
      }

      // 先检查弹出层是否已渲染且可见
      // Ant Design的弹出层使用 'ant-picker-dropdown' 类名
      // 当弹出层隐藏时，会有 'ant-picker-dropdown-hidden' 类名或 display: none
      const pickerDropdown = document.querySelector('.ant-picker-dropdown');
      if (pickerDropdown) {
        // 检查弹出层是否可见
        const style = window.getComputedStyle(pickerDropdown);
        const hasHiddenClass = pickerDropdown.classList.contains('ant-picker-dropdown-hidden');
        const isDisplayNone = style.display === 'none';
        const isVisibilityHidden = style.visibility === 'hidden';
        
        // 如果弹出层已渲染且可见，则点击外部不关闭Dialog
        if (!hasHiddenClass && !isDisplayNone && !isVisibilityHidden) {
          // 再检查点击是否在弹出层内
          if (pickerDropdown.contains(target)) {
            return; // 在弹出层内，不关闭Dialog
          }
          // 弹出层已打开但点击在弹出层外部，也不关闭Dialog（让用户先关闭弹出层）
          return;
        }
      }

      // 点击在Dialog和弹出层外部，关闭Dialog
      onClose();
    };

    
    document.addEventListener('mousedown', handleClickOutside);
  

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
    if (config.metricIds.length === 0) {
      alert('请至少选择一个指标');
      return;
    }

    if (!config.startDate || !config.endDate) {
      alert('请选择日期范围');
      return;
    }

    const metricIds = config.metricIds.map(id => parseInt(id));
    onInsert({
      metricIds,
      startDate: config.startDate,
      endDate: config.endDate,
    });
    onClose();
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
        padding: '20px',
        minWidth: '400px',
        maxWidth: '600px',
        maxHeight: '80vh',
        overflowY: 'auto',
        zIndex: 1000,
      }}
    >
      <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: 600 }}>
        插入表格
      </h3>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* 指标选择 */}
        <div>
          <label style={{ display: 'block', fontSize: '14px', fontWeight: 500, marginBottom: '8px', color: '#374151' }}>
            选择指标（可多选）:
          </label>
          <SearchableMetricSelect
            metrics={metrics}
            value={config.metricIds}
            onChange={(metricIds) => setConfig(prev => ({ ...prev, metricIds: Array.isArray(metricIds) ? metricIds : [metricIds] }))}
            placeholder="搜索指标..."
            multiple={true}
          />
          {config.metricIds.length > 0 && (
            <div style={{ marginTop: '8px', fontSize: '12px', color: '#6b7280' }}>
              已选择 {config.metricIds.length} 个指标
            </div>
          )}
        </div>

        {/* 日期范围选择 */}
        <div>
          <label style={{ display: 'block', fontSize: '14px', fontWeight: 500, marginBottom: '8px', color: '#374151' }}>
            日期范围:
          </label>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <button
              type="button"
              onClick={() => setConfig(prev => ({ ...prev, dateRangePreset: 'week' }))}
              style={{
                padding: '6px 12px',
                fontSize: '12px',
                backgroundColor: config.dateRangePreset === 'week' ? '#3b82f6' : '#f3f4f6',
                color: config.dateRangePreset === 'week' ? 'white' : '#374151',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              过去一周
            </button>
            <button
              type="button"
              onClick={() => setConfig(prev => ({ ...prev, dateRangePreset: 'month' }))}
              style={{
                padding: '6px 12px',
                fontSize: '12px',
                backgroundColor: config.dateRangePreset === 'month' ? '#3b82f6' : '#f3f4f6',
                color: config.dateRangePreset === 'month' ? 'white' : '#374151',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              过去一月
            </button>
            <button
              type="button"
              onClick={() => setConfig(prev => ({ ...prev, dateRangePreset: 'custom' }))}
              style={{
                padding: '6px 12px',
                fontSize: '12px',
                backgroundColor: config.dateRangePreset === 'custom' ? '#3b82f6' : '#f3f4f6',
                color: config.dateRangePreset === 'custom' ? 'white' : '#374151',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              自定义
            </button>
          </div>
          {config.dateRangePreset === 'custom' && (
            <div>
              <RangePicker
                value={config.dateRange}
                onChange={(dates) => {
                  if (dates && Array.isArray(dates) && dates.length === 2 && dates[0] && dates[1]) {
                    const start = dates[0];
                    const end = dates[1];
                    const dateRange: [Dayjs, Dayjs] = [start, end];
                    setConfig(prev => ({
                      ...prev,
                      dateRange,
                      startDate: start.format('YYYY-MM-DD'),
                      endDate: end.format('YYYY-MM-DD'),
                    }));
                  } else {
                    setConfig(prev => ({
                      ...prev,
                      dateRange: null,
                      startDate: '',
                      endDate: '',
                    }));
                  }
                }}
                style={{ width: '100%' }}
                format="YYYY-MM-DD"
              />
            </div>
          )}
        </div>

      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
        <button
          onClick={onClose}
          style={{
            padding: '8px 16px',
            backgroundColor: '#f3f4f6',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '14px',
            color: '#374151',
          }}
        >
          取消
        </button>
        <button
          onClick={handleInsert}
          disabled={config.metricIds.length === 0 || !config.startDate || !config.endDate}
          style={{
            padding: '8px 16px',
            backgroundColor: config.metricIds.length > 0 && config.startDate && config.endDate ? '#3b82f6' : '#9ca3af',
            border: 'none',
            borderRadius: '4px',
            cursor: config.metricIds.length > 0 && config.startDate && config.endDate ? 'pointer' : 'not-allowed',
            fontSize: '14px',
            color: 'white',
          }}
        >
          插入
        </button>
      </div>
    </div>
  );
}

