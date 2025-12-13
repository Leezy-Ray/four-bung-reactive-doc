'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';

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
  initialConfig,
  isEditMode = false,
  centerMode = false,
}: MultiColumnConfigDialogProps) {
  const [config, setConfig] = useState({
    columns: initialConfig?.columns || 3,
    rows: initialConfig?.rows || 1,
    height: initialConfig?.height || '500px',
  });
  // 用于存储列数和行数的字符串值，允许为空以便用户删除
  const [columnsInput, setColumnsInput] = useState(String(initialConfig?.columns || 2));
  const [rowsInput, setRowsInput] = useState(String(initialConfig?.rows || 1));
  const dialogRef = useRef<HTMLDivElement>(null);
  const columnsInputRef = useRef<HTMLInputElement>(null);
  const rowsInputRef = useRef<HTMLInputElement>(null);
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
          height: '500px',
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
      } 
    }
  }, [open, position, centerMode]);

  // 统一的插入处理函数，直接读取输入框的值
  const handleInsert = useCallback(() => {
    // 直接读取输入框的值，确保使用最新的输入
    const currentColumnsValue = columnsInputRef.current?.value || '';
    const currentRowsValue = rowsInputRef.current?.value || '';
    const columnsNum = parseInt(currentColumnsValue);
    const rowsNum = parseInt(currentRowsValue);
    const validColumns = (!isNaN(columnsNum) && columnsNum >= 1) ? columnsNum : 2;
    const validRows = (!isNaN(rowsNum) && rowsNum >= 1) ? rowsNum : 1;
    
    onInsert({
      columns: validColumns,
      rows: validRows,
      height: config.height,
    });
    onClose();
  }, [onInsert, onClose, config.height]);

  // 点击外部关闭
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (dialogRef.current && !dialogRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    
      document.addEventListener('mousedown', handleClickOutside);
   

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);


  // 统一的键盘事件处理：ESC 关闭，Enter 插入
  // 使用原生事件监听器在捕获阶段处理，确保在 Quill 之前处理
  useEffect(() => {
    if (!open) return;

    const columnsInput = columnsInputRef.current;
    const rowsInput = rowsInputRef.current;
    const dialog = dialogRef.current;

    // 在 window 上添加监听器（捕获阶段，最早处理），然后检查事件是否来自对话框内的输入框
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const isColumnsInput = target === columnsInput;
      const isRowsInput = target === rowsInput;
      const isInDialog = dialog?.contains(target);

      // 只处理来自对话框内的事件
      if (!isInDialog) {
        return;
      }

      if (event.key === 'Enter' && (isColumnsInput || isRowsInput)) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        handleInsert();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        onClose();
      }
    };

    // 在 window 上添加监听器（捕获阶段，最早处理）
    window.addEventListener('keydown', handleWindowKeyDown, true);

    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown, true);
    };
  }, [open, onClose, handleInsert]);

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
            ref={columnsInputRef}
            type="number"
            min="1"
            value={columnsInput}
            onChange={(e) => {
              const value = e.target.value;
              setColumnsInput(value);
              // 立即更新 config，确保状态同步
              const numValue = parseInt(value);
              if (!isNaN(numValue) && numValue >= 1) {
                setConfig(prev => ({ ...prev, columns: numValue }));
              }
            }}
            onBlur={(e) => {
              // 失去焦点时，验证并修正值
              const value = e.target.value;
              const numValue = parseInt(value);
              
              if (!value || isNaN(numValue) || numValue < 1) {
                // 如果值为空或无效，恢复为默认值
                setColumnsInput('2');
                setConfig(prev => ({ ...prev, columns: 2 }));
              } else {
                // 值有效（正整数），更新状态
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
            ref={rowsInputRef}
            type="number"
            min="1"
            value={rowsInput}
            onChange={(e) => {
              const value = e.target.value;
              setRowsInput(value);
              // 立即更新 config，确保状态同步
              const numValue = parseInt(value);
              if (!isNaN(numValue) && numValue >= 1) {
                setConfig(prev => ({ ...prev, rows: numValue }));
              }
            }}
            onBlur={(e) => {
              // 失去焦点时，验证并修正值
              const value = e.target.value;
              const numValue = parseInt(value);
              
              if (!value || isNaN(numValue) || numValue < 1) {
                // 如果值为空或无效，恢复为默认值
                setRowsInput('1');
                setConfig(prev => ({ ...prev, rows: 1 }));
              } else {
                // 值有效（正整数），更新状态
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

