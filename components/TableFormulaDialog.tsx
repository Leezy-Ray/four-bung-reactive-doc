'use client';

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { FormulaColumn, MetricInfo } from '@/types/table';
import { validateFormula } from '@/lib/utils/formula-parser';

interface TableFormulaDialogProps {
  open: boolean;
  position: { x: number; y: number };
  metrics: MetricInfo[];
  metricIds: number[];
  dataLength: number;
  onClose: () => void;
  onAdd: (formula: FormulaColumn) => void;
  onColumnClick?: React.MutableRefObject<((columnIndex: number) => void) | null>;
  isFormulaEditing: boolean;
  onFormulaEditingChange: (editing: boolean) => void;
}

export default function TableFormulaDialog({
  open,
  position,
  metrics,
  metricIds,
  dataLength,
  onClose,
  onAdd,
  onColumnClick,
  isFormulaEditing,
  onFormulaEditingChange,
}: TableFormulaDialogProps) {
  const [newFormula, setNewFormula] = useState('');
  const formulaInputRef = useRef<HTMLInputElement>(null);
  const formulaNameInputRef = useRef<HTMLInputElement>(null);
  const formulaDialogRef = useRef<HTMLDivElement>(null);

  // 处理添加公式
  const handleAddFormula = () => {
    const formulaName = formulaNameInputRef.current?.value.trim() || '';
    const formulaValue = newFormula.trim();

    if (!formulaName || !formulaValue) {
      alert('请输入公式名称和公式');
      return;
    }

    if (metricIds.length === 0) {
      alert('没有可用的指标');
      return;
    }

    // 移除开头的 = 号（如果有）
    let formulaToValidate = formulaValue;
    if (formulaToValidate.startsWith('=')) {
      formulaToValidate = formulaToValidate.slice(1);
    }

    const validation = validateFormula(formulaToValidate, metricIds.length, dataLength);
    if (!validation.valid) {
      alert(validation.error || '公式验证失败');
      return;
    }

    onAdd({
      name: formulaName,
      formula: formulaToValidate,
    });

    // 清空输入框
    if (formulaNameInputRef.current) {
      formulaNameInputRef.current.value = '';
    }
    setNewFormula('');
    onFormulaEditingChange(false);
    onClose();
  };

  // 处理列头点击（在公式编辑模式下插入列引用）
  useEffect(() => {
    if (!onColumnClick) return;

    const handleColumnClick = (columnIndex: number) => {
      if (!isFormulaEditing || !formulaInputRef.current) return;

      const columnLetter = String.fromCharCode(65 + columnIndex); // A=65
      const input = formulaInputRef.current;
      const start = input.selectionStart || 0;
      const end = input.selectionEnd || 0;
      const currentValue = newFormula;

      // 在光标位置插入引用
      const newValue = currentValue.slice(0, start) + columnLetter + currentValue.slice(end);
      setNewFormula(newValue);

      // 恢复焦点并设置光标位置
      setTimeout(() => {
        input.focus();
        const newCursorPos = start + columnLetter.length;
        input.setSelectionRange(newCursorPos, newCursorPos);
      }, 0);
    };

    // 将处理函数暴露给父组件
    onColumnClick.current = handleColumnClick;

    return () => {
      if (onColumnClick) {
        onColumnClick.current = null;
      }
    };
  }, [isFormulaEditing, newFormula, onColumnClick]);

  // 点击外部关闭
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const formulaValue = formulaInputRef.current?.value || '';
      const isInFormulaEditMode = formulaValue.startsWith('=');

      // 如果点击在对话框内，不关闭
      if (formulaDialogRef.current && formulaDialogRef.current.contains(target)) {
        return;
      }

      // 如果公式以 = 开头（编辑模式），且点击的是表格内部（用于插入引用），不关闭
      if (isInFormulaEditMode) {
        // 检查是否点击了表格单元格
        const tableCell = target.closest('td, th');
        if (tableCell) {
          return;
        }
      }

      // 其他情况关闭对话框
      onClose();
      if (formulaNameInputRef.current) {
        formulaNameInputRef.current.value = '';
      }
      setNewFormula('');
      onFormulaEditingChange(false);
    };

    setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 0);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, onClose, onColumnClick, onFormulaEditingChange]);

  // 阻止事件冒泡到 Quill
  useEffect(() => {
    if (!open) return;

    const formulaNameInput = formulaNameInputRef.current;
    const formulaInput = formulaInputRef.current;

    if (!formulaNameInput && !formulaInput) return;

    const stopPropagation = (e: Event) => {
      if (e.target === formulaNameInput || e.target === formulaInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    document.addEventListener('mousedown', stopPropagation, true);
    document.addEventListener('focus', stopPropagation, true);
    document.addEventListener('input', stopPropagation, true);
    document.addEventListener('keydown', stopPropagation, true);
    document.addEventListener('keyup', stopPropagation, true);

    return () => {
      document.removeEventListener('mousedown', stopPropagation, true);
      document.removeEventListener('focus', stopPropagation, true);
      document.removeEventListener('input', stopPropagation, true);
      document.removeEventListener('keydown', stopPropagation, true);
      document.removeEventListener('keyup', stopPropagation, true);
    };
  }, [open]);

  if (!open) return null;

  const dialogContent = (
    <div
      ref={formulaDialogRef}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        backgroundColor: 'white',
        borderRadius: '8px',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
        padding: '16px',
        minWidth: '300px',
        zIndex: 1000,
        border: '1px solid #e5e7eb',
      }}
    >
      <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: 600 }}>
        添加计算列
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <input
          ref={formulaNameInputRef}
          type="text"
          placeholder="列名"
          defaultValue=""
          onMouseDown={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              e.nativeEvent.stopImmediatePropagation();
            }
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              e.nativeEvent.stopImmediatePropagation();
            }
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              e.nativeEvent.stopImmediatePropagation();
            }
          }}
          onFocus={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              e.nativeEvent.stopImmediatePropagation();
            }
          }}
          style={{
            padding: '6px 8px',
            border: '1px solid #d1d5db',
            borderRadius: '4px',
            fontSize: '14px',
            width: '100%',
            boxSizing: 'border-box',
          }}
        />
        <input
          ref={formulaInputRef}
          type="text"
          placeholder="输入 = 开始编辑，然后点击单元格插入引用（如 A1, B2）"
          value={newFormula}
          onChange={(e) => {
            const value = e.target.value;
            setNewFormula(value);
            if (value.startsWith('=')) {
              onFormulaEditingChange(true);
            } else if (value.length === 0) {
              onFormulaEditingChange(false);
            }
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              e.nativeEvent.stopImmediatePropagation();
            }
            if (e.key === 'Escape') {
              onFormulaEditingChange(false);
            }
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              e.nativeEvent.stopImmediatePropagation();
            }
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              e.nativeEvent.stopImmediatePropagation();
            }
          }}
          onFocus={() => {
            if (newFormula.startsWith('=')) {
              onFormulaEditingChange(true);
            }
          }}
          style={{
            padding: '6px 8px',
            border: isFormulaEditing ? '2px solid #3b82f6' : '1px solid #d1d5db',
            borderRadius: '4px',
            fontSize: '14px',
            fontFamily: 'monospace',
            backgroundColor: isFormulaEditing ? '#f0f9ff' : 'white',
          }}
        />
        <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
          {isFormulaEditing ? (
            <>提示：点击表格中的单元格插入引用（如 A1, B2）。列：A, B, C... 对应指标；行：1, 2, 3... 对应日期。</>
          ) : (
            <>提示：输入 = 开始编辑，然后点击单元格插入引用。支持函数：SUM, AVG, MAX, MIN 等。</>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
          <button
            onClick={() => {
              onClose();
              if (formulaNameInputRef.current) {
                formulaNameInputRef.current.value = '';
              }
              setNewFormula('');
              onFormulaEditingChange(false);
            }}
            style={{
              flex: 1,
              padding: '6px 12px',
              fontSize: '14px',
              backgroundColor: '#f3f4f6',
              color: '#374151',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            取消
          </button>
          <button
            onClick={handleAddFormula}
            style={{
              flex: 1,
              padding: '6px 12px',
              fontSize: '14px',
              backgroundColor: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            添加
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(dialogContent, document.body);
}

