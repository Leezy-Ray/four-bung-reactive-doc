'use client';

import React, { useState, useEffect, useRef } from 'react';

interface MultiColumnConfigDialogProps {
  /**
   * 是否显示对话框
   */
  open: boolean;
  /**
   * 关闭对话框回调
   */
  onClose: () => void;
  /**
   * 插入/更新多列布局回调
   */
  onInsert: (config: {
    columns: number;
    rows: number;
    height: string;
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
   * 初始配置（用于编辑模式）
   */
  initialConfig?: {
    columns: number;
    rows: number;
    height: string;
  };
  /**
   * 是否为编辑模式
   */
  isEditMode?: boolean;
  /**
   * 是否居中显示（固定到屏幕中心）
   */
  centerMode?: boolean;
}

/**
 * 多列布局配置对话框组件
 * 显示为光标后的浮框
 */
export default function MultiColumnConfigDialog({
  open,
  onClose,
  onInsert,
  position,
  quillInstance,
  initialConfig,
  isEditMode = false,
  centerMode = false,
}: MultiColumnConfigDialogProps) {
  const [config, setConfig] = useState({
    columns: initialConfig?.columns || 2,
    rows: initialConfig?.rows || 1,
    height: initialConfig?.height || '200px',
  });
  // 用于存储列数和行数的字符串值，允许为空以便用户删除
  const [columnsInput, setColumnsInput] = useState(String(initialConfig?.columns || 2));
  const [rowsInput, setRowsInput] = useState(String(initialConfig?.rows || 1));
  const dialogRef = useRef<HTMLDivElement>(null);
  const [dialogPosition, setDialogPosition] = useState({ x: 0, y: 0 });

  // 当对话框打开时，重置或加载状态
  useEffect(() => {
    if (open) {
      if (initialConfig && isEditMode) {
        setConfig({
          columns: initialConfig.columns,
          rows: initialConfig.rows,
          height: initialConfig.height,
        });
        setColumnsInput(String(initialConfig.columns));
        setRowsInput(String(initialConfig.rows));
      } else {
        setConfig({
          columns: 2,
          rows: 1,
          height: '200px',
        });
        setColumnsInput('2');
        setRowsInput('1');
      }
    }
  }, [open, initialConfig, isEditMode]);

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
    onInsert({
      columns: config.columns,
      rows: config.rows,
      height: config.height,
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
        padding: '16px',
        minWidth: '280px',
        maxWidth: '320px',
        zIndex: 1000,
      }}
    >
      <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 600 }}>
        {isEditMode ? '编辑多列布局' : '插入多列布局'}
      </h3>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '14px', fontWeight: 500, marginBottom: '4px', color: '#374151' }}>
            列数:
          </label>
          <input
            type="number"
            min="1"
            max="6"
            value={columnsInput}
            onChange={(e) => {
              const value = e.target.value;
              setColumnsInput(value);
              // 只有当值是有效数字时才更新 config
              const numValue = parseInt(value);
              if (!isNaN(numValue) && numValue >= 1 && numValue <= 6) {
                setConfig(prev => ({ ...prev, columns: numValue }));
              }
            }}
            onBlur={(e) => {
              // 失去焦点时，如果值为空或无效，恢复为默认值
              const value = e.target.value;
              const numValue = parseInt(value);
              if (!value || isNaN(numValue) || numValue < 1 || numValue > 6) {
                setColumnsInput('2');
                setConfig(prev => ({ ...prev, columns: 2 }));
              } else {
                setColumnsInput(String(numValue));
                setConfig(prev => ({ ...prev, columns: numValue }));
              }
            }}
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
            行数:
          </label>
          <input
            type="number"
            min="1"
            max="10"
            value={rowsInput}
            onChange={(e) => {
              const value = e.target.value;
              setRowsInput(value);
              // 只有当值是有效数字时才更新 config
              const numValue = parseInt(value);
              if (!isNaN(numValue) && numValue >= 1 && numValue <= 10) {
                setConfig(prev => ({ ...prev, rows: numValue }));
              }
            }}
            onBlur={(e) => {
              // 失去焦点时，如果值为空或无效，恢复为默认值
              const value = e.target.value;
              const numValue = parseInt(value);
              if (!value || isNaN(numValue) || numValue < 1 || numValue > 10) {
                setRowsInput('1');
                setConfig(prev => ({ ...prev, rows: 1 }));
              } else {
                setRowsInput(String(numValue));
                setConfig(prev => ({ ...prev, rows: numValue }));
              }
            }}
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
            每个单元格高度:
          </label>
          <input
            type="text"
            value={config.height}
            onChange={(e) => setConfig(prev => ({ ...prev, height: e.target.value }))}
            placeholder="例如: 200px"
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
          style={{
            padding: '6px 12px',
            backgroundColor: '#3b82f6',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '14px',
            color: 'white',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#2563eb';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#3b82f6';
          }}
        >
          {isEditMode ? '保存' : '插入'}
        </button>
      </div>
    </div>
  );
}

