'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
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
    decimalPlaces: number;
  }) => void;
  position?: { x: number; y: number };
  quillInstance?: any;
  centerMode?: boolean;
  // 编辑模式相关 props
  editMode?: boolean;
  initialMetricIds?: number[];
  initialStartDate?: string;
  initialEndDate?: string;
  initialDecimalPlaces?: number;
}

type DateRangePreset = 'week' | 'month' | 'custom';

export default function TableConfigDialog({
  open,
  onClose,
  onInsert,
  position,
  quillInstance,
  centerMode = false,
  editMode = false,
  initialMetricIds = [],
  initialStartDate = '',
  initialEndDate = '',
  initialDecimalPlaces = 2,
}: TableConfigDialogProps) {
  const [metrics, setMetrics] = useState<Array<{ id: number; metric_name: string }>>([]);
  const [config, setConfig] = useState({
    metricIds: [] as string[],
    dateRangePreset: 'week' as DateRangePreset,
    startDate: '',
    endDate: '',
    dateRange: null as [Dayjs, Dayjs] | null,
    decimalPlaces: 2,
  });
  const dialogRef = useRef<HTMLDivElement>(null);
  const [dialogPosition, setDialogPosition] = useState({ x: 0, y: 0 });
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  // 稳定 initialMetricIds 引用（使用 JSON 字符串比较）
  const initialMetricIdsStr = JSON.stringify(initialMetricIds);
  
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
      
      // 编辑模式：初始化已有配置
      if (editMode) {
        const startDateDayjs = initialStartDate ? dayjs(initialStartDate) : null;
        const endDateDayjs = initialEndDate ? dayjs(initialEndDate) : null;
        
        setConfig(prev => ({
          ...prev,
          metricIds: initialMetricIds.length > 0 ? initialMetricIds.map(id => id.toString()) : prev.metricIds,
          // 如果提供了初始日期，使用自定义预设；否则保持当前预设
          dateRangePreset: (initialStartDate && initialEndDate) ? 'custom' : prev.dateRangePreset,
          startDate: initialStartDate || prev.startDate,
          endDate: initialEndDate || prev.endDate,
          dateRange: startDateDayjs && endDateDayjs ? [startDateDayjs, endDateDayjs] : prev.dateRange,
          decimalPlaces: initialDecimalPlaces ?? prev.decimalPlaces,
        }));
      }
    } else {
      // 关闭时重置状态
      setConfig({
        metricIds: [],
        dateRangePreset: 'week',
        startDate: '',
        endDate: '',
        dateRange: null,
        decimalPlaces: 2,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editMode, initialMetricIdsStr, initialStartDate, initialEndDate, initialDecimalPlaces]);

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

  // 初始化日期范围（仅在非编辑模式或编辑模式但未提供初始日期时）
  useEffect(() => {
    // 编辑模式下，如果已有初始日期，则跳过自动初始化
    if (editMode && initialStartDate && initialEndDate && initialStartDate.trim() && initialEndDate.trim()) {
      return;
    }
    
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
  }, [open, config.dateRangePreset, editMode, initialStartDate, initialEndDate]);

  // 点击外部关闭
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      
      // 检查点击是否在Dialog内部
      if (dialogRef.current && dialogRef.current.contains(target)) {
        return;
      }

      // 检查是否点击了 SearchableMetricSelect 的下拉菜单选项
      if (target.closest?.('[data-metric-option]')) {
        return;
      }

      // 如果日期选择器正在打开，不关闭 Dialog
      if (datePickerOpen) {
        return;
      }

      // 检查所有 Ant Design 的日期选择器下拉弹出层是否可见
      // 由于日期选择器下拉菜单也通过 Portal 渲染，需要单独检查
      const allDropdowns = document.querySelectorAll('.ant-picker-dropdown');
      for (const dropdown of allDropdowns) {
        const style = window.getComputedStyle(dropdown);
        const hasHiddenClass = dropdown.classList.contains('ant-picker-dropdown-hidden');
        const isDisplayNone = style.display === 'none';
        const isVisibilityHidden = style.visibility === 'hidden';
        
        if (!hasHiddenClass && !isDisplayNone && !isVisibilityHidden) {
          // 如果点击在下拉菜单内，不关闭对话框
          if (dropdown.contains(target)) {
            return;
          }
        }
      }

      // 点击在Dialog和弹出层外部，关闭Dialog
      onClose();
    };

    // 使用 setTimeout 延迟添加监听器，确保当前点击事件处理完毕
    const timeoutId = window.setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 100);

    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, onClose, datePickerOpen]);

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
      decimalPlaces: config.decimalPlaces,
    });
    onClose();
  };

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
        padding: '20px',
        minWidth: '400px',
        maxWidth: '600px',
        maxHeight: '80vh',
        overflowY: 'auto',
        zIndex: 1000,
      }}
    >
      <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: 600 }}>
        {editMode ? '配置表格' : '插入表格'}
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
            onStopPropagation={true}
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
                onOpenChange={(isOpen) => {
                  setDatePickerOpen(isOpen);
                }}
                style={{ width: '100%' }}
                format="YYYY-MM-DD"
              />
            </div>
          )}
        </div>

        {/* 小数位数配置 */}
        <div>
          <label style={{ display: 'block', fontSize: '14px', fontWeight: 500, marginBottom: '8px', color: '#374151' }}>
            小数位数:
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <input
              type="range"
              min="0"
              max="6"
              value={config.decimalPlaces}
              onChange={(e) => setConfig(prev => ({ ...prev, decimalPlaces: parseInt(e.target.value) }))}
              style={{
                flex: 1,
                height: '6px',
                cursor: 'pointer',
                accentColor: '#3b82f6',
              }}
            />
            <span style={{
              minWidth: '32px',
              padding: '4px 8px',
              backgroundColor: '#f3f4f6',
              borderRadius: '4px',
              fontSize: '14px',
              fontWeight: 500,
              textAlign: 'center',
              color: '#374151',
            }}>
              {config.decimalPlaces}
            </span>
          </div>
          <div style={{ marginTop: '4px', fontSize: '12px', color: '#6b7280' }}>
            预览: {(123.456789).toFixed(config.decimalPlaces)}
          </div>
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
          {editMode ? '保存' : '插入'}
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

