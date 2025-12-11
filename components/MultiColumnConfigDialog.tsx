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

  // 统一的插入处理函数，使用最新的输入值
  const handleInsert = useCallback(() => {
    const columnsNumValue = parseInt(columnsInput);
    const validColumns = (!isNaN(columnsNumValue) && columnsNumValue >= 1 && columnsNumValue <= 6) ? columnsNumValue : 2;
    const rowsNumValue = parseInt(rowsInput);
    const validRows = (!isNaN(rowsNumValue) && rowsNumValue >= 1 && rowsNumValue <= 10) ? rowsNumValue : 1;
    
    onInsert({
      columns: validColumns,
      rows: validRows,
      height: config.height,
    });
    onClose();
  }, [columnsInput, rowsInput, config, onInsert, onClose]);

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

  // 为输入框和对话框容器添加原生键盘事件监听器（确保能捕获到事件）
  useEffect(() => {
    if (!open) return;

    let cleanup: (() => void) | null = null;

    // 使用 setTimeout 确保 DOM 已经渲染，ref 已经设置
    const timeoutId = setTimeout(() => {
      const handleInputKeyDown = (event: KeyboardEvent) => {
        const target = event.target as HTMLElement;
        const columnsInput = columnsInputRef.current;
        const rowsInput = rowsInputRef.current;

        // 检查是否是我们的输入框（通过多种方式）
        const isOurInput = target === columnsInput || 
                          target === rowsInput ||
                          (target?.tagName === 'INPUT' && 
                           dialogRef.current?.contains(target));

        if (event.key === 'Enter' && isOurInput) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          // 使用 setTimeout 确保在事件处理完成后执行
          setTimeout(() => {
            handleInsert();
          }, 0);
        }
      };

      const columnsInput = columnsInputRef.current;
      const rowsInput = rowsInputRef.current;
      const dialog = dialogRef.current;

      // 在对话框容器上添加监听器（捕获阶段，最早处理）
      if (dialog) {
        dialog.addEventListener('keydown', handleInputKeyDown, true);
      }

      // 在输入框上添加监听器（捕获阶段）
      if (columnsInput) {
        columnsInput.addEventListener('keydown', handleInputKeyDown, true);
      }
      if (rowsInput) {
        rowsInput.addEventListener('keydown', handleInputKeyDown, true);
      }

      // 在 window 上添加监听器（最早期捕获）
      window.addEventListener('keydown', handleInputKeyDown, true);

      // 保存清理函数
      cleanup = () => {
        if (dialog) {
          dialog.removeEventListener('keydown', handleInputKeyDown, true);
        }
        if (columnsInput) {
          columnsInput.removeEventListener('keydown', handleInputKeyDown, true);
        }
        if (rowsInput) {
          rowsInput.removeEventListener('keydown', handleInputKeyDown, true);
        }
        window.removeEventListener('keydown', handleInputKeyDown, true);
      };
    }, 0);

    return () => {
      clearTimeout(timeoutId);
      if (cleanup) {
        cleanup();
      }
    };
  }, [open, handleInsert]);

  // ESC 键关闭，Enter 键插入（作为后备方案）
  useEffect(() => {
    if (!open) return;

    const handleKeyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'Enter') {
        // 如果焦点不在输入框上，或者输入框的 onKeyDown 没有处理，这里作为后备
        const activeElement = document.activeElement;
        const isInputFocused = activeElement && (
          activeElement === columnsInputRef.current || 
          activeElement === rowsInputRef.current
        );
        
        if (!isInputFocused) {
          event.preventDefault();
          handleInsert();
        }
      }
    };

    document.addEventListener('keydown', handleKeyboard);
    return () => {
      document.removeEventListener('keydown', handleKeyboard);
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
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleInsert();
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
            ref={rowsInputRef}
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
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleInsert();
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

